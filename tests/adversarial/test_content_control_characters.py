"""Plants for the control-character rule of the content-standards guard (requirement RP-033, issue 164).

On 2026-10-22 a string written through a shell turned the backslash sequences of ``varphi``, ``frac``, ``top``, ``beta`` and of a
word starting with ``a`` into a vertical tab, a form feed, a tab, a backspace and a bell in a CHANGELOG and in a document; the
files stayed valid UTF-8 and no guard saw them. Each slip is planted below in a throwaway git copy of the guard, and the guard
is run as CI runs it. The planted characters are built with ``chr(...)`` so that this file holds none of them (the guard scans
the tests too)."""

from __future__ import annotations

import hashlib
import sys
import subprocess
from pathlib import Path

import pytest
from planting import ROOT, git_commit, guard, make_tree

OK = "check_content_standards: OK"
VT, FF, TAB, BS, BEL, DEL = chr(0x0B), chr(0x0C), chr(0x09), chr(0x08), chr(0x07), chr(0x7F)
C1 = chr(0x9B)  # a C1 control (CSI)


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    return make_tree(tmp_path / "repo", "scripts/check_content_standards.py", "VERSION")


def put(repo: Path, rel: str, text: str) -> None:
    """Write bytes as given (no newline translation), so a CRLF file stays CRLF."""
    path = repo / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(text.encode("utf-8"))


def track(repo: Path) -> None:
    if not (repo / ".git").exists():
        git_commit(repo)
    subprocess.run(["git", "add", "-A"], cwd=repo, check=True, capture_output=True)


def run(repo: Path) -> subprocess.CompletedProcess:
    track(repo)
    return guard(repo, "check_content_standards.py")


# ---- the five slips and the two other classes, each named with file, line, column and code point

SLIPS = [
    ("vertical tab", VT, "U+000B", "docs/a.md"),
    ("form feed", FF, "U+000C", "docs/a.md"),
    ("backspace", BS, "U+0008", "docs/a.md"),
    ("bell", BEL, "U+0007", "docs/a.md"),
    ("tab after text", TAB, "U+0009", "docs/a.md"),
]


@pytest.mark.parametrize(("name", "ch", "code", "rel"), SLIPS)
def test_each_shell_slip_in_markdown_fails_with_file_line_column_and_code_point(repo: Path, name: str, ch: str, code: str, rel: str) -> None:
    put(repo, rel, f"# Title\n\nclean line\nthe {ch}frac of {name}\n")
    r = run(repo)
    assert r.returncode == 1, r.stdout
    assert f"{rel}:4:5" in r.stdout and code in r.stdout, r.stdout


def test_a_c1_control_in_a_latex_file_fails(repo: Path) -> None:
    put(repo, "paper/m.tex", f"\\section{{A}}\nvalue {C1} here\n")
    r = run(repo)
    assert r.returncode == 1 and "paper/m.tex:2:7" in r.stdout and "U+009B" in r.stdout, r.stdout


def test_delete_in_a_json_file_fails(repo: Path) -> None:
    put(repo, "data/x.json", f'{{"a": "b{DEL}c"}}\n')
    r = run(repo)
    assert r.returncode == 1 and "data/x.json:1:9" in r.stdout and "U+007F" in r.stdout, r.stdout


def test_a_nul_in_a_text_file_fails(repo: Path) -> None:
    put(repo, "notes.txt", f"a{chr(0)}b\n")
    r = run(repo)
    assert r.returncode == 1 and "notes.txt:1:2" in r.stdout and "U+0000" in r.stdout, r.stdout


def test_every_hit_is_printed_not_only_the_first(repo: Path) -> None:
    put(repo, "a.md", f"one{VT}\ntwo{FF}\nthree{BEL}\n")
    put(repo, "b.md", f"x{BS}\n")
    out = run(repo).stdout
    for needle in ("a.md:1:4", "a.md:2:4", "a.md:3:6", "b.md:1:2", "U+000B", "U+000C", "U+0007", "U+0008"):
        assert needle in out, out


def test_a_vertical_tab_does_not_shift_the_line_numbers_after_it(repo: Path) -> None:
    """str.splitlines() treats a vertical tab and a form feed as line ends; an editor does not, so the line must not move."""
    put(repo, "a.md", f"first{VT}second\nthird\nfourth{BEL}\n")
    out = run(repo).stdout
    assert "a.md:1:6" in out and "a.md:3:7" in out, out


# ---- the tab rule: leading indentation passes everywhere, a tab after the first non-blank character fails in prose and source

@pytest.mark.parametrize("rel", ["a.md", "a.tex", "a.txt", "a.json", "a.yml", "a.toml", "a.py", "a.ts", "a.sh", "a.csv"])
def test_a_tab_after_text_fails_in_prose_data_and_source_files(repo: Path, rel: str) -> None:
    put(repo, rel, f"x\nab{TAB}cd\n")
    r = run(repo)
    assert r.returncode == 1 and f"{rel}:2:3" in r.stdout and "U+0009" in r.stdout, r.stdout


