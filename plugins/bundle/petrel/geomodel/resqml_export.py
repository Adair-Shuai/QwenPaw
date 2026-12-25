"""Prepare a derivative download from an already verified nine-stage receipt."""

import hashlib
import itertools
import json
import re
from tempfile import TemporaryFile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

import numpy as np

from .resqml import Package


def _read_arrays(directory, export, qc):
    with np.load(directory / "surfaces.npz", allow_pickle=False) as s:
        x, y = s["x"] + export["prefix_added"], s["y"]
    with np.load(directory / "grid.npz", allow_pickle=False) as g:
        z = g["z"]
    with np.load(directory / "properties.npz", allow_pickle=False) as a:
        active, phi, lith = a["actnum"], a["poro"], a["lith"]
    nx, ny, nz = (export[k] for k in ("nx", "ny", "nz"))
    if not (
        x.shape == (nx + 1,)
        and y.shape == (ny + 1,)
        and z.shape == (nz + 1, ny + 1, nx + 1)
        and active.shape == phi.shape == lith.shape == (nz, ny, nx)
        and active.dtype == np.bool_
        and active.sum() == qc["active_cells"] > 0
        and active.size == qc["total_cells"]
        and all(np.isfinite(v).all() for v in (x, y, z))
        and all((np.diff(v, axis=0) > 0).all() for v in (x, y, z))
    ):
        raise ValueError(
            "网格维数、坐标方向或活动格数量与质检条件不符，请复查网格和质检。"
        )
    codes = lith[~np.isnan(lith)]
    if not (
        np.all((phi[active] > 0) & (phi[active] <= 1))
        and np.all(np.isnan(phi) | ((phi >= 0) & (phi <= 1)))
        and np.all((codes >= 0) & (codes < 1000) & (codes == np.floor(codes)))
    ):
        raise ValueError("孔隙度小数或岩性编码无效，请复查井数据赋值。")
    return x, y, z, active, phi, lith


def _bulk_volume(x, y, z, active, phi, qc):
    """Integrate thickness on a rectangular cell with vertical edges.

    The integral of a bilinear field over a rectangle is area times the mean
    of its four corner values. Use actual spacings after restoring the prefix.
    Retain every geometric cell. The ACTNUM mask is applied only to totals.
    """
    dz = np.diff(z, axis=0)
    mean = (dz[:, :-1, :-1] + dz[:, 1:, :-1] + dz[:, :-1, 1:] + dz[:, 1:, 1:]) * 0.25
    volume = mean * (np.diff(x) * np.diff(y)[:, None])
    selected = volume[active]
    if not (
        (volume > 0).all()
        and np.isfinite(volume).all()
        and np.isclose(selected.sum(), qc["bulk_volume_m3"], rtol=1e-8, atol=1e-6)
        and np.isclose(
            (selected * phi[active]).sum(), qc["pore_volume_m3"], rtol=1e-8, atol=1e-6
        )
    ):
        raise ValueError(
            "按导出坐标复算的网格体积或孔隙体积与质检不符，请核查网格、活动标记及坐标前缀。"
        )
    return volume


def _write_paths(package, stream, export):
    """Keep the accepted station selection and MD exactly as delivered to Ocean."""
    header = stream.readline().rstrip("\r\n").split("\t")
    if header != [
        "UGSciPetrel",
        "1",
        export["batch_names"]["Wells"],
        export["batch_sha256"],
    ]:
        raise ValueError("井交换文件与当前批次不符，请复核第 9 步。")
    names = set()
    total = 0
    for line in stream:
        fields = line.rstrip("\r\n").split("\t")
        if len(fields) != 3 or fields[0] != "WELL" or not fields[2].isdigit():
            raise ValueError("井轨迹文件不完整，请重新导出这批。")
        name, n = fields[1], int(fields[2])
        total += n
        if not (
            re.fullmatch(r"[\w.-]{1,91}", name)
            and name not in names
            and n >= 2
            and total <= export["well_stations"] <= 3_000_000
        ):
            raise ValueError("井名重复或测站数量不符，请复查第 9 步的井轨迹。")
        names.add(name)
        stations = np.loadtxt(
            itertools.islice(stream, n),
            dtype="<f8",
            delimiter="\t",
            comments=None,
            ndmin=2,
        )
        if not (
            stations.shape == (n, 4)
            and np.isfinite(stations).all()
            and stations[0, 3] == 0
            and (np.diff(stations[:, 3]) > 0).all()
        ):
            raise ValueError(f"{name} 轨迹的 XYZ、首站或测深顺序不符，请复核井轨迹。")
        stations[:, 2] *= -1  # absolute elevation -> depth, including upward sections
        package.well(name, stations[:, :3], stations[:, 3])
    if not names or total != export["well_stations"]:
        raise ValueError("井交换文件总测站数不符，请重新导出这批。")
    return len(names)


def _append(archive, name, src):
    digest = hashlib.sha256()
    src.seek(0)
    zi = ZipInfo(name)
    zi.compress_type = ZIP_DEFLATED
    with archive.open(zi, "w") as dest:
        for data in iter(lambda: src.read(1024 * 1024), b""):
            digest.update(data)
            dest.write(data)
    return digest.hexdigest()


