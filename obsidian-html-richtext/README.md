# HTML RichText Editor (Obsidian Plugin)

An Obsidian plugin that replaces error-prone Markdown delimiter syntax with a true **WYSIWYG HTML-first rich text editor** (powered by ProseMirror / Tiptap) and an **Editing Toolbar-inspired** top & floating selection toolbar.

## Features

- **Zero Mode Switching**: Always edit in WYSIWYG rich text directly — no switching between Reading View and Editing View, and no exposed `**`, `*`, `==`, or raw HTML tags while writing.
- **No CJK / Multilingual Delimiter Bugs**: Uses semantic HTML tags (`<strong>`, `<em>`, `<u>`, `<del>`, `<code>`, `<sup>`, `<sub>`, `<mark>`, `<span style="color:...">`) so Chinese/Japanese/Korean/Arabic/punctuation boundaries never break formatting.
- **True Nested Multi-Color Highlights**: `<mark style="background-color: ...">` supports layering/nesting highlights (e.g. a blue highlight inside a red highlight sentence) or toggling individual color layers cleanly.
- **Strict Obsidian HTML Whitelist**: Only allows HTML tags, attributes, and inline CSS properties supported by Obsidian (`strong`, `em`, `u`, `del`, `code`, `sup`, `sub`, `mark`, `span`, `a`, `p[align]`, `h1`–`h6`, `blockquote`, `hr`, `ul`/`ol`/`li`, `table`, `details`/`summary`, `pre`, `img`), stripping unsafe/unsupported tags on load and paste.
- **Obsidian Core Integration**: Stores notes as `.md` files with preserved YAML Frontmatter, clickable `[[wikilinks]]` (with `[[` auto-suggester), `![[embeds]]`, and `#tags`.
- **Editing Toolbar-Inspired UI**: Fixed top toolbar (with responsive overflow menu), floating selection ("following") toolbar, theme/translucent color pickers, Format Brush, Format Eraser, alignment menu, table controls, and collapsible `<details>` blocks.
- **One-Click View Toggle**: Switch any note between HTML RichText View and Obsidian's native Markdown/Source View from the view header or command palette.

## Build & Install

```bash
npm install
npm test
npm run build
```

Copy `manifest.json`, `main.js`, and `styles.css` into `<YourVault>/.obsidian/plugins/html-richtext-editor/`, then enable **HTML RichText Editor** in Obsidian Settings -> Community plugins.
