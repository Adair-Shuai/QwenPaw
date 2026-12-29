# -*- coding: utf-8 -*-
"""Offline presentation and workbook parts with no scripts or links."""

from __future__ import annotations

import io
import unicodedata
from xml.sax.saxutils import escape
from zipfile import ZIP_DEFLATED, ZipFile

_BASE = "http://schemas.openxmlformats.org/"
_REL = _BASE + "officeDocument/2006/relationships"
_SHEET = _BASE + "spreadsheetml/2006/main"
_PRES = _BASE + "presentationml/2006/main"
_DRAW = _BASE + "drawingml/2006/main"


def _rels(*pairs):
    rows = "".join(
        f'<Relationship Id="rId{i}" Type="{_REL}/{kind}" Target="{target}"/>'
        for i, (kind, target) in enumerate(pairs, 1)
    )
    return (
        f'<Relationships xmlns="{_BASE}package/2006/'
        f'relationships">{rows}</Relationships>'
    )


def _package(top, parts, family):
    stream = io.BytesIO()
    with ZipFile(stream, "w", compression=ZIP_DEFLATED) as bundle:
        types = [
            f'<Types xmlns="{_BASE}package/2006/content-types">',
            (
                '<Default Extension="rels" ContentType="application/'
                'vnd.openxmlformats-package.relationships+xml"/>'
            ),
            '<Default Extension="xml" ContentType="application/xml"/>',
        ]
        parts["_rels/.rels"] = ("", _rels(("officeDocument", top)))
        for path, (kind, content) in parts.items():
            if kind:
                mime = (
                    "application/vnd.openxmlformats-officedocument."
                    + family
                    + "."
                    + kind
                    + "+xml"
                )
                if kind == "theme":
                    mime = (
                        "application/vnd.openxmlformats-officedocument."
                        "theme+xml"
                    )
                types.append(
                    f'<Override PartName="/{path}" ContentType="{mime}"/>',
                )
            bundle.writestr(path, content.encode())
        bundle.writestr("[Content_Types].xml", "".join(types) + "</Types>")
    return stream.getvalue()


def book(tables):
    parts = {}
    sheets = []
    rels = []
    for i, (name, rows, widths) in enumerate(tables, 1):
        sheets.append(f'<sheet name="{name}" sheetId="{i}" r:id="rId{i}"/>')
        relative = f"worksheets/sheet{i}.xml"
        rels.append(("worksheet", relative))
        lines = [
            (
                f'<worksheet xmlns="{_SHEET}"><sheetViews><sheetView '
                'workbookViewId="0">'
            ),
            (
                '<pane ySplit="1" topLeftCell="A2" '
                'activePane="bottomLeft" state="frozen"/>'
            ),
            "</sheetView></sheetViews><cols>",
        ]
        lines.extend(
            f'<col min="{n}" max="{n}" width="{w}" customWidth="1"/>'
            for n, w in enumerate(widths, 1)
        )
        lines.append("</cols><sheetData>")
        for number, row in enumerate(rows, 1):
            height = (
                28
                if number == 1
                else min(
                    409,
                    max(
                        48,
                        18
                        * max(
                            sum(
                                1 + len(line) * 2 // width
                                for line in val.split("\n")
                            )
                            for val, width in zip(row, widths)
                        ),
                    ),
                )
            )
            lines.append(f'<row r="{number}" ht="{height}" customHeight="1">')
            for col, value in enumerate(row):
                ref = f"{chr(65+col)}{number}"
                style = 1 if number == 1 else 0
                lines.append(
                    f'<c r="{ref}" t="inlineStr" s="{style}"><is>'
                    f"<t>{escape(value)}</t></is></c>",
                )
            lines.append("</row>")
        lines.append("</sheetData></worksheet>")
        parts["xl/" + relative] = ("worksheet", "".join(lines))
    parts["xl/workbook.xml"] = (
        "sheet.main",
        (
            f'<workbook xmlns="{_SHEET}" xmlns:r="{_REL}"><sheets>'
            f'{"".join(sheets)}</sheets></workbook>'
        ),
    )
    parts["xl/_rels/workbook.xml.rels"] = (
        "",
        _rels(*rels, ("styles", "styles.xml")),
    )
    parts["xl/styles.xml"] = (
        "styles",
        (
            f'<styleSheet xmlns="{_SHEET}">\n'
            '<fonts count="2"><font><sz val="11"/><name '
            'val="Calibri"/></font><font><b/><sz val="11"/><color '
            'rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>\n'
            '<fills count="3"><fill><patternFill '
            'patternType="none"/></fill><fill><patternFill '
            'patternType="gray125"/></fill><fill><patternFill '
            'patternType="solid"><fgColor rgb="FF155B65"/><bgColor '
            'indexed="64"/></patternFill></fill></fills>\n'
            '<borders count="1"><border/></borders>\n'
            '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" '
            'fillId="0" borderId="0"/></cellStyleXfs>\n'
            '<cellXfs count="2"><xf numFmtId="0" fontId="0" '
            'fillId="0" borderId="0" xfId="0" applyAlignment="1">'
            '<alignment wrapText="1" vertical="top"/></xf><xf '
            'numFmtId="0" fontId="1" fillId="2" borderId="0" '
            'xfId="0" applyFill="1" applyFont="1" '
            'applyAlignment="1"><alignment vertical="center"/></xf>'
            "</cellXfs>\n"
            '<cellStyles count="1"><cellStyle name="Normal" '
            'xfId="0" builtinId="0"/></cellStyles></styleSheet>'
        ),
    )
    return _package("xl/workbook.xml", parts, "spreadsheetml")


