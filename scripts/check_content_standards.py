#!/usr/bin/env python3
"""Fail the build if tracked product content contains an EM-DASH, an EMOJI or a CONTROL CHARACTER (ADR-0067).

The standing rule for every product (ADR-0067): no emojis and no em-dashes in repo content. Both read as
an AI tell and are banned from product content (code, docs, UI strings, commit-tracked files alike).
This guard enforces it structurally so no product, and the template itself, can drift.

What it flags (precise, to avoid punishing legitimate glyphs):
  - EM-DASH  U+2014  and HORIZONTAL BAR U+2015  (the banned dashes).
  - EMOJI: any codepoint in the Supplementary emoji/pictograph planes U+1F000..U+1FAFF, plus the
    emoji-presentation selector U+FE0F. This catches the pictographic emojis while intentionally
    NOT touching functional glyphs products do use: the info mark U+24D8 (the ADR-0058 modal button),
    the middot U+00B7 (the preferred separator), arrows like U+2197, check/cross marks, stars.

Not flagged: the ASCII double hyphen "--" (ubiquitous and legitimate in CLI flags and code) and the
en-dash U+2013. The rule as stated is em-dash + emoji; keep enforcement to exactly that.

Scanned set = git-tracked text files only: a file with a text suffix, and a file with no suffix (``LICENSE``, ``VERSION``,
``deploy/TARGET``, ``scripts/.template_residue_allow``) that decodes as UTF-8; a file that does not decode is binary and is not read.
Exit 1 on any hit, printing every hit as file:line:col.

Control characters (issue 164). On 2026-10-22 a string written through a shell turned the backslash sequences of ``varphi``,
``frac``, ``top``, ``beta`` and of a word starting with ``a`` into a vertical tab, a form feed, a tab, a backspace and a bell in a
CHANGELOG and in an engine document; the files stayed valid UTF-8 and nothing saw them. A control character is flagged, printed with
its code point (``U+000B``), in every scanned file:
  - C0 controls U+0000..U+001F and DEL U+007F, and C1 controls U+0080..U+009F.
  - NOT flagged: the line feed and the carriage return (a CRLF file passes; a CR is a line ending), a byte order mark U+FEFF (it is
    not a control character), and the horizontal tab in the places below.
  - The horizontal tab U+0009 is allowed as the leading indentation of a line (before the first non-blank character) in any file,
    and anywhere in a file whose syntax uses it: ``Makefile``, ``GNUmakefile``, ``*.mk`` (a recipe line starts with a tab and
    assignments are aligned with tabs), ``*.tsv`` and ``*.tab`` (the tab is the field delimiter), ``*.diff`` and ``*.patch`` (a
    unified diff puts a tab after a file name). A tab after the first non-blank character of a line anywhere else (Markdown, LaTeX,
    plain text, JSON, YAML, TOML, source) is the slip of ``top`` and is flagged. Evidence from the template's own tracked files:
    none of those syntaxes is tracked, and the only mid-line tabs found were five lines of pasted ``du`` output in
    ``docs/design/measured-resources.md`` (tab after the byte count), written as one space instead; so the rule is not narrowed for
    prose or fenced code.
  - Control characters are looked for in every tracked file that decodes as UTF-8 and has no known binary suffix (``BINARY_SUFFIXES``:
    images, PDF, fonts, archives, models and arrays, media), not only in ``TEXT_SUFFIXES``: LaTeX (``.tex``, ``.bib``), shell
    (``.sh``, ``.ps1``) and data (``.csv``) files are included. The em-dash and emoji rule keeps its own set (``TEXT_SUFFIXES``).
    A binary file never decodes and is not read; a binary suffix is never read even when its bytes happen to decode (an all-zero file).
  - Lines are split on the line feed only, so a vertical tab or a form feed (which ``str.splitlines`` treats as line ends) does not
    shift the line numbers an editor shows.
  - A file in the allow file is skipped for every rule while its digest matches, as before.

Third-party text kept verbatim is not the product's content (an upstream licence notice has em-dashes). It is declared, never
masked, in ``scripts/.content_standards_allow``, one entry per line: ``<path> <sha256> <source URL>`` (``#`` starts a comment).
A listed file is skipped only while its SHA-256, over its content with line endings normalised to LF (so a Windows checkout and
Linux CI agree), equals the listed digest: a file edited after it was pinned fails, naming it, as does a listed path that does
not exist, a malformed entry, or a path outside the repository. An absent allow file means no exception; the template's has none.
"""
from __future__ import annotations

