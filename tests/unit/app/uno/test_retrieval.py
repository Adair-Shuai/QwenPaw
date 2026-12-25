# -*- coding: utf-8 -*-
"""Regression coverage for offline search of local expert memory."""

from pathlib import Path
from threading import Event

import pytest

import qwenpaw
from plugins.bundle.uno.core import retrieval_memory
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
