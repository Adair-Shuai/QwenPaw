"""Real two-stage checkpoints for source survey diagnostics."""

import json

import numpy as np
import pytest

from plugins.bundle.petrel.geomodel import digest, run_stage
from plugins.bundle.petrel.geomodel.survey_audit import audit_surveys


def build(tmp_path, surveys, *, heads=None, chinese=False):
    source = tmp_path / "原始 数据"
    out = tmp_path / "批次"
    names = list(surveys) if heads is None else heads
    header = source / ("1、井头" if chinese else "wellheads")
    paths = source / ("2、井轨迹" if chinese else "surveys")
    header.mkdir(parents=True)
    paths.mkdir()
    if chinese:
        (paths / "ignored.txt").write_text("分表不参与合计轨迹核查", encoding="utf8")
        paths = paths / "合计"
        paths.mkdir()
    rows = ["井名,东坐标,北坐标,补心海拔"]
    rows.extend(f"{name},{21000000 + i},130,50" for i, name in enumerate(names))
    (header / "all.csv").write_text("\n".join(rows), encoding="gb18030")
    for name, text in surveys.items():
        if chinese:
            (paths / (name + ".csv")).write_text(
                "测深,井斜角,方位角\n" + text.replace(" ", ","), encoding="utf-16"
            )
        else:
            (paths / (name + ".txt")).write_text(
                "MD(m) Inclination Azimuth\n" + text, encoding="utf-8-sig"
            )
    run_stage("wells", source, out, {})
    run_stage("trajectories", source, out, {})
    return source, out


def by_name(result):
    return {w["name"]: w for w in result["wells"]}


def test_chinese_merged_headers_valid_range_first_gap_and_no_writes(tmp_path):
    src, batch = build(
        tmp_path,
        {
            "斜井": "3800.9 15 72\n3800.9 15 72\n3801.9 15 72\n",
            "直井": "0 0 0\n1000 0 280\n",
        },
        chinese=True,
    )

    def snapshot():
        return {
            p: (digest(p), p.stat().st_mtime_ns)
            for p in tmp_path.rglob("*")
            if p.is_file()
        }

    before = snapshot()
    report = audit_surveys(src, batch)
    assert snapshot() == before
    assert not report["truncated"]
    summary = report["summary"]
    assert summary["wells"] == summary["trajectories"] == 2
    assert summary["raw_stations"] == 5
    assert summary["valid_stations"] == 4
    assert summary["model_stations"] == 5
    assert summary["duplicate_stations"] == summary["vertical_start_assumed"] == 1
    assert summary["start_nonzero_incl_wells"] == summary["long_start_wells"] == 1
    assert summary["first_gap_wells"] == summary["large_gap_wells"] == 1
    wells = by_name(report)
    slant = wells["斜井"]
    assert slant["vertical_start_assumed"] is True
    assert slant["start_gap_m"] == 3800.9
    assert slant["first"] == {"md": 3800.9, "incl": 15, "azim": 72}
    assert slant["last"] == slant["second"]
    # Do not include the synthetic origin or a pure azimuth change at vertical.
    assert slant["max_turn"]["degrees"] == 0
    assert slant["max_gap"]["distance_m"] == 1
    assert wells["直井"]["max_turn"]["degrees"] == 0
    assert wells["直井"]["max_gap"] == {"from_md": 0, "to_md": 1000, "distance_m": 1000}
    assert str(src) not in json.dumps(report, ensure_ascii=False, allow_nan=False)


def test_invalid_classes_overlap_and_nulls_are_not_silently_fixed(tmp_path):
    src, batch = build(
        tmp_path,
        {
            "A": (
                "-1 0 0\n0 0 0\n0.1 1 -2.7\n0.2 -5555 -5600\n0.3 -20 90\n"
                "0.4 182 361\n0.5 1 360\n0.6 nan inf\n0.7 1 0\n"
                "0.8 -999.25 -999.25\n0.9 -999.25 -999.25\n"
            )
        },
    )
    report = audit_surveys(src, batch)
    w = report["wells"][0]
    assert w["valid_stations"] == 3 and w["invalid_stations"] == 8
    assert (
        w["invalid_counts"]
        == report["summary"]["invalid_counts"]
        == {
            "negative_md": 1,
            "nonfinite": 1,
            "incl_out_of_range": 5,
            "azim_out_of_range": 5,
            "suspected_null": 2,
            "both_minus_999_25": 2,
            "both_below_minus_5000": 1,
            "other_negative_inclination": 1,
            "near_north_negative_only": 1,
        }
    )
    assert w["invalid_runs"] == 4 and w["trailing_invalid"] == 2
    assert w["invalid_range"] == {"from_md": -1, "to_md": 0.9}
    assert len(w["invalid_examples"]) == 3
    assert w["last"]["md"] == 0.7
    assert w["second"]["azim"] == 360
    assert w["turn_count"] == 0
    json.dumps(report, allow_nan=False)