def test_a_trailing_tab_after_text_fails(repo: Path) -> None:
    put(repo, "a.md", f"text{TAB}\n")
    assert run(repo).returncode == 1


@pytest.mark.parametrize("rel", ["a.md", "a.py", "a.json", "a.yml", "a.tex", "GNUmakefile"])
def test_leading_tabs_pass_in_any_file(repo: Path, rel: str) -> None:
    put(repo, rel, f"top:\n{TAB}indented\n{TAB}{TAB}twice\n \t mixed\n{TAB}\n")
    r = run(repo)
    assert r.returncode == 0 and OK in r.stdout, r.stdout


def test_a_makefile_recipe_line_and_a_tab_separated_data_file_pass(repo: Path) -> None:
    put(repo, "Makefile", f"all: dep\n{TAB}cc -o out main.c\nCFLAGS{TAB}= -O2\n")
    put(repo, "data/t.tsv", f"id{TAB}name{TAB}value\n1{TAB}a{TAB}2\n")
    put(repo, "data/t.tab", f"id{TAB}name\n")
    r = run(repo)
    assert r.returncode == 0 and OK in r.stdout, r.stdout


def test_a_makefile_still_fails_on_a_vertical_tab(repo: Path) -> None:
    put(repo, "Makefile", f"all:\n{TAB}echo a{VT}b\n")
    r = run(repo)
    assert r.returncode == 1 and "Makefile:2:" in r.stdout and "U+000B" in r.stdout, r.stdout


def test_a_tsv_still_fails_on_a_bell(repo: Path) -> None:
    put(repo, "t.tsv", f"a{TAB}b{BEL}\n")
    r = run(repo)
    assert r.returncode == 1 and "t.tsv:1:4" in r.stdout and "U+0007" in r.stdout, r.stdout


# ---- what must pass

def test_clean_lf_and_crlf_files_pass(repo: Path) -> None:
    put(repo, "lf.md", "# T\n\nbody\n")
    put(repo, "crlf.md", "# T\r\n\r\nbody\r\nmore\r\n")
    put(repo, "crlf.tex", "\\section{A}\r\n  text\r\n")
    r = run(repo)
    assert r.returncode == 0 and OK in r.stdout, r.stdout


def test_a_byte_order_mark_is_not_a_control_character(repo: Path) -> None:
    put(repo, "bom.md", "\ufeff# T\n")
    r = run(repo)
    assert r.returncode == 0 and OK in r.stdout, r.stdout


def test_a_binary_file_with_control_bytes_is_not_read(repo: Path) -> None:
    (repo / "blob.bin").write_bytes(b"\xff\xfe" + bytes([0, 1, 7, 8, 11, 12, 0x7F]) + b"\x80")
    (repo / "noext").write_bytes(b"\xff\xfe" + bytes([0, 11]))
    r = run(repo)
    assert r.returncode == 0 and OK in r.stdout, r.stdout


def test_a_binary_format_that_happens_to_decode_is_not_read(repo: Path) -> None:
    """An all-zero file decodes as UTF-8 (NUL is valid); a known binary suffix is still never read."""
    (repo / "empty.png").write_bytes(bytes(16))
    (repo / "doc.pdf").write_bytes(b"%PDF-1.4\n" + bytes([1, 2, 3, 11]) + b"\n")
    r = run(repo)
    assert r.returncode == 0 and OK in r.stdout, r.stdout


def test_the_guard_stays_standard_library_only() -> None:
    import ast
    tree = ast.parse((ROOT / "scripts" / "check_content_standards.py").read_text(encoding="utf-8"))
    mods = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            mods |= {a.name.split(".")[0] for a in node.names}
        elif isinstance(node, ast.ImportFrom) and node.module and node.level == 0:
            mods.add(node.module.split(".")[0])
    assert mods <= set(sys.stdlib_module_names) | {"__future__"}, mods


# ---- the allow file still skips a pinned file, and fails again when it is edited

def _pin(repo: Path, rel: str) -> None:
    sha = hashlib.sha256((repo / rel).read_bytes().replace(b"\r\n", b"\n")).hexdigest()
    put(repo, "scripts/.content_standards_allow", f"# header\n{rel} {sha} https://example.invalid/upstream\n")


def test_an_allow_listed_file_with_a_control_character_is_skipped_and_fails_when_edited(repo: Path) -> None:
    put(repo, "vendor/NOTICE.txt", f"upstream{FF}text\n")
    _pin(repo, "vendor/NOTICE.txt")
    r = run(repo)
    assert r.returncode == 0 and "1 allow-listed" in r.stdout, r.stdout
    put(repo, "vendor/NOTICE.txt", f"upstream{FF}text edited\n")
    r = run(repo)
    assert r.returncode == 1 and "vendor/NOTICE.txt" in r.stdout and "changed since it was pinned" in r.stdout, r.stdout


