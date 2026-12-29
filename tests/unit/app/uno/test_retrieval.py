# -*- coding: utf-8 -*-
"""Regression coverage for offline search of local expert memory."""

import os
from datetime import datetime, timezone
from pathlib import Path
from threading import Event

import pytest

import qwenpaw
from plugins.bundle.uno.core import memory_file, retrieval_memory
from plugins.bundle.uno.core.memory_file import (
    _HEADER_BYTES,
    _header,
    _read_prefix,
    _remaining,
)
from plugins.bundle.uno.core.models import Evidence
from plugins.bundle.uno.core.retrieval import plan_query, ranked, safe_text
from plugins.bundle.uno.core.retrieval_memory import search_memory


def _write(folder, relative, content):
    path = folder / relative
    path.parent.mkdir(exist_ok=True, parents=True)
    path.write_text(content, encoding="utf-8")
    return path


def _search(folder, phrase="", *, roots=("memory", "digest"), stop=None):
    return search_memory(
        folder,
        roots,
        plan_query(phrase),
        owner="alice",
        agent_id="lab",
        agent_name="Lab",
        stop=stop or Event(),
    )


def test_mixed_questions_identifiers_and_deterministic_ordering():
    query = plan_query("请问上次讨论过的 版本升级 回滚怎么做？")
    assert set(query.anchors) == {"版本升级", "回滚"}
    assert query.score("版本升级需要回滚") > query.score("版本升级")
    assert query.score("无关") == 0
    assert plan_query("请查一下 ｖ２．３ API_KEY").anchors == (
        "api_key",
        "v2.3",
    )
    assert plan_query("How did we deploy Uno?").terms == ("deploy", "uno")
    assert plan_query("中").score("中文") == 1
    assert not plan_query("").anchors
    assert len(plan_query(" ".join(str(i) for i in range(100))).anchors) <= 3

    def item(agent_id, text, updated):
        return Evidence(
            kind="memory",
            title=text,
            agent_id=agent_id,
            agent_name=agent_id,
            updated_at=updated,
            score=query.score(text),
        )

    first = item("lab", query.phrase, 1)
    second = item("lab", "版本升级需要回滚", 2)
    third = item("design", "版本升级", 3)
    pool = [third, second, first]
    assert ranked(pool, 2, search=True) == [first, second]
    assert ranked(pool, 2, search=False) == [third, second]


@pytest.mark.parametrize(
    "prefix",
    ["password=", "Bearer ", "密钥是", "Authorization: Basic "],
)
def test_redaction_precedes_context_window(prefix, tmp_path):
    secret = "X" * 300
    line = f"public {prefix}{secret} 正常记录 needle"
    excerpt = plan_query("needle").excerpt(line)
    assert "needle" in excerpt and "XXX" not in excerpt
    assert "XXX" not in safe_text(line)
    _write(tmp_path, "MEMORY.md", line)
    assert _search(tmp_path, "needle").items[0].excerpt == excerpt
    assert not _search(tmp_path, "XXX").items


def test_shipped_templates_and_headings_are_not_recent_notes(tmp_path):
    templates = Path(qwenpaw.__file__).parent / "agents" / "md_files"
    examples = list(templates.glob("*/MEMORY.md"))
    assert examples
    for example in examples:
        boilerplate = example.read_text(encoding="utf-8")
        _write(tmp_path, "MEMORY.md", boilerplate)
        assert not _search(tmp_path).items
        _write(
            tmp_path,
            "MEMORY.md",
            boilerplate + "\n- Release Friday\n# Decisions\n<!-- hidden -->\n",
        )
        (note,) = _search(tmp_path).items
        assert note.path == "MEMORY.md"
        assert note.excerpt == "- Release Friday"