def test_nonfinite_example_is_json_null(tmp_path):
    source, d = build(tmp_path, {"A": "0 0 0\nnan 10 inf\n1 91 20\n"})
    row = audit_surveys(source, d)["wells"][0]
    assert row["invalid_examples"] == [{"md": None, "incl": 10, "azim": None}]
    assert row["invalid_range"] is None
    assert row["above_90_stations"] == 1
    assert row["valid_stations"] == 2
    json.dumps(row, allow_nan=False)


def test_turns_use_3d_tangents_with_short_md_limit_and_zero_runs(tmp_path):
    survey = {
        "Wrap": "0 90 359\n0.25 90 1\n",
        "Vertical": "0 0 212\n0.5 0 12\n",
        "Sharp": "3790.625 65.083 209.399\n3790.75 65.105 31.806\n",
        "Zeros": "0 91.6 12.13\n0.125 0 0\n0.25 0 0\n0.375 0 0\n0.5 0 0\n0.625 0 0\n",
        "Long": "0 0 0\n2 30 0\n",
        "Threshold": "0 0 0\n1 10 0\n",
    }
    report = audit_surveys(*build(tmp_path, survey))
    w = by_name(report)
    assert w["WRAP"]["max_turn"]["degrees"] == pytest.approx(2)
    assert w["VERTICAL"]["max_turn"]["degrees"] == 0
    turn = w["SHARP"]["max_turn"]
    assert turn["degrees"] == pytest.approx(130.13358460243)
    assert (turn["from_md"], turn["to_md"]) == (3790.625, 3790.75)
    assert w["ZEROS"]["abrupt_zero_run"] == {
        "count": 5,
        "from_md": 0.125,
        "to_md": 0.625,
    }
    assert w["ZEROS"]["equal_run"] is None
    assert w["LONG"]["turn_count"] == 0
    assert w["THRESHOLD"]["turn_count"] == 1
    assert report["summary"]["turn_count"] == 3
    assert report["summary"]["large_turn_wells"] == 3
    assert report["summary"]["large_angle_wells"] == 3
    assert report["thresholds"]["turn_interval_m"] == 1


def test_equal_nonzero_run_stops_at_bad_row_and_excludes_repeats(tmp_path):
    src, batch = build(
        tmp_path,
        {
            "A": "0 0 0\n1 2 2\n2 2 2\n3 2 2\n3 2 2\n4 -999 -999\n5 2 2\n6 2 2\n7 2 2\n8 2 2\n",
            "B": "0 0 0\n" + "\n".join(f"{x} {x} {x}" for x in range(1, 7)),
            "C": "0 45 0\n0.25 45 180\n",
        },
    )
    report = audit_surveys(src, batch)
    assert report["wells"][0]["name"] == "B"
    assert report["summary"]["long_equal_wells"] == 1
    rows = by_name(report)
    assert rows["A"]["equal_count"] == 7
    assert rows["A"]["equal_run"] == {"count": 4, "from_md": 5, "to_md": 8}
    assert rows["B"]["equal_run"] == {"count": 6, "from_md": 1, "to_md": 6}
    assert rows["B"]["flags"] and report["thresholds"]["equal_run"] == 6


def test_missing_rejected_and_degenerate_surveys_match_production(tmp_path):
    src, batch = build(
        tmp_path,
        {
            "good": "0 0 0\n100 0 0\n",
            "extra": "0 1 1\n2 1 1\n",
            "bad": "0 -999 -999\n",
            "one": "400 20 30\n",
            "collapsed": "0 0 0\n0 0 0\n",
            "padded": "8 10 70\n8 10 70\n",
        },
        heads=["good", "missing", "bad", "one", "collapsed", "padded"],
    )
    report = audit_surveys(src, batch)
    summary = report["summary"]
    assert summary["extra_files"] == summary["missing_surveys"] == 1
    assert summary["insufficient_surveys"] == 3 and summary["trajectories"] == 2
    wells = by_name(report)
    assert wells["MISSING"]["status"] == "missing"
    assert wells["BAD"]["first"] is None and wells["BAD"]["trailing_invalid"] == 1
    assert wells["ONE"]["status"] == "insufficient"
    assert (
        wells["ONE"]["start_gap_m"] == 400
        and not wells["ONE"]["vertical_start_assumed"]
    )
    assert wells["COLLAPSED"]["model_stations"] == 0
    # The original kernel tests for two rows before de-duplication, then
    # inserts a zero station. Keep this edge case visible without changing it.
    assert (
        wells["PADDED"]["model_stations"] == 2
        and wells["PADDED"]["valid_stations"] == 1
    )
    assert wells["PADDED"]["max_turn"] is None and wells["PADDED"]["flags"]


