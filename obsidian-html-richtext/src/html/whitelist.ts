export interface SanitizeOptions {
  /** Allow trusted internal data-obsidian-* markers when passing internally constructed HTML */
  allowInternalNodes?: boolean;
  /** Optional Document instance (useful in tests or multi-window Obsidian) */
  doc?: Document;
}

export interface SanitizeResult {
  html: string;
  strippedTags: string[];
}

/**
 * Tags that Obsidian strips completely along with their subtree (XSS / unsupported active elements).
 */
const DROP_WITH_CONTENT_TAGS = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "applet",
  "frame",
  "frameset",
  "noscript",
  "template",
  "svg",
  "math",
  "form",
  "input",
  "button",
  "textarea",
  "select",
  "option",
  "meta",
  "link",
  "base",
  "title",
  "head",
]);

/**
 * Strict Obsidian-supported HTML tag whitelist enforced by this editor.
 */
export const ALLOWED_OBSIDIAN_TAGS = new Set([
  // Inline formatting & links
  "strong",
  "em",
  "u",
  "del",
  "code",
  "sup",
  "sub",
  "mark",
  "span",
  "a",
  "br",
  "img",
  // Block structure
  "p",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "blockquote",
  "hr",
  "ul",
  "ol",
  "li",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "details",
  "summary",
  "pre",
]);

const BLOCK_UNWRAP_HINT_TAGS = new Set([
  "div",
  "section",
  "article",
  "header",
  "footer",
  "aside",
  "main",
  "nav",
  "figure",
  "figcaption",
  "address",
]);

const ALLOWED_ALIGN_VALUES = new Set(["left", "center", "right", "justify"]);

const SAFE_NAMED_COLORS = new Set([
  "aliceblue", "antiquewhite", "aqua", "aquamarine", "azure", "beige", "bisque",
  "black", "blanchedalmond", "blue", "blueviolet", "brown", "burlywood",
  "cadetblue", "chartreuse", "chocolate", "coral", "cornflowerblue", "cornsilk",
  "crimson", "cyan", "darkblue", "darkcyan", "darkgoldenrod", "darkgray",
  "darkgreen", "darkgrey", "darkkhaki", "darkmagenta", "darkolivegreen",
  "darkorange", "darkorchid", "darkred", "darksalmon", "darkseagreen",
  "darkslateblue", "darkslategray", "darkslategrey", "darkturquoise",
  "darkviolet", "deeppink", "deepskyblue", "dimgray", "dimgrey", "dodgerblue",
  "firebrick", "floralwhite", "forestgreen", "fuchsia", "gainsboro",
  "ghostwhite", "gold", "goldenrod", "gray", "green", "greenyellow", "grey",
  "honeydew", "hotpink", "indianred", "indigo", "ivory", "khaki", "lavender",
  "lavenderblush", "lawngreen", "lemonchiffon", "lightblue", "lightcoral",
  "lightcyan", "lightgoldenrodyellow", "lightgray", "lightgreen", "lightgrey",
  "lightpink", "lightsalmon", "lightseagreen", "lightskyblue", "lightslategray",
  "lightslategrey", "lightsteelblue", "lightyellow", "lime", "limegreen",
  "linen", "magenta", "maroon", "mediumaquamarine", "mediumblue",
  "mediumorchid", "mediumpurple", "mediumseagreen", "mediumslateblue",
  "mediumspringgreen", "mediumturquoise", "mediumvioletred", "midnightblue",
  "mintcream", "mistyrose", "moccasin", "navajowhite", "navy", "oldlace",
  "olive", "olivedrab", "orange", "orangered", "orchid", "palegoldenrod",
  "palegreen", "paleturquoise", "palevioletred", "papayawhip", "peachpuff",
  "peru", "pink", "plum", "powderblue", "purple", "rebeccapurple", "red",
  "rosybrown", "royalblue", "saddlebrown", "salmon", "sandybrown", "seagreen",
  "seashell", "sienna", "silver", "skyblue", "slateblue", "slategray",
  "slategrey", "snow", "springgreen", "steelblue", "tan", "teal", "thistle",
  "tomato", "transparent", "turquoise", "violet", "wheat", "white",
  "whitesmoke", "yellow", "yellowgreen", "currentcolor",
]);

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const RGB_COLOR_RE = /^rgba?\(\s*\d{1,3}%?\s*,\s*\d{1,3}%?\s*,\s*\d{1,3}%?(?:\s*,\s*(?:0|1|0?\.\d+|\d{1,3}%))?\s*\)$/i;
const RGB_SPACE_COLOR_RE = /^rgba?\(\s*\d{1,3}%?\s+\d{1,3}%?\s+\d{1,3}%?(?:\s*\/\s*(?:0|1|0?\.\d+|\d{1,3}%))?\s*\)$/i;
const HSL_COLOR_RE = /^hsla?\(\s*\d{1,3}(?:deg|rad|grad|turn)?\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%(?:\s*,\s*(?:0|1|0?\.\d+|\d{1,3}%))?\s*\)$/i;

