"""Read local daily workbooks and freeze a scoped surface-network view for reproducible studies."""

from collections import defaultdict
from contextlib import closing
from datetime import date, timedelta
from hashlib import sha256
import json
import math
from pathlib import Path
import re
import sqlite3
import struct
from typing import Annotated, Literal

from pydantic import Field, model_validator
from .field_economics import Compressor, injection_compressors
from .models import Input, Name, Quantity

Direction = Literal["out", "inj"]
LABEL = {"out": "采气", "inj": "注气"}
Number = Annotated[float, Field(ge=-1e9, le=1e9)]
# Date, daily volume, hours, tubing and casing readings, 1-based worksheet row
Reading = tuple[date, Number | None, Number | None, Number | None, Number | None, int]
Point = tuple[Number, Number]
WorksheetRow = Annotated[int, Field(ge=2, le=65536)]
WATER_COLUMN = "日产水量(吨)"


class Daily(Input):
    file: str = Field(max_length=255)
    sheet: Name
    digest: str = Field(pattern="^[a-f0-9]{64}$")
    rows: dict[Name, list[Reading]] = Field(min_length=1, max_length=500)
    hours: bool
    truncated: date | None = None
    # Keep the original six-element Reading and use its source row as the key.
    # None means the column was absent; a missing key denotes a missing reading.
    water: dict[WorksheetRow, Quantity] | None = None
    waterInvalidRows: list[WorksheetRow] = Field(default_factory=list, max_length=65535)

    @model_validator(mode="after")
    def check(self):
        if sum(map(len, self.rows.values())) > 65535:
            raise ValueError("单表超过 65535 条记录")
        if self.truncated and not any(
            r[0] != self.truncated for rr in self.rows.values() for r in rr
        ):
            raise ValueError("截断日期之外没有可用井日")
        if self.water is not None or self.waterInvalidRows:
            source_rows = [r[-1] for rr in self.rows.values() for r in rr]
            keys = set(source_rows)
            invalid = set(self.waterInvalidRows)
            if (
                len(keys) != len(source_rows)
                or self.water is None
                or not self.water.keys() <= keys
                or not invalid <= keys
                or not invalid.isdisjoint(self.water)
            ):
                raise ValueError(f"{self.file} 水量与井日行号不匹配，请重新导入原表")
        for name, rows in self.rows.items():
            if not rows or any(b[0] <= a[0] for a, b in zip(rows, rows[1:])):
                raise ValueError(f"{name} 存在重复或乱序井日，请核对原表")
            if rows[-1][0].year > 9997 or rows[0][0].year < 1901:
                raise ValueError(f"{name} 日期超出支持范围")
        return self


class Location(Input):
    xy: Point | None = None
    survey: Point | None = None
    station: Name | None = None
    tags: list[str] = Field(default_factory=list, max_length=60)
    hints: list[str] = Field(default_factory=list, max_length=60)


class Pipe(Input):
    row: int
    code: str
    name: str
    start: str
    end: str
    km: Number | None
    diameter: Number | None
    design: Number | None


class Layout(Input):
    name: str
    revision: str
    points: dict[Name, Location] = Field(max_length=500)
    stations: dict[Name, Point] = Field(max_length=100)
    segments: list[tuple[Number, Number, Number, Number]] = Field(max_length=15000)
    ledger: str = ""
    ledgerDigest: str = ""
    pipes: list[Pipe] = Field(default_factory=list, max_length=5000)
    compressors: list[Compressor] = Field(default_factory=list, max_length=500)


class FieldData(Input):
    format: Literal["storage-field-1"] = "storage-field-1"
    name: Name
    modes: dict[Direction, Daily] = Field(min_length=1)
    network: Layout | None = None


def _number(v):
    if v is None or v == "":
        return None
    try:
        n = float(v)
    except (ValueError, TypeError):
        return None
    return n if math.isfinite(n) else None


