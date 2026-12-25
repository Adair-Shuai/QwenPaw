"""Evidence for production water and injection energy in a single-store study."""

from datetime import date
import json
import math
import re
from typing import TYPE_CHECKING

from pydantic import Field, model_validator

from .models import Input

if TYPE_CHECKING:
    from .field_data import Daily


def water_stats(source: "Daily", well: str, lower: date, cut: date) -> dict:
    """Gas-weighted t/10⁴ m³ from paired positive-volume days, inclusive of cut.

    A partial operating day can contribute a valid volume pair. Unlike a rate
    estimate, the water/gas ratio needs no extrapolation to 24 hours.
    """
    water = source.water or {}
    samples = missing = 0
    gas = tonnes = 0.0
    for day, volume, _, _, _, row in source.rows.get(well, ()):
        if (
            not lower <= day <= cut
            or day == source.truncated
            or volume is None
            or volume <= 0
        ):
            continue
        produced = water.get(row)
        if produced is None:
            missing += 1
            continue
        gas += volume
        tonnes += produced
        samples += 1
    ratio = tonnes / gas if samples else None
    if ratio is not None and not math.isfinite(ratio):
        raise ValueError(f"{well} 水气比超出数值范围，请核对井日单位和气量")
    return dict(
        waterRate=ratio,
        waterSamples=samples,
        waterMissing=missing,
        waterGas=gas,
        waterTonnes=tonnes if samples else None,
    )


def _nameplate_energy(power: str, flow: str) -> float | None:
    """Rated kW ÷ rated hourly throughput, for operator review only."""
    watts = re.fullmatch(r"(\d+(?:\.\d+)?)\s*kW", power, flags=re.I)
    rate = re.fullmatch(
        r"(\d+(?:\.\d+)?)(万|[×*x]10\^4)?N?m[³3]/([dh])",
        re.sub(r"\s+", "", flow),
        flags=re.I,
    )
    if not watts or not rate:
        return None
    kw, throughput = float(watts[1]), float(rate[1])
    if not (0 < kw < math.inf and 0 < throughput < math.inf):
        return None
    hours = 24 if rate[3].lower() == "d" else 1
    scale = 1 if rate[2] else 10000
    value = kw * hours * scale / throughput
    return value if math.isfinite(value) else None


class Compressor(Input):
    """Raw design-point strings retained to audit the interpretation of units."""

    tag: str
    site: str
    station: str
    model: str
    power: str = Field(max_length=128)
    flow: str = Field(max_length=128)
    started: str
    nominalEnergy: float | None = None

    @model_validator(mode="after")
    def check(self):
        self.nominalEnergy = _nameplate_energy(self.power, self.flow)
        return self


def injection_compressors(db) -> list[Compressor]:
    """Keep only explicit injection service, never default all wells to rated power."""
    columns = {col[1] for col in db.execute("pragma table_info(asset)")}
    if "props" not in columns:
        return []
    result = []
    for tag, site, raw in db.execute("""select tag,site,props from asset
           where kind like '%压缩机%' and trim(name) = '注气压缩机'
           order by site, tag limit 500"""):
        try:
            attrs = dict(json.loads(raw))
        except (ValueError, TypeError):
            continue

        def label(*keys):
            for k in keys:
                value = str(attrs.get(k) or "").strip()
                if value and value != "/":
                    return value
            return ""

        result.append(
            Compressor(
                tag=tag or "",
                site=site or "",
                station=label("区域名称"),
                model=label("型号规格"),
                power=label("功率", "额定功率"),
                flow=label("排气量", "流量"),
                started=label("投产日期"),
            )
        )
    return result
