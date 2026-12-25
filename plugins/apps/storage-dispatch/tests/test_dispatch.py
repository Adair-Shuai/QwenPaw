"""Exercise the mounted application, including its real numerical solver."""

import importlib.util
import math
import sys
import types
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient


@pytest.fixture
def client(monkeypatch, tmp_path):
    root = Path(__file__).resolve().parents[1]
    package = types.ModuleType("dispatch_app_tests")
    package.__path__ = [str(root)]
    monkeypatch.setitem(sys.modules, package.__name__, package)
    spec = importlib.util.spec_from_file_location(
        "dispatch_app_tests.entry", root / "backend/main.py"
    )
    entry = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(entry)
    monkeypatch.setattr(entry, "ROOT", tmp_path)
    monkeypatch.setattr(entry, "WORKING_DIR", tmp_path / "home")
    api = FastAPI()
    api.include_router(entry.router)
    # Keep one ASGI lifespan and worker portal per test, including study retries.
    with TestClient(api) as api_client:
        yield api_client


def run(client, sites, demand, **options):
    response = client.post(
        "/solve", json=dict(start="2026-01-01", sites=sites, demand=demand, **options)
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_underground_only_respects_well_balance_and_pressure(client):
    site = dict(
        name="A",
        stock=50,
        pressure=10,
        pMin=9,
        pMax=11,
        slope=0.1,
        wells=[
            dict(name="A1", out=8, inj=3),
            dict(name="A2", out=12, inj=6),
            dict(name="停井", enabled=False, out=100, inj=100),
        ],
    )
    data = run(client, [site], [30, -20, -20, -20])
    assert "干线" in str(data["notes"])
    for result in data["results"]:
        assert result["gap"] == pytest.approx(60)
        previous = 50
        for day in result["days"]:
            a = day["sites"][0]
            assert sum(w["flow"] for w in a["wells"]) == pytest.approx(day["actual"])
            assert a["wells"][2]["flow"] == 0
            assert a["stock"] == pytest.approx(previous - day["actual"])
            assert 9 - 1e-7 <= a["pressure"] <= 11 + 1e-7
            previous = a["stock"]


def test_horizon_preserves_capacity_for_outage_and_compares_cost(client):
    a = dict(name="A", out=10, stock=10, costOut=1)
    b = dict(name="B", out=10, stock=10, costOut=3, availability=[100, 0])
    data = run(client, [a, b], [10, 10])
    balanced, economic, reserve, baseline = data["results"]
    assert balanced["gap"] == pytest.approx(0)
    assert economic["cost"] == pytest.approx(40)
    assert baseline["gap"] == pytest.approx(5)
    assert balanced["days"][0]["outage"]["remaining"] == pytest.approx(10)
    assert balanced["days"][1]["outage"]["gap"] == pytest.approx(10)
    _, economic, reserve, _ = run(client, [a, b], [10])["results"]
    assert economic["cost"] == pytest.approx(10)
    assert reserve["peakLoad"] == pytest.approx(0.5)


def test_capacity_sources_and_zero_are_distinct_from_missing(client):
    a = dict(name="A", method="simulation", series=[{"out": 0}, {"out": 20}], out=30)
    data = run(client, [a], [40, 40, 40], margin=10, trunk=24)
    assert [d["actual"] for d in data["results"][0]["days"]] == pytest.approx(
        [0, 18, 24]
    )
    assert "回退" in str(data["notes"])
    node = dict(
        name="B",
        pressure=5,
        method="nodal",
        wells=[dict(name="W", reservoirR=0.4, tubingR=0.6, outlet=3, inlet=13)],
    )
    result = run(client, [node], [50, -50])["results"][0]
    assert result["out"] == pytest.approx(4)
    assert result["inj"] == pytest.approx(12)
    ml = dict(name="C", method="learning", series=[{"out": x} for x in range(10, 16)])
    result = run(client, [ml], [50])["results"][0]
    assert 10 <= result["out"] <= 15
    assert result["cost"] is None


def test_unknowns_conflicts_and_scoped_snapshots(client):
    sites = [{"name": "A", "stock": 12, "network": 9}]
    assert run(client, sites, [20])["results"][0]["gap"] == 20
    assert run(client, sites, [20], provisional=True)["results"][0][
        "out"
    ] == pytest.approx(9)
    body = dict(start="2026-01-01", demand=[10], sites=sites)
    key = client.post("/cases", json=body).json()["id"]
    assert client.get("/cases").json()[0]["id"] == key
    assert client.get("/cases/" + key).json()["sites"][0]["stock"] == 12
    assert (
        client.get("/cases/" + key, headers={"X-Agent-Id": "other"}).status_code == 404
    )
    sites[0]["floor"] = 20
    error = client.post("/solve", json=body)
    assert error.status_code == 422 and error.json()["detail"]["path"] == ["sites", 0]


def test_joint_well_cost_changes_allocation_in_both_directions(client):
    site = dict(
        name="A",
        costOut=1,
        costIn=1,
        wells=[
            dict(name="W1", out=10, inj=10, extraIn=2),
            dict(name="W2", out=10, inj=10, extraOut=3),
        ],
    )
    _, cheap, safe, baseline = run(client, [site], [8, -8], margin=20)["results"]
    assert cheap["cost"] == pytest.approx(16)
    assert safe["cost"] == pytest.approx(36)
    assert baseline["cost"] == pytest.approx(36)
    assert [d["sites"][0]["wells"][0]["flow"] for d in cheap["days"]] == pytest.approx(
        [8, 0]
    )
    assert [d["sites"][0]["wells"][1]["flow"] for d in safe["days"]] == pytest.approx(
        [4, -4]
    )


def test_hourly_replay_matches_single_well_pressure_solution(client):
    site = dict(
        name="井组",
        pressure=5,
        stock=100,
        slope=0.5,
        method="nodal",
        wells=[dict(name="W", reservoirR=0.4, tubingR=0.6, outlet=3)],
    )
    results = run(client, [site], [4, 4])["results"]
    result = results[0]
    adaptive = next(row for row in results if row["id"] == "pressure")
    assert adaptive["replayGap"] == pytest.approx(adaptive["gap"])
    assert adaptive["days"][1]["actual"] < adaptive["days"][0]["actual"]
    assert adaptive["days"][0]["sites"][0]["binding"] == ["动态井限"]
    simulation = result["replay"][0]
    first, second = simulation["days"]
    # dp/dt = -0.5 sqrt(p² - 3²); compare against its closed form.
    exact = 3 * math.cosh(math.acosh(5 / 3) - 0.5)
    assert first["pressure"] == pytest.approx(exact, abs=0.001)
    assert first["stock"] == pytest.approx(100 - first["flow"])
    assert 0 < second["flow"] < first["flow"] < 4
    assert simulation["loss"] == pytest.approx(8 - first["flow"] - second["flow"])


def test_capacity_study_without_demand(client):
    site = dict(name="A", stock=100, floor=80, ceiling=110, out=12, inj=6)
    for mode, key, volume in [("withdrawal", "out", 20), ("injection", "inj", 10)]:
        data = client.post(
            "/solve", json=dict(sites=[site], start="2026-01-01", mode=mode, horizon=3)
        ).json()
        assert data["results"][0][key] == pytest.approx(volume)
        assert len(data["results"][0]["days"]) == 3


def test_weighted_peaks_and_missing_prices(client):
    sites = [dict(name="A", out=20, stock=10, floor=2)]
    data = run(client, sites, [6, 20], peak=2)
    result = data["results"][0]
    assert result["days"][1]["actual"] == pytest.approx(8)
    assert result["cost"] is None
    assert data["results"][-1]["days"][0]["actual"] == pytest.approx(6)


def workbook(rows):
    import struct

    def record(tag, data=b""):
        return struct.pack("<HH", tag, len(data)) + data

    def start(kind):
        return record(0x809, struct.pack("<HHHHII", 1536, kind, 3515, 1996, 0, 6))

    def directory(offset):
        return record(0x85, struct.pack("<IBBBB", offset, 0, 0, 1, 0) + b"S")

    head = start(5) + record(0x42, struct.pack("<H", 1200))
    end = record(10)
    body = start(16)
    for i, row in enumerate(rows):
        for j, value in enumerate(row):
            data = struct.pack("<HHHHB", i, j, 0, len(value), 1) + value.encode(
                "utf-16le"
            )
            body += record(0x204, data)
    return head + directory(len(head + directory(0) + end)) + end + body + end


def daily(label="采气"):
    return workbook(
        [
            [
                "储气库",
                "井号",
                "日期",
                "日" + label + "量(万方)",
                "生产时间(小时)",
                "油压(兆帕)",
            ],
            ["A", "W1", "2025-01-01", "10", "24", "12"],
            ["A", "W2", "2025-01-01", "20", "24", "8"],
            ["A", "W3", "2025-01-01", "", "", ""],
            ["A", "W1", "2025-01-02", "200", "24", "12"],
            ["A", "W2", "2025-01-02", "15", "24", "8"],
        ]
    )


def field(client, network=False):
    response = client.post(
        "/fields/import",
        data={"network": str(network).lower()},
        files=[("files", ("out.xls", daily())), ("files", ("inj.xls", daily("注气")))],
    )
    assert response.status_code == 200, response.text
    return "/fields/" + response.json()["id"]


def test_daily_xls_frozen_replay_and_scoped_export(client):
    url = field(client)
    info = client.get(url).json()
    assert info["modes"]["out"]["missing"] == 1
    assert info["modes"]["inj"]["count"] == 5
    assert client.get(url + "/history?mode=out&well=W3").json()[0][1] is None
    params = dict(mode="out", start="2025-01-02", targets=[0], replay=True, margin=0)
    result = client.post(url + "/study?save=true", json=params).json()
    assert result["cut"] == "2025-01-01"
    assert result["wells"][0]["estimate"] == 10
    for report in result["results"]:
        assert report["days"][0]["observed"] == [200, 15, None]
        assert report["days"][0]["rates"] == pytest.approx([10, 20, 0])
        assert report["gap"] == pytest.approx(185)
        assert report["mae"] == pytest.approx(97.5)
    saved = client.get(url + "/studies").json()[0]
    assert saved["id"] == result["snapshot"]
    snapshot_url = url + "/studies/" + saved["id"]
    assert client.get(snapshot_url).json() == saved["plan"]
    assert (
        client.post(url + "/study", json=saved["plan"]).json()["results"]
        == result["results"]
    )
    copy = client.get(url + "/export").content
    res = client.post("/fields/import", files={"files": ("copy.json", copy)})
    assert res.status_code == 200
    assert res.json()["modes"] == info["modes"]
    headers = {"X-Agent-Id": "someone-else"}
    assert client.get(snapshot_url, headers=headers).status_code == 404
    assert client.get(url + "/export", headers=headers).status_code == 404
    assert client.get(url + "/studies", headers=headers).json() == []
    assert client.post(url + "/study", json=params, headers=headers).status_code == 404


def test_portable_study_recomputes_with_verified_sources(client):
    original = field(client)
    dest = field(client)
    assert original != dest
    raw = client.get(original).json()
    case = {
        "sources": [m["digest"] for m in raw["modes"].values()],
        "plan": dict(mode="out", start="2025-01-02", targets=[8]),
        "report": {"results": [{"total": 999}]},
    }
    url = dest + "/study?restore=true"
    for name, value in (
        ("sources", ["x", "y"]),
        ("revision", "other"),
        ("ledgerDigest", "other"),
        ("waterAvailable", True),
    ):
        bad = client.post(url, json={**case, name: value})
        assert bad.status_code == 422
        assert bad.json()["detail"]["code"] == "FIELD_STUDY"
    result = client.post(url, json=case).json()
    assert result["results"][0]["total"] == pytest.approx(8)
    assert result["plan"]["scenario"] == "normal"
    assert result["plan"]["targets"] == [8]
    assert client.get(dest + "/studies").json() == []


def test_station_matching_excludes_vent_lines_and_uses_scoped_ledger(client, tmp_path):
    import hashlib, json, sqlite3
    from contextlib import closing

    root = tmp_path / "home"
    key = hashlib.sha256(json.dumps(["default", "default"]).encode()).hexdigest()
    folder = root / "surface-network" / key
    folder.mkdir(parents=True)
    meta = dict(
        name="A场景", wells=[[1, 1, "W1", 0, 0], [1, 2, "W2", 2, 2], [1, 3, "W3", 2, 4]]
    )
    with closing(sqlite3.connect(folder / "catalog.sqlite")) as db:
        db.executescript("""
          create table asset(site,name,tag,kind);
          create table meta(value);
          insert into asset values('1#集配站','W1井注采管道','100-PG-1','站内管线');
          insert into asset values('1#集配站','W2井注采管道放空管线','100-OG-2','站内管线');
          insert into asset values('2#集配站','W3井注采管道放空管线','100-OG-3','站内管线');
        """)
        db.execute("insert into meta values(?)", (json.dumps(meta),))
        db.commit()
    ledger = (
        root
        / "apps"
        / "storage-ledger"
        / hashlib.sha256(b"default\0default").hexdigest()[:32]
    )
    ledger.mkdir(parents=True)
    with closing(sqlite3.connect(ledger / "ledger.sqlite3")) as db:
        db.executescript("""
          create table project_info(name,archived);
          insert into project_info values('A储气库',0);
          create table source(id,name,kind,digest);
          insert into source values(1,'lines','pipe','origin');
          create table source_archive(src);
          create table pipe(src,row_no,code,name,start,end,length,diameter,pressure);
          insert into pipe values(1,22,'L1','W2注采管线','W2井井场','2#集配站',1,100,12);
        """)
    url = field(client, True)
    points = client.get(url).json()["network"]["points"]
    assert points["W1"]["station"] == "1号集配站"
    assert points["W2"]["station"] == "2号集配站"
    assert points["W3"]["station"] is None
    opts = dict(
        mode="inj",
        targets=[50],
        margin=0,
        start="2025-01-02",
        strict=True,
        stations={"2号集配站": 0},
        controls={"W3": {"status": "on", "cap": 99}},
    )
    result = client.post(url + "/study", json=opts).json()
    assert result["wells"][2]["reason"] == "接站待核"
    assert result["results"][0]["days"][0]["rates"] == pytest.approx([10, 0, 0])
    assert (
        client.post(
            "/fields/import",
            headers={"X-Agent-Id": "other"},
            data={"network": "true"},
            files={"files": ("a.xls", daily())},
        ).status_code
        == 422
    )


def test_injection_curve_ramp_pressure_and_cost(client):
    url = field(client)
    params = dict(
        mode="inj",
        start="2025-01-02",
        targets=[18, 20],
        budget=33,
        margin=0,
        trunk=17,
        ramp=3,
        controls={"W1": {"curve": [17, 20], "cost": 1}, "W2": {"cost": 10}},
    )
    results = client.post(url + "/study", json=params).json()["results"]
    assert [r["id"] for r in results] == ["balance", "smooth", "cost", "proportional"]
    for r in results:
        assert r["gap"] == pytest.approx(5)
        assert all(d["flow"] <= 17.00001 for d in r["days"])
    assert results[2]["days"][0]["rates"][0] == pytest.approx(13)
    assert results[2]["cost"] == pytest.approx(29 + 40)
    assert results[-1]["cost"] > results[2]["cost"]
    assert results[-1]["days"][-1]["remaining"] == pytest.approx(0)
    assert "干线限量" in results[-1]["days"][0]["binding"]
    result = client.post(url + "/study", json={**params, "pMin": 10}).json()
    assert result["wells"][1]["reason"] == "油压筛除"
    bad = client.post(url + "/study", json={**params, "targets": [20]})
    assert bad.status_code == 422 and "W1" in bad.json()["detail"]["message"]


def test_bad_well_day_is_located_and_can_be_reimported(client):
    rows = [
        ["储气库", "井号", "日期", "日采气量(万方)"],
        ["A", "W1", "2025-01-01", "2"],
    ]
    result = client.post(
        "/fields/import", files={"files": ("a.xls", workbook(rows + [rows[1]]))}
    )
    assert result.status_code == 422
    assert (
        "W1" in result.json()["detail"]["message"]
        and "第 2 和 3 行" in result.json()["detail"]["message"]
    )
    assert not client.get("/fields").json()
    result = client.post("/fields/import", files={"files": ("a.xls", workbook(rows))})
    assert result.status_code == 200
    url = "/fields/" + result.json()["id"]
    report = client.post(
        url + "/study", json=dict(start="2025-01-02", mode="out", targets=[9], margin=0)
    ).json()
    assert report["results"][0]["days"][0]["flow"] == pytest.approx(2)


def study(client, url, **options):
    params = dict(mode="out", start="2025-01-02", targets=[35], margin=0)
    params.update(options)
    response = client.post(url + "/study", json=params)
    assert response.status_code == 200, response.text
    data = response.json()
    return data, {item["id"]: item for item in data["results"]}


def test_peak_window_separates_sustainable_rate_and_maximum_volume(client):
    url = field(client)
    # A first-day bottleneck limits the plateau. Later spare capacity can
    # still use up the entire budget in a volume-maximizing schedule.
    params = dict(
        scenario="peak",
        peakDays=7,
        targets=[1],
        budget=115,
        trunk=21,
        controls={"W1": {"curve": [0] + [10] * 6}, "W2": {"curve": [8] + [20] * 6}},
    )
    _, plans = study(client, url, **params)
    assert plans["firm"]["floorRate"] == pytest.approx(8)
    assert plans["firm"]["total"] == pytest.approx(56)
    assert [d["flow"] for d in plans["firm"]["days"]] == pytest.approx([8] * 7)
    high = plans["volume"]
    assert high["total"] == pytest.approx(115)
    assert len(high["days"]) == 7 and high["days"][-1]["date"] == "2025-01-08"
    assert high["days"][0]["flow"] <= 8 + 1e-5
    assert sum(d["flow"] for d in high["days"]) == pytest.approx(115)
    for d in high["days"]:
        assert d["flow"] <= 21 + 1e-5
        assert sum(d["rates"]) == pytest.approx(d["flow"])
    _, long = study(client, url, scenario="peak", peakDays=14, budget=126)
    assert [d["flow"] for d in long["firm"]["days"]] == pytest.approx([9] * 14)
    assert long["volume"]["total"] == pytest.approx(126)
    for invalid in (6, 15):
        failed = client.post(
            url + "/study",
            json=dict(
                mode="out",
                start="2025-01-02",
                targets=[1],
                scenario="peak",
                peakDays=invalid,
            ),
        )
        assert (
            failed.status_code == 422 and "peakDays" in failed.json()["detail"]["path"]
        )


def test_peak_variable_profile_survives_infeasible_constant_plateau(client):
    url = field(client)
    # Both branches need eight each. Only W2 is shared between them.
    report, plans = study(
        client,
        url,
        scenario="peak",
        peakDays=7,
        targets=[],
        controls={
            "W1": {"curve": [8] + [0] * 6},
            "W2": {"curve": [0] + [8] * 6},
            "W3": {"status": "on", "curve": [8] + [0] * 6},
        },
        nodes={
            "甲": {"wells": ["W1", "W2"], "min": 8},
            "乙": {"wells": ["W2", "W3"], "min": 8},
        },
    )
    assert "firm" not in plans and "恒定平台" in str(report["notes"])
    assert [d["flow"] for d in plans["volume"]["days"]] == pytest.approx([16] + [8] * 6)
    assert plans["volume"]["total"] == pytest.approx(64)


def test_node_maintenance_limits_peak_plateau_and_daily_outage_capacity(client):
    url = field(client)
    node = dict(station="乙站", cap=14, curve=[20, 0, 12, 9, 14, 10, 20])
    params = dict(
        scenario="peak",
        peakDays=7,
        targets=[],
        controls={"W1": {"station": "甲站"}, "W2": {"station": "乙站"}},
        nodes={"联络线": node},
    )
    _, plans = study(client, url, **params)
    # Absolute caps constrain both the max-volume schedule and the static
    # outage envelope, even with unchanged well-level capacities across days.
    effective = [14, 0, 12, 9, 14, 10, 14]
    assert plans["firm"]["total"] == pytest.approx(70)
    assert plans["volume"]["total"] == pytest.approx(143)
    assert [d["flow"] for d in plans["firm"]["days"]] == pytest.approx([10] * 7)
    assert plans["volume"]["days"][1]["nodes"][0]["reason"]
    for t, day in enumerate(plans["volume"]["days"]):
        assert day["rates"] == pytest.approx([10, effective[t], 0])
        assert day["nodes"][0]["limit"] == pytest.approx(effective[t])
        assert day["staticCapacity"] == pytest.approx(10 + effective[t])
        post = {v["name"]: v["remaining"] for v in day["outages"]}
        assert post["甲站"] == pytest.approx(effective[t])
        assert post["乙站"] == pytest.approx(10)
    normal = {**params, "scenario": "normal", "targets": [30] * 7}
    _, scheduled = study(client, url, **normal)
    assert scheduled["proportional"]["days"][1]["rates"] == pytest.approx([10, 0, 0])
    for policy in scheduled.values():
        for t, day in enumerate(policy["days"]):
            assert day["nodes"][0]["flow"] <= effective[t] + 1e-5
    body = dict(**params, start="2025-01-02", mode="out", margin=0)
    for update, hint in [
        ({"peakDays": 14}, "14"),
        ({"nodes": {"联络线": {**node, "min": 1}}}, "2025-01-03"),
        ({"controls": {"W2": {"station": "乙站", "min": 1}}}, "2025-01-03"),
    ]:
        failed = client.post(url + "/study", json={**body, **update})
        assert failed.status_code == 422
        detail = failed.json()["detail"]["message"]
        assert "联络线" in detail and hint in detail


def test_normal_dispatch_honors_overlapping_nodes_and_well_minima(client):
    url = field(client)
    # W2 belongs to both constraints but contributes once to the field total.
    opts = dict(
        scenario="normal",
        controls={
            "W1": {"cap": 5},
            "W2": {"min": 11},
            "W3": {"status": "on", "cap": 14, "min": 3},
        },
        nodes={
            "井组A": {"wells": ["W1", "W2"], "min": 17, "cap": 18},
            "汇管B": {"wells": ["W2", "W3"], "cap": 15},
        },
    )
    _, plans = study(client, url, **opts)
    for strategy in ("balance", "smooth"):
        result = plans[strategy]
        assert result["total"] == pytest.approx(20)
        day = result["days"][0]
        assert day["rates"] == pytest.approx([5, 12, 3])
        assert day["gap"] == pytest.approx(15)
        nodes = {g["name"]: g["flow"] for g in day["nodes"]}
        assert nodes["井组A"] == pytest.approx(17)
        assert nodes["汇管B"] == pytest.approx(15)
    for result in plans.values():
        a, b, c = result["days"][0]["rates"]
        assert a <= 5 + 1e-5 and b >= 11 - 1e-5 and c >= 3 - 1e-5
        assert 17 - 1e-5 <= a + b <= 18 + 1e-5 and b + c <= 15 + 1e-5


def test_pressure_screening_and_ramp_caps_are_applied_to_the_bound_object(client):
    url = field(client)
    controls = {"W1": {"pMax": 11}, "W3": {"status": "on", "cap": 10, "ramp": 2}}
    for state in ({"pressure": 7}, {}, {"pressure": 11}):
        _, plans = study(
            client,
            url,
            controls=controls,
            nodes={"来气口": {"wells": ["W2"], "pMin": 8, "pMax": 10, **state}},
        )
        assert plans["balance"]["days"][0]["rates"] == pytest.approx([0, 0, 2])
    _, plans = study(
        client,
        url,
        controls=controls,
        targets=[35, 35],
        nodes={
            "来气口": {"wells": ["W2"], "pMin": 8, "pMax": 10, "pressure": 8},
            "支线": {"wells": ["W3"], "ramp": 1},
        },
    )
    assert [d["flow"] for d in plans["balance"]["days"]] == pytest.approx([21, 22])
    assert [d["rates"][2] for d in plans["balance"]["days"]] == pytest.approx([1, 2])


def test_production_economics_uses_paired_water_measurements_before_cutoff(client):
    rows = [
        ["储气库", "井号", "日期", "日采气量(万方)", "生产时间(小时)", "日产水量(吨)"],
        ["A", "W1", "2025-01-01", "10", "24", "0"],
        ["A", "W2", "2025-01-01", "20", "24", "20"],
        ["A", "W1", "2025-01-02", "30", "24", "4"],
        ["A", "W2", "2025-01-02", "20", "24", "20"],
        ["A", "W1", "2025-01-03", "60", "24", ""],
        ["A", "W2", "2025-01-03", "20", "24", "20"],
        ["A", "W1", "2025-01-04", "10", "24", "1000"],
    ]
    response = client.post(
        "/fields/import", files={"files": ("production.xls", workbook(rows))}
    )
    assert response.status_code == 200, response.text
    url = "/fields/" + response.json()["id"]
    source = client.get(url + "/export").json()["modes"]["out"]["water"]
    assert source["2"] == 0 and "6" not in source
    history = client.get(url + "/history?mode=out&well=W1").json()
    assert [r[5:] for r in history] == [[2, 0], [4, 4], [6, None], [8, 1000]]
    opts = dict(
        start="2025-01-04",
        targets=[15],
        scenario="economic",
        controls={"W1": {"cap": 10}},
    )
    report, plans = study(client, url, **opts)
    w = next(v for v in report["wells"] if v["name"] == "W1")
    # The denominator excludes the blank water day, but includes measured zero.
    assert w["waterSamples"] == 2 and w["water"] == pytest.approx(4 / (10 + 30))
    assert plans["resource"]["days"][0]["rates"] == pytest.approx([10, 5])
    assert plans["resource"]["water"] == pytest.approx(6)
    assert plans["resource"]["water"] < plans["balance"]["water"]
    _, limited = study(client, url, **opts, waterLimit=4)
    assert limited["resource"]["total"] == pytest.approx(13)
    for result in limited.values():
        day = result["days"][0]
        assert day["water"] == pytest.approx(0.1 * day["rates"][0] + day["rates"][1])
        assert day["water"] <= 4 + 1e-5


def test_compressor_consumption_precedence_and_daily_power_budget(client):
    url = field(client)
    opts = dict(
        mode="inj",
        scenario="economic",
        targets=[14, 14],
        nodes={"压缩机组": {"wells": ["W1", "W2"], "energy": 8}},
        controls={"W1": {"energy": 2}},
    )
    report, plans = study(client, url, **opts)
    assert [v["energy"] for v in report["wells"][:2]] == [2, 8]
    assert plans["resource"]["total"] == pytest.approx(28)
    assert plans["resource"]["energy"] == pytest.approx(104)
    assert plans["resource"]["energy"] < plans["balance"]["energy"]
    _, limited = study(client, url, **opts, energyLimit=36)
    assert limited["resource"]["total"] == pytest.approx(24)
    assert limited["resource"]["energy"] == pytest.approx(72)
    for result in limited.values():
        for day in result["days"]:
            assert day["energy"] == pytest.approx(
                2 * day["rates"][0] + 8 * day["rates"][1]
            )
            assert day["energy"] <= 36 + 1e-5


def test_compressor_nameplate_requires_explicit_use_and_tracks_reassigned_wells(
    client, tmp_path
):
    import hashlib, json, sqlite3
    from contextlib import closing

    key = hashlib.sha256(json.dumps(["default", "default"]).encode()).hexdigest()
    folder = tmp_path / "home" / "surface-network" / key
    folder.mkdir(parents=True)
    meta = dict(name="A场景", wells=[[1, 1, "W1", 0, 0], [1, 2, "W2", 2, 2]])
    with closing(sqlite3.connect(folder / "catalog.sqlite")) as db:
        db.executescript("""
            create table asset(site,name,tag,kind,props);
            create table meta(value);
            insert into asset values ('1#集配站','W1井注采管道','100-PG-1','站内管线','[]');
            insert into asset values ('2#集配站','W2井注采管道','100-PG-2','站内管线','[]');
        """)
        db.execute("insert into meta values(?)", (json.dumps(meta),))
        for tag, service, flow in [
            ("K1", "注气压缩机", "200×10^4m3/d"),
            ("K2", "注气压缩机", "80000 Nm³/h"),
            ("K3", "注气压缩机", "80000"),
            ("K4", "空气压缩机", "80000 Nm³/h"),
        ]:
            props = json.dumps(
                [["功率", "4000 kW"], ["排气量", flow], ["区域名称", "集注站"]]
            )
            db.execute(
                "insert into asset values ('注气单元',?,?,'往复式压缩机',?)",
                (service, tag, props),
            )
        db.commit()
    url = field(client, True)
    compressors = client.get(url).json()["network"]["compressors"]
    nominal = {row["tag"]: row["nominalEnergy"] for row in compressors}
    assert nominal == {"K1": 480, "K2": 500, "K3": None}
    node = dict(station="2号集配站", cap=8)
    _, plans = study(client, url, mode="inj", nodes={"机组": node})
    assert plans["balance"]["days"][0]["rates"] == pytest.approx([10, 8, 0])
    assert plans["balance"]["energy"] is None
    _, changed = study(
        client,
        url,
        mode="inj",
        nodes={"机组": {**node, "energy": nominal["K1"]}},
        controls={"W1": {"station": "2号集配站"}},
    )
    assert changed["balance"]["total"] == pytest.approx(8)
    assert changed["balance"]["energy"] == pytest.approx(8 * 480)
    bad = client.post(
        url + "/study",
        json=dict(
            start="2025-01-02",
            mode="inj",
            targets=[30],
            nodes={"机组": {**node, "wells": ["W1"]}},
        ),
    )
    assert bad.status_code == 422 and bad.json()["detail"]["path"] == ["nodes", "机组"]


def test_partial_resource_coverage_is_not_free_and_infeasible_minimum_is_reported(
    client,
):
    url = field(client)
    opts = dict(scenario="economic", mode="inj", targets=[20])
    no_data, plans = study(client, url, **opts)
    assert "resource" not in plans and no_data["notes"]
    assert plans["balance"]["energy"] is None
    partial, plans = study(
        client,
        url,
        **opts,
        controls={"W1": {"energy": 0, "station": "甲站"}, "W2": {"station": "乙站"}},
    )
    assert "W2" in str(partial["notes"])
    assert plans["balance"]["gap"] == pytest.approx(0)
    assert plans["balance"]["energy"] is None
    assert plans["resource"]["days"][0]["rates"] == pytest.approx([10, 0, 0])
    assert plans["resource"]["gap"] == pytest.approx(10)
    assert plans["resource"]["energy"] == pytest.approx(0)
    known_only = plans["resource"]["days"][0]
    assert known_only["staticCapacity"] == pytest.approx(10)
    assert plans["balance"]["days"][0]["staticCapacity"] == pytest.approx(30)
    post = {v["name"]: v["remaining"] for v in known_only["outages"]}
    assert post["甲站"] == pytest.approx(0) and post["乙站"] == pytest.approx(10)
    _, limited = study(
        client, url, **opts, energyLimit=0, controls={"W1": {"energy": 0}}
    )
    assert limited["balance"]["days"][0]["rates"] == pytest.approx([10, 0, 0])
    note, plans = study(
        client, url, **opts, controls={"W1": {"energy": 2}, "W2": {"min": 2}}
    )
    assert "resource" not in plans and note["notes"]
    assert plans["balance"]["total"] == pytest.approx(20)


def test_conflicting_energy_inputs_do_not_overwrite_saved_study(client):
    url = field(client)
    body = dict(
        mode="inj",
        scenario="economic",
        start="2025-01-02",
        targets=[10],
        margin=0,
        nodes={
            "甲机组": {"wells": ["W1", "W2"], "energy": 7},
            "乙机组": {"wells": ["W2"], "energy": 4},
        },
    )
    failed = client.post(url + "/study?save=true", json=body)
    assert failed.status_code == 422 and "W2" in failed.json()["detail"]["message"]
    assert client.get(url + "/studies").json() == []
    fixed = client.post(
        url + "/study?save=true", json={**body, "controls": {"W2": {"energy": 3}}}
    )
    assert fixed.status_code == 200, fixed.text
    saved = client.get(url + "/studies").json()[0]
    assert saved["id"] == fixed.json()["snapshot"]
    assert saved["plan"]["nodes"]["甲机组"]["energy"] == 7
    assert saved["plan"]["controls"]["W2"]["energy"] == 3
    replay = client.post(url + "/study", json=saved["plan"]).json()
    assert next(item for item in replay["results"] if item["id"] == "resource")[
        "energy"
    ] == pytest.approx(30)
    bad = client.post(
        url + "/study?save=true",
        json={**saved["plan"], "controls": {"W2": {"energy": 3, "min": 3, "cap": 2}}},
    )
    assert bad.status_code == 422 and "W2" in str(bad.json()["detail"])
    assert client.get(url + "/studies").json() == [saved]


def test_field_profile_restricts_group_dispatch(client):
    linked = dict(
        name="单库成果",
        method="field",
        fieldLink=dict(
            project="a" * 32, snapshot="b" * 32, start="2026-01-01", mode="out"
        ),
        series=[dict(out=q, inj=0) for q in (7, 12, 0)],
    )
    sites = [linked, dict(name="常规库", out=2, inj=3)]
    demand = [10, -4, 8]
    data = run(client, sites, demand)
    for result in data["results"]:
        assert [d["sites"][0]["flow"] for d in result["days"]] == pytest.approx(
            [7, 0, 0]
        )
        assert [d["actual"] for d in result["days"]] == pytest.approx([9, -3, 2])
        assert result["gap"] == pytest.approx(8)
    body = dict(start="2026-01-01", demand=demand, sites=sites)
    for edit in (
        dict(start="2026-01-02"),
        dict(demand=demand[:2]),
        dict(demand=demand + [2]),
    ):
        response = client.post("/solve", json={**body, **edit})
        assert (
            response.status_code == 422
            and response.json()["detail"]["code"] == "INVALID_PLAN"
        )
    wrong_direction = dict(linked, series=[dict(out=7, inj=2)] * 3)
    rejected = client.post(
        "/solve", json={**body, "sites": [wrong_direction, sites[1]]}
    )
    assert rejected.status_code == 422 and rejected.json()["detail"]["path"] == [
        "sites",
        0,
    ]