export function validateCssColor(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 64) return null;

  if (
    HEX_COLOR_RE.test(trimmed) ||
    RGB_COLOR_RE.test(trimmed) ||
    RGB_SPACE_COLOR_RE.test(trimmed) ||
    HSL_COLOR_RE.test(trimmed)
  ) {
    return trimmed;
  }

  const lower = trimmed.toLowerCase();
  if (SAFE_NAMED_COLORS.has(lower)) {
    return lower;
  }

  return null;
}

export function validateSafeUrl(raw: string | null | undefined, allowDataImage = false): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Strip ASCII control chars / whitespace tricks before protocol check
  const normalized = trimmed.replace(/[\u0000-\u001f\u007f\s]+/g, "");
  const lower = normalized.toLowerCase();

  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("file:")
  ) {
    return null;
  }

  if (lower.startsWith("data:")) {
    if (allowDataImage && /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[a-z0-9+/=]+$/i.test(normalized)) {
      return trimmed;
    }
    return null;
  }

  if (
    lower.startsWith("http://") ||
    lower.startsWith("https://") ||
    lower.startsWith("mailto:") ||
    lower.startsWith("obsidian://") ||
    lower.startsWith("app://")
  ) {
    return trimmed;
  }

  // Relative or anchor URL without protocol scheme
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(lower)) {
    return trimmed;
  }

  return null;
}

function parseStyleDeclarations(styleAttr: string | null): Map<string, string> {
  const result = new Map<string, string>();
  if (!styleAttr) return result;
  for (const part of styleAttr.split(";")) {
    const idx = part.indexOf(":");
    if (idx === -1) continue;
    const prop = part.slice(0, idx).trim().toLowerCase();
    const val = part.slice(idx + 1).trim();
    if (prop && val) {
      result.set(prop, val);
    }
  }
  return result;
}

function getParserDocument(doc?: Document): Document {
  if (doc) return doc;
  if (typeof DOMParser !== "undefined") {
    return new DOMParser().parseFromString("", "text/html");
  }
  throw new Error("DOMParser is unavailable in the current environment");
}

function normalizeTagName(rawTag: string, el: Element): string {
  const tag = rawTag.toLowerCase();
  if (tag === "b") return "strong";
  if (tag === "i") return "em";
  if (tag === "s" || tag === "strike") return "del";
  if (tag === "font") return "span";
  if (tag === "center") return "p";
  void el;
  return tag;
}

function extractAlign(el: Element): string | null {
  const alignAttr = el.getAttribute("align")?.trim().toLowerCase();
  if (alignAttr && ALLOWED_ALIGN_VALUES.has(alignAttr)) {
    return alignAttr;
  }
  const styles = parseStyleDeclarations(el.getAttribute("style"));
  const textAlign = styles.get("text-align")?.trim().toLowerCase();
  if (textAlign && ALLOWED_ALIGN_VALUES.has(textAlign)) {
    return textAlign;
  }
  return null;
}