def _guide(info):
    stem = info["stem"]
    nx, ny, nz = info["ijk"]
    return f"""Petrel · RESQML 2.0.1 静态地质模型
目标读取器为 {"Petrel 2022（FESAPI 0.16）" if info["profile"] == "petrel2022" else "通用 EML（FESAPI 2.15）"}。两版只需任选其一，不要重复导入。
批次 {info["run_id"]}，网格 {nx} × {ny} × {nz}，活动格 {info["active_cells"]:,}。
井 {info["wells"]} 口，共 {info["stations"]:,} 站，采用第 9 步的井轨迹采样。
当前导出使用的横坐标回加量为 {info["prefix_added_m"]:g} 米。坐标、深度和测深均为米，东、北、深度向下。
未指定坐标参考系。请先核对投影、带号、坐标前缀和高程基准。井的 MD 零点采用 KB。
无需应用 MAPAXES 或平移。不包含原始测井、独立构造面或断层几何。

1. 完整解压，保持 {stem}.epc 和 {stem}.h5 同名、同目录。请用纯英文短路径，含中文的目录可能导致旧版读取器找不到 H5。
2. 仅在独立空白测试工程中操作。在 Models 树新建模型并选择 Import，文件类型选 RESQMLv2 (*.epc)。
3. 选择 {stem}.epc，核对四项属性的模板。PORO 为孔隙度小数 m³/m³，缺失为 NaN。LITH 为离散岩性编码，0 有效，-1 为空。ACTNUM 为离散活动标记，1 活动、0 停用。
   BULKVOL 为每一格的几何体积（m³），按水平面积乘四角平均厚度计算。仅汇总 ACTNUM=1 的格子，总体积约 {info["bulk_volume_m3"]:,.3f} m³，BULKVOL × PORO 之和约 {info["pore_volume_m3"]:,.3f} m³。不同软件处理非平面单元的方法可能不同，请对照此属性复核。
4. 应用映射后复查尺寸、井轨迹、活动格、属性空值和已知坐标。请核实接收端是否实际按 ACTNUM 屏蔽单元，不能仅凭属性已导入认定遮罩生效。活动格中有 {info["active_lith_missing"]:,} 格没有岩性。
5. 本包用于静态模型交接。原模型的插值屏障不代表断层落差或封堵，文件回读也不能替代工程内验收。核对前不要并入当前工区。
"""


def write_archive(output, directory, record, qc, export, profile):
    """Write a ZIP of EPC/H5, instructions and checksums, without changing the run."""
    import h5py

    if qc.get("passed") is not True or qc.get("inverted_cells") != 0:
        raise ValueError("请先完成并通过第 8 步质检。")
    if (
        export["parent"] != record["hashes"]["qc.json"]
        or export["params"] != record["params"]["export"]
    ):
        raise ValueError("导出参数或质检回执不匹配，请复查第 9 步。")
    rid = record["run_id"]
    if not re.fullmatch("[0-9a-f]{16}", rid):
        raise ValueError("批次标识无效。")
    x, y, z, active, phi, lith = _read_arrays(directory, export, qc)
    if profile not in ("petrel2022", "eml"):
        raise ValueError("请选择本机 Petrel 或通用 EML 读取方式。")
    volume = _bulk_volume(x, y, z, active, phi, qc)
    stem = f"model-{rid}-{profile}"
    identity = rid + ":" + record["hashes"]["export.json"]
    with TemporaryFile() as sidecar, TemporaryFile() as epc:
        # Earliest HDF5 layout and unfiltered arrays suit older readers.
        # Compress only in the outer ZIP. Never use a user-provided file name.
        with h5py.File(sidecar, "w", libver="earliest") as hdf:
            package = Package(hdf, identity, record["created"], profile)
            grid = package.grid(export["batch_names"]["Grid"], x, y, z)
            package.property(grid, "PORO", phi)
            package.property(grid, "BULKVOL", volume)
            package.property(grid, "LITH", np.where(np.isnan(lith), -1, lith))
            package.property(grid, "ACTNUM", active)
            with (directory / "ocean_wells.tsv").open(encoding="utf-8") as stream:
                wells = _write_paths(package, stream, export)
            package.save(epc, stem + ".h5")
        info = {
            "format": "RESQML 2.0.1",
            "profile": profile,
            "stem": stem,
            "run_id": rid,
            "batch_sha256": export["batch_sha256"],
            "source_export_sha256": record["hashes"]["export.json"],
            "ijk": [export[k] for k in ("nx", "ny", "nz")],
            "extent_m": [[float(a.min()), float(a.max())] for a in (x, y, z)],
            "active_cells": qc["active_cells"],
            "active_lith_missing": int((active & np.isnan(lith)).sum()),
            "pore_volume_m3": qc["pore_volume_m3"],
            "bulk_volume_m3": qc["bulk_volume_m3"],
            "prefix_added_m": export["prefix_added"],
            "crs": "unknown",
            "wells": wells,
            "stations": export["well_stations"],
            "sampling": export.get("well_station_qc") or {"mode": "5 m bins"},
        }
        with ZipFile(output, "w") as archive:
            info["sha256"] = {
                stem + ".epc": _append(archive, stem + ".epc", epc),
                stem + ".h5": _append(archive, stem + ".h5", sidecar),
            }
            archive.writestr(ZipInfo("README.txt"), _guide(info).encode("utf-8-sig"))
            archive.writestr(
                ZipInfo("manifest.json"), json.dumps(info, allow_nan=False, indent=2)
            )
    output.seek(0)
    return info
