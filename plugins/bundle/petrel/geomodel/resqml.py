"""Small RESQML 2.0.1 writer for the studio's unsplit, vertical-pillar grids.

The caller owns both output streams. Only validated, local model data enter
this writer. No arbitrary EnergyML documents or external HDF paths are read.
"""

from datetime import UTC, datetime
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5
from xml.etree import ElementTree as ET
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

import numpy as np

_R = "resqml20:"
_E = "eml20:"
_XMLNS = {
    "xmlns:resqml20": "http://www.energistics.org/energyml/data/resqmlv2",
    "xmlns:eml20": "http://www.energistics.org/energyml/data/commonv2",
    "xmlns:xsi": "http://www.w3.org/2001/XMLSchema-instance",
}
_OPC = "http://schemas.openxmlformats.org/package/2006/"
_REL = "http://schemas.energistics.org/package/2012/relationships/"
_CORE_TYPE = "application/vnd.openxmlformats-package.core-properties+xml"


def _node(parent, name, value=None, kind=None, **attrs):
    if kind:
        attrs["xsi:type"] = kind
    elem = ET.SubElement(parent, name, attrs)
    if value is not None:
        elem.text = str(value)
    return elem


def _xml(archive, name, root):
    raw = ET.tostring(root, encoding="utf-8", xml_declaration=True)
    archive.writestr(ZipInfo(name), raw, compress_type=ZIP_DEFLATED)


def _rels():
    return ET.Element("Relationships", xmlns=_OPC + "relationships")


class _Part:
    """Keep object references and both OPC relationship directions in sync."""

    def __init__(self, package, kind, title):
        self.title = title
        self.uid = str(uuid5(package.uid, f"{kind}/{title}"))
        self.name = f"obj_{kind}_{self.uid}.xml"
        eml = kind == "EpcExternalPartReference"
        # The Petrel 2022 connector (FESAPI 0.16) expects RESQML in EPC
        # content types for external parts. Newer readers expect EML there.
        # The XML object itself always belongs to the common v2 namespace.
        schema = "eml" if eml and package.profile == "eml" else "resqml"
        prefix = _E if eml else _R
        self.content_type = f"application/x-{schema}+xml;version=2.0;type=obj_{kind}"
        self.root = ET.Element(
            prefix + kind,
            {
                **_XMLNS,
                "schemaVersion": "2.0",
                "uuid": self.uid,
                "xsi:type": prefix + "obj_" + kind,
            },
        )
        citation = _node(self.root, _E + "Citation")
        _node(citation, _E + "Title", title)
        _node(citation, _E + "Originator", "UGSci")
        _node(citation, _E + "Creation", package.created)
        _node(citation, _E + "Format", "UGSci:PetrelStudio:1")
        self.links = {}
        package.parts.append(self)

    def ref(self, parent, name, other):
        ref = _node(parent, name, kind=_E + "DataObjectReference")
        _node(ref, _E + "ContentType", other.content_type)
        _node(ref, _E + "Title", other.title)
        _node(ref, _E + "UUID", other.uid)
        self.links[other] = "destinationObject"
        other.links[self] = "sourceObject"

    def save(self, archive, types, external=None):
        _node(
            types, "Override", PartName="/" + self.name, ContentType=self.content_type
        )
        _xml(archive, self.name, self.root)
        links = _rels()
        for other, relation in self.links.items():
            _node(
                links,
                "Relationship",
                Id="_" + other.uid,
                Type=_REL + relation,
                Target=other.name,
            )
        if external:
            _node(
                links,
                "Relationship",
                Id="Hdf5File",
                Type=_REL + "externalResource",
                Target=external,
                TargetMode="External",
            )
        _xml(archive, "_rels/" + self.name + ".rels", links)