import bisect
import hashlib
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SELF = "scripts/check_content_standards.py"
ALLOW_REL = "scripts/.content_standards_allow"
_SHA256 = re.compile(r"^[0-9a-f]{64}$")

BANNED_DASHES = {0x2014, 0x2015}  # em dash, horizontal bar
EMOJI_SELECTOR = 0xFE0F


def is_emoji(cp: int) -> bool:
    return 0x1F000 <= cp <= 0x1FAFF or cp == EMOJI_SELECTOR


TEXT_SUFFIXES = {
    ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".py", ".md", ".json",
    ".css", ".html", ".yml", ".yaml", ".toml", ".txt", ".cfg", ".ini", ".svg", ".ipynb",
}


BINARY_SUFFIXES = {
    ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".bmp", ".tif", ".tiff", ".avif", ".heic", ".pdf",
    ".woff", ".woff2", ".ttf", ".otf", ".eot", ".zip", ".gz", ".tgz", ".bz2", ".xz", ".7z", ".tar", ".jar", ".whl",
    ".npy", ".npz", ".parquet", ".feather", ".pkl", ".pickle", ".onnx", ".pt", ".pth", ".safetensors", ".h5", ".hdf5", ".mat",
    ".bin", ".wasm", ".so", ".dll", ".exe", ".dylib", ".db", ".sqlite", ".sqlite3",
    ".mp3", ".mp4", ".webm", ".ogg", ".wav", ".mov", ".flac", ".m4a",
}
TAB_SUFFIXES = {".mk", ".tsv", ".tab", ".diff", ".patch"}  # syntaxes that use a tab anywhere in a line
TAB_NAMES = {"makefile", "gnumakefile"}
CONTROL_NAMES = {0x00: "NUL", 0x07: "BELL", 0x08: "BACKSPACE", 0x09: "TAB", 0x0B: "VERTICAL TAB", 0x0C: "FORM FEED",
                 0x1B: "ESCAPE", 0x7F: "DELETE"}


def is_control(cp: int) -> bool:
    """C0 (U+0000..U+001F), DEL and C1 (U+0080..U+009F), except LF and CR, which are line endings."""
    return (cp < 0x20 and cp not in (0x0A, 0x0D)) or 0x7F <= cp <= 0x9F


def control_name(cp: int) -> str:
    return CONTROL_NAMES.get(cp) or ("C1 control" if cp >= 0x80 else "C0 control")


def tracked_files() -> list[str]:
    # -z: a path with a non-ASCII character is listed verbatim (without it git quotes the path and the file is never read)
    out = subprocess.run(["git", "ls-files", "-z"], cwd=ROOT, capture_output=True, check=True)
    return [p for p in out.stdout.decode("utf-8", errors="replace").split("\0") if p]


def digest(path: Path) -> str:
    """SHA-256 of the file with CRLF read as LF, so the digest is the same on Windows and on Linux CI."""
    return hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest()


def read_allow() -> tuple[dict[str, str], list[str]]:
    """({path: digest} of the allow file, its problems). An absent file means no exception."""
    allowed: dict[str, str] = {}
    problems: list[str] = []
    path = ROOT / ALLOW_REL
    if not path.is_file():
        return allowed, problems
    for n, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split()
        where = f"{ALLOW_REL}:{n}"
        if len(parts) != 3 or not _SHA256.match(parts[1].lower()) or not parts[2].startswith(("http://", "https://")):
            problems.append(f"  {where}  malformed allow file entry, expected '<path> <sha256> <source URL>': {line[:80]!r}")
            continue
        rel = parts[0].replace("\\", "/")
        if rel.startswith("/") or re.match(r"^[A-Za-z]:", rel) or ".." in rel.split("/"):
            problems.append(f"  {where}  {rel} is outside the repository (a path relative to the root, no '..')")
        elif not (ROOT / rel).is_file():
            problems.append(f"  {where}  {rel} does not exist (the allow file lists a file that is gone: remove the entry)")
        else:
            allowed[rel] = parts[1].lower()
    return allowed, problems


# One pass finds every candidate character; the per-file cost follows the candidates, not the characters. A candidate is a C0 control
# except LF and CR (the tab included), U+007F..U+009F, and every code point from U+2000 up (the dashes, the emoji and the symbol
# ranges). Latin letters with accents are below U+2000 and are never candidates, so a file with no candidate is done after one search.
CANDIDATE = re.compile("[\\x00-\\x09\\x0b\\x0c\\x0e-\\x1f\\x7f-\\x9f\\u2000-\\U0010ffff]")


