"""Local UGSci sample. stdout belongs to MCP, so log only to stderr."""

import math
import sys
from pathlib import Path

from mcp.server.fastmcp import FastMCP

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "plugins" / "bundle"))
from ugsci.domain.common.errors import DomainError
from ugsci.domain.deterministic.units import convert

server = FastMCP("ugsci")


@server.tool()
def convert_units(value: float, from_unit: str, to_unit: str) -> dict[str, object]:
    """Use the UGSci engine to convert a number between compatible units."""
    try:
        result = convert(value, from_unit, to_unit)
    except DomainError as exc:
        raise ValueError(f"{exc.code.value}: {exc.message}") from None
    if not math.isfinite(result):
        raise ValueError("invalid_result: non-finite conversion")
    return {"value": result, "unit": to_unit, "source": "UGSci"}


if __name__ == "__main__":
    server.run(transport="stdio")