def _wrap(value, limit):
    for paragraph in value.split("\n"):
        line = ""
        width = 0
        for char in paragraph.expandtabs(4):
            size = 2 if unicodedata.east_asian_width(char) in "FWA" else 1
            if width + size > limit:
                yield line
                line = ""
                width = 0
            line += char
            width += size
        yield line


_NS = f'xmlns:p="{_PRES}" xmlns:a="{_DRAW}" xmlns:r="{_REL}"'
_GROUP = (
    '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/>'
    "<p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>"
)
_MAP = (
    'bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" '
    'accent1="accent1" accent2="accent2" accent3="accent3" '
    'accent4="accent4" accent5="accent5" accent6="accent6" '
    'hlink="hlink" folHlink="folHlink"'
)


def _theme():
    names = (
        "dk1 lt1 dk2 lt2 accent1 accent2 accent3 accent4 "
        "accent5 accent6 hlink folHlink"
    ).split()
    colors = (
        "102E47 FFFFFF 143D52 F3F8F8 087C72 268CBA E8A94F "
        "685CAC 67968B E3846D 0978A4 714B91"
    ).split()
    palette = "".join(
        f'<a:{key}><a:srgbClr val="{value}"/></a:{key}>'
        for key, value in zip(names, colors)
    )
    font = (
        '<a:latin typeface="Calibri"/><a:ea '
        'typeface="Microsoft YaHei"/><a:cs typeface="Arial"/>'
    )
    fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'
    lines = "".join(
        f'<a:ln w="{n}">{fill}<a:prstDash val="solid"/></a:ln>'
        for n in (6350, 12700, 19050)
    )
    effects = "<a:effectStyle><a:effectLst/></a:effectStyle>" * 3
    return (
        f'<a:theme xmlns:a="{_DRAW}" name="Uno">'
        "<a:themeElements>\n"
        f'<a:clrScheme name="Uno">{palette}</a:clrScheme>\n'
        f'<a:fontScheme name="Uno"><a:majorFont>{font}</'
        f"a:majorFont><a:minorFont>{font}</a:minorFont></"
        "a:fontScheme>\n"
        f'<a:fmtScheme name="Uno"><a:fillStyleLst>{fill*3}</'
        f"a:fillStyleLst><a:lnStyleLst>{lines}</a:lnStyleLst>"
        f"<a:effectStyleLst>{effects}</a:effectStyleLst>"
        f"<a:bgFillStyleLst>{fill*3}</a:bgFillStyleLst></"
        "a:fmtScheme>\n"
        "</a:themeElements></a:theme>"
    )


def _text(key, y, height, lines, color, size, bold=False):
    runs = []
    for line in lines:
        runs.append(
            (
                f'<a:p><a:r><a:rPr lang="zh-CN" sz="{size}" '
                f'b="{int(bold)}">\n'
                f'<a:solidFill><a:srgbClr val="{color}"/></a:solidFill>\n'
                '<a:latin typeface="Calibri"/><a:ea '
                'typeface="Microsoft YaHei"/></a:rPr><a:t>'
                f"{escape(line)}</a:t></a:r></a:p>"
            ),
        )
    return (
        f'<p:sp><p:nvSpPr><p:cNvPr id="{key}" name="Uno {key}"/>'
        '<p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>\n'
        f'<p:spPr><a:xfrm><a:off x="750000" y="{y}"/><a:ext '
        f'cx="10692000" cy="{height}"/></a:xfrm><a:prstGeom '
        'prst="rect"><a:avLst/></a:prstGeom><a:noFill/></'
        "p:spPr>\n"
        '<p:txBody><a:bodyPr wrap="square"><a:normAutofit/></'
        f'a:bodyPr><a:lstStyle/>{"".join(runs)}</p:txBody></'
        "p:sp>"
    )