def test_authorized_notes_use_real_line_numbers_and_no_private_headers(
    tmp_path,
):
    _write(tmp_path, "MEMORY.md", "# Notes\n- needle first")
    _write(
        tmp_path,
        "memory/nested/one.md",
        '---\n"user_id": "alice"\nchannel: console\n---\n\nneedle second',
    )
    _write(
        tmp_path,
        "digest/two.md",
        "---\nuser_id: default\n---\nneedle third",
    )
    restricted = [
        '"user_id": "other"',
        "'channel': 'mail'",
        "app_id: A",
        "user_id: [alice]",
        "user_id: other\nuser_id: alice",
        "<<: {user_id: other}",
        "not: [yaml",
        "pawapp: true",
        "metadata: {user_id: other}",
        "people: [{channel: mail}]",
        "recursive: &recursive [*recursive]",
    ]
    for i, header in enumerate(restricted):
        _write(tmp_path, f"memory/{i}.md", f"---\n{header}\n---\nneedle")
    for other in [
        "memory/.private.md",
        "memory/imports/external.md",
        "digest/.hidden/hint.md",
        "skills/README.md",
        "memory/README.txt",
    ]:
        _write(tmp_path, other, "needle")
    _write(tmp_path, "memory/header.md", "---\nname: needle\n---\nsafe")
    _write(tmp_path, "memory/truncated.md", "---\nneedle")
    # Exercise the actual PEM header without storing a PEM block in Git.
    kind = "PRIVATE KEY"
    marker = f"-----BEGIN {kind}-----"
    _write(tmp_path, "digest/key.md", f"{marker}\nneedle")
    _write(tmp_path, "memory/comment.md", "<!--\nneedle\n-->")
    _write(
        tmp_path,
        "memory/leading.md",
        "\n\n---\nuser_id: other\n---\nneedle",
    )
    result = _search(tmp_path, "needle")
    assert not result.limited and not result.failed
    assert {(item.path, item.line) for item in result.items} == {
        ("MEMORY.md", 2),
        ("memory/nested/one.md", 6),
        ("digest/two.md", 4),
    }
    assert all(item.kind == "memory" for item in result.items)
    assert all(
        item.updated_at and item.updated_at > 0 for item in result.items
    )
    assert all(item.agent_id == "lab" for item in result.items)
    blocked = _search(tmp_path, "needle", roots=("skills", "sessions"))
    assert blocked.failed and [i.path for i in blocked.items] == ["MEMORY.md"]


def test_aliased_missing_invalid_and_large_notes_are_contained(
    tmp_path,
    monkeypatch,
):
    valid = _write(tmp_path, "memory/good.md", "needle")
    private = _write(tmp_path, "private/password.md", "needle private")
    valid.with_name("link.md").hardlink_to(private)
    _write(tmp_path, "digest/large.md", "needle" * 200)
    _write(tmp_path, "digest/null.md", "needle\0")
    _write(tmp_path, "digest/bad.md", "").write_bytes(b"needle\xff")
    monkeypatch.setattr(retrieval_memory, "_MAX_FILE_BYTES", 256)
    result = _search(
        tmp_path,
        "needle",
        roots=(
            "memory",
            "digest",
            "../private",
            "memory/../private",
            "C:/private",
        ),
    )
    assert result.failed and result.limited
    assert [i.path for i in result.items] == ["memory/good.md"]
    assert not _search(tmp_path, "needle", roots=()).items
    stop = Event()
    stop.set()
    assert not _search(tmp_path, "needle", stop=stop).items


def test_bounded_memory_scan_keeps_primary_and_deduplicates_roots(
    tmp_path,
    monkeypatch,
):
    _write(tmp_path, "MEMORY.md", "# Heading\nImportant decision")
    _write(tmp_path, "memory/a/b/c/d/e/f/too-deep.md", "ignored")
    _write(tmp_path, "memory/sub/1.md", "first")
    _write(tmp_path, "memory/sub/2.md", "second")
    result = _search(tmp_path, roots=("memory", "memory/sub"))
    assert result.limited and not result.failed
    assert {i.path for i in result.items} == {
        "MEMORY.md",
        "memory/sub/1.md",
        "memory/sub/2.md",
    }
    monkeypatch.setattr(retrieval_memory, "_MAX_FILES", 1)
    restricted = _search(tmp_path, roots=("memory", "memory/sub"))
    assert restricted.limited
    assert [i.path for i in restricted.items] == ["MEMORY.md"]