@pytest.mark.parametrize(
    "change", ["azimuth", "md", "invalid", "head", "archive", "order"]
)
def test_refuse_source_or_checkpoint_mismatch(tmp_path, change):
    src, batch = build(tmp_path, {"A": "0 0 0\n20 60 20\n", "B": "0 0 0\n20 0 0\n"})
    if change in ("azimuth", "md", "invalid"):
        content = {
            "azimuth": "20 60 90",
            "md": "21 60 20",
            "invalid": "20 60 20\n21 -1 2",
        }[change]
        (src / "surveys/A.txt").write_text(
            "MD INCL AZIM\n0 0 0\n" + content + "\n", encoding="utf8"
        )
    elif change == "head":
        (src / "wellheads/all.csv").write_text(
            "wellname,x,y,kb\nB,1,130,50\nA,0,130,50\n", encoding="utf8"
        )
    elif change == "archive":
        (batch / "trajectories.npz").write_bytes(b"stale")
    else:
        path = batch / "trajectories.npz"
        with np.load(path) as archive:
            arrays = dict(archive)
        np.savez(path, **dict(arrays, ids=arrays["ids"][::-1]))
        record = batch / "trajectories.json"
        data = json.loads(record.read_text(encoding="utf8"))
        data["sha256"] = digest(path)
        record.write_text(json.dumps(data), encoding="utf8")
    with pytest.raises(ValueError, match="批次"):
        audit_surveys(src, batch)


def test_bounded_details_do_not_truncate_totals_or_hide_high_priority_well(tmp_path):
    heads = [f"A{i}" for i in range(505)] + ["Z"]
    survey = {"Z": "0 0 0\n" + "\n".join(f"{i} {i} {i}" for i in range(1, 8))}
    report = audit_surveys(*build(tmp_path, survey, heads=heads))
    assert report["truncated"] and len(report["wells"]) == 500
    assert report["wells"][0]["name"] == "Z"
    assert report["summary"]["wells"] == 506
    assert report["summary"]["missing_surveys"] == 505


_POINT_HEADER = """# Petrel Point Well Data format
# Unit in X and Y direction: m
# Unit in depth: m
VERSION 1
BEGIN HEADER
X
Y
Z
MD
Well
Dip angle
END HEADER
"""


def test_other_files_never_infer_points_or_follow_unaudited_subdirectories(tmp_path):
    src, out = build(tmp_path, {"A": "0 0 0\n200 0 0\n"})
    (src / "frac").write_text("unrelated input", encoding="utf-8")
    nest = src / "other"
    nest.mkdir()
    (nest / "points.txt").write_text(_POINT_HEADER + "0 130 0 50 A 0", encoding="utf-8")
    report = audit_surveys(src, out)
    assert not report["point_check"]["files"]
    assert not report["point_check"]["issues"]
    assert not by_name(report)["A"].get("well_points")


def test_point_check_is_local_md_bounded_repeat_aware_and_signed(tmp_path):
    src, out = build(tmp_path, {"A": "0 0 0\n200 0 0\n", "B": "0 90 0\n200 90 0\n"})
    points = src / "frac"
    points.write_text(
        _POINT_HEADER
        + (
            '21000000 130 50 0 "a" 9\n'
            "21000003 130 -50 100 A 2\n"
            "21000003 134 -50 100 A 2\n"
            "21000000 130 -148 200 A 2\n"
            "21000000 130 -245 300 A 2\n"
            "21000001 152.25 50 22.25 B 2\n"
            "21000001 130 50 0 C 2\n"
        ),
        encoding="utf-8-sig",
    )
    before = {
        p: (digest(p), p.stat().st_mtime_ns) for p in tmp_path.rglob("*") if p.is_file()
    }
    result = audit_surveys(src, out)
    stats = result["point_check"]
    assert stats["rows"] == 7 and stats["matched"] == 5
    assert stats["unmatched"] == stats["above"] == stats["outside"] == 1
    assert stats["threshold_m"] == 3 and stats["files"][0]["x_shift_m"] == 21000000
    assert stats["wells"] == result["summary"]["point_wells"] == 2
    assert result["summary"]["offset_wells"] == result["summary"]["outside_wells"] == 1
    wells = by_name(result)
    a = wells["A"]["well_points"][0]
    assert a["rows"] == 5 and a["matched"] == 4 and a["distinct_md"] == 4
    assert a["matched_md"] == 3 and a["max_line"] == 15
    assert (
        points.read_text("utf-8-sig").splitlines()[a["max_line"] - 1]
        == "21000003 134 -50 100 A 2"
    )
    assert a["outside_range"] == {"from_md": 300, "to_md": 300}
    assert a["median_m"] == 2.5 and a["max_m"] == 5
    assert a["max_delta_m"] == [-3, -4, 0]
    assert a["profile"]["peaks"][1] == [15, 100, 5, -3, -4, 0]
    assert a["profile"]["peaks"][2][5] == 2
    assert not a["constant_xy"]
    assert wells["B"]["well_points"][0]["max_m"] < 1.0e-9
    assert "井点同测深位置差异" in wells["A"]["flags"]
    assert "井点超出轨迹范围" in wells["A"]["flags"]
    assert str(src) not in json.dumps(result, allow_nan=False, ensure_ascii=False)
    assert before == {
        p: (digest(p), p.stat().st_mtime_ns) for p in tmp_path.rglob("*") if p.is_file()
    }


