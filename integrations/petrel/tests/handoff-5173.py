"""Check the chosen, separate, unnamed Petrel session and local model.

This CLI never requests a write. Supply --completed 0 before any import, 1
after Map, 2 after Wells, 3 after Grid. Add --tops to check the optional
fourth stage (4 after import). The workbench is responsible for the
actual imports, including explicit confirmation in Petrel. Receipts below
exclude session tokens, object identifiers, source paths and well names.
"""

import hashlib
import json
import re
import sys
from argparse import ArgumentParser
from collections import Counter
from pathlib import Path
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

GROUPS = (
    ("surfaces", "ocean.tsv", "Map"),
    ("wells", "ocean_wells.tsv", "Wells"),
    ("grid", "ocean_grid.tsv", "Grid"),
)
KINDS = ("SURFACE", "LINE", "POINTS", "WELL", "GRID")


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise ValueError("The local Petrel endpoint must not redirect")


def reference_snapshot(row, dirty):
    """Require independent inventories and distinguish an unset CRS from a failed read."""
    require(
        row.get("resampled") is True
        and isinstance(row.get("before"), dict)
        and row["before"] == row.get("after")
        and isinstance(dirty, bool)
        and row.get("dirty") is dirty,
        "Missing independent inventory or project changed during readback",
    )
    status = row.get("crs_status")
    xy, z = row.get("native_xy_unit"), row.get("native_z_unit")
    require(
        row.get("crs_issue") == ""
        and (
            (status == "unset" and not str(row.get("crs")).strip() and xy == z == "")
            or (status == "assigned" and xy == "m" and z in ("", "m"))
        ),
        f"Unverified CRS or native units ({row.get('crs_issue') or status})",
    )
    signature = row.get("reference_sha256")
    require(
        isinstance(signature, str) and re.fullmatch("[0-9a-fA-F]{64}", signature),
        "Missing reference snapshot",
    )
    return signature


def verify_working_wells(objects, station_counts):
    for obj in objects:
        count = station_counts.get(obj["name"])
        samples = obj.get("md_samples")
        require(
            count is not None
            and obj.get("samples") == count
            and obj.get("working_verified") is True
            and isinstance(samples, int)
            and not isinstance(samples, bool)
            and 2 <= samples <= min(count, 8),
            "Missing working trajectory or sampled MD-to-XYZ readback",
        )