def test_large_relevance_tie_keeps_exact_matches_and_varies_sources():
    def item(agent, kind, stamp, score=1.0):
        return Evidence(
            agent_id=agent,
            agent_name=agent,
            kind=kind,
            title="模型",
            score=score,
            updated_at=stamp,
        )

    crowded = [item("busy", "memory", 1000 + n) for n in range(100)]
    crowded += [item(f"small-{n}", "memory", 500 + n) for n in range(12)]
    crowded += [item("busy", "message", 200 + n) for n in range(20)]
    crowded += [
        item("small-0", "task", 120),
        item("small-0", "message", 110),
        item("small-1", "chat", 100),
        item("partial", "chat", 9999, 0.95),
    ]
    page = ranked(crowded, 40, search=True)
    assert page[0].agent_id == "busy" and page[0].updated_at == 1099
    assert {item.kind for item in page[:4]} == {
        "message",
        "memory",
        "chat",
        "task",
    }
    assert len({item.agent_id for item in page[:12]}) >= 10
    assert all(item.score == 1 for item in page)
    assert ranked(crowded, 12, search=True) == page[:12]
    assert ranked(list(reversed(crowded)), 12, search=True) == page[:12]


def test_long_punctuated_runs_and_truncated_quoted_secrets():
    value = "public " + "x-" * 120000 + " needle remains"
    assert (
        plan_query("needle").excerpt(value)
        == "public [REDACTED] needle remains"
    )
    secret = 'password="' + "private data " * 300 + '"'
    assert "private" not in safe_text(secret)
    long_chinese = "常规内容" * 3000 + "最后记录"
    assert "最后记录" in plan_query("最后记录").excerpt(long_chinese)


@pytest.mark.parametrize(
    "phrase,other",
    [
        ("青禾-2 机组", "青禾-20 机组"),
        ("青禾2", "青禾20"),
        ("A2", "AA2"),
        ("A2", "A2.3"),
        ("ex", "example"),
        ("雁塔一标主变", "雁塔二标主变"),
        ("柳川东区钢筋", "柳川西区钢筋"),
    ],
)
def test_numbered_projects_and_explicit_sections_do_not_collide(phrase, other):
    query = plan_query(phrase)
    assert query.score(phrase) == 1
    assert not query.score(other)
    text = other + " " + "填充文字" * 110 + " " + phrase + " 已复测"
    assert "已复测" in query.excerpt(text)


def test_multi_line_memory_has_bounded_unique_hits_and_real_lines(tmp_path):
    path = _write(
        tmp_path,
        "MEMORY.md",
        "---\nuser_id: alice\n---\n# 北港\n- 北港 甲稿\n"
        "- 北港 乙稿\n* 北港 甲稿\n- 北港 丙稿\n"
        "<!-- 北港 隐藏 -->\n",
    )
    for query in ("", "北港"):
        result = _search(tmp_path, query)
        assert not result.limited
        assert [i.line for i in result.items] == [8, 7, 6]
        assert all(i.path == "MEMORY.md" for i in result.items)
    path.write_text(
        path.read_text(encoding="utf-8") + "- 北港 丁稿\n",
        encoding="utf-8",
    )
    for query in ("", "北港"):
        result = _search(tmp_path, query)
        assert result.limited
        assert [i.line for i in result.items] == [10, 8, 7]


def test_memory_keeps_strongest_hit_then_spreads_equal_hits_by_file(tmp_path):
    _write(tmp_path, "MEMORY.md", "north port\nnorth 1\nnorth 2\nnorth 3\n")
    result = _search(tmp_path, "north port")
    assert result.limited
    assert [item.line for item in result.items] == [1, 4, 3]
    _write(tmp_path, "memory/note.md", "north 4\nnorth 5\n")
    result = _search(tmp_path, "north")
    other = result.items[0].model_copy(update={"agent_id": "audit"})
    selected = ranked(result.items + [other], 3, search=True)
    assert {(i.agent_id, i.path) for i in selected} == {
        ("lab", "MEMORY.md"),
        ("lab", "memory/note.md"),
        ("audit", other.path),
    }


