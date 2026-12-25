#!/usr/bin/env python3
"""Assemble a single-file, body-only page for the Artifact publisher.

The local game stays split into maintainable source files. Artifact pages are
wrapped in their own document skeleton, so this script inlines the stylesheet
and the two ES modules and emits a fragment with no doctype/html/head/body tags.
"""

from __future__ import annotations

from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "ghostroute-artifact.html"

html = (ROOT / "index.html").read_text(encoding="utf-8")
css = (ROOT / "src" / "styles.css").read_text(encoding="utf-8")
logic = (ROOT / "src" / "logic.js").read_text(encoding="utf-8")
game = (ROOT / "src" / "game.js").read_text(encoding="utf-8")

body_match = re.search(r"<body>\s*(.*?)\s*</body>", html, re.S)
if not body_match:
    raise SystemExit("Could not find <body> content in index.html")
body = body_match.group(1)
body = re.sub(r'\s*<script type="module" src="src/game\.js"></script>\s*', "\n", body)

# The stylesheet is inlined below; remove the local link from the body content.
body = body.replace('  <link rel="stylesheet" href="src/styles.css">\n', "")

search_meta = re.search(r'<meta name="claude:search" content="[^"]*">', html)
if not search_meta:
    raise SystemExit("Missing claude:search metadata")
description_meta = re.search(r'<meta name="description" content="[^"]*">', html)
search_line = search_meta.group(0)
description_line = description_meta.group(0) if description_meta else ""

# Keep only the top-level game script and remove its relative import: logic.js
# is concatenated immediately before it inside the same module scope.
game = re.sub(
    r'^import\s*\{.*?\}\s*from\s*["\']\./logic\.js["\'];?\s*\n',
    "",
    game,
    count=1,
    flags=re.S,
)
if "from \"./logic.js\"" in game or "from './logic.js'" in game:
    raise SystemExit("Failed to inline the logic module import")

out = f"""<title>Ghostroute</title>
<meta name="claude:viewport-fit-sides" content="cover">
{description_line}
{search_line}
<meta name="theme-color" content="#071017">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=IBM+Plex+Mono:wght@400;500;600&family=Manrope:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
{css}
</style>

{body}

<script type="module">
{logic}

{game}
</script>
"""

OUT.write_text(out, encoding="utf-8")
print(f"Wrote {OUT} ({OUT.stat().st_size:,} bytes)")
