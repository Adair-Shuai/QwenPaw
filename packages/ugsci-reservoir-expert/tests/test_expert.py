# -*- coding: utf-8 -*-
"""Numerical invariants, retrieval provenance and real MCP transport
regression.
"""

import asyncio
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
# pylint: disable-next=wrong-import-position
from expert import (  # noqa: E402  # The standalone expert uses its own path.
    Workspace,
    build_index,
    design,
    history_score,
    npv,
    pareto,
    read_evidence,
    search,
)


class ExpertTests(unittest.TestCase):
    def test_evidence_rejects_unindexed_and_changed_sources(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "EQUIL.html"
            source.write_text("<p>EQUIL reference</p>", encoding="utf-8")
            database = root / "knowledge.sqlite"
            build_index(database, root, root, "test")
            self.assertIn("EQUIL", read_evidence(database, source)["text"])
            with self.assertRaises(ValueError):
                read_evidence(database, root / "unknown.html")
            source.write_text("changed", encoding="utf-8")
            with self.assertRaises(ValueError):
                read_evidence(database, source)

    def test_history_units_duplicates_and_holdout(self):
        row = {
            "entity": "P1",
            "time": "2020-01-01",
            "variable": "BHP",
            "unit": "bar",
            "value": 100,
            "sigma": 2,
        }
        predicted = {**row, "value": 104}
        self.assertEqual(
            history_score([row], [predicted])["train_chi_square"],
            4,
        )
        self.assertEqual(
            history_score([{**row, "split": "validation"}], [predicted])[
                "train_chi_square"
            ],
            0,
        )
        for obs, pred in (
            ([row, row], [predicted]),
            ([row], []),
            ([row], [{**predicted, "unit": "MPa"}]),
            ([{**row, "sigma": 0}], [predicted]),
        ):
            with self.assertRaises(ValueError):
                history_score(obs, pred)

    def test_controlled_data_not_claimed_as_match(self):
        row = {
            "entity": "P1",
            "time": "2020",
            "variable": "WOPR",
            "unit": "m3/day",
            "value": 100,
            "sigma": 2,
            "controlled": True,
        }
        with self.assertRaises(ValueError):
            history_score([row], [row])

    def test_latin_hypercube_reproducibility_and_strata(self):
        parameters = [
            {"name": "permeability", "lower": 1, "upper": 101, "unit": "mD"},
        ]
        result = design(parameters, 10, 42)
        self.assertEqual(result, design(parameters, 10, 42))
        values = [
            r["parameters"]["permeability"] for r in result["candidates"]
        ]
        self.assertEqual(
            sorted(int((v - 1) / 10) for v in values),
            list(range(10)),
        )
        self.assertEqual(result["simulations_executed"], 0)

    def test_failed_candidate_cannot_win(self):
        rows = [
            {
                "candidate_id": "a",
                "status": "completed",
                "feasible": True,
                "objectives": {"profit": 10, "water": 2},
            },
            {
                "candidate_id": "b",
                "status": "completed",
                "feasible": True,
                "objectives": {"profit": 8, "water": 3},
            },
            {
                "candidate_id": "failed",
                "status": "failed",
                "feasible": True,
                "objectives": {"profit": 999, "water": 0},
            },
        ]
        result = pareto(rows, {"profit": "max", "water": "min"})
        self.assertEqual(result["pareto_front"], ["a"])
        self.assertEqual(result["excluded"], ["failed"])

    def test_discount_basis(self):
        self.assertAlmostEqual(
            npv(
                [
                    {"year": 0, "net_cashflow": -100},
                    {"year": 1, "net_cashflow": 110},
                ],
                0.1,
            ),
            0,
        )
        with self.assertRaises(ValueError):
            npv([], -1)

    def test_workspace_preserves_original_and_bounds(self):
        with tempfile.TemporaryDirectory() as directory:
            workspace = Workspace(directory)
            workspace.record("result.json", {"x": 1})
            with self.assertRaises(FileExistsError):
                workspace.record("result.json", {"x": 2})
            with self.assertRaises(ValueError):
                workspace.path("../outside")
            self.assertEqual(workspace.read("result.json"), {"x": 1})

    def test_real_index_and_mcp_transport(self):
        from mcp import ClientSession, StdioServerParameters
        from mcp.client.stdio import stdio_client

        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "EQUIL.html").write_text(
                "<html><h1>EQUIL</h1><p>Equilibrium initialization</p></html>",
                encoding="utf-8",
            )
            (root / "case.DATA").write_text("RUNSPEC\nOIL\n", encoding="utf-8")
            index = root / "index.sqlite"
            self.assertEqual(
                build_index(index, root, root, "test-version")["documents"],
                2,
            )
            self.assertEqual(
                search(index, "EQUIL")[0]["version"],
                "test-version",
            )

            async def run():
                parameters = StdioServerParameters(
                    command=sys.executable,
                    args=[
                        str(Path(__file__).resolve().parents[1] / "server.py"),
                        "--workspace",
                        str(root),
                        "--index",
                        str(index),
                    ],
                )
                async with (
                    stdio_client(parameters) as (read, write),
                    ClientSession(read, write) as session,
                ):
                    await session.initialize()
                    tools = await session.list_tools()
                    self.assertEqual(len(tools.tools), 8)
                    response = await session.call_tool(
                        "reservoir_knowledge_search",
                        {"query": "EQUIL"},
                    )
                    self.assertFalse(response.isError)
                    result = await session.call_tool(
                        "reservoir_io_call",
                        {
                            "tool": "reservoir_inspect",
                            "arguments": {"path": "case.DATA"},
                        },
                    )
                    self.assertFalse(result.isError)
                    self.assertIn("sha256", result.content[0].text)

            asyncio.run(run())


if __name__ == "__main__":
    unittest.main()