def test_reme_day_index_hides_all_generated_descriptions_but_not_handwritten(
    tmp_path,
):
    _write(
        tmp_path,
        "memory/2026-12-24.md",
        "---\nname: '2026-12-24'\ndescription: 1 note(s) today.\n---\n"
        "手写摘要\n<!-- notes:auto -->\n"
        "- [[memory/2026-12-24/other.md]] name: 保密 description: 其他会话资料\n"
        "<!-- /notes:auto -->\n手写结论\n"
        "<!-- notes:auto -->\n保密，索引未正常关闭。",
    )
    for query in ("", "手写"):
        hits = _search(tmp_path, query)
        assert not hits.limited and not hits.failed
        assert [(i.line, i.excerpt) for i in hits.items] == [
            (9, "手写结论"),
            (5, "手写摘要"),
        ]
    assert not _search(tmp_path, "保密").items
    assert not _search(tmp_path, "资料").items


@pytest.mark.parametrize(
    "content",
    [
        "-----\nsession_id: unknown\n-----\nPrivate",
        "+++\nsession_id = 'unknown'\n+++\nPrivate",
        '{\n"session_id":"unknown"\n}\nPrivate',
        "<!-- /notes:auto -->\nPrivate",
        "Private\n<!-- notes:auto --> extra data\nPrivate",
    ],
)
def test_reme_malformed_indexes_and_unverified_headers_are_not_text(
    tmp_path,
    content,
):
    _write(tmp_path, "memory/note.md", content)
    assert not _search(tmp_path).items
    assert not _search(tmp_path, "Private").items


def test_only_authorized_notes_read_beyond_owner_metadata(
    tmp_path,
    monkeypatch,
):
    bodies = []

    def capture(stream, length):
        data = _remaining(stream, length)
        bodies.append(data)
        return data

    monkeypatch.setattr(memory_file, "_remaining", capture)
    path = _write(tmp_path, "memory/record.md", "")
    for header in [
        "user_id: other",
        "user_id: alice\nchannel: mail",
        "metadata: {app_id: archive}",
        "user_id: alice\nuser_id: other",
        "session_id: qpsid_sha256_" + "d" * 64,
        "session_id: invalid",
    ]:
        # Deliberately invalid UTF-8 after the header distinguishes early
        # refusal from filtering after decoding the entire file.
        path.write_bytes(
            f"\ufeff\r\n---\r\n{header}\r\n---\r\n".encode() + b"\xff" * 8000,
        )
        result = _search(tmp_path, "needle")
        assert not result.failed and not result.items
        assert not bodies
    path.write_bytes(b"---\nuser_id: alice\n---\nneedle")
    (hit,) = _search(tmp_path, "needle").items
    assert hit.line == 4 and bodies == [b"needle"]


def test_deferred_authorization_checks_binding_before_body(
    tmp_path,
    monkeypatch,
):
    sid = "qpsid_sha256_" + "0" * 64
    binding = retrieval_memory.SessionBinding(
        "chat-one",
        datetime(2019, 1, 1, tzinfo=timezone.utc),
    )
    path = _write(
        tmp_path,
        "memory/daily.md",
        f"---\nsession_id: {sid}\n---\nneedle",
    )
    completed = []

    def capture(stream, length):
        completed.append(length)
        return _remaining(stream, length)

    monkeypatch.setattr(memory_file, "_remaining", capture)
    first = _search(tmp_path, "needle")
    assert path in first.pending and not first.items and not completed
    for available in (False, True):
        resolved = retrieval_memory.MemoryAccess(
            resolve=lambda active=available: {sid: binding} if active else {},
            pending=first.pending,
        )
        authorized = search_memory(
            tmp_path,
            ("memory",),
            plan_query("needle"),
            owner="alice",
            agent_id="lab",
            agent_name="Lab",
            stop=Event(),
            access=resolved,
        )
        assert len(authorized.items) == int(available)
        assert len(completed) == int(available)
    assert authorized.items[0].chat_id == "chat-one"


