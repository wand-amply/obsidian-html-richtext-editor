# HTML RichText Editor for Obsidian

An HTML-first, WYSIWYG rich-text editor for [Obsidian](https://obsidian.md), powered by [ProseMirror](https://prosemirror.net) / [Tiptap](https://tiptap.dev).

Write in rich text, without exposed Markdown delimiters — and without the formatting bugs that delimiter syntax causes around CJK text, Arabic text, and punctuation. Notes stay as plain `.md` files in your vault, formatted with the HTML that Obsidian itself supports.

<!--
  Add screenshots here before publishing, for example:
  ![HTML RichText Editor](docs/screenshot.png)
-->

> [!WARNING]
> **Early release (v0.1.0).** This plugin rewrites notes in an HTML-based format (see [How your notes are stored](#how-your-notes-are-stored)). Back up your vault, or try it on a copy of your vault first, before using it on notes you cannot afford to lose.

## Why HTML-first?

Markdown inline delimiters have to guess where formatting starts and ends. That guessing breaks down exactly where many writers need it most:

```markdown
他说：**“你好”**真好听
```

Depending on the surrounding punctuation and script, delimiters like `**`, `*`, and `==` may fail to open or close, leaving literal asterisks in the rendered note — or formatting the wrong span.

HTML RichText Editor sidesteps the problem. Formatting is stored as explicit, semantic HTML tags, so boundaries are never ambiguous:

```markdown
他说：<strong>“你好”</strong>真好听
```

You never type or see those tags while writing. You select text and use the toolbar, as in a word processor; the plugin handles the markup underneath.

## Features

- **True WYSIWYG editing** — no switching between Reading view and Editing view, and no visible `**`, `*`, `==`, or raw HTML while you write.
- **No CJK / multilingual delimiter bugs** — bold, italic, underline, strikethrough, inline code, superscript, subscript, highlights, and font colour are stored as `<strong>`, `<em>`, `<u>`, `<del>`, `<code>`, `<sup>`, `<sub>`, `<mark>`, and `<span style="color: …">`, so formatting boundaries hold next to Chinese, Japanese, Korean, Arabic, and punctuation.
- **Nested multi-colour highlights** — layer a blue highlight inside a red one, and toggle each colour layer independently. A “replace” mode is available if you prefer one highlight colour at a time.
- **Editing Toolbar-inspired UI** — a pinned top toolbar, a floating toolbar that follows your selection, or both, with a responsive overflow menu. Includes format brush, clear formatting, heading and alignment menus, colour palettes (theme, standard, translucent, highlighter, and your own custom slots), lists, blockquote, tables, links, wikilinks, horizontal rules, and collapsible `<details>` blocks.
- **Obsidian-native storage** — notes remain `.md` files. YAML frontmatter (properties) is preserved and editable from a bar at the top of the editor. `[[wikilinks]]` (with a `[[` auto-suggester), `![[embeds]]`, and `#tags` keep working.
- **Strict HTML whitelist** — only the tags, attributes, and inline CSS that Obsidian supports are kept. Unsafe or unsupported markup is stripped on load and on paste, with an optional notice telling you what was removed.
- **Legacy Markdown conversion** — a command converts an existing Markdown note (`**bold**`, `==highlight==`, `#` headings, `-` lists, and so on) into Obsidian-compatible HTML in place.
- **One-click view toggle** — switch any note between the HTML RichText view and Obsidian's native Markdown/source view from the view header, the ribbon, the file menu, or the command palette.
- **English and Simplified Chinese UI** — follows Obsidian's language by default, or set it explicitly in settings.

## How your notes are stored

Your notes are still ordinary `.md` files in your vault. A note edited with this plugin might look like this on disk:

```markdown
---
tags: [笔记, HTML]
---

这是<strong>他说：“你好”</strong>真好听，还有<mark style="background-color: rgba(255, 77, 79, 0.25)">外层红色<mark style="background-color: rgba(64, 169, 255, 0.3)">内层蓝色</mark>红</mark>，关联[[目标笔记|别名]]、![[配图.png]]和 #知识管理 。

<p align="center">居中段落</p>

<details open><summary>折叠标题</summary>折叠内容</details>
```

Two storage options control the exact shape of the file:

- **Block serialization** — *Pure HTML* (default) writes blocks as `<h2>`, `<ul>`, `<blockquote>`, and so on. *Hybrid* writes blocks in Markdown (`##`, `-`, `>`) while keeping inline formatting and alignment as HTML, so wikilinks inside blocks are also indexed by Obsidian's graph.
- **Bare paragraphs** (default on) — default-aligned paragraphs are saved without a `<p>` wrapper, so Obsidian natively indexes the `[[wikilinks]]`, `![[embeds]]`, and `#tags` inside them.

Because the format is HTML, other tools that read your vault will see HTML tags rather than Markdown delimiters. Obsidian renders both the same way, but keep this in mind if you publish from your vault or process notes with other software.

### Supported HTML

Only Obsidian-supported markup survives a round trip through the editor:

`strong`, `em`, `u`, `del`, `code`, `sup`, `sub`, `mark`, `span`, `a`, `br`, `img`, `p` (with `align`), `h1`–`h6`, `blockquote`, `hr`, `ul` / `ol` / `li`, `table` / `thead` / `tbody` / `tfoot` / `tr` / `th` / `td`, `details` / `summary`, `pre`

Anything else — including `script`, `iframe`, `svg`, `form`, event-handler attributes such as `onclick`, and `javascript:` URLs — is stripped when a note is loaded or content is pasted. Legacy tags are normalised where possible (`<b>` → `<strong>`, `<i>` → `<em>`, `<font color>` → `<span style="color: …">`).

## Installation

**Requirements:** Obsidian 1.5.0 or later.

This plugin is not yet in the Obsidian community plugin store, so install it manually:

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](../../releases/latest).
2. Create the folder `<YourVault>/.obsidian/plugins/html-richtext-editor/`.
3. Copy the three files into that folder.
4. In Obsidian, go to **Settings → Community plugins**, make sure community plugins are enabled, and turn on **HTML RichText Editor**.

To update, replace those three files with the ones from the newer release and reload Obsidian.

## Usage

By default, `.md` notes open in the HTML RichText view. If you would rather opt in note by note, turn off **Open .md notes in HTML RichText view by default** in the plugin settings, and open notes in the rich-text view from the view header, the file menu, or the command palette.

Select text and use the top or floating toolbar to format it. Useful commands, available from the command palette (and assignable to hotkeys in **Settings → Hotkeys**):

| Command | What it does |
| --- | --- |
| Open in HTML RichText View / Switch to Native Source/Markdown View | Toggle the current note between this editor and Obsidian's native view |
| Convert Legacy Markdown to Obsidian HTML | Convert the current note's Markdown syntax to HTML in place |
| Bold, Italic, Underline, Strikethrough, Inline Code | Toggle inline formatting on the selection |
| Collapsible Details | Insert a `<details>` block |
| Table | Insert a 3 × 3 table |
| Clear Inline Formatting | Remove inline formatting from the selection |

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| Open .md notes in HTML RichText view by default | On | Automatically open Markdown files in the WYSIWYG editor |
| Toolbar position | Top + following | Pinned top bar, floating selection bar, or both |
| Toolbar aesthetic style | Default | Default, Compact Tiny, or Frosted Glass |
| Toolbar icon size | 17 px | Icon size in the toolbar |
| Block serialization format | Pure HTML | Pure Obsidian HTML blocks, or hybrid Markdown blocks with HTML inline formatting |
| Omit `<p>` wrapper on default paragraphs | On | Lets Obsidian index wikilinks, embeds, and tags inside paragraphs |
| Multi-colour highlight strategy | Nest | Nest `<mark>` tags, or replace the existing highlight colour |
| Disable Markdown input shortcuts | On | Prevents typing `*`, `_`, `#`, or `==` from triggering Markdown conversions |
| Notify when unsupported HTML is stripped | On | Show a notice when loaded or pasted HTML contains unsupported tags |
| Show YAML properties bar | On | Display and edit frontmatter at the top of the editor |
| Show footer status bar | On | Editor mode badge and character count |
| Language | Follow Obsidian | English or 简体中文 |
| Custom font / highlight colour slots | 5 each | Your own colours in the toolbar palettes |

## Safety and privacy

- The plugin makes **no network requests** and collects no data. Everything happens locally in your vault.
- Loaded and pasted HTML is sanitised against the whitelist above: active content (`script`, `iframe`, `object`, `embed`, `form`, and similar), event-handler attributes, unsafe CSS, and `javascript:` / `vbscript:` / `file:` URLs are removed. Links are limited to `http(s)`, `mailto`, and `obsidian` URLs, plus relative links.
- That said, this is a v0.1.0 editor that rewrites your notes in a different format. Keep a backup or version history of your vault, as you should with any early-stage plugin that edits your files.

## Limitations

- Formatting is limited to what Obsidian's HTML support allows. There is no arbitrary CSS, no custom fonts or font sizes per span, and no layout beyond alignment, tables, and collapsible blocks.
- Notes converted to HTML will show tags instead of Markdown delimiters in other editors and publishing pipelines.
- Unsupported HTML already present in a note is stripped when the note is opened in this view (you will be notified, if that setting is on). Check notes with hand-written HTML before editing them here.
- The manifest does not restrict the plugin to desktop, but mobile use has not been extensively tested yet.

## Development

```bash
git clone <this-repository>
cd obsidian-html-richtext
npm install
npm run dev        # watch build
npm test           # run the test suite (Vitest)
npm run typecheck  # TypeScript check
npm run build      # production build -> main.js
```

For a manual test, copy `manifest.json`, `main.js`, and `styles.css` into a test vault's `.obsidian/plugins/html-richtext-editor/` folder and enable the plugin there.

### Project structure

```text
src/
  main.ts                  Plugin entry point: view registration, commands, view switching
  view/RichTextView.ts     The rich-text file view (frontmatter bar, save/load, suggester)
  editor/                  Tiptap editor setup and extensions
    extensions/            Nested highlights, details blocks, format brush, paste sanitiser,
                           Obsidian wikilink/embed/tag nodes
  toolbar/                 Top and floating toolbars, colour palettes, link/wikilink modals
  codec/documentCodec.ts   .md <-> editor HTML conversion, frontmatter, legacy Markdown
  html/whitelist.ts        Obsidian HTML whitelist and sanitiser
  settings/                Settings data and settings tab
  i18n/translations.ts     English and Simplified Chinese strings
tests/                     Whitelist/codec and nested-highlight tests
```

## Contributing

Issues and pull requests are welcome. If you report a formatting bug, please include the note content as it appears on disk (switch to the native source view to copy it), what you selected, and what you expected to happen — most bugs in this plugin live in the conversion between the editor and the file, and the on-disk text is what makes them reproducible.

## License

[MIT](LICENSE)
