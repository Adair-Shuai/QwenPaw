# -*- coding: utf-8 -*-
"""Verify the actual stdio server with synthetic data, never claim a simulator
run.
"""

import argparse
import asyncio
import json
import sys
import uuid
from pathlib import Path

from expert import search
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


async def verify(workspace, index, deckcheck):
    root = Path(workspace).resolve()
    example = root / ("acceptance-" + uuid.uuid4().hex[:8])
    example.mkdir()
    observations = [
        {
            "entity": "P1",
            "time": "2020-01-01",
            "variable": "BHP",
            "unit": "bar",
            "value": 100,
            "sigma": 2,
        },
    ]
    data = {
        "observations.json": observations,
        "predictions.json": [{**observations[0], "value": 104}],
        "parameters.json": [
            {
                "name": "PERMX_multiplier",
                "lower": 0.5,
                "upper": 2,
                "unit": "1",
                "transform": "log",
            },
        ],
        "results.json": [
            {
                "candidate_id": "baseline",
                "status": "completed",
                "feasible": True,
                "objectives": {"cost": 10},
            },
            {
                "candidate_id": "candidate",
                "status": "completed",
                "feasible": True,
                "objectives": {"cost": 8},
            },
            {
                "candidate_id": "failed",
                "status": "failed",
                "feasible": True,
                "objectives": {"cost": 0},
            },
        ],
        "cashflows.json": [
            {"year": 0, "net_cashflow": -100},
            {"year": 1, "net_cashflow": 110},
        ],
    }
    for name, value in data.items():
        (example / name).write_text(json.dumps(value), encoding="utf-8")
    (example / "case.DATA").write_text("RUNSPEC\nOIL\n", encoding="utf-8")

    def relative(name):
        return str((example / name).relative_to(root))

    parameters = StdioServerParameters(
        command=sys.executable,
        args=[
            str(Path(__file__).with_name("server.py")),
            "--workspace",
            str(root),
            "--index",
            str(index),
            "--deckcheck",
            str(deckcheck),
        ],
    )
    results = {}
    async with (
        stdio_client(parameters) as (read, write),
        ClientSession(read, write) as session,
    ):
        await session.initialize()

        async def call(name, arguments):
            response = await session.call_tool(name, arguments)
            assert not response.isError, response
            results[name] = response.model_dump(mode="json")
            return response

        await call("reservoir_tool_schemas", {})
        await call("reservoir_knowledge_search", {"query": "EQUIL"})
        await call(
            "reservoir_knowledge_read",
            {"path": search(index, "EQUIL", limit=1)[0]["path"]},
        )
        await call(
            "reservoir_history_score",
            {
                "observations": relative("observations.json"),
                "predictions": relative("predictions.json"),
                "output": relative("score.json"),
            },
        )
        assert (
            json.loads((example / "score.json").read_text())[
                "train_chi_square"
            ]
            == 4
        )
        await call(
            "reservoir_experiment_design",
            {
                "parameters": relative("parameters.json"),
                "output": relative("plan.json"),
                "count": 8,
                "seed": 42,
            },
        )
        assert (
            len(json.loads((example / "plan.json").read_text())["candidates"])
            == 8
        )
        await call(
            "reservoir_rank_candidates",
            {
                "results": relative("results.json"),
                "objectives": {"cost": "min"},
            },
        )
        await call(
            "reservoir_economic_npv",
            {
                "cashflows": relative("cashflows.json"),
                "annual_rate": 0.1,
                "currency": "CNY",
            },
        )
        response = await call(
            "reservoir_io_call",
            {
                "tool": "reservoir_check_deck",
                "arguments": {
                    "path": relative("case.DATA"),
                    "format": "eclipse-deck",
                },
            },
        )
        assert json.loads(response.content[0].text)["ok"]
    report = {
        "fixture": "synthetic; no reservoir simulation performed",
        "tools": results,
    }
    (example / "acceptance.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(
        json.dumps(
            {
                "verified_tools": len(results),
                "report": str(example / "acceptance.json"),
            },
        ),
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workspace", required=True)
    parser.add_argument("--index", required=True)
    parser.add_argument("--deckcheck", required=True)
    args = parser.parse_args()
    asyncio.run(verify(args.workspace, args.index, args.deckcheck))
