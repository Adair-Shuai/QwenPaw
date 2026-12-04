# -*- coding: utf-8 -*-
"""Run a small real conversion and guarded edit in a new output directory.

Requires the grid and cmg extras. Run with:
    python examples/workflow.py /path/to/new/output
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np

from ugsci_reservoir_io import (
    DataMetadata,
    PropertyData,
    ReadOptions,
    ReservoirIO,
    ScaleProperty,
    WriteOptions,
)
from ugsci_reservoir_io.agent import AgentTools


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=False)
    io = ReservoirIO()
    values = np.ma.array(np.arange(1.0, 13.0).reshape((2, 3, 2), order="F"))
    io.write(
        PropertyData(
            values,
            DataMetadata(keyword="PERMI", units={"PERMI": "mD"}),
        ),
        output / "PERMI.inc",
        format="cmg-all",
    )
    receipt = io.convert(
        output / "PERMI.inc",
        output / "PERMX.grdecl",
        source_format="cmg-all",
        target_format="grdecl",
        kind="property",
        read_options=ReadOptions(shape=(2, 3, 2)),
        write_options=WriteOptions(keyword="PERMX"),
        scale=ScaleProperty(factor=1.2, bounds=((0, 2), (0, 3), (1, 2))),
    )
    (output / "conversion_receipt.json").write_text(
        receipt.model_dump_json(indent=2),
        encoding="utf-8",
    )
    model = output / "MODEL.DATA"
    model.write_bytes(
        b"-- Synthetic text example, not a complete case\r\n"
        b"PERMX\r\n100 /\r\n",
    )
    tools = AgentTools(output)
    inspection = tools.call("reservoir_inspect", {"path": "MODEL.DATA"})
    request = {
        "source": "MODEL.DATA",
        "destination": "MODEL_modified.DATA",
        "format": "eclipse-deck",
        "expected_sha256": inspection["result"]["sha256"],
        "edits": [{"old_text": "100 /", "new_text": "120 /"}],
        "allowed_lines": [{"start": 3, "end": 3}],
        "dry_run": True,
    }
    preview = tools.call("reservoir_patch", request)
    if not preview["ok"] or not preview["result"]["validation"]["valid"]:
        raise RuntimeError(preview)
    request["dry_run"] = False
    result = tools.call("reservoir_patch", request)
    if not result["ok"]:
        raise RuntimeError(result)
    (output / "patch_receipt.json").write_text(
        json.dumps(result, indent=2),
        encoding="utf-8",
    )
    print(f"Verified conversion and text edit: {output}")


if __name__ == "__main__":
    main()