def read_daily(content, filename):
    import xlrd

    try:
        book = xlrd.open_workbook(file_contents=content, on_demand=True)
    except Exception as exc:
        raise ValueError(
            f"{filename} 无法打开，请检查是否为有效的 Excel 97–2003 工作簿"
        ) from exc
    try:
        if book.nsheets != 1:
            raise ValueError(f"{filename} 请将单个注气或采气工作表另存为一份 .xls")
        sheet = book.sheet_by_index(0)
        if sheet.nrows < 2:
            raise ValueError(f"{filename} 没有日报记录")
        head = [
            str(c).strip().replace("（", "(").replace("）", ")")
            for c in sheet.row_values(0)
        ]
        kinds = [k for k, v in LABEL.items() if f"日{v}量(万方)" in head]
        if len(kinds) != 1:
            raise ValueError(
                f"{filename} 首行须有日采气量(万方)或日注气量(万方)，每表一种工况"
            )
        mode = kinds[0]
        volume = "日" + LABEL[mode] + "量(万方)"
        for c in ["储气库", "井号", "日期", volume]:
            if head.count(c) != 1:
                raise ValueError(f"{filename} 首行缺少或重复列「{c}」")
        cols = {c: i for i, c in enumerate(head)}
        hours = "生产时间(小时)" in cols
        if mode == "out" and head.count(WATER_COLUMN) > 1:
            raise ValueError(f"{filename} 首行重复列「{WATER_COLUMN}」")
        water = {} if mode == "out" and WATER_COLUMN in cols else None
        invalid_water = []
        name = None
        records = defaultdict(list)
        counts = defaultdict(int)
        seen = {}
        for r in range(1, sheet.nrows):

            def cell(c):
                return sheet.cell_value(r, cols[c]) if c in cols else None

            raw = cell("日期")
            site = str(cell("储气库")).strip()
            well = str(cell("井号")).strip().upper()
            if not (site or well or raw or cell(volume) != ""):
                continue
            if not site or not well or (name and name != site):
                raise ValueError(
                    f"{filename} 第 {r+1} 行缺少井号、库名或包含其他储气库"
                )
            name = site
            try:
                day = (
                    xlrd.xldate_as_datetime(raw, book.datemode).date()
                    if isinstance(raw, (int, float))
                    else date.fromisoformat(str(raw).strip()[:10].replace("/", "-"))
                )
            except (ValueError, TypeError, OverflowError) as exc:
                raise ValueError(f"{filename} 第 {r+1} 行日期无效") from exc
            if (day, well) in seen:
                raise ValueError(
                    f"{filename} {well} {day} 在第 {seen[day,well]} 和 {r+1} 行重复，请核对后重试"
                )
            seen[day, well] = r + 1
            counts[day] += 1
            values = [
                _number(cell(c))
                for c in [volume, "生产时间(小时)", "油压(兆帕)", "套压(兆帕)"]
            ]
            if cell(volume) not in ("", None) and values[0] is None:
                raise ValueError(f"{filename} 第 {r+1} 行 {well} 气量无法识别")
            if water is not None and cell(WATER_COLUMN) not in ("", None):
                tonnes = _number(cell(WATER_COLUMN))
                if (
                    sheet.cell_type(r, cols[WATER_COLUMN]) == xlrd.XL_CELL_ERROR
                    or tonnes is None
                    or not 0 <= tonnes <= 1e9
                ):
                    invalid_water.append(r + 1)
                else:
                    water[r + 1] = tonnes
            records[well].append((day, *values, r + 1))
        days = sorted(counts)
        if not days:
            raise ValueError(f"{filename} 没有可用井日")
        tail = (
            days[-1]
            if sheet.nrows == 65536
            and len(days) > 1
            and counts[days[-1]] < counts[days[-2]]
            else None
        )
        return (
            name,
            mode,
            Daily(
                file=filename,
                sheet=sheet.name,
                digest=sha256(content).hexdigest(),
                rows={w: sorted(rr) for w, rr in records.items()},
                hours=hours,
                truncated=tail,
                water=water,
                waterInvalidRows=invalid_water,
            ),
        )
    finally:
        book.release_resources()


