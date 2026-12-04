# -*- coding: utf-8 -*-
"""Portable base edition: optional private knowledge is not advertised."""

import argparse
from pathlib import Path
import tempfile

import pandas as pd
from ugsci_reservoir_io import DataMetadata, ReservoirIO, TableData

from expert import npv
from server import create_server


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--workspace", required=True)
    args = parser.parse_args()
    workspace = Path(args.workspace)
    server = create_server(workspace, workspace / "knowledge.sqlite")
    server.remove_tool("reservoir_knowledge_search")
    server.remove_tool("reservoir_knowledge_read")

    @server.tool()
    def reservoir_package_selftest() -> dict:
        (
            "Verify known-answer NPV and a real typed table write/read "
            "roundtrip."
        )
        value = npv(
            [
                {"year": 0, "net_cashflow": -100},
                {"year": 1, "net_cashflow": 110},
            ],
            0.1,
        )
        with tempfile.TemporaryDirectory(
            prefix="selftest-",
            dir=workspace,
        ) as directory:
            path = Path(directory) / "pressure.json"
            data = TableData(
                pd.DataFrame({"PRESSURE": [12.5, 16.75]}),
                DataMetadata(units={"PRESSURE": "MPa"}),
            )
            io = ReservoirIO()
            receipt = io.write(data, path, format="table-json")
            restored = io.read(path, format="table-json", kind="table")
            return {
                "npv": value,
                "verified": receipt.verified,
                "pressure": restored.frame["PRESSURE"].tolist(),
                "unit": restored.metadata.units["PRESSURE"],
            }

    server.run(transport="stdio")


if __name__ == "__main__":
    main()
