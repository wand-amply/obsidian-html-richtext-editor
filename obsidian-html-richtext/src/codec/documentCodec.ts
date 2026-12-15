import { sanitizeObsidianHtml, validateCssColor, validateSafeUrl } from "src/html/whitelist";
import type { BlockSerializationMode } from "src/settings/settingsData";

export interface DecodedDocument {
  frontmatter: string | null;
  htmlBody: string;
  strippedTags: string[];
}

export interface SerializeOptions {
  blockSerializationMode: BlockSerializationMode;
  useBareParagraphs: boolean;
}

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const HTML_BLOCK_START_RE = /^<(?:p|h[1-6]|blockquote|hr|ul|ol|table|details|pre|center|div|section|article|figure)\b/i;
const VOID_TAGS = new Set(["br", "hr", "img"]);

/**
 * Splits raw markdown/html text into YAML frontmatter and body.
 */
export function splitFrontmatter(rawText: string): { frontmatter: string | null; body: string } {
  const normalized = rawText.replace(/^\uFEFF/, "");
  const match = normalized.match(FRONTMATTER_RE);
  if (!match) {
    return { frontmatter: null, body: normalized };
  }
  const frontmatter = match[1];
  const body = normalized.slice(match[0].length).replace(/^\r?\n/, "");
  return { frontmatter, body };
}

/**
 * Joins optional YAML frontmatter with serialized body content.
 */
export function joinFrontmatter(frontmatter: string | null, body: string): string {
  const cleanBody = body.replace(/^\n+/, "").replace(/\n+$/, "");
  if (frontmatter === null) {
    return cleanBody ? `${cleanBody}\n` : "";
  }
  const cleanFm = frontmatter.replace(/\r?\n$/, "");
  if (!cleanBody) {
    return `---\n${cleanFm}\n---\n`;
  }
  return `---\n${cleanFm}\n---\n\n${cleanBody}\n`;
}

/**
 * Protects <pre>...</pre> blocks before blank-line chunking so code blocks with blank lines remain intact.
 */
function protectPreBlocks(text: string): { text: string; blocks: string[] } {
  const blocks: string[] = [];
  const replaced = text.replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/gi, (match) => {
    const idx = blocks.length;
    blocks.push(match);
    return `\n\n@@PRE_BLOCK_${idx}@@\n\n`;
  });
  return { text: replaced, blocks };
}

function restorePreBlocks(chunk: string, blocks: string[]): string {
  return chunk.replace(/@@PRE_BLOCK_(\d+)@@/g, (_m, idx) => blocks[Number(idx)] ?? "");
}