def test_point_check_different_coordinates_encodings_order_and_unmatched_only(tmp_path):
    src, out = build(tmp_path, {"井1": "0 0 0\n100 0 0\n"}, chinese=True)
    h = _POINT_HEADER.replace("X\nY\nZ\nMD\nWell", "Well\nMD\nY\nX\nZ")
    (src / "甲.ptw").write_text(
        h + ' "井1" 101 130 0 -51 6\n井1 110 130 0 -60 7', encoding="utf-16"
    )
    (src / "乙.txt").write_text(h + ' "井1" 100 130 0 -50 6', encoding="gb18030")
    (src / "另.dat").write_text(h + ' "井2" 500 90 0 1 6', encoding="utf8")
    res = audit_surveys(src, out)
    p = res["point_check"]
    assert len(p["files"]) == 3 and p["wells"] == 1 and p["unmatched"] == 1
    assert p["outside"] == 2 and p["matched"] == 1 and p["above"] == 0
    assert all(f["x_shift_m"] == 0 for f in p["files"])
    details = {f["file"]: f for f in by_name(res)["井1"]["well_points"]}
    assert details["甲.ptw"]["constant_xy"] and "max_m" not in details["甲.ptw"]
    assert details["乙.txt"]["max_m"] == 0 and details["乙.txt"]["profile"] is None


@pytest.mark.parametrize(
    "old,new",
    [
        ("VERSION 1", "VERSION 2"),
        ("depth: m", "depth: ft"),
        ("X and Y direction: m", "X and Y direction: km"),
        ("# Unit in depth: m", ""),
        ("# Unit in depth: m", "# Unit in depth: m\n# Unit in depth: m"),
        ("Dip angle", "Z"),
        ("MD\n", "TVDSS\n"),
        ("END HEADER", ""),
        ("50 0 A 2", "50 -1 A 2"),
        ("50 0 A 2", "inf 0 A 2"),
        ("50 0 A 2", "50 0 A"),
        ("50 0 A 2", '50 0 "A 2'),
        ("50 0 A 2", "50 0 A 2\n0 130 49 1 A 4"),
    ],
)
def test_invalid_point_file_cannot_hide_survey_or_pollute_other_points(
    tmp_path, old, new
):
    src, out = build(tmp_path, {"A": "0 0 0\n100 0 0\n"})
    valid = _POINT_HEADER + "21000000 130 50 0 A 2"
    (src / "bad.txt").write_text(valid.replace(old, new), encoding="utf8")
    (src / "ok.dat").write_text(valid, encoding="utf8")
    res = audit_surveys(src, out)
    p = res["point_check"]
    assert p["matched"] == 1 and p["rows"] == 1 and p["issues"][0].startswith("bad.txt")
    assert [f["file"] for f in p["files"]] == ["ok.dat"]
    assert res["summary"]["trajectories"] == 1


def test_point_bins_are_bounded_and_preserve_actual_peak_and_empty_depth_ranges(
    tmp_path,
):
    src, out = build(tmp_path, {"A": "0 0 0\n300 0 0\n"})
    rows = [f"0 130 {50 - i} {i} A 3" for i in range(101)]
    rows[71] = "0 150 -21 71 A 6"
    rows.append("0 130 -240 290 A 7")
    (src / "pts").write_text(_POINT_HEADER + "\n".join(rows), encoding="utf8")
    res = audit_surveys(src, out)
    row = by_name(res)["A"]["well_points"][0]
    bins = row["profile"]["peaks"]
    assert len(bins) == 32 and bins[20] is None
    assert [84, 71, 20, 0, -20, 0] in bins
    assert row["range"] == {"from_md": 0, "to_md": 290}
    assert row["max_line"] == 84 and row["max_md"] == 71