def attach_ledger(layout, directory, user, agent, field):
    key = sha256(f"{user}\0{agent}".encode()).hexdigest()[:32]
    path = directory / key / "ledger.sqlite3"
    if not path.is_file():
        return
    with closing(sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)) as db:
        db.execute("pragma trusted_schema=off")
        db.execute("pragma query_only=on")
        db.execute("begin")
        if not db.execute(
            "select 1 from project_info where archived=0 and (name=? or name=?)",
            (field, field + "储气库"),
        ).fetchone():
            return
        src = db.execute(
            "select id,name,digest from source where kind='pipe' and id not in (select src from source_archive) order by id desc limit 1"
        ).fetchone()
        if not src:
            return
        layout.ledger, layout.ledgerDigest = src[1:]
        refs = defaultdict(set)
        for row in db.execute(
            "select row_no, code, name, start, end, length, diameter, pressure from pipe where src=? order by row_no limit 5000",
            (src[0],),
        ):
            line = Pipe(**dict(zip(Pipe.model_fields, row)))
            layout.pipes.append(line)
            for a, b in ((line.start, line.end), (line.end, line.start)):
                w = re.sub(r"(?:井井场|井场|井)$", "", a.strip()).upper()
                site = re.fullmatch(r"(\d+)[号#＃]集配站", b.strip())
                if not site:
                    continue
                label = site[1] + "号集配站"
                if w not in layout.points:
                    match = re.match(r"([A-Z]+\d+)井", line.name.upper())
                    if match and match[1] in layout.points:
                        layout.points[match[1]].hints.append(
                            f"台账第 {line.row} 行起终点与名称不一致 · {a} / {line.name}，未据此配站"
                        )
                    continue
                refs[w].add(label)
                layout.points[w].tags.append(
                    f"台账第 {line.row} 行 · {line.code} · {label}"
                )
        for w, sites in refs.items():
            point = layout.points[w]
            if point.station:
                sites.add(point.station)
            if len(sites) == 1:
                point.station = next(iter(sites))
            else:
                point.station = None
                point.hints.append("站内与站外资料存在多种归属，请核对")


def read_network(directory: Path, user, agent, field):
    # Same key as the surface-network app. Never enumerate other workspaces.
    key = sha256(json.dumps([user, agent], ensure_ascii=False).encode()).hexdigest()
    path = directory / key / "catalog.sqlite"
    if not path.is_file():
        raise ValueError(
            "本工作区没有地面管网工程，请在管网应用导入工程，或取消关联后重试"
        )
    with closing(sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)) as db:
        db.execute("pragma trusted_schema=off")
        db.execute("pragma query_only=on")
        db.execute("begin")
        meta = json.loads(db.execute("select value from meta").fetchone()[0])
        wells = meta.get("wells", [])
        if field not in meta["name"] and not any(
            field in r[0]
            for r in db.execute("select props from asset where kind='采气树' limit 500")
        ):
            raise ValueError("管网工程名称与日报库名不符，请核对当前工程或取消关联")
        points = {}
        nodes = {}
        for tree, node, well, x, y in wells:
            well = well.strip().upper()
            if well in points:
                raise ValueError(f"管网中存在重名井 {well}，请核对后关联")
            points[well] = Location(survey=(x, y))
            nodes[tree, node] = well
        refs = defaultdict(lambda: defaultdict(list))
        for site, title, tag in db.execute(
            "select site,name,tag from asset where kind='站内管线' and site like '%集配站%'"
        ):
            station = re.fullmatch(r"(\d+)[号#]集配站", site or "")
            if not station:
                continue
            label = station[1] + "号集配站"
            for word in re.findall(r"[A-Z]+[A-Z0-9-]*(?=井)", (title or "").upper()):
                if word not in points:
                    continue
                if "注采" in title and "放空" not in title and "-PG-" in tag:
                    refs[word][label].append(tag)
                else:
                    points[word].hints.append(f"{label} · {title} · {tag}")
        for w, stations in refs.items():
            if len(stations) == 1:
                points[w].station, points[w].tags = next(iter(stations.items()))
            else:
                points[w].hints.extend(stations.keys())
        scene = meta.get("scene") or {}
        stations = {}
        for group in scene.get("groups", []):
            match = re.search(r"(\d+)[号#]集配站", group["name"])
            if not match:
                continue
            label = match[1] + "号集配站"
            if label not in stations or "逆向建模" in group["name"]:
                lo, hi = group["bounds"]
                stations[label] = tuple(
                    round((x + y) / 2, 2) for x, y in zip(lo[:2], hi[:2])
                )
        segments = []
        if scene.get("segments"):
            import numpy as np

            blob = db.execute("select payload from ez_scene").fetchone()[0]
            magic, count, _, _ = struct.unpack_from("<4sIII", blob)
            if magic != b"EZS1" or count != scene["segments"]:
                raise ValueError("管网几何版本不匹配，请重新导入管网工程")
            a = np.frombuffer(
                blob,
                dtype=[("tree", "<u4"), ("node", "<u4"), ("p", "<f4", (7,))],
                offset=16,
                count=count,
            )
            p = a["p"]
            # Local Z-up scene coordinates. Survey coordinates may use different zone prefixes.
            for (tree, node), w in nodes.items():
                parts = p[(a["node"] == node) & (a["tree"] == tree)]
                if len(parts):
                    points[w].xy = tuple(
                        round(float(v), 2) for v in np.median(parts[:, :2], axis=0)
                    )
            lengths = np.linalg.norm(p[:, :2] - p[:, 3:5], axis=1)
            mask = (lengths >= 12) & (p[:, 6] >= 0.045)
            ids = np.flatnonzero(mask)
            if len(ids) > 15000:
                ids = ids[np.argsort(-lengths[ids])[:15000]]
            segments = np.round(p[ids][:, [0, 1, 3, 4]].astype(float), 2).tolist()
        layout = Layout(
            name=meta["name"],
            revision=meta.get("revision", ""),
            points=points,
            stations=stations,
            segments=segments,
            compressors=injection_compressors(db),
        )
        ledger = directory.parent / "apps" / "storage-ledger"
        try:
            attach_ledger(layout, ledger, user, agent, field)
        except sqlite3.Error as exc:
            raise ValueError(
                "同库管道台账读取失败，请复核储气库数据管理应用或取消关联"
            ) from exc
        return layout