const INLINE_TOKEN_RE = /(!\[\[([^\]\n|]+?)(?:\|([^\]\n]+?))?\]\]|\[\[([^\]\n|]+?)(?:\|([^\]\n]+?))?\]\]|(^|[\s\u3000(（\[【「『])#([\p{L}\p{N}_/-]*[\p{L}_][\p{L}\p{N}_/-]*))/gu;

function injectObsidianTokensInElement(el: Element, doc: Document): void {
  const tag = el.tagName.toLowerCase();
  if (tag === "code" || tag === "pre" || tag === "a" || tag === "script" || tag === "style") {
    return;
  }
  if (
    el.getAttribute("data-obsidian-wikilink") === "true" ||
    el.getAttribute("data-obsidian-embed") === "true" ||
    el.getAttribute("data-obsidian-tag") === "true"
  ) {
    return;
  }

  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === 3 /* TEXT_NODE */) {
      const value = child.textContent ?? "";
      INLINE_TOKEN_RE.lastIndex = 0;
      if (!INLINE_TOKEN_RE.test(value)) continue;

      INLINE_TOKEN_RE.lastIndex = 0;
      const frag = doc.createDocumentFragment();
      let lastIndex = 0;
      let match: RegExpExecArray | null;

      while ((match = INLINE_TOKEN_RE.exec(value)) !== null) {
        const matchStart = match.index;
        const fullMatch = match[0];

        if (matchStart > lastIndex) {
          frag.appendChild(doc.createTextNode(value.slice(lastIndex, matchStart)));
        }

        if (match[2] !== undefined) {
          // ![[embed]] or ![[embed|alias]]
          const target = match[2].trim();
          const alias = match[3]?.trim() ?? "";
          const span = doc.createElement("span");
          span.setAttribute("data-obsidian-embed", "true");
          span.setAttribute("data-target", target);
          if (alias) span.setAttribute("data-alias", alias);
          span.textContent = alias ? `![[${target}|${alias}]]` : `![[${target}]]`;
          frag.appendChild(span);
        } else if (match[4] !== undefined) {
          // [[wikilink]] or [[wikilink|alias]]
          const target = match[4].trim();
          const alias = match[5]?.trim() ?? "";
          const span = doc.createElement("span");
          span.setAttribute("data-obsidian-wikilink", "true");
          span.setAttribute("data-target", target);
          if (alias) span.setAttribute("data-alias", alias);
          span.textContent = alias || target;
          frag.appendChild(span);
        } else if (match[7] !== undefined) {
          // #tag (preserving leading separator match[6])
          const leading = match[6] ?? "";
          if (leading) {
            frag.appendChild(doc.createTextNode(leading));
          }
          const tagName = match[7];
          const span = doc.createElement("span");
          span.setAttribute("data-obsidian-tag", "true");
          span.setAttribute("data-tag", tagName);
          span.textContent = `#${tagName}`;
          frag.appendChild(span);
        } else {
          frag.appendChild(doc.createTextNode(fullMatch));
        }

        lastIndex = matchStart + fullMatch.length;
      }

      if (lastIndex < value.length) {
        frag.appendChild(doc.createTextNode(value.slice(lastIndex)));
      }

      el.replaceChild(frag, child);
    } else if (child.nodeType === 1 /* ELEMENT_NODE */) {
      injectObsidianTokensInElement(child as Element, doc);
    }
  }
}

/**
 * Decodes an Obsidian .md file (HTML-first or bare paragraphs + inline HTML) into Tiptap-ready sanitized HTML.
 */
