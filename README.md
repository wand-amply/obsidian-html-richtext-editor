# HTML RichText Editor for Obsidian

An HTML-first, WYSIWYG rich-text editor for [Obsidian](https://obsidian.md), powered by [ProseMirror](https://prosemirror.net) / [Tiptap](https://tiptap.dev).

Write in rich text, without exposed Markdown delimiters — and without the formatting bugs that delimiter syntax causes around CJK text, Arabic text, and punctuation. Notes stay as plain `.md` files in your vault, formatted with the HTML that Obsidian itself supports.

<!--
  Add screenshots here before publishing, for example:
  ![HTML RichText Editor](docs/screenshot.png)
-->

> [!WARNING]
> **Early release (v0.1.0).** This plugin rewrites notes in an HTML-based format (see [How your notes are stored](#how-your-notes-are-stored)). Back up your vault, or try it on a copy of your vault first, before using it on notes you cannot afford to lose.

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

## Safety and privacy

- The plugin makes **no network requests** and collects no data. Everything happens locally in your vault.
- Loaded and pasted HTML is sanitised against the whitelist above: active content (`script`, `iframe`, `object`, `embed`, `form`, and similar), event-handler attributes, unsafe CSS, and `javascript:` / `vbscript:` / `file:` URLs are removed. Links are limited to `http(s)`, `mailto`, and `obsidian` URLs, plus relative links.
- That said, this is a v0.1.0 editor that rewrites your notes in a different format. Keep a backup or version history of your vault, as you should with any early-stage plugin that edits your files.

## Limitations

- Formatting is limited to what Obsidian's HTML support allows. There is no arbitrary CSS, no custom fonts or font sizes per span, and no layout beyond alignment, tables, and collapsible blocks.
- Notes converted to HTML will show tags instead of Markdown delimiters in other editors and publishing pipelines.
- Unsupported HTML already present in a note is stripped when the note is opened in this view (you will be notified, if that setting is on). Check notes with hand-written HTML before editing them here.
- The manifest does not restrict the plugin to desktop, but mobile use has not been extensively tested yet.

## License

[MIT](LICENSE)
