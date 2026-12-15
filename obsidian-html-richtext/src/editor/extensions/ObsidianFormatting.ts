import { Extension, mergeAttributes } from "@tiptap/core";
import Strike from "@tiptap/extension-strike";
import TextAlign from "@tiptap/extension-text-align";
import Color from "@tiptap/extension-color";
import { validateCssColor } from "src/html/whitelist";

/**
 * Use <del> instead of <s> for strikethrough to match Obsidian's canonical HTML.
 */
export const ObsidianStrike = Strike.extend({
  parseHTML() {
    return [
      { tag: "del" },
      { tag: "s" },
      { tag: "strike" },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ["del", mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0];
  },
});

/**
 * Supports <span style="color: ..."> and parses legacy <font color="..."> tags.
 */
export const ObsidianColor = Color.extend({
  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          color: {
            default: null,
            parseHTML: (element) => {
              const raw =
                element.tagName.toLowerCase() === "font"
                  ? element.getAttribute("color")
                  : element.style?.color;
              return validateCssColor(raw);
            },
            renderHTML: (attributes) => {
              const color = validateCssColor(attributes.color);
              if (!color) return {};
              return {
                style: `color: ${color}`,
              };
            },
          },
        },
      },
    ];
  },
});

/**
 * TextAlign extension that reads both `align="..."` and `style="text-align: ..."`,
 * and renders `align="..."` (compatible with Obsidian Reading View & Editing Toolbar).
 */
export const ObsidianTextAlign = TextAlign.extend({
  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          textAlign: {
            default: this.options.defaultAlignment,
            parseHTML: (element) => {
              const alignAttr = element.getAttribute("align")?.trim().toLowerCase();
              const styleAlign = element.style?.textAlign?.trim().toLowerCase();
              const candidate = alignAttr || styleAlign;
              if (candidate && this.options.alignments.includes(candidate)) {
                return candidate;
              }
              return this.options.defaultAlignment;
            },
            renderHTML: (attributes) => {
              if (!attributes.textAlign || attributes.textAlign === this.options.defaultAlignment) {
                return {};
              }
              return {
                align: attributes.textAlign,
                style: `text-align: ${attributes.textAlign}`,
              };
            },
          },
        },
      },
    ];
  },
});

/**
 * Helper extension to optionally disable Markdown input rules (e.g. `# `, `**`, `* `, `> `)
 * so typing CJK text or symbols never triggers unwanted Markdown transformations.
 */
export const DisableMarkdownShortcuts = Extension.create({
  name: "disableMarkdownShortcuts",
});