def line_starts(text: str) -> list[int]:
    """Offsets of the first character of every line (lines end at LF only)."""
    starts = [0]
    pos = text.find("\n")
    while pos != -1:
        starts.append(pos + 1)
        pos = text.find("\n", pos + 1)
    return starts


def scan_text(rel: str, text: str, standards: bool, controls: bool, tab_ok: bool) -> list[str]:
    """The hits of one file's decoded text, in line then column order. ``standards`` turns the em-dash and emoji rule on,
    ``controls`` the control-character rule, ``tab_ok`` allows a tab anywhere in the file (a tab-syntax file)."""
    hits: list[str] = []
    starts: list[int] | None = None  # built only when the file has a hit
    for m in CANDIDATE.finditer(text):
        off = m.start()
        ch = m.group()
        cp = ord(ch)
        if standards and cp in BANNED_DASHES:
            what = f"em-dash (U+{cp:04X})"
        elif standards and is_emoji(cp):
            what = f"emoji (U+{cp:04X} {ch!r})"
        elif controls and is_control(cp):
            what = f"control character (U+{cp:04X} {control_name(cp)})"
        else:
            continue
        if starts is None:
            starts = line_starts(text)
        idx = bisect.bisect_right(starts, off) - 1
        line_start = starts[idx]
        if cp == 0x09 and what.startswith("control") and (tab_ok or not text[line_start:off].strip(" \t")):
            continue  # a tab is leading indentation, or the file's syntax uses tabs
        hits.append(f"  {rel}:{idx + 1}:{off - line_start + 1}  {what}")
    return hits


def main() -> int:
    hits: list[str] = []
    allowed, allow_problems = read_allow()
    skipped = 0
    for rel in tracked_files():
        if rel in allowed:
            if digest(ROOT / rel) == allowed[rel]:
                skipped += 1
            else:
                allow_problems.append(f"  {rel}  changed since it was pinned in {ALLOW_REL} (its content no longer has the listed SHA-256: "
                                      "restore the upstream text, or pin the new text's digest from its source)")
            continue
        suffix = Path(rel).suffix.lower()
        name = Path(rel).name.lower()
        standards = suffix == "" or suffix in TEXT_SUFFIXES  # a file with no suffix is read when it decodes as UTF-8 text (below)
        controls = suffix not in BINARY_SUFFIXES
        if rel == SELF and not controls:
            continue
        if not standards and not controls:
            continue
        try:
            text = (ROOT / rel).read_bytes().decode("utf-8")  # bytes, so no newline translation (read_text(newline=) needs 3.13)
        except (OSError, UnicodeDecodeError):
            continue
        tab_ok = suffix in TAB_SUFFIXES or name in TAB_NAMES
        hits.extend(scan_text(rel, text, standards and rel != SELF, controls, tab_ok))

    if allow_problems:
        print(f"::error::the content-standards allow file ({ALLOW_REL}) is not sound:")
        for p in allow_problems:
            print(p)
    if not hits and not allow_problems:
        note = f" ({skipped} allow-listed file(s) skipped by digest)" if skipped else ""
        print(f"check_content_standards: OK, no em-dash, emoji or control character in tracked content{note}.")
        return 0
    if not hits:
        return 1

    print("::error::banned characters found (no em-dash, no emoji, no control character in product content, ADR-0067):")
    for h in hits:
        print(h)
    print("\nReplace an em-dash with a comma, colon, semicolon, period, parentheses, or a middot "
          "as the sense requires. Remove emojis. This applies to code, docs, and UI strings alike.\n"
          "A control character (a vertical tab, a form feed, a backspace, a bell, a tab after text) is almost always a backslash "
          "sequence a shell turned into an invisible character (\\v, \\f, \\t, \\b, \\a): write the intended text, for example the "
          "LaTeX command, with the file written by an editor tool and not through a shell string.")
    return 1


if __name__ == "__main__":
    # A pipe uses the process's locale encoding on Windows (often cp1252). Findings contain the offending
    # character's repr, so force a UTF-8 diagnostic stream before emitting any content-standard message.
    sys.stdout.reconfigure(encoding="utf-8", errors="backslashreplace")
    sys.exit(main())