def aggregate(data):
    total = defaultdict(float)
    valid = defaultdict(int)
    count = defaultdict(int)
    problem = set()
    for rows in data.rows.values():
        for day, q, h, *_ in rows:
            count[day] += 1
            if day == data.truncated:
                continue
            if (q is None and h and h > 0) or (q is not None and q < 0):
                problem.add(day)
            if q is not None and q >= 0:
                total[day] += q
                valid[day] += 1
    return (
        {d: round(total[d], 6) for d in sorted(valid) if d not in problem},
        count,
        len(problem),
    )


def summary(data):
    totals, counts, invalid = aggregate(data)
    rows = [r for rr in data.rows.values() for r in rr]
    positive = {
        r[-1] for r in rows if r[0] != data.truncated and r[1] is not None and r[1] > 0
    }
    water = data.water or {}
    paired = positive.intersection(water)
    dates = sorted(d for d in counts if d != data.truncated)
    end = dates[-1]
    last = max((d for d in totals if totals[d] > 0), default=end)
    n = 1
    while n < 7 and last - timedelta(days=n) in totals:
        n += 1
    return dict(
        file=data.file,
        sheet=data.sheet,
        digest=data.digest,
        count=len(rows),
        wells=len(data.rows),
        waterAvailable=data.water is not None,
        waterSamples=len(paired),
        waterMissing=len(positive) - len(paired) if data.water is not None else None,
        waterZero=sum(water[row] == 0 for row in paired),
        waterInvalid=len(data.waterInvalidRows),
        start=dates[0],
        end=end,
        tail=data.truncated,
        tailRows=counts.get(data.truncated, 0),
        missing=sum(q is None for d, q, *_ in rows),
        invalid=invalid,
        oddHours=sum(h is not None and not 0 <= h <= 24 for _, _, h, *_ in rows),
        noFlow=sorted(
            w
            for w, rr in data.rows.items()
            if not any(q and q > 0 and d != data.truncated for d, q, *_ in rr)
        ),
        last=last,
        rate=totals.get(last),
        next=end + timedelta(days=1),
        replay=last - timedelta(days=n - 1),
        days=n,
        daily=[[d, v] for d, v in totals.items()],
        hours=data.hours,
    )