def test_the_template_itself_has_no_control_character() -> None:
    r = subprocess.run([sys.executable, str(ROOT / "scripts" / "check_content_standards.py")], capture_output=True, encoding="utf-8",
                       errors="replace", cwd=ROOT, timeout=120)
    assert r.returncode == 0 and OK in r.stdout, r.stdout


# ---- the one-pass scan finds exactly what a per-character scan finds

def _load_guard():
    import importlib.util
    spec = importlib.util.spec_from_file_location("check_content_standards_under_test", ROOT / "scripts" / "check_content_standards.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _reference(g, rel: str, text: str, standards: bool, controls: bool, tab_ok: bool) -> list[str]:
    """The straightforward rule, one character at a time (what the guard did before the one-pass scan)."""
    hits: list[str] = []
    for lineno, line in enumerate(text.split("\n"), 1):
        lead = len(line) - len(line.lstrip(" \t"))
        for col, ch in enumerate(line, 1):
            cp = ord(ch)
            if standards and cp in g.BANNED_DASHES:
                hits.append(f"  {rel}:{lineno}:{col}  em-dash (U+{cp:04X})")
            elif standards and g.is_emoji(cp):
                hits.append(f"  {rel}:{lineno}:{col}  emoji (U+{cp:04X} {ch!r})")
            elif controls and g.is_control(cp) and not (cp == 0x09 and (tab_ok or col <= lead)):
                hits.append(f"  {rel}:{lineno}:{col}  control character (U+{cp:04X} {g.control_name(cp)})")
    return hits


def _planted_texts() -> dict[str, str]:
    em, bar, fire, sel = chr(0x2014), chr(0x2015), chr(0x1F525), chr(0xFE0F)
    texts = {f"ctl{cp:02X}": f"a{chr(cp)}b\nline {chr(cp)}\n" for cp in range(0x20) if cp not in (0x0A, 0x0D)}
    texts.update({f"c1_{cp:02X}": f"x{chr(cp)}\n" for cp in range(0x7F, 0xA0)})
    texts.update({
        "tabs": f"{TAB}lead\n \t mixed\n{TAB}\nmid{TAB}dle\ntrail{TAB}\n\n{TAB}{TAB}x{TAB}y\n",
        "dash": f"a {em} b\n{bar}\nclean\n",
        "emoji": f"fire {fire}\nsel x{sel}\n",
        "crlf": "one\r\ntwo\r\n\tthree\r\n",
        "vt_no_shift": f"first{VT}second\nthird{FF}\nfourth {em}\n",
        "bom": "\ufeffbody\n",
        "accents": "caf\u00e9 \u00f1 \u00fc \u00b7 \u2013 \u2197 \u24d8\n",
        "mixed": f"{em}{VT}{TAB}{fire}{BEL}\n{TAB}{em}\n",
        "empty": "",
        "no_final_newline": f"x{BS}",
    })
    return texts


@pytest.mark.parametrize("flags", [(True, True, False), (True, True, True), (False, True, False), (True, False, False), (False, False, False)])
def test_the_one_pass_scan_equals_the_per_character_reference_on_every_rule(flags: tuple[bool, bool, bool]) -> None:
    g = _load_guard()
    for name, text in _planted_texts().items():
        assert g.scan_text(name, text, *flags) == _reference(g, name, text, *flags), (name, flags)


def test_the_one_pass_scan_equals_the_reference_on_random_text() -> None:
    import random
    g = _load_guard()
    rng = random.Random(164)
    alphabet = ["a", "b", " ", "\n", "\n", TAB, VT, FF, BS, BEL, DEL, C1, chr(0), chr(0x0D), chr(0x2014), chr(0x2015), chr(0x1F600), chr(0xFE0F),
                chr(0xE9), chr(0xFEFF), chr(0x2013), chr(0x1F000), chr(0x1FAFF), chr(0x1FB00)]
    for _ in range(300):
        text = "".join(rng.choice(alphabet) for _ in range(rng.randint(0, 60)))
        for flags in ((True, True, False), (True, True, True), (False, True, False)):
            assert g.scan_text("r.md", text, *flags) == _reference(g, "r.md", text, *flags), (text, flags)


def test_the_planted_files_through_the_guard_equal_the_reference(repo: Path) -> None:
    """The same planted texts, written to a tracked tree and judged by the guard as a process: the printed hits are the reference's."""
    g = _load_guard()
    expected: list[str] = []
    for name, text in sorted(_planted_texts().items()):
        if name == "empty":
            continue
        put(repo, f"p/{name}.md", text)
    r = run(repo)
    printed = [ln for ln in r.stdout.splitlines() if ln.startswith("  p/")]
    for rel in sorted(p.relative_to(repo).as_posix() for p in (repo / "p").glob("*.md")):
        expected += _reference(g, rel, (repo / rel).read_bytes().decode("utf-8"), True, True, False)
    assert printed == expected, r.stdout
    assert r.returncode == 1