def test_header_stream_does_not_follow_file_replacement(tmp_path):
    path = _write(tmp_path, "memory/note.md", "needle")
    original = path.stat()
    _write(tmp_path, "other.md", "secret").replace(path)
    with pytest.raises(ValueError, match="changed on open"):
        memory_file.read_permitted(path, tmp_path, original, 500, lambda _: 1)

    def extend(_):
        with path.open("ab") as target:
            target.write(b"edited")
        return 1

    with pytest.raises((ValueError, OSError)):
        memory_file.read_permitted(path, tmp_path, path.stat(), 500, extend)
    path.unlink()
    assert not path.exists()


@pytest.mark.parametrize(
    "separator",
    ["\n", "\r", "\r\n", "\u0085", "\u2028", "\u2029", "\v", "\x1d"],
)
def test_restricted_header_stops_before_body(tmp_path, monkeypatch, separator):
    path = tmp_path / "MEMORY.md"
    header = separator.join(("\ufeff", " ---", 'user_id: "other"', "----", ""))
    path.write_bytes(header.encode() + b"private payload\xff")
    positions = []

    def observe(stream, *args, **kwargs):
        prefix = _header(stream, *args, **kwargs)
        positions.append(
            (len(prefix), os.lseek(stream.fileno(), 0, os.SEEK_CUR)),
        )
        return prefix

    monkeypatch.setattr(memory_file, "_header", observe)
    result = _search(tmp_path)
    assert not (result.items or result.failed)
    boundary = len(header.encode()) - int(separator == "\r\n")
    assert positions == [(boundary, boundary)]
    path.write_bytes(header.replace("other", "alice").encode() + b"needle")
    assert _search(tmp_path, "needle").items[0].line == 5


@pytest.mark.parametrize(
    ("prefix", "line"),
    [
        ("x" * 42013, 1),
        ("长" * 24004, 1),
        ("- " + "长" * 14000, 1),
        ("# " + "长" * 14000 + "\n", 2),
        ("\n" * 161, 162),
    ],
    # Keep PYTEST_CURRENT_TEST within Windows' environment variable limit.
    ids=["ascii", "cjk", "cjk-list-item", "cjk-heading", "blank-lines"],
)
def test_long_first_line_is_searchable(tmp_path, prefix, line):
    _write(tmp_path, "MEMORY.md", prefix + " needle")
    result = _search(tmp_path, "needle")
    assert result.items[0].line == line
    assert "needle" in result.items[0].excerpt
    assert not result.limited and not result.failed


def test_header_budget_and_cancellation_are_bounded(tmp_path, monkeypatch):
    path = _write(
        tmp_path,
        "MEMORY.md",
        "---\n" + "x" * 41000 + "\n---\nneedle",
    )
    result = _search(tmp_path, "needle")
    assert result.limited and not result.failed and not result.items
    path.write_bytes(b"---\nuser_id: alice\n---\nneedle")
    stop = Event()

    def decide(_):
        stop.set()
        return 1

    with path.open("rb") as stream, pytest.raises(ValueError):
        _remaining(stream, -1)
    assert stream.closed

    def forbid(*_):
        pytest.fail("Unexpected body read")

    monkeypatch.setattr(memory_file, "_remaining", forbid)
    assert (
        memory_file.read_permitted(
            path,
            tmp_path,
            path.stat(),
            128,
            decide,
            stop,
        )
        is None
    )