class Package:
    """One EPC paired with one identically named, relative HDF5 sidecar."""

    def __init__(self, hdf, identity, created, profile):
        self.profile = profile
        self.hdf = hdf
        self.uid = uuid5(NAMESPACE_URL, "urn:ugsci:petrel:resqml:1:" + identity)
        date = datetime.fromisoformat(created)
        if date.tzinfo is None:
            raise ValueError("建模批次缺少时区，请复核导出时间。")
        self.created = date.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
        self.parts = []
        self.proxy = _Part(self, "EpcExternalPartReference", "HDF5")
        hdf.attrs["uuid"] = np.bytes_(self.proxy.uid)
        _node(self.proxy.root, _E + "MimeType", "application/x-hdf5")
        self.crs = _Part(self, "LocalDepth3dCrs", "Local grid (m, depth positive down)")
        crs = self.crs.root
        for axis in "YZ":
            _node(crs, _R + axis + "Offset", 0)
        _node(crs, _R + "ArealRotation", 0, uom="rad")
        _node(crs, _R + "ProjectedAxisOrder", "easting northing")
        _node(crs, _R + "ProjectedUom", "m")
        _node(crs, _R + "VerticalUom", "m")
        _node(crs, _R + "XOffset", 0)
        _node(crs, _R + "ZIncreasingDownward", "true")
        for axis in ("Vertical", "Projected"):
            unknown = _node(crs, _R + axis + "Crs", kind=_E + axis + "UnknownCrs")
            _node(unknown, _E + "Unknown", "Unknown")

    def _array(self, part, parent, tag, path, array, *, points=False, integer=False):
        data = np.asarray(array, dtype="<i4" if integer else "<f8")
        dataset = self.hdf.create_dataset(
            f"/resqml20/{part.uid}/{path}", data=data, track_times=False
        )
        kind = "Point3d" if points else "Integer" if integer else "Double"
        ref = _node(parent, _R + tag, kind=_R + kind + "Hdf5Array")
        if integer:
            _node(ref, _R + "NullValue", -1)
        hdf = _node(
            ref, _R + ("Coordinates" if points else "Values"), kind=_E + "Hdf5Dataset"
        )
        _node(hdf, _E + "PathInHdfFile", dataset.name)
        part.ref(hdf, _E + "HdfProxy", self.proxy)

    def grid(self, name, x, y, z):
        """Coordinates have axes [K interface, J pillar, I pillar, XYZ]."""
        grid = _Part(self, "IjkGridRepresentation", name)
        nk, nj, ni = z.shape
        for tag, n in (("Nk", nk), ("Ni", ni), ("Nj", nj)):
            _node(grid.root, _R + tag, n - 1)
        geom = _node(grid.root, _R + "Geometry", kind=_R + "IjkGridGeometry")
        grid.ref(geom, _R + "LocalCrs", self.crs)
        xyz = np.empty((*z.shape, 3), dtype="<f8")
        xyz[..., 0] = x
        xyz[..., 1] = y[:, None]
        xyz[..., 2] = z
        self._array(grid, geom, "Points", "Points", xyz, points=True)
        _node(geom, _R + "KDirection", "down")
        pillars = _node(
            geom, _R + "PillarGeometryIsDefined", kind=_R + "BooleanConstantArray"
        )
        _node(pillars, _R + "Value", "true")
        _node(pillars, _R + "Count", ni * nj)
        _node(geom, _R + "PillarShape", "vertical")
        # Increasing easting, northing, then depth is a left-handed triad.
        _node(geom, _R + "GridIsRighthanded", "false")
        return grid

    def property(self, grid, title, values):
        discrete = title in ("ACTNUM", "LITH")
        prop = _Part(
            self, "DiscreteProperty" if discrete else "ContinuousProperty", title
        )
        _node(prop.root, _R + "Count", 1)
        _node(prop.root, _R + "IndexableElement", "cells")
        prop.ref(prop.root, _R + "SupportingRepresentation", grid)
        if discrete:
            kind = _Part(
                self, "PropertyKind", "active" if title == "ACTNUM" else "lithology"
            )
            _node(kind.root, _R + "NamingSystem", "urn:ugsci:petrel")
            _node(kind.root, _R + "IsAbstract", "false")
            _node(kind.root, _R + "RepresentativeUom", "Euc")
            parent = _node(
                kind.root, _R + "ParentPropertyKind", kind=_R + "StandardPropertyKind"
            )
            _node(parent, _R + "Kind", "discrete")
            local = _node(prop.root, _R + "PropertyKind", kind=_R + "LocalPropertyKind")
            prop.ref(local, _R + "LocalPropertyKind", kind)
        else:
            kind = _node(
                prop.root, _R + "PropertyKind", kind=_R + "StandardPropertyKind"
            )
            _node(kind, _R + "Kind", "porosity" if title == "PORO" else "rock volume")
        patch = _node(prop.root, _R + "PatchOfValues")
        _node(patch, _R + "RepresentationPatchIndex", 0)
        self._array(prop, patch, "Values", "values_patch0", values, integer=discrete)
        if not discrete:
            _node(prop.root, _R + "UOM", "m3/m3" if title == "PORO" else "m3")

    def well(self, name, xyz, md):
        well = _Part(self, "WellboreFeature", name)
        interp = _Part(self, "WellboreInterpretation", name)
        _node(interp.root, _R + "Domain", "depth")
        interp.ref(interp.root, _R + "InterpretedFeature", well)
        _node(interp.root, _R + "IsDrilled", "true")
        kb = _Part(self, "MdDatum", name + " KB")
        location = _node(kb.root, _R + "Location")
        for axis, v in enumerate(xyz[0], 1):
            _node(location, _R + f"Coordinate{axis}", float(v))
        _node(kb.root, _R + "MdReference", "kelly bushing")
        kb.ref(kb.root, _R + "LocalCrs", self.crs)
        path = _Part(self, "WellboreTrajectoryRepresentation", name)
        path.ref(path.root, _R + "RepresentedInterpretation", interp)
        _node(path.root, _R + "StartMd", float(md[0]))
        _node(path.root, _R + "FinishMd", float(md[-1]))
        _node(path.root, _R + "MdUom", "m")
        geom = _node(path.root, _R + "Geometry", kind=_R + "ParametricLineGeometry")
        path.ref(geom, _R + "LocalCrs", self.crs)
        self._array(path, geom, "ControlPointParameters", "controlPointParameters", md)
        self._array(path, geom, "ControlPoints", "controlPoints", xyz, points=True)
        _node(geom, _R + "KnotCount", len(md))
        _node(geom, _R + "LineKindIndex", 1)  # piecewise linear in MD
        path.ref(path.root, _R + "MdDatum", kb)

    def save(self, output, hdf_name):
        if Path(hdf_name).name != hdf_name:
            raise ValueError("HDF5 文件应与 EPC 在同一目录。")
        types = ET.Element("Types", xmlns=_OPC + "content-types")
        _node(
            types,
            "Default",
            Extension="rels",
            ContentType="application/vnd.openxmlformats-package.relationships+xml",
        )
        _node(types, "Override", PartName="/docProps/core.xml", ContentType=_CORE_TYPE)
        root = _rels()
        _node(
            root,
            "Relationship",
            Id="CoreProperties",
            Type=_OPC + "relationships/metadata/core-properties",
            Target="docProps/core.xml",
        )
        core = ET.Element(
            "coreProperties",
            {
                "xmlns": _OPC + "metadata/core-properties",
                "xmlns:dc": "http://purl.org/dc/elements/1.1/",
                "xmlns:dcterms": "http://purl.org/dc/terms/",
                "xmlns:xsi": _XMLNS["xmlns:xsi"],
            },
        )
        _node(core, "dc:creator", "UGSci")
        _node(core, "dc:identifier", "urn:uuid:" + str(self.uid))
        _node(core, "dcterms:created", self.created, kind="dcterms:W3CDTF")
        _node(core, "version", "1.0")
        with ZipFile(output, "w") as epc:
            _xml(epc, "_rels/.rels", root)
            _xml(epc, "docProps/core.xml", core)
            for part in self.parts:
                part.save(epc, types, hdf_name if part is self.proxy else None)
            _xml(epc, "[Content_Types].xml", types)