export function parseDocumentToEditorHtml(rawText: string): DecodedDocument {
  const { frontmatter, body } = splitFrontmatter(rawText);
  const trimmedBody = body.trim();
  if (!trimmedBody) {
    return {
      frontmatter,
      htmlBody: "<p></p>",
      strippedTags: [],
    };
  }

  const { text: preProtected, blocks: preBlocks } = protectPreBlocks(trimmedBody);
  const chunks = preProtected
    .split(/\r?\n[ \t]*\r?\n+/)
    .map((c) => restorePreBlocks(c, preBlocks).trim())
    .filter((c) => c.length > 0);

  const htmlChunks = chunks.map((chunk) => {
    if (/^<br\s*\/?>$/i.test(chunk)) {
      return "<p></p>";
    }
    if (HTML_BLOCK_START_RE.test(chunk)) {
      return chunk;
    }
    // Bare paragraph line (supporting single newline -> <br>)
    const withBr = chunk.replace(/\r?\n/g, "<br>");
    return `<p>${withBr}</p>`;
  });

  const combined = htmlChunks.join("\n");
  const sanitized = sanitizeObsidianHtml(combined, { allowInternalNodes: false });

  // Inject Obsidian inline nodes ([[wikilink]], ![[embed]], #tag) safely inside DOM text nodes
  const doc = new DOMParser().parseFromString(sanitized.html, "text/html");
  injectObsidianTokensInElement(doc.body, doc);

  return {
    frontmatter,
    htmlBody: doc.body.innerHTML || "<p></p>",
    strippedTags: sanitized.strippedTags,
  };
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function serializeInlineChildren(parent: Element): string {
  let out = "";
  for (const child of Array.from(parent.childNodes)) {
    out += serializeNode(child, true);
  }
  return out;
}

function serializeNode(node: Node, inlineContext: boolean): string {
  if (node.nodeType === 3 /* TEXT_NODE */) {
    return escapeHtmlText(node.textContent ?? "");
  }
  if (node.nodeType !== 1 /* ELEMENT_NODE */) {
    return "";
  }

  const el = node as Element;
  const tag = el.tagName.toLowerCase();

  // Internal Obsidian knowledge-base nodes serialize back to native syntax
  if (tag === "span") {
    if (el.getAttribute("data-obsidian-wikilink") === "true") {
      const target = el.getAttribute("data-target") ?? "";
      const alias = el.getAttribute("data-alias") ?? "";
      return alias ? `[[${target}|${alias}]]` : `[[${target}]]`;
    }
    if (el.getAttribute("data-obsidian-embed") === "true") {
      const target = el.getAttribute("data-target") ?? "";
      const alias = el.getAttribute("data-alias") ?? "";
      return alias ? `![[${target}|${alias}]]` : `![[${target}]]`;
    }
    if (el.getAttribute("data-obsidian-tag") === "true") {
      const tagName = (el.getAttribute("data-tag") ?? "").replace(/^#/, "");
      return tagName ? `#${tagName}` : "";
    }
  }

  // Internal editor wrappers like div[data-details-content] are flattened cleanly
  if (tag === "div") {
    const parts: string[] = [];
    for (const child of Array.from(el.childNodes)) {
      if (child.nodeType === 1 && (child as Element).tagName.toLowerCase() === "p") {
        const pEl = child as Element;
        const pAlign =
          pEl.getAttribute("align") ||
          pEl.getAttribute("style")?.match(/text-align\s*:\s*(left|center|right|justify)/i)?.[1];
        if (!pAlign || pAlign === "left") {
          const content = serializeInlineChildren(pEl).replace(/<br>$/i, "");
          if (content) parts.push(content);
          continue;
        }
      }
      const s = serializeNode(child, false).trim();
      if (s) parts.push(s);
    }
    return parts.join("<br>");
  }

  // Canonical attribute filtering during serialization
  const attrs: string[] = [];

  if (tag === "p" || /^h[1-6]$/.test(tag) || tag === "th" || tag === "td") {
    const alignAttr = el.getAttribute("align")?.trim().toLowerCase();
    const styleAlign = el.getAttribute("style")?.match(/text-align\s*:\s*(left|center|right|justify)/i)?.[1]?.toLowerCase();
    const align = alignAttr || styleAlign;
    if (align && ["left", "center", "right", "justify"].includes(align)) {
      attrs.push(`align="${align}"`);
    }
    if (tag === "th" || tag === "td") {
      const colspan = el.getAttribute("colspan");
      if (colspan && /^\d+$/.test(colspan) && Number(colspan) > 1) attrs.push(`colspan="${colspan}"`);
      const rowspan = el.getAttribute("rowspan");
      if (rowspan && /^\d+$/.test(rowspan) && Number(rowspan) > 1) attrs.push(`rowspan="${rowspan}"`);
    }
  } else if (tag === "mark") {
    const bgRaw =
      el.getAttribute("data-color") ||
      el.getAttribute("style")?.match(/background(?:-color)?\s*:\s*([^;]+)/i)?.[1];
    const bg = validateCssColor(bgRaw);
    if (bg) {
      attrs.push(`style="background-color: ${escapeHtmlAttr(bg)}"`);
    }
  } else if (tag === "span") {
    const colorRaw = el.getAttribute("style")?.match(/(?:^|;)\s*color\s*:\s*([^;]+)/i)?.[1];
    const bgRaw = el.getAttribute("style")?.match(/background(?:-color)?\s*:\s*([^;]+)/i)?.[1];
    const color = validateCssColor(colorRaw);
    const bg = validateCssColor(bgRaw);
    const parts: string[] = [];
    if (color) parts.push(`color: ${color}`);
    if (bg) parts.push(`background-color: ${bg}`);
    if (parts.length === 0) {
      return serializeInlineChildren(el);
    }
    attrs.push(`style="${escapeHtmlAttr(parts.join("; "))}"`);
  } else if (tag === "a") {
    const href = validateSafeUrl(el.getAttribute("href"), false);
    if (!href) return serializeInlineChildren(el);
    attrs.push(`href="${escapeHtmlAttr(href)}"`);
    const title = el.getAttribute("title")?.trim();
    if (title) attrs.push(`title="${escapeHtmlAttr(title)}"`);
  } else if (tag === "img") {
    const src = validateSafeUrl(el.getAttribute("src"), true);
    if (!src) return "";
    attrs.push(`src="${escapeHtmlAttr(src)}"`);
    const alt = el.getAttribute("alt");
    if (alt !== null) attrs.push(`alt="${escapeHtmlAttr(alt)}"`);
    const title = el.getAttribute("title");
    if (title) attrs.push(`title="${escapeHtmlAttr(title)}"`);
    const width = el.getAttribute("width");
    if (width && /^\d{1,5}(?:px|%)?$/i.test(width)) attrs.push(`width="${escapeHtmlAttr(width)}"`);
    const height = el.getAttribute("height");
    if (height && /^\d{1,5}(?:px|%)?$/i.test(height)) attrs.push(`height="${escapeHtmlAttr(height)}"`);
  } else if (tag === "ol") {
    const start = el.getAttribute("start");
    if (start && /^\d+$/.test(start) && start !== "1") attrs.push(`start="${start}"`);
  } else if (tag === "details") {
    if (el.hasAttribute("open")) attrs.push("open");
  } else if (tag === "code") {
    const cls = el.getAttribute("class")?.match(/\blanguage-([a-zA-Z0-9_+-]+)\b/);
    if (cls) attrs.push(`class="language-${cls[1]}"`);
  }

  if (VOID_TAGS.has(tag)) {
    const attrStr = attrs.length ? ` ${attrs.join(" ")}` : "";
    return `<${tag}${attrStr}>`;
  }

  // Collapse internal blank lines inside block HTML (required by Obsidian's HTML parser!)
  let inner = "";
  if (tag === "pre") {
    inner = serializeInlineChildren(el);
  } else if (tag === "p" || /^h[1-6]$/.test(tag) || tag === "summary" || inlineContext) {
    inner = serializeInlineChildren(el);
    // Clean trailing <br class="ProseMirror-trailingBreak">
    inner = inner.replace(/<br>$/i, "");
  } else {
    const parts: string[] = [];
    let prevWasUnwrappedP = false;
    for (const child of Array.from(el.childNodes)) {
      if (
        child.nodeType === 1 &&
        (child as Element).tagName.toLowerCase() === "p" &&
        (tag === "li" || tag === "td" || tag === "th")
      ) {
        const pEl = child as Element;
        const pAlign =
          pEl.getAttribute("align") ||
          pEl.getAttribute("style")?.match(/text-align\s*:\s*(left|center|right|justify)/i)?.[1];
        if (!pAlign) {
          const content = serializeInlineChildren(pEl).replace(/<br>$/i, "");
          if (content) {
            if (prevWasUnwrappedP && parts.length > 0) {
              parts.push(`<br>${content}`);
            } else {
              parts.push(content);
            }
            prevWasUnwrappedP = true;
          }
          continue;
        }
      }
      prevWasUnwrappedP = false;
      const serialized = serializeNode(child, false).trim();
      if (serialized) parts.push(serialized);
    }
    if (tag === "blockquote") {
      inner = parts.join("<br>");
    } else if (tag === "details") {
      // Keep <summary> directly adjacent to body content without extra <br> after </summary>
      inner = parts.join("");
    } else {
      inner = parts.join("");
    }
  }

  const attrStr = attrs.length ? ` ${attrs.join(" ")}` : "";
  return `<${tag}${attrStr}>${inner}</${tag}>`;
}

function serializeListHybrid(listEl: Element, ordered: boolean, indent = 0): string {
  const lines: string[] = [];
  const pad = "  ".repeat(indent);
  let counter = ordered ? Number(listEl.getAttribute("start") || "1") : 1;

  for (const li of Array.from(listEl.children)) {
    if (li.tagName.toLowerCase() !== "li") continue;
    const prefix = ordered ? `${counter++}. ` : "- ";
    const inlineParts: string[] = [];
    const nestedLists: string[] = [];

    for (const child of Array.from(li.childNodes)) {
      if (child.nodeType === 1) {
        const cTag = (child as Element).tagName.toLowerCase();
        if (cTag === "ul") {
          nestedLists.push(serializeListHybrid(child as Element, false, indent + 1));
          continue;
        }
        if (cTag === "ol") {
          nestedLists.push(serializeListHybrid(child as Element, true, indent + 1));
          continue;
        }
        if (cTag === "p") {
          inlineParts.push(serializeInlineChildren(child as Element).replace(/<br>$/i, ""));
          continue;
        }
      }
      inlineParts.push(serializeNode(child, true));
    }

    lines.push(`${pad}${prefix}${inlineParts.join("").trim()}`);
    if (nestedLists.length > 0) {
      lines.push(...nestedLists);
    }
  }
  return lines.join("\n");
}

function serializeTopLevelBlock(el: Element, options: SerializeOptions): string {
  const tag = el.tagName.toLowerCase();

  if (tag === "p") {
    const alignAttr = el.getAttribute("align")?.trim().toLowerCase();
    const styleAlign = el.getAttribute("style")?.match(/text-align\s*:\s*(left|center|right|justify)/i)?.[1]?.toLowerCase();
    const align = alignAttr || styleAlign;
    const inner = serializeInlineChildren(el).replace(/<br>$/i, "");

    if (!inner.trim()) {
      return align ? `<p align="${align}"></p>` : "<br>";
    }

    if (options.useBareParagraphs && (!align || align === "left")) {
      return inner;
    }
    return align ? `<p align="${align}">${inner}</p>` : `<p>${inner}</p>`;
  }

  if (options.blockSerializationMode === "hybrid") {
    const hMatch = tag.match(/^h([1-6])$/);
    if (hMatch) {
      const level = Number(hMatch[1]);
      const align = el.getAttribute("align") || el.getAttribute("style")?.match(/text-align\s*:\s*(left|center|right|justify)/i)?.[1];
      if (!align || align === "left") {
        return `${"#".repeat(level)} ${serializeInlineChildren(el).replace(/<br>$/i, "")}`;
      }
    }
    if (tag === "hr") return "---";
    if (tag === "ul") return serializeListHybrid(el, false);
    if (tag === "ol") return serializeListHybrid(el, true);
    if (tag === "blockquote") {
      const innerLines = Array.from(el.children)
        .map((c) => serializeTopLevelBlock(c, { ...options, useBareParagraphs: true }))
        .join("\n")
        .split("\n")
        .map((line) => `> ${line}`);
      return innerLines.join("\n");
    }
  }

  return serializeNode(el, false);
}

/**
 * Serializes Tiptap editor HTML + YAML frontmatter into a clean Obsidian-compatible .md file string.
 */
export function serializeEditorHtmlToDocument(
  editorHtml: string,
  frontmatter: string | null,
  options: SerializeOptions
): string {
  const parsed = new DOMParser().parseFromString(editorHtml, "text/html");
  const blocks: string[] = [];

  for (const child of Array.from(parsed.body.childNodes)) {
    if (child.nodeType === 3) {
      const txt = (child.textContent ?? "").trim();
      if (txt) blocks.push(escapeHtmlText(txt));
      continue;
    }
    if (child.nodeType !== 1) continue;
    const serialized = serializeTopLevelBlock(child as Element, options);
    if (serialized.trim()) {
      blocks.push(serialized);
    }
  }

  // Collapse trailing empty <br> blocks if document ends with single trailing break
  while (blocks.length > 1 && blocks[blocks.length - 1] === "<br>") {
    blocks.pop();
  }

  const body = blocks.join("\n\n");
  return joinFrontmatter(frontmatter, body);
}

/**
 * Converts legacy Markdown syntax into Obsidian-supported HTML while preserving YAML frontmatter,
 * [[wikilinks]], ![[embeds]], #tags, and existing HTML tags.
 */
export function convertLegacyMarkdownToObsidianHtml(rawText: string): string {
  const { frontmatter, body } = splitFrontmatter(rawText);
  if (!body.trim()) {
    return joinFrontmatter(frontmatter, "");
  }

  const fencedBlocks: string[] = [];
  let working = body.replace(/```([a-zA-Z0-9_+-]*)\r?\n([\s\S]*?)```/g, (_m, lang: string, code: string) => {
    const idx = fencedBlocks.length;
    const cls = lang ? ` class="language-${lang}"` : "";
    fencedBlocks.push(`<pre><code${cls}>${escapeHtmlText(code.replace(/\n$/, ""))}</code></pre>`);
    return `\n\n@@FENCED_${idx}@@\n\n`;
  });

  const convertInlineMarkdown = (line: string): string => {
    // Protect inline code spans and existing HTML tags
    const tokens: string[] = [];
    let str = line.replace(/`([^`\n]+)`|<[^>]+>/g, (match) => {
      const idx = tokens.length;
      if (match.startsWith("`")) {
        tokens.push(`<code>${escapeHtmlText(match.slice(1, -1))}</code>`);
      } else {
        tokens.push(match);
      }
      return `\uE000${idx}\uE001`;
    });

    // Markdown image ![alt](url) and link [text](url) — skip ![[...]] and [[...]]
    str = str.replace(/!\[([^\]\n]*)\]\(([^)\s]+)\)/g, (_m, alt: string, src: string) => {
      const safe = validateSafeUrl(src, true);
      return safe ? `<img src="${escapeHtmlAttr(safe)}" alt="${escapeHtmlAttr(alt)}">` : _m;
    });
    str = str.replace(/(?<!!)\[([^\]\n]+)\]\(([^)\s]+)\)/g, (_m, text: string, href: string) => {
      const safe = validateSafeUrl(href, false);
      return safe ? `<a href="${escapeHtmlAttr(safe)}">${text}</a>` : text;
    });

    // Bold, italic, strikethrough, highlight
    str = str.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
    str = str.replace(/__([^_\n]+)__/g, "<strong>$1</strong>");
    str = str.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, "<em>$1</em>");
    str = str.replace(/~~([^~\n]+)~~/g, "<del>$1</del>");
    str = str.replace(/==([^=\n]+)==/g, '<mark style="background-color: rgba(255, 248, 143, 0.75)">$1</mark>');

    return str.replace(/\uE000(\d+)\uE001/g, (_m, i) => tokens[Number(i)] ?? "");
  };

  const lines = working.split(/\r?\n/);
  const outputBlocks: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    const fencedMatch = trimmed.match(/^@@FENCED_(\d+)@@$/);
    if (fencedMatch) {
      outputBlocks.push(fencedBlocks[Number(fencedMatch[1])] ?? "");
      i++;
      continue;
    }

    if (HTML_BLOCK_START_RE.test(trimmed)) {
      const htmlLines: string[] = [line];
      i++;
      while (i < lines.length && lines[i].trim() !== "") {
        htmlLines.push(lines[i]);
        i++;
      }
      outputBlocks.push(htmlLines.join("\n"));
      continue;
    }

    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      outputBlocks.push("<hr>");
      i++;
      continue;
    }

    const hMatch = line.match(/^(#{1,6})\s+(.*)$/);
    if (hMatch) {
      const lvl = hMatch[1].length;
      outputBlocks.push(`<h${lvl}>${convertInlineMarkdown(hMatch[2].trim())}</h${lvl}>`);
      i++;
      continue;
    }

    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(convertInlineMarkdown(lines[i].trim().replace(/^>\s?/, "")));
        i++;
      }
      outputBlocks.push(`<blockquote>${quoteLines.join("<br>")}</blockquote>`);
      continue;
    }

    if (/^[-+*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-+*]\s+/.test(lines[i].trim())) {
        items.push(`<li>${convertInlineMarkdown(lines[i].trim().replace(/^[-+*]\s+/, ""))}</li>`);
        i++;
      }
      outputBlocks.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${convertInlineMarkdown(lines[i].trim().replace(/^\d+\.\s+/, ""))}</li>`);
        i++;
      }
      outputBlocks.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    // Plain paragraph block
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !HTML_BLOCK_START_RE.test(lines[i].trim()) &&
      !/^(?:#{1,6}\s|>\s?|[-+*]\s|\d+\.\s|-{3,}$|\*{3,}$|_{3,}$|@@FENCED_)/.test(lines[i].trim())
    ) {
      paraLines.push(convertInlineMarkdown(lines[i]));
      i++;
    }
    outputBlocks.push(paraLines.join("<br>"));
  }

  return joinFrontmatter(frontmatter, outputBlocks.join("\n\n"));
}