def test_pending_note_rechecks_owner_and_content(tmp_path):
    sid = "qpsid_sha256_" + "a" * 64
    path = _write(
        tmp_path,
        "memory/record.md",
        f"---\nuser_id: alice\nsession_id: {sid}\n---\nneedle",
    )
    result = _search(tmp_path, "needle")
    record = result.pending[path]
    binding = retrieval_memory.SessionBinding(
        "chat",
        datetime(2019, 1, 1, tzinfo=timezone.utc),
    )
    access = retrieval_memory.MemoryAccess(
        resolve=lambda: {sid: binding},
        pending=result.pending,
    )
    assert (
        access.read_note(tmp_path, "other", path, record.info, result) is None
    )
    path.write_bytes(path.read_bytes().replace(b"alice", b"other"))
    info = record.info
    os.utime(path, ns=(info.st_atime_ns, info.st_mtime_ns))
    assert (
        access.read_note(tmp_path, "alice", path, path.stat(), result) is None
    )


def test_invalid_day_preserves_other_authorized_notes(tmp_path):
    sid = "qpsid_sha256_" + "b" * 64
    for day in ("2020-02-29", "2026-02-31"):
        _write(
            tmp_path,
            f"memory/{day}/daily.md",
            f"---\nsession_id: {sid}\n---\nneedle {day}",
        )
    first = _search(tmp_path, "needle")
    assert len(first.pending) == 2
    binding = retrieval_memory.SessionBinding(
        "chat",
        datetime(2019, 1, 1, tzinfo=timezone.utc),
    )
    result = search_memory(
        tmp_path,
        ("memory",),
        plan_query("needle"),
        owner="alice",
        agent_id="lab",
        agent_name="Lab",
        stop=Event(),
        access=retrieval_memory.MemoryAccess(
            resolve=lambda: {sid: binding},
            pending=first.pending,
        ),
    )
    assert [item.excerpt for item in result.items] == ["needle 2020-02-29"]


def test_recheck_new_owner_header_stops_before_body(tmp_path, monkeypatch):
    path = _write(
        tmp_path,
        "MEMORY.md",
        "---\nuser_id: alice\n---\nneedle original",
    )
    result = _search(tmp_path, "needle")
    assert len(result.items) == 1
    assert retrieval_memory.verify_notes(tmp_path, (), result.revisions)
    info = path.stat()
    path.write_bytes(path.read_bytes().replace(b"alice", b"other"))
    os.utime(path, ns=(info.st_atime_ns, info.st_mtime_ns))

    def forbid(*_):
        pytest.fail("The owner changed before body recheck")

    monkeypatch.setattr(memory_file, "_remaining", forbid)
    assert not retrieval_memory.verify_notes(tmp_path, (), result.revisions)


def test_streaming_boundaries_across_utf8_sequences_and_padding(tmp_path):
    path = tmp_path / "MEMORY.md"
    for n in range(12):
        for ending in ["\n", "\r", "\u0085", "\u2028", "\u2029"]:
            for close in ["---", "  ---- ", "\u3000---\t"]:
                header = (
                    "\ufeff\n  ---\nuser_id: other\nlabel: "
                    + "x" * n
                    + "跨"
                    + ending
                    + close
                    + ending
                ).encode()
                path.write_bytes(header + b"private text")
                prefixes = []
                assert (
                    memory_file.read_permitted(
                        path,
                        tmp_path,
                        path.stat(),
                        1024,
                        prefixes.append,
                    )
                    is None
                )
                assert prefixes == [header]


@pytest.mark.parametrize(
    ("question", "right", "wrong"),
    [
        ("青山孔隙度", "青山项目，孔隙度为 21%", "白塔项目，孔隙度为 21%"),
        ("A2井压力", "A2井压力 9.2 MPa", "A20井压力 7.1 MPa"),
        ("青山项目的压力", "青山项目实测压力：7 MPa", "青山项目温度为 7 ℃"),
        ("41号井含水率", "41号井含水率是 78%", "141号井含水率是 79%"),
        ("松柏工期", "松柏项目工期约为 31 天", "松柏项目工期尚未确定，预算为 5 万"),
        ("白塔项目孔隙度", "白塔项目孔隙度 11%", "白塔项目，青山项目孔隙度 22%"),
        ("蓝桥的成本", "蓝桥的成本为 5 万", "蓝桥的成本为 5 万吗？"),
    ],
)
def test_value_queries_require_a_bound_numeric_reading(question, right, wrong):
    query = plan_query(question, numeric=True)
    assert query.score(right) == 1 and not query.score(wrong)
    assert query.excerpt(right) and not query.excerpt(wrong)
    assert query.score(query.excerpt("前文" * 1000 + "。" + right)) == 1