function sanitizeElementAttributes(
  sourceEl: Element,
  normalizedTag: string,
  targetEl: Element,
  allowInternalNodes: boolean
): void {
  const styles = parseStyleDeclarations(sourceEl.getAttribute("style"));

  switch (normalizedTag) {
    case "p":
    case "h1":
    case "h2":
    case "h3":
    case "h4":
    case "h5":
    case "h6": {
      const align =
        sourceEl.tagName.toLowerCase() === "center"
          ? "center"
          : extractAlign(sourceEl);
      if (align) {
        targetEl.setAttribute("align", align);
      }
      break;
    }

    case "mark": {
      const bg = validateCssColor(
        styles.get("background-color") ??
          styles.get("background") ??
          sourceEl.getAttribute("data-color")
      );
      if (bg) {
        targetEl.setAttribute("style", `background-color: ${bg}`);
      }
      break;
    }

    case "span": {
      if (allowInternalNodes) {
        if (sourceEl.getAttribute("data-obsidian-wikilink") === "true") {
          targetEl.setAttribute("data-obsidian-wikilink", "true");
          const target = sourceEl.getAttribute("data-target") ?? "";
          const alias = sourceEl.getAttribute("data-alias") ?? "";
          targetEl.setAttribute("data-target", target);
          if (alias) targetEl.setAttribute("data-alias", alias);
          return;
        }
        if (sourceEl.getAttribute("data-obsidian-embed") === "true") {
          targetEl.setAttribute("data-obsidian-embed", "true");
          const target = sourceEl.getAttribute("data-target") ?? "";
          const alias = sourceEl.getAttribute("data-alias") ?? "";
          targetEl.setAttribute("data-target", target);
          if (alias) targetEl.setAttribute("data-alias", alias);
          return;
        }
        if (sourceEl.getAttribute("data-obsidian-tag") === "true") {
          targetEl.setAttribute("data-obsidian-tag", "true");
          targetEl.setAttribute("data-tag", sourceEl.getAttribute("data-tag") ?? "");
          return;
        }
      }

      const rawColor =
        sourceEl.tagName.toLowerCase() === "font"
          ? sourceEl.getAttribute("color") ?? styles.get("color")
          : styles.get("color");
      const color = validateCssColor(rawColor);
      const bg = validateCssColor(styles.get("background-color") ?? styles.get("background"));
      const styleParts: string[] = [];
      if (color) styleParts.push(`color: ${color}`);
      if (bg) styleParts.push(`background-color: ${bg}`);
      if (styleParts.length > 0) {
        targetEl.setAttribute("style", styleParts.join("; "));
      }
      break;
    }

    case "a": {
      const href = validateSafeUrl(sourceEl.getAttribute("href"), false);
      if (href) {
        targetEl.setAttribute("href", href);
      }
      const title = sourceEl.getAttribute("title")?.trim();
      if (title) {
        targetEl.setAttribute("title", title);
      }
      break;
    }

    case "img": {
      const src = validateSafeUrl(sourceEl.getAttribute("src"), true);
      if (src) {
        targetEl.setAttribute("src", src);
      }
      const alt = sourceEl.getAttribute("alt");
      if (alt !== null) targetEl.setAttribute("alt", alt);
      const title = sourceEl.getAttribute("title");
      if (title) targetEl.setAttribute("title", title);
      const width = sourceEl.getAttribute("width")?.trim();
      if (width && /^\d{1,5}(?:px|%)?$/i.test(width)) targetEl.setAttribute("width", width);
      const height = sourceEl.getAttribute("height")?.trim();
      if (height && /^\d{1,5}(?:px|%)?$/i.test(height)) targetEl.setAttribute("height", height);
      break;
    }

    case "ol": {
      const start = sourceEl.getAttribute("start")?.trim();
      if (start && /^\d+$/.test(start)) {
        targetEl.setAttribute("start", start);
      }
      break;
    }

    case "th":
    case "td": {
      const colspan = sourceEl.getAttribute("colspan")?.trim();
      if (colspan && /^\d+$/.test(colspan) && Number(colspan) > 1) {
        targetEl.setAttribute("colspan", colspan);
      }
      const rowspan = sourceEl.getAttribute("rowspan")?.trim();
      if (rowspan && /^\d+$/.test(rowspan) && Number(rowspan) > 1) {
        targetEl.setAttribute("rowspan", rowspan);
      }
      const align = extractAlign(sourceEl);
      if (align) {
        targetEl.setAttribute("align", align);
      }
      break;
    }

    case "details": {
      if (sourceEl.hasAttribute("open")) {
        targetEl.setAttribute("open", "");
      }
      break;
    }

    case "code": {
      const cls = sourceEl.getAttribute("class")?.trim();
      if (cls) {
        const langMatch = cls.match(/\blanguage-([a-zA-Z0-9_+-]+)\b/);
        if (langMatch) {
          targetEl.setAttribute("class", `language-${langMatch[1]}`);
        }
      }
      break;
    }

    default:
      break;
  }
}

