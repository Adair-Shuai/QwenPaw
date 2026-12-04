# -*- coding: utf-8 -*-
"""Reservoir expert's deterministic tools and local, provenance-aware knowledge
index.
"""

from __future__ import annotations

import hashlib
import json
import math
import random
import re
import sqlite3
from contextlib import closing
from html.parser import HTMLParser
from pathlib import Path


class TextExtractor(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self.hidden = 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.hidden += 1

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.hidden = max(0, self.hidden - 1)
        if tag in ("p", "div", "tr", "h1", "h2", "li"):
            self.parts.append("\n")

    def handle_data(self, data):
        if not self.hidden:
            self.parts.append(data)


def fingerprint(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def build_index(database, manual_root, case_root, version):
    (
        "Rebuild transactionally. Store local text, source hashes and version "
        "labels."
    )
    database = Path(database)
    database.parent.mkdir(parents=True, exist_ok=True)
    count = 0
    with closing(sqlite3.connect(database)) as db:
        with db:
            db.execute(
                (
                    "CREATE VIRTUAL TABLE IF NOT EXISTS knowledge USING"
                    " fts5(title, text, path UNINDEXED, sha256 UNINDEXED,"
                    " version UNINDEXED, kind UNINDEXED)"
                ),
            )
            db.execute("DELETE FROM knowledge")
            for root, pattern, kind, label in (
                (Path(manual_root), "*.html", "manual", version),
                (
                    Path(case_root),
                    "*.DATA",
                    "case",
                    "local-example; simulator/version must be verified",
                ),
            ):
                if not root.is_dir():
                    raise ValueError(f"Missing source directory: {root}")
                for path in sorted(root.rglob(pattern)):
                    raw = path.read_bytes()
                    text = raw.decode("utf-8-sig", errors="strict")
                    if kind == "manual":
                        parser = TextExtractor()
                        parser.feed(text)
                        text = " ".join(parser.parts)
                    text = re.sub(r"[ \t]+", " ", text)
                    db.execute(
                        "INSERT INTO knowledge VALUES (?,?,?,?,?,?)",
                        (
                            path.stem,
                            text,
                            str(path.resolve()),
                            hashlib.sha256(raw).hexdigest(),
                            label,
                            kind,
                        ),
                    )
                    count += 1
    return {"documents": count, "database": str(database.resolve())}


def search(database, query, kind="manual", limit=5):
    (
        "Use literal tokens, not caller-supplied FTS expressions; return "
        "bounded citations."
    )
    if kind not in ("manual", "case") or not 1 <= limit <= 20:
        raise ValueError("Invalid kind or limit")
    words = re.findall(r"[\w]+", query, re.UNICODE)
    if not words or len(words) > 20:
        raise ValueError("Use 1–20 search words or exact ECL keywords")
    expression = " AND ".join(
        '"' + word.replace('"', '""') + '"' for word in words
    )
    with closing(
        sqlite3.connect(
            Path(database).resolve().as_uri() + "?mode=ro",
            uri=True,
        ),
    ) as db:
        rows = db.execute(
            (
                "SELECT"
                " title,path,sha256,version,kind,snippet(knowledge,1,'[',']','"
                " … ',48) FROM knowledge WHERE knowledge MATCH ? AND kind=?"
                " ORDER BY bm25(knowledge) LIMIT ?"
            ),
            (expression, kind, limit),
        ).fetchall()
    columns = ("title", "path", "sha256", "version", "kind", "excerpt")
    return [dict(zip(columns, row)) for row in rows]


def finite(value):
    if (
        isinstance(value, bool)
        or not isinstance(value, (float, int))
        or not math.isfinite(value)
    ):
        raise ValueError("Expected a finite number")
    return float(value)


def read_evidence(database, path, offset=0, length=12000):
    (
        "Read only an indexed source, checking its current revision before "
        "quoting."
    )
    if offset < 0 or not 1 <= length <= 24000:
        raise ValueError("Invalid evidence range")
    with closing(
        sqlite3.connect(
            Path(database).resolve().as_uri() + "?mode=ro",
            uri=True,
        ),
    ) as db:
        row = db.execute(
            "SELECT text,sha256,version,kind FROM knowledge WHERE path=?",
            (str(Path(path).resolve()),),
        ).fetchone()
    if row is None:
        raise ValueError(
            "Source is not in the host-configured knowledge index",
        )
    text, digest, version, kind = row
    if fingerprint(path) != digest:
        raise ValueError(
            "Source changed; rebuild the index before using this evidence",
        )
    return {
        "path": path,
        "sha256": digest,
        "version": version,
        "kind": kind,
        "offset": offset,
        "text": text[offset : offset + length],
        "next_offset": (
            offset + length if offset + length < len(text) else None
        ),
    }


def history_score(observations, predictions):
    (
        "Exact time/entity/variable matching. Independent errors; no implicit "
        "interpolation."
    )

    def keyed(rows):
        result = {}
        for row in rows:
            key = tuple(row[field] for field in ("entity", "time", "variable"))
            if key in result:
                raise ValueError(
                    f"Duplicate observation/prediction key: {key}",
                )
            result[key] = row
        return result

    obs, pred = keyed(observations), keyed(predictions)
    residuals, excluded = [], []
    groups = {}
    for key, row in obs.items():
        if (
            row.get("controlled", False)
            or row.get("quality", "accepted") != "accepted"
        ):
            excluded.append(list(key))
            continue
        if key not in pred:
            raise ValueError(f"Missing prediction: {key}")
        unit = row.get("unit")
        if not unit or unit != pred[key].get("unit"):
            raise ValueError(f"Unit mismatch/unknown: {key}")
        sigma = finite(row["sigma"])
        if sigma <= 0:
            raise ValueError("Observation sigma must be positive")
        split = row.get("split", "train")
        if split not in ("train", "validation"):
            raise ValueError("Unknown data split")
        error = finite(pred[key]["value"]) - finite(row["value"])
        squared = (error / sigma) ** 2
        finite(squared)
        residuals.append(
            {
                "entity": key[0],
                "time": key[1],
                "variable": key[2],
                "unit": unit,
                "residual": error,
                "standardized_residual": error / sigma,
                "split": split,
            },
        )
        group = groups.setdefault(
            split + ":" + str(key[2]),
            {"count": 0, "chi_square": 0.0},
        )
        group["count"] += 1
        group["chi_square"] += squared
    if not residuals:
        raise ValueError("No independent accepted observations")
    return {
        "assumption": (
            "independent observation errors; exact timestamps and matching"
            " units"
        ),
        "groups": groups,
        "residuals": residuals,
        "excluded": excluded,
        "train_chi_square": sum(
            v["chi_square"]
            for k, v in groups.items()
            if k.startswith("train:")
        ),
        "validation_chi_square": sum(
            v["chi_square"]
            for k, v in groups.items()
            if k.startswith("validation:")
        ),
    }


def design(parameters, count, seed):
    (
        "Seeded Latin hypercube for bounded continuous parameters, not an "
        "optimizer."
    )
    if not isinstance(count, int) or not 1 <= count <= 1000 or not parameters:
        raise ValueError("Require parameters and 1–1000 candidates")
    rng = random.Random(seed)
    rows = [
        {"candidate_id": f"candidate-{i:04d}", "parameters": {}}
        for i in range(count)
    ]
    names = set()
    for parameter in parameters:
        name = parameter["name"]
        if name in names or not parameter.get("unit"):
            raise ValueError(
                (
                    "Require unique names and explicit units (1 for"
                    " dimensionless)"
                ),
            )
        names.add(name)
        low, high = finite(parameter["lower"]), finite(parameter["upper"])
        transform = parameter.get("transform", "linear")
        if (
            low >= high
            or transform not in ("linear", "log")
            or (transform == "log" and low <= 0)
        ):
            raise ValueError("Invalid bounds or transform")
        if transform == "log":
            low, high = math.log(low), math.log(high)
        values = [(i + rng.random()) / count for i in range(count)]
        rng.shuffle(values)
        for row, fraction in zip(rows, values):
            value = low + fraction * (high - low)
            row["parameters"][name] = (
                math.exp(value) if transform == "log" else value
            )
    return {
        "seed": seed,
        "method": "latin_hypercube",
        "parameter_definitions": parameters,
        "candidates": rows,
        "simulations_executed": 0,
    }


def pareto(candidates, objectives):
    (
        "Rank only completed, explicitly feasible candidates; all objectives "
        "minimized after sign."
    )
    if not objectives or any(
        v not in ("min", "max") for v in objectives.values()
    ):
        raise ValueError("Define objective directions as min/max")
    valid, rejected, seen = [], [], set()
    for row in candidates:
        name = row["candidate_id"]
        if name in seen:
            raise ValueError("Duplicate candidate id")
        seen.add(name)
        if row.get("status") != "completed" or row.get("feasible") is not True:
            rejected.append(name)
            continue
        values = [
            finite(row["objectives"][key]) * (1 if direction == "min" else -1)
            for key, direction in objectives.items()
        ]
        valid.append((name, values))
    front = [
        name
        for name, values in valid
        if not any(
            all(a <= b for a, b in zip(other, values))
            and any(a < b for a, b in zip(other, values))
            for _, other in valid
        )
    ]
    return {
        "pareto_front": front,
        "excluded": rejected,
        "evaluated": len(valid),
        "scope": (
            "provided candidate outcomes only; not proof of global optimum"
        ),
    }


def npv(cashflows, annual_rate):
    rate = finite(annual_rate)
    if rate <= -1:
        raise ValueError("Annual rate must exceed -1")
    total = 0.0
    for row in cashflows:
        year, amount = finite(row["year"]), finite(row["net_cashflow"])
        if year < 0:
            raise ValueError(
                "Years must be relative to the valuation date and nonnegative",
            )
        total += amount / (1 + rate) ** year
    return finite(total)


class Workspace:
    def __init__(self, root):
        self.root = Path(root).resolve(strict=True)

    def path(self, name):
        path = (self.root / name).resolve()
        if not path.is_relative_to(self.root):
            raise ValueError("Path escapes workspace")
        return path

    def read(self, name):
        path = self.path(name)
        if path.stat().st_size > 8 * 1024 * 1024:
            raise ValueError("JSON input exceeds 8 MiB; preselect data first")
        return json.loads(path.read_text(encoding="utf-8-sig"))

    def record(self, name, payload):
        path = self.path(name)
        serialized = json.dumps(
            payload,
            ensure_ascii=False,
            allow_nan=False,
            indent=2,
        )
        # Exclusive creation prevents overwriting experiments or inputs.
        with path.open("x", encoding="utf-8") as stream:
            stream.write(serialized)
        return {"path": str(path), "sha256": fingerprint(path)}