@pytest.mark.parametrize(
    "table",
    [
        "项目 | 压力 (MPa)\n--- | ---\nA20 | 3",
        "指标 | 压力 (MPa)\n--- | ---\nA2 | 3",
        "项目 | 温度 (°C)\n--- | ---\nA2 | 3",
        "项目 | 压力 | 压力 (psi)\n--- | --- | ---\nA2 | 3 | 4",
        "项目 | 井号 | 压力\n--- | --- | ---\nA2 | B4 | 3",
        "项目 | 压力 (MPa)\n--- | ---\nA2 | 3 kPa",
        "项目 | 压力\n--- | ---\nA2 | 3–7 MPa",
        "项目 | 压力\n--- | ---\nA2 | 3 MPa？",
        "项目 | 压力\n--- | ---\nA2 | 待复核",
        "项目 | 压力\n--- | ---\nA2 | 3 MPa | 其他",
        "项目 | 压力\n--- | ---\n\nA2 | 3 MPa",
        "项目 | 压力\nA2 | 3 MPa",
        "```markdown\n项目 | 压力\n--- | ---\nA2 | 3 MPa\n```",
        "<!--\n项目 | 压力\n--- | ---\nA2 | 3 MPa\n-->",
    ],
)
def test_numeric_table_rejects_uncertain_or_hidden_readings(table):
    query = plan_query("A2的压力", numeric=True)
    assert not query.score(table)
    assert not query.excerpt(table)


def test_numeric_table_keeps_recent_lines_unit_and_source_scope(tmp_path):
    query = plan_query("A2的压力", numeric=True)
    stop = Event()
    _write(
        tmp_path,
        "MEMORY.md",
        "项目 | 压力（MPa） | 备注\n--- | ---: | ---\n"
        + "".join(f"Ａ２ | {i} | unrelated details\n" for i in range(30))
        + "A2 | 29 | unrelated details\n",
    )
    _write(
        tmp_path,
        "memory/other.md",
        "---\nuser_id: bob\n---\n项目 | 压力\n--- | ---\nA2 | 99 MPa",
    )
    result = search_memory(
        tmp_path,
        ("memory",),
        query,
        owner="alice",
        agent_id="lab",
        agent_name="Lab",
        stop=stop,
    )
    assert result.limited and not result.failed
    assert [item.line for item in result.items] == [33, 31, 30]
    assert {item.path for item in result.items} == {"MEMORY.md"}
    for item in result.items:
        assert "MPa" in item.excerpt and query.score(item.excerpt) == 1
        assert "unrelated" not in item.excerpt
    rows = ["项目 | 压力", "--- | ---", "A2 | 10 MPa"]
    assert list(query.table_hits(rows, stop=stop))
    stop.set()
    assert not list(query.table_hits(rows, stop=stop))


def test_numeric_table_reports_overflow_only_for_distinct_readings():
    q = plan_query("青山项目的压力", numeric=True)
    table = "项目 | 压力 (MPa)\n--- | ---\n"
    body = "".join(f"青山项目 | {p}\n" for p in (13, 15, 12, 15))
    excerpt, limited = q.value_excerpt(table + body)
    assert not limited
    assert all(f"| {p} |" in excerpt for p in (13, 15, 12))
    assert q.value_excerpt(table + body + "青山项目 | 8\n") == (excerpt, True)


