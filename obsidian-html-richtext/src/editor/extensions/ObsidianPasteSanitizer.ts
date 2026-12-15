import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { sanitizeObsidianHtml } from "src/html/whitelist";

export interface PasteSanitizerOptions {
  onSanitized?: (strippedTags: string[]) => void;
}

const PASTE_SANITIZER_KEY = new PluginKey("obsidianPasteSanitizer");

/**
 * Intercepts HTML pasted from external apps (browsers, Word, Notion, WeChat)
 * and strips any tags/attributes/CSS outside Obsidian's supported HTML subset.
 */
export const ObsidianPasteSanitizer = Extension.create<PasteSanitizerOptions>({
  name: "obsidianPasteSanitizer",

  addOptions() {
    return {
      onSanitized: undefined,
    };
  },

  addProseMirrorPlugins() {
    const onSanitized = this.options.onSanitized;

    return [
      new Plugin({
        key: PASTE_SANITIZER_KEY,
        props: {
          transformPastedHTML(html: string): string {
            const result = sanitizeObsidianHtml(html, { allowInternalNodes: false });
            if (result.strippedTags.length > 0 && onSanitized) {
              onSanitized(result.strippedTags);
            }
            return result.html;
          },
        },
      }),
    ];
  },
});