const BLOCK_TAG_NAMES = new Set([
  "p", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "hr",
  "ul", "ol", "li", "table", "thead", "tbody", "tfoot", "tr",
  "th", "td", "details", "summary", "pre",
]);

function containsBlockChild(el: Element): boolean {
  for (const child of Array.from(el.children)) {
    const tag = child.tagName.toLowerCase();
    if (BLOCK_TAG_NAMES.has(tag) || BLOCK_UNWRAP_HINT_TAGS.has(tag)) {
      return true;
    }
  }
  return false;
}

function sanitizeNodeInto(
  node: Node,
  targetParent: Node,
  outDoc: Document,
  strippedTags: Set<string>,
  allowInternalNodes: boolean
): void {
  if (node.nodeType === 3 /* TEXT_NODE */) {
    targetParent.appendChild(outDoc.createTextNode(node.textContent ?? ""));
    return;
  }

  if (node.nodeType !== 1 /* ELEMENT_NODE */) {
    return;
  }

  const el = node as Element;
  const rawTag = el.tagName.toLowerCase();

  if (DROP_WITH_CONTENT_TAGS.has(rawTag)) {
    strippedTags.add(rawTag);
    return;
  }

  const normalizedTag = normalizeTagName(rawTag, el);

  if (!ALLOWED_OBSIDIAN_TAGS.has(normalizedTag)) {
    strippedTags.add(rawTag);
    // For block container wrappers with inline-only content, preserve paragraph separation
    if (BLOCK_UNWRAP_HINT_TAGS.has(rawTag) && !containsBlockChild(el)) {
      const hasMeaningfulContent =
        (el.textContent ?? "").trim().length > 0 || el.querySelector("br, img") !== null;
      if (hasMeaningfulContent) {
        const pEl = outDoc.createElement("p");
        for (const child of Array.from(el.childNodes)) {
          sanitizeNodeInto(child, pEl, outDoc, strippedTags, allowInternalNodes);
        }
        targetParent.appendChild(pEl);
        return;
      }
    }

    for (const child of Array.from(el.childNodes)) {
      sanitizeNodeInto(child, targetParent, outDoc, strippedTags, allowInternalNodes);
    }
    return;
  }

  // Drop empty meaningless <span> wrappers unless they carry styles or internal node markers
  const newEl = outDoc.createElement(normalizedTag);
  sanitizeElementAttributes(el, normalizedTag, newEl, allowInternalNodes);

  for (const child of Array.from(el.childNodes)) {
    sanitizeNodeInto(child, newEl, outDoc, strippedTags, allowInternalNodes);
  }

  // If an inline <span> ended up with zero attributes, unwrap it cleanly
  if (normalizedTag === "span" && newEl.attributes.length === 0) {
    while (newEl.firstChild) {
      targetParent.appendChild(newEl.firstChild);
    }
    return;
  }

  // If <a> has no safe href, unwrap its text content
  if (normalizedTag === "a" && !newEl.hasAttribute("href")) {
    while (newEl.firstChild) {
      targetParent.appendChild(newEl.firstChild);
    }
    return;
  }

  // If <img> has no safe src, drop it
  if (normalizedTag === "img" && !newEl.hasAttribute("src")) {
    return;
  }

  targetParent.appendChild(newEl);
}

/**
 * Sanitizes arbitrary HTML into the strict Obsidian-supported HTML subset.
 * Runs inside an inert DOMParser document so scripts/resources are never evaluated.
 */
export function sanitizeObsidianHtml(rawHtml: string, options: SanitizeOptions = {}): SanitizeResult {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(rawHtml, "text/html");
  const outDoc = getParserDocument(options.doc);
  const container = outDoc.createElement("div");
  const strippedTags = new Set<string>();
  const allowInternalNodes = options.allowInternalNodes ?? false;

  for (const child of Array.from(parsed.body.childNodes)) {
    sanitizeNodeInto(child, container, outDoc, strippedTags, allowInternalNodes);
  }

  return {
    html: container.innerHTML,
    strippedTags: Array.from(strippedTags),
  };
}
