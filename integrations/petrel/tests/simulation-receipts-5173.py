"""Only inspect a dedicated test copy through the real, PID-pinned lab.

The destination is a new private folder. No project tokens or user data are
sent to any model. No export, submission, native step or write call is possible.
Even read APIs can change the dirty flag. Check every individual read and
never retry a stopped session. This script uses the legacy catalog labels.
"""
import argparse
from collections import Counter
from datetime import datetime
import json
from pathlib import Path
import time
from urllib import request

BASE = "http://127.0.0.1:5173/api/petrel/"
SAFE = {"cases.list", "cases.status", "cases.results", "cases.series"}
FIELD = {
    "Pressure": "FPR",
    "Gas in place": "FGIP",
    "Gas production cumulative": "FGPT",
    "Gas injection cumulative": "FGIT",
    "Gas production rate": "FGPR",
    "Gas injection rate": "FGIR",
    "Water production rate": "FWPR",
    "Water production cumulative": "FWPT",
}
WELL = {
    "Bottom hole pressure": "WBHP",
    "Gas production rate": "WGPR",
    "Gas injection rate": "WGIR",
}


class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("Local workbench redirected. Stopped without retry.")


class Reader:
    def __init__(self, args):
        if not __debug__ or args.pid <= 0 or not args.project.strip():
            raise ValueError("Use normal Python with an explicit test PID and project")
        self.args = args
        self.out = args.out
        self.out.mkdir(exist_ok=False, parents=True)
        self.token = ""
        self.bridge = None
        self.stopped = False
        self.wire = request.build_opener(request.ProxyHandler({}), NoRedirect())
        self.ops = Counter()
        self.rids = set()
        self.headers = {
            "Content-Type": "application/json",
            "X-Petrel-Pid": str(args.pid),
            "X-Petrel-Studio": "1",
            "X-Agent-Id": args.agent,
        }

    def _exchange(self, req):
        with self.wire.open(req, timeout=90) as r:
            return json.load(r)

    def call(self, steps):
        if self.stopped or not self.token:
            raise RuntimeError("A new, verified test session is required")
        if len(steps) != 1 or steps[0]["op"] not in SAFE:
            raise ValueError("Exactly one approved read is allowed")
        step = steps[0]
        op = step["op"]
        offset = step["params"].get("offset", 0)
        try:
            self.connect()
            data = json.dumps(dict(project=self.token, steps=steps, read_only=True)).encode()
            self.ops[op] += 1
            try:
                body = self._exchange(request.Request(BASE+"execute", data, self.headers))
            finally:
                # A negative receipt or a timeout can still follow a host read.
                self.connect()
            if body.get("ok") is True:
                assert body["executed"] is True and body["requires_confirmation"] is False
                assert len(body["steps"]) == 1
                item = body["steps"][0]
                assert item["ok"] is True and item["op"] == op and item["index"] == 1
                rid = item["request_id"]
                assert isinstance(rid, str) and rid.strip() and rid not in self.rids
                self.rids.add(rid)
            return body
        except Exception as exc:
            self.stopped = True
            raise RuntimeError(
                f"Stopped at {op}, offset {offset}. Inspect the original test instance "
                "and project state. No automatic retry."
            ) from exc

    def connect(self):
        if self.stopped:
            raise RuntimeError("A stopped session cannot be reused")
        try:
            body = self._exchange(request.Request(BASE+"connection", headers=self.headers))
            bridge, target, token = body["bridge"], body["result"], body["project"]
            if (body.get("ok") is not True or not isinstance(token, str) or not token.strip()
                    or bridge["pid"] != self.args.pid or target["name"] != self.args.project
                    or target["open"] is not True or target.get("dirty") is not False
                    or (self.token and (token != self.token or bridge != self.bridge))):
                raise RuntimeError("Project identity or clean state no longer verified")
            self.token, self.bridge = token, bridge
            return {"bridge": bridge, "project": target}
        except Exception:
            self.stopped = True
            raise

    def read(self, op, **args):
        data = self.call([dict(op=op, params=args)])
        assert data["ok"], data.get("error")
        return data["steps"][0]["result"]

    def directory(self, op, **args):
        rows = []
        for _ in range(60):
            resp = self.read(op, offset=len(rows), limit=200, **args)
            assert resp["offset"] == len(rows) and len(resp["items"]) <= 200
            rows.extend(resp["items"])
            if not resp["has_more"]:
                return rows
            assert len(resp["items"]) == 200
            time.sleep(.05)
        raise RuntimeError("Result directory too large")

    def curve(self, case_id, metric, cat, sample_count):
        assert 0 < sample_count <= 60000
        params = dict(case_id=case_id, metric=metric, category=cat)
        rows, templates = [], set()
        for offset in range(0, sample_count, 200):
            y = self.read("cases.series", **params, offset=offset, limit=200)
            assert all(y.get(k) == v for k, v in params.items())
            assert y["offset"] == len(rows) and y["total"] == sample_count
            assert len(y["items"]) == min(200, sample_count-len(rows))
            templates.add(y.get("template"))
            assert len(templates) == 1
            rows.extend(y["items"])
            assert y["has_more"] == (len(rows) < sample_count)
            time.sleep(.1)
        assert len(rows) == sample_count and len(templates) == 1
        dates = [datetime.fromisoformat(r["date"]) for r in rows]
        assert all(a <= b for a, b in zip(dates, dates[1:]))
        return dict(metric=metric, category=cat, template=templates.pop(), unit_verified=False,
                    duplicates=len(dates)-len(set(dates)), samples=rows)

    def save(self, filename, obj):
        with (self.out / filename).open("x", encoding="utf-8") as fh:
            json.dump(obj, fh, ensure_ascii=False, indent=2, allow_nan=False)

    def study(self):
        start = self.connect()
        self.save("identity.json", start)
        cases = self.directory("cases.list")
        summary = dict(start=start, cases=[])
        for index, case in enumerate(cases):
            cid = case["id"]
            folder = self.out / str(index+1)
            folder.mkdir()
            status = self.read("cases.status", case_id=cid)
            assert status["id"] == cid and status["name"] == case["name"]
            rec = dict(status=status, curves={}, index=index+1)
            summary["cases"].append(rec)
            print(index+1, case["name"], status["status"], "loaded", status["results_loaded"], flush=True)
            if not status["results_loaded"]:
                bad = self.call([dict(op="cases.results", params=dict(case_id=cid))])
                assert not bad["ok"] and bad["error"]["code"] == "RESULTS_NOT_LOADED"
                rec["absent"] = bad["error"]["code"]
                continue
            catalog = self.directory("cases.results", case_id=cid)
            self.save(f"{index+1}/catalog.json", catalog)
            rec.update(metrics=len(set(c["metric"] for c in catalog)), series=len(catalog),
                       no_category=sum(not c["categories"] for c in catalog))
            print(rec["series"], "vectors", rec["metrics"], "metrics", flush=True)
            picks = [(m, "Field", code) for m, code in FIELD.items()]
            for n, w in enumerate(self.args.well):
                picks.extend((metric, w, label+"_"+str(n+1)) for metric, label in WELL.items())
            for metric, cat, key in picks:
                found = [r for r in catalog if r["metric"] == metric and cat in r["categories"]]
                if len(found) != 1 or not found[0]["sample_count"]:
                    print("Unavailable", key, metric, len(found), flush=True)
                    rec["curves"][key] = {"matches": len(found)}
                    continue
                y = self.curve(cid, metric, cat, found[0]["sample_count"])
                f = f"{index+1}/{key}.json"
                self.save(f, y)
                rec["curves"][key] = dict(file=f, samples=len(y["samples"]), first=y["samples"][0],
                                          last=y["samples"][-1], duplicate_dates=y["duplicates"])
                print(key, len(y["samples"]), flush=True)
            rows = self.call([dict(op="cases.series", params=dict(case_id=cid, metric="__NO_SUCH_PROPERTY__",
                                                                 category="Field", limit=5))])
            assert not rows["ok"] and rows["error"]["code"] == "SERIES_NOT_UNIQUE"
            rec["unmatched"] = rows["error"]["code"]
            assert self.read("cases.status", case_id=cid) == status
            assert self.connect() == start
        end = self.connect()
        assert self.directory("cases.list") == cases and start == end
        summary.update(end=end, requests=dict(self.ops), receipts=len(self.rids), writes=0)
        self.save("verified.json", summary)
        print("PASS", self.ops, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--agent", default="petrel")
    parser.add_argument("--pid", required=True, type=int)
    parser.add_argument("--project", required=True)
    parser.add_argument("--well", action="append", default=[])
    parser.add_argument("--out", required=True, type=Path)
    Reader(parser.parse_args()).study()