def test_long_whitespace_is_not_a_number_or_a_cross_paragraph_link():
    query = plan_query("青山孔隙度", numeric=True)
    assert not query.excerpt("青山项目孔隙度" + " " * 80000 + "未记录")
    assert not query.excerpt("青山项目\n\n孔隙度为 13%")


@pytest.mark.parametrize("mode", ["stream", "view", "unsupported"])
def test_header_access_paths_copy_only_metadata(tmp_path, monkeypatch, mode):
    path = tmp_path / "MEMORY.md"
    header = "\ufeff---\nname: 复核\nuser_id: other\n---\n".encode()
    path.write_bytes(header + b"\xff" * 60000)
    views = []
    calls = []
    original = memory_file.mmap

    def create(fd, length, *, access):
        assert length == _HEADER_BYTES
        assert access == memory_file.ACCESS_READ
        calls.append(length)
        if mode == "unsupported":
            raise OSError("This filesystem cannot map files")
        view = original(fd, length, access=access)
        views.append(view)
        return view

    def scan(source, size, stop):
        data = _read_prefix(source, size, stop)
        assert data == header
        assert source.tell() == len(header)
        return data

    def refuse(prefix):
        assert prefix == header
        assert all(view.closed for view in views)

    monkeypatch.setattr(memory_file, "_WINDOWS_VIEW", mode != "stream")
    monkeypatch.setattr(memory_file, "mmap", create)
    monkeypatch.setattr(memory_file, "_read_prefix", scan)
    result = memory_file.read_permitted(
        path,
        tmp_path,
        path.stat(),
        65536,
        refuse,
    )
    assert result is None
    assert len(calls) == int(mode != "stream")
    assert len(views) == int(mode == "view")
    path.unlink()


def test_changed_note_stops_before_body_after_authorization(
    tmp_path,
    monkeypatch,
):
    path = tmp_path / "MEMORY.md"
    path.write_bytes(b"---\nuser_id: alice\n---\nneedle")

    def change(prefix):
        assert prefix == b"---\nuser_id: alice\n---\n"
        path.write_bytes(b"---\nuser_id: other\n---\nprivate")
        return 1

    def forbid(*_):
        pytest.fail("The file changed while loading session ownership")

    monkeypatch.setattr(memory_file, "_remaining", forbid)
    with pytest.raises(ValueError, match="during authorization"):
        memory_file.read_permitted(path, tmp_path, path.stat(), 1024, change)


@pytest.mark.parametrize("accelerated", [True, False])
def test_header_loaders_enforce_identical_scope(
    tmp_path,
    monkeypatch,
    accelerated,
):
    yaml = retrieval_memory.yaml
    if not accelerated:
        monkeypatch.delattr(yaml, "CBaseLoader", raising=False)
    loaders = []
    compose = yaml.compose

    def record(text, *, Loader):
        loaders.append(Loader)
        return compose(text, Loader=Loader)

    monkeypatch.setattr(yaml, "compose", record)
    path = tmp_path / "MEMORY.md"
    path.write_bytes(b"---\nname: local-1\nuser_id: 'alice'\n---\nneedle")
    result = _search(tmp_path, "needle")
    assert [item.line for item in result.items] == [5]
    assert loaders == [getattr(yaml, "CBaseLoader", yaml.BaseLoader)]
    for denied in [
        "user_id: alice\nchannel: mail",
        "user_id: alice\nuser_id: other",
        'user_id: alice\n"channel": mail',
        "name: active\nmetadata: {user_id: other}",
        "name: active\n\ufeffuser_id: other",
        'name: active\n"\\uFEFFuser_id": other',
        "name: active\x00\nchannel: mail",
        "name: active\nchannel:\tconsole",
        "name: active\nrefs: &cycle [*cycle]",
        "name: active\nmissing: [",
    ]:
        path.write_bytes(f"---\n{denied}\n---\n".encode() + b"\xff")
        rejected = _search(tmp_path, "needle")
        assert not (rejected.items or rejected.pending or rejected.failed)
    assert loaders[-1] == yaml.BaseLoader