def deck(sections):
    parts = {
        "ppt/theme/theme1.xml": ("theme", _theme()),
        "ppt/slideMasters/slideMaster1.xml": (
            "slideMaster",
            (
                f"<p:sldMaster {_NS}><p:cSld><p:spTree>{_GROUP}</"
                f"p:spTree></p:cSld><p:clrMap {_MAP}/><p:sldLayoutIdLst>"
                '<p:sldLayoutId id="2147483649" r:id="rId1"/></'
                "p:sldLayoutIdLst></p:sldMaster>"
            ),
        ),
        "ppt/slideMasters/_rels/slideMaster1.xml.rels": (
            "",
            _rels(
                ("slideLayout", "../slideLayouts/slideLayout1.xml"),
                ("theme", "../theme/theme1.xml"),
            ),
        ),
        "ppt/slideLayouts/slideLayout1.xml": (
            "slideLayout",
            (
                f'<p:sldLayout {_NS} type="blank"><p:cSld name="Blank">'
                f"<p:spTree>{_GROUP}</p:spTree></p:cSld><p:clrMapOvr>"
                "<a:masterClrMapping/></p:clrMapOvr></p:sldLayout>"
            ),
        ),
        "ppt/slideLayouts/_rels/slideLayout1.xml.rels": (
            "",
            _rels(("slideMaster", "../slideMasters/slideMaster1.xml")),
        ),
    }
    slides = []
    refs = [("slideMaster", "slideMasters/slideMaster1.xml")]
    for label, title, body in sections:
        head = list(_wrap(title, 58))
        content = head[1:] + list(_wrap(body, 80))
        # Empty lines are paragraph spacing, not blank slides.
        content = [line for line in content if line.strip()]
        for offset in range(0, len(content), 9):
            n = len(slides) + 1
            cover = n == 1
            slides.append(f'<p:sldId id="{n+255}" r:id="rId{n+1}"/>')
            refs.append(("slide", f"slides/slide{n}.xml"))
            ink = "FFFFFF" if cover else "123249"
            accent = "69DBCB" if cover else "08746D"
            background = "0F3046" if cover else "F5F9F9"
            shapes = (
                _text(2, 360000, 400000, [label], accent, 1350, True)
                + _text(3, 980000, 750000, head[:1], ink, 2620, True)
                + _text(
                    4,
                    1870000,
                    4020000,
                    content[offset : offset + 9],
                    ink,
                    1800,
                )
                + _text(
                    5,
                    6050000,
                    390000,
                    [f"U N O     /     {n:02}"],
                    accent,
                    1200,
                    True,
                )
            )
            slide = (
                f"<p:sld {_NS}><p:cSld><p:bg><p:bgPr><a:solidFill>"
                f'<a:srgbClr val="{background}"/></a:solidFill></p:bgPr>'
                f"</p:bg><p:spTree>{_GROUP}{shapes}</p:spTree></p:cSld>"
                "</p:sld>"
            )
            parts[f"ppt/slides/slide{n}.xml"] = ("slide", slide)
            parts[f"ppt/slides/_rels/slide{n}.xml.rels"] = (
                "",
                _rels(("slideLayout", "../slideLayouts/slideLayout1.xml")),
            )
    parts["ppt/_rels/presentation.xml.rels"] = ("", _rels(*refs))
    parts["ppt/presentation.xml"] = (
        "presentation.main",
        (
            f"<p:presentation {_NS}>\n"
            '<p:sldMasterIdLst><p:sldMasterId id="2147483648" '
            'r:id="rId1"/></p:sldMasterIdLst>\n'
            f'<p:sldIdLst>{"".join(slides)}</p:sldIdLst><p:sldSz '
            'cx="12192000" cy="6858000" type="screen16x9"/>'
            '<p:notesSz cx="6858000" cy="9144000"/></'
            "p:presentation>"
        ),
    )
    return _package("ppt/presentation.xml", parts, "presentationml")