def read(folder, pid, completed, with_tops=False):
    require(0 < pid <= 0xFFFFFFFF, "Specify a positive test PID")
    require(completed <= 3 or with_tops, "Stage 4 requires --tops")
    base = folder.resolve(strict=True)
    meta = json.loads((base / "run.json").read_bytes())
    require(
        meta["run_id"] == base.name
        and re.fullmatch("[0-9a-f]{16}", base.name)
        and re.fullmatch("geo-[0-9a-f]{16}", meta["dataset"])
        and meta["stage"] == "export",
        "Select the actual completed model directory",
    )
    for name in ("export.json", "qc.json", *(g[1] for g in GROUPS)):
        require(
            hashlib.sha256((base / name).read_bytes()).hexdigest()
            == meta["hashes"][name],
            f"Stale or changed model file: {name}",
        )
    exported = json.loads((base / "export.json").read_bytes())
    qc = json.loads((base / "qc.json").read_bytes())
    require(qc["passed"] and not qc["inverted_cells"], "Review local QC first")
    client = build_opener(ProxyHandler({}), NoRedirect())

    def fetch(path, body=None):
        request = Request(
            "http://127.0.0.1:5173/api/petrel/" + path,
            headers={
                "X-Petrel-Studio": "1",
                "X-Petrel-Pid": str(pid),
                "X-Agent-Id": "default",
                "Content-Type": "application/json",
            },
            data=None if body is None else json.dumps(body).encode(),
        )
        with client.open(request, timeout=300) as response:
            value = json.load(response)
        if not value["ok"]:
            detail = value["error"]
            raise RuntimeError(f"{detail['code']} {detail['message'][:400]}")
        return value

    def session():
        res = fetch("connection")
        bridge = res["bridge"]
        state = res["result"]
        require(bridge["pid"] == pid, "Unexpected target PID")
        require(
            bridge.get("version") in ("1.2.0", "1.2.1", "1.3.0", "1.4.0"),
            "Expected a supported Bridge with well tops (1.2.0, 1.2.1, 1.3.0 or 1.4.0)",
        )
        require(
            all(
                state.get(k) is True
                for k in (
                    "open",
                    "unnamed",
                    "name_blank",
                    "writable",
                    "project_info_available",
                )
            )
            and state.get("project_file_present") is False
            and state.get("project_closed") is False
            and bool(res.get("project")),
            "Only an open, unnamed, unsaved test session may be checked",
        )
        if completed == 0:
            require(state.get("dirty") is False, "Initial project is not clean")
        return res

    start = session()
    result = {
        "bridge": start["bridge"],
        "run_id": meta["run_id"],
        "group_sha256": exported["batch_sha256"],
        "completed": completed,
        "stages": [],
    }
    expected = Counter()
    seen_ids = set()
    snapshots = []
    reference = None
    for i, (kind, name, title) in enumerate(GROUPS):
        with (base / name).open(encoding="utf8") as source:
            first = source.readline().rstrip("\r\n").split("\t")
            require(
                first
                == [
                    "UGSciPetrel",
                    "1",
                    exported["batch_names"][title],
                    exported["batch_sha256"],
                ],
                "Mixed exchange groups",
            )
        params = {
            "dataset": meta["dataset"],
            "checkpoint": meta["run_id"],
            "expect": "verified" if i < completed else "ready",
            "kind": kind,
        }
        reply = fetch(
            "execute",
            {
                "read_only": True,
                "steps": [{"op": "geology.check", "params": params}],
                "project": start["project"],
            },
        )
        require(
            not reply.get("requires_confirmation"),
            "Read unexpectedly changed permission",
        )
        row = reply["steps"][0]["result"]
        current = reference_snapshot(row, start["result"].get("dirty"))
        if reference is None:
            reference = current
        require(current == reference, "CRS or units changed between stage checks")
        require(
            row["sha256"].lower() == meta["hashes"][name]
            and row["batch"] == exported["batch_names"][title]
            and row["run_id"] == meta["run_id"]
            and row["units"] == "m/m/m/m"
            and all(
                row.get(key) is True
                for key in (
                    "same_group",
                    "same_reference",
                    "metric_confirmed",
                    "owned",
                    "unnamed",
                    "writable",
                    "name_blank",
                    "project_info_available",
                    params["expect"],
                )
            )
            and row["project_file_present"] is False
            and row["project_closed"] is False,
            f"Unverified project, units, file, or content in {title}",
        )
        snapshots.append(row["after"])
        objects = row["objects"]
        counts = Counter(obj["kind"] for obj in objects)
        if i < completed:
            require(
                row["already_imported"] and not row["ready"], "Missing replay guard"
            )
            require(
                all(
                    row.get(k) is True
                    for k in ("stage_owned", "same_digest", "content_matches")
                ),
                "Missing readback evidence",
            )
            with (base / name).open(encoding="utf8") as source:
                next(source)
                wanted = Counter()
                station_counts = {}
                for line in source:
                    fields = line.rstrip("\r\n").split("\t")
                    if fields[0] in KINDS:
                        wanted[fields[0], fields[1]] += 1
                    if fields[0] == "WELL":
                        station_counts[fields[1]] = int(fields[2])
            require(
                Counter((o["kind"], o["name"]) for o in objects) == wanted,
                f"{title}: object names or multiplicities differ",
            )
            for o in objects:
                require(o["id"] and o["id"] not in seen_ids, "Duplicate object ID")
                seen_ids.add(o["id"])
            if kind == "wells":
                verify_working_wells(objects, station_counts)
            if kind == "grid":
                grid = objects[0]
                require(
                    grid["cells"] == qc["total_cells"]
                    and grid["active_mask_cells"] == qc["active_cells"]
                    and grid.get("mask_is_property") is True
                    and len(grid["properties"]) == 3,
                    "Grid mask, property count or dimensions do not match",
                )
            expected.update(counts)
        else:
            require(
                not objects and not row["already_imported"],
                "Unexpected pre-existing objects",
            )
        result["stages"].append(
            {
                "kind": kind,
                "status": params["expect"],
                "object_counts": dict(counts),
                "sha256": row["sha256"],
                "units": row["units"],
                "display_units": row["display_units"],
                "native_xy_unit": row["native_xy_unit"],
                "native_z_unit": row["native_z_unit"],
                "crs_status": row["crs_status"],
                "resampled": row["resampled"],
                "md_samples": sum(o.get("md_samples", 0) for o in objects),
                "records": row["records"],
                "readback": row["verified"],
            }
        )
        print(title, params["expect"], dict(counts), row["units"], flush=True)
    if with_tops:
        sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
        from plugins.bundle.petrel.geomodel.marker_export import (
            build_markers,
            marker_summary,
        )

        payload = build_markers(base, meta)
        summary = marker_summary(payload)
        digest = hashlib.sha256(payload).hexdigest()
        kind = "tops"
        want = "status" if completed < 3 else "ready" if completed == 3 else "verified"
        args = {
            "dataset": meta["dataset"],
            "checkpoint": meta["run_id"],
            "kind": kind,
            "expect": want,
        }
        response = fetch(
            "execute",
            {
                "read_only": True,
                "steps": [{"op": "geology.check", "params": args}],
                "project": start["project"],
            },
        )
        require(not response.get("requires_confirmation"), "Read requested approval")
        row = response["steps"][0]["result"]
        require(
            reference_snapshot(row, start["result"].get("dirty")) == reference
            and row["group_sha256"] == exported["batch_sha256"]
            and row["run_id"] == meta["run_id"]
            and row["kind"] == kind
            and row["batch"] == payload.split(b"\t", 3)[2].decode("utf-8")
            and row["sha256"] == digest
            and row["wells_sha256"] == meta["hashes"]["ocean_wells.tsv"]
            and row["logs_sha256"] == meta["hashes"]["logs.npz"]
            and row["marker_summary"] == summary
            and row["records"] == summary["picks"]
            and row["inventory_only"] is False
            and row["owned"]
            and row["same_reference"]
            and row["same_group"]
            and row["metric_confirmed"]
            and row["unnamed"]
            and row["writable"]
            and row["ready"] == (completed == 3)
            and row["verified"] == (completed == 4)
            and row["already_imported"] == (completed == 4),
            "Top prerequisites, content hash or verification differs",
        )
        if completed < 3:
            require(
                row["blocked_code"] == "GEOLOGY_TOPS_PREREQUISITES",
                "Missing prerequisites did not block",
            )
        snapshots.append(row["after"])
        details = {}
        if completed == 4:
            require(
                len(row["objects"]) == 1
                and row["stage_owned"]
                and row["same_digest"]
                and row["content_matches"],
                "Missing ownership",
            )
            obj = row["objects"][0]
            require(
                obj["kind"] == "TOPS"
                and obj["name"] == row["batch"].rsplit("_", 1)[0]
                and obj["id"]
                and obj["id"] not in seen_ids
                and obj["samples"] == summary["picks"]
                and obj["wells"] == summary["wells"]
                and obj["missing_pairs"] == summary["missing_pairs"]
                and obj["missing_zones_excluded"] is True
                and obj["horizon_count"] == len(summary["horizons"])
                and obj["zone_count"] == len(summary["horizons"]) - 1
                and [(h["name"], h["samples"]) for h in obj["horizons"]]
                == list(summary["horizons"].items()),
                "Marker/well counts or horizon order differ",
            )
            for field in (
                "max_marker_error_m",
                "max_trajectory_error_m",
                "max_md_error_m",
            ):
                require(0 <= obj[field] <= 0.001, "Excessive well top readback error")
                details[field] = obj[field]
            expected.update(TOPS=1, MARKER=summary["picks"], STRATIGRAPHY_COLLECTIONS=1)
        else:
            require(not row["objects"], "Unexpected top objects")
        result["stages"].append(
            {
                "kind": kind,
                "status": want,
                "sha256": digest,
                "readback": row["verified"],
                "records": row["records"],
                "marker_summary": summary,
                "resampled": row["resampled"],
                "units": row["units"],
                "crs_status": row["crs_status"],
                "blocked_code": row["blocked_code"],
                **details,
            }
        )
        print("Tops", want, summary["picks"], flush=True)
    for snapshot in snapshots:
        require(
            all(snapshot.get(k) == expected[k] for k in KINDS)
            and all(snapshot.get(k) == n for k, n in expected.items())
            and all(n == expected[k] for k, n in snapshot.items()),
            "Unexpected data in target session",
        )
    end = session()
    require(
        end["project"] == start["project"] and end["result"] == start["result"],
        "Target changed during verification",
    )
    result.update(objects=dict(expected), read_only=True, state_unchanged=True)
    return result


if __name__ == "__main__":
    parser = ArgumentParser()
    parser.add_argument("--batch", type=Path, required=True)
    parser.add_argument("--pid", type=int, required=True)
    parser.add_argument("--completed", type=int, choices=range(5), required=True)
    parser.add_argument(
        "--tops", action="store_true", help="Also verify actual well tops"
    )
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    require(not args.output.exists(), "Choose a new verification file")
    review = read(args.batch, args.pid, args.completed, args.tops)
    with args.output.open("x", encoding="utf-8") as out:
        json.dump(review, out, indent=2, ensure_ascii=False)
    print("PASS read-only 5173 Petrel handoff", args.completed)
