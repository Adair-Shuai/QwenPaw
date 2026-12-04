# -*- coding: utf-8 -*-
"""Host-configured MCP server exposing actual library and expert analysis
tools.
"""

import argparse

from expert import (
    Workspace,
    design,
    fingerprint,
    history_score,
    npv,
    pareto,
    read_evidence,
    search,
)
from mcp.server.fastmcp import FastMCP
from ugsci_reservoir_io import DeckCheckBackend, ReservoirIO
from ugsci_reservoir_io.agent import AgentTools


def create_server(workspace, index, deckcheck=None):
    server = FastMCP("UGSci Reservoir Expert")
    files = Workspace(workspace)
    io = ReservoirIO(
        checker=DeckCheckBackend(deckcheck) if deckcheck else None,
    )
    tools = AgentTools(workspace, io)

    @server.tool()
    def reservoir_tool_schemas() -> list[dict]:
        (
            "Discover the eight real I/O/checker tools and their exact input "
            "schemas."
        )
        return tools.schemas()

    @server.tool()
    def reservoir_io_call(tool: str, arguments: dict) -> dict:
        (
            "Execute a discovered reservoir tool; check its ok flag and "
            "validation scope."
        )
        return tools.call(tool, arguments)

    @server.tool()
    def reservoir_knowledge_search(
        query: str,
        kind: str = "manual",
        limit: int = 5,
    ) -> list[dict]:
        (
            "Search locally indexed versioned manuals/cases; use exact "
            "English keywords."
        )
        return search(index, query, kind, limit)

    @server.tool()
    def reservoir_knowledge_read(
        path: str,
        offset: int = 0,
        length: int = 12000,
    ) -> dict:
        (
            "Read a bounded section from an indexed source and reject stale "
            "source hashes."
        )
        return read_evidence(index, path, offset, length)

    @server.tool()
    def reservoir_history_score(
        observations: str,
        predictions: str,
        output: str,
    ) -> dict:
        (
            "Score independent data with supplied sigma; persist full "
            "residuals, split train/validation."
        )
        result = history_score(
            files.read(observations),
            files.read(predictions),
        )
        result["sources"] = {
            p: fingerprint(files.path(p)) for p in (observations, predictions)
        }
        receipt = files.record(output, result)
        return {
            **receipt,
            "groups": result["groups"],
            "excluded_count": len(result["excluded"]),
        }

    @server.tool()
    def reservoir_experiment_design(
        parameters: str,
        output: str,
        count: int = 20,
        seed: int = 42,
    ) -> dict:
        (
            "Create a reproducible bounded Latin hypercube plan, without "
            "launching simulations."
        )
        result = design(files.read(parameters), count, seed)
        result["source_sha256"] = fingerprint(files.path(parameters))
        return files.record(output, result)

    @server.tool()
    def reservoir_rank_candidates(
        results: str,
        objectives: dict[str, str],
    ) -> dict:
        (
            "Return feasible completed Pareto candidates; exclude failed or "
            "unevaluated cases."
        )
        return pareto(files.read(results), objectives)

    @server.tool()
    def reservoir_economic_npv(
        cashflows: str,
        annual_rate: float,
        currency: str,
    ) -> dict:
        (
            "Discount explicitly supplied net cashflows; currency "
            "conversion/taxes are not inferred."
        )
        if not currency.strip():
            raise ValueError("Explicit currency is required")
        return {
            "npv": npv(files.read(cashflows), annual_rate),
            "currency": currency,
            "source_sha256": fingerprint(files.path(cashflows)),
            "annual_rate": annual_rate,
        }

    return server


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workspace", required=True)
    parser.add_argument("--index", required=True)
    parser.add_argument("--deckcheck")
    args = parser.parse_args()
    create_server(args.workspace, args.index, args.deckcheck).run(
        transport="stdio",
    )
