"""Volumes in 10^4 standard m³, absolute pressure in MPa, one day per step."""

from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

Quantity = Annotated[float, Field(ge=0, le=1e9)]
Name = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)
]


class Input(BaseModel):
    model_config = ConfigDict(
        extra="forbid", allow_inf_nan=False, coerce_numbers_to_str=False
    )


class Rates(Input):
    out: Quantity | None = None
    inj: Quantity | None = None


class Well(Rates):
    name: Name
    enabled: bool = True
    extraOut: Quantity = 0
    extraIn: Quantity = 0
    # Equivalent coefficients on the reservoir and tubing sides of the node.
    reservoirR: Quantity | None = None
    tubingR: Quantity | None = None
    outlet: Quantity | None = None
    inlet: Quantity | None = None


class FieldLink(Input):
    project: str = Field(pattern="^[a-f0-9]{32}$")
    snapshot: str = Field(pattern="^[a-f0-9]{32}$")
    start: date
    mode: Literal["out", "inj"]


class Site(Rates):
    name: Name
    enabled: bool = True
    stock: Quantity | None = None
    floor: Quantity | None = None
    ceiling: Quantity | None = None
    pressure: Quantity | None = None
    pMin: Quantity | None = None
    pMax: Quantity | None = None
    slope: Annotated[float, Field(gt=0, le=100)] | None = None
    network: Quantity | None = None
    costOut: Quantity | None = None
    costIn: Quantity | None = None
    method: Literal["rated", "nodal", "simulation", "learning", "field"] = "rated"
    fieldLink: FieldLink | None = None
    series: list[Rates] = Field(default_factory=list, max_length=3660)
    source: str = Field(default="", max_length=240)
    wells: list[Well] = Field(default_factory=list, max_length=300)
    availability: list[Annotated[float, Field(ge=0, le=100)]] = Field(
        default_factory=list, max_length=366
    )

    @model_validator(mode="after")
    def check_site(self):
        if self.method == "field":
            if self.fieldLink is None or not self.series:
                raise ValueError("缺少单库来源或日计划，请从单库优化重新加入")
            reverse = "out" if self.fieldLink.mode == "inj" else "inj"
            if any(
                getattr(row, self.fieldLink.mode) is None or getattr(row, reverse) != 0
                for row in self.series
            ):
                raise ValueError("单库计划每天必须提供同向可用量，反向为零")
        elif self.fieldLink:
            raise ValueError("请先解除单库方案关联再修改预测方法")
        if len({well.name for well in self.wells}) != len(self.wells):
            raise ValueError(f"{self.name} 的井名重复")
        for low, value, high, label in [
            (self.floor, self.stock, self.ceiling, "库存"),
            (self.pMin, self.pressure, self.pMax, "压力"),
        ]:
            values = [v for v in (low, value, high) if v is not None]
            if sorted(values) != values:
                raise ValueError(f"{self.name} 的{label}上下限或初值冲突，请核对")
        return self


class Plan(Input):
    name: Name = "调峰方案"
    start: date
    standard: str = Field(default="", max_length=80)
    mode: Literal["target", "withdrawal", "injection"] = "target"
    horizon: int = Field(default=14, ge=1, le=366)
    demand: list[Annotated[float, Field(ge=-1e8, le=1e8)]] = Field(
        default_factory=list, max_length=366
    )
    sites: list[Site] = Field(min_length=1, max_length=40)
    trunk: Quantity | None = None
    margin: float = Field(default=0, ge=0, le=100)
    economy: float = Field(default=50, ge=0, le=100)
    peak: float = Field(default=0, ge=0, le=10)
    provisional: bool = False

    @model_validator(mode="after")
    def check_plan(self):
        if self.mode == "target" and not self.demand:
            raise ValueError("请填写每日需求，或选择采气或注气能力测试")
        days = len(self.demand) if self.mode == "target" else self.horizon
        for site in self.sites:
            link = site.fieldLink
            if (
                site.enabled
                and link
                and (link.start != self.start or len(site.series) != days)
            ):
                raise ValueError(
                    f"{site.name} 单库计划从 {link.start} 开始，共 {len(site.series)} 天，请对齐日期与天数或重新关联"
                )
        if len({s.name for s in self.sites}) != len(self.sites):
            raise ValueError("库名重复，请为每座储气库设置不同名称")
        if not any(s.enabled for s in self.sites):
            raise ValueError("至少启用一座储气库")
        if self.start.toordinal() + days - 1 > date.max.toordinal():
            raise ValueError("方案日期超出范围")
        if sum(max(1, len(s.wells)) for s in self.sites) * days > 60000:
            raise ValueError("井日数量超过 60000，请缩短周期或改用库级能力")
        return self
