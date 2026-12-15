import { Node, mergeAttributes } from "@tiptap/core";
import type { App, TFile } from "obsidian";

export interface ObsidianNodePluginOptions {
  app?: App;
  getSourcePath?: () => string;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    obsidianWikilink: {
      insertWikilink: (target: string, alias?: string) => ReturnType;
    };
    obsidianEmbed: {
      insertEmbed: (target: string, alias?: string) => ReturnType;
    };
    obsidianTag: {
      insertObsidianTag: (tag: string) => ReturnType;
    };
  }
}

const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "avif"]);

export const ObsidianWikilink = Node.create<ObsidianNodePluginOptions>({
  name: "obsidianWikilink",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addOptions() {
    return {
      app: undefined,
      getSourcePath: () => "",
    };
  },

  addAttributes() {
    return {
      target: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-target") ?? "",
        renderHTML: (attrs) => ({ "data-target": attrs.target }),
      },
      alias: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-alias") ?? "",
        renderHTML: (attrs) => (attrs.alias ? { "data-alias": attrs.alias } : {}),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'span[data-obsidian-wikilink="true"]',
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const label = (node.attrs.alias || node.attrs.target || "").trim();
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        "data-obsidian-wikilink": "true",
        class: "hrte-wikilink internal-link",
      }),
      label,
    ];
  },

  addNodeView() {
    return ({ node }) => {
      const span = document.createElement("span");
      span.className = "hrte-wikilink internal-link";
      span.setAttribute("data-obsidian-wikilink", "true");
      span.setAttribute("data-target", String(node.attrs.target ?? ""));
      if (node.attrs.alias) {
        span.setAttribute("data-alias", String(node.attrs.alias));
      }
      span.title = `[[${node.attrs.target}${node.attrs.alias ? `|${node.attrs.alias}` : ""}]]`;
      span.textContent = String(node.attrs.alias || node.attrs.target || "");

      const onClick = (e: MouseEvent) => {
        if (!this.options.app) return;
        const target = String(node.attrs.target ?? "").trim();
        if (!target) return;
        e.preventDefault();
        e.stopPropagation();
        const sourcePath = this.options.getSourcePath?.() ?? "";
        void this.options.app.workspace.openLinkText(target, sourcePath, e.metaKey || e.ctrlKey);
      };

      span.addEventListener("click", onClick);

      return {
        dom: span,
        destroy() {
          span.removeEventListener("click", onClick);
        },
      };
    };
  },

  addCommands() {
    return {
      insertWikilink:
        (target: string, alias?: string) =>
        ({ chain }) => {
          const cleanTarget = target.trim();
          if (!cleanTarget) return false;
          return chain()
            .insertContent({
              type: this.name,
              attrs: {
                target: cleanTarget,
                alias: alias?.trim() ?? "",
              },
            })
            .run();
        },
    };
  },
});

export const ObsidianEmbed = Node.create<ObsidianNodePluginOptions>({
  name: "obsidianEmbed",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addOptions() {
    return {
      app: undefined,
      getSourcePath: () => "",
    };
  },

  addAttributes() {
    return {
      target: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-target") ?? "",
        renderHTML: (attrs) => ({ "data-target": attrs.target }),
      },
      alias: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-alias") ?? "",
        renderHTML: (attrs) => (attrs.alias ? { "data-alias": attrs.alias } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-obsidian-embed="true"]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const label = node.attrs.alias
      ? `![[${node.attrs.target}|${node.attrs.alias}]]`
      : `![[${node.attrs.target}]]`;
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        "data-obsidian-embed": "true",
        class: "hrte-embed",
      }),
      label,
    ];
  },

  addNodeView() {
    return ({ node }) => {
      const wrapper = document.createElement("span");
      wrapper.className = "hrte-embed";
      wrapper.setAttribute("data-obsidian-embed", "true");
      const target = String(node.attrs.target ?? "");
      const alias = String(node.attrs.alias ?? "");
      wrapper.setAttribute("data-target", target);
      if (alias) wrapper.setAttribute("data-alias", alias);

      const app = this.options.app;
      const sourcePath = this.options.getSourcePath?.() ?? "";
      const cleanLink = target.split("#")[0].trim();
      const dest: TFile | null = app
        ? app.metadataCache.getFirstLinkpathDest(cleanLink, sourcePath)
        : null;

      if (dest && app && IMAGE_EXTS.has(dest.extension.toLowerCase())) {
        const img = document.createElement("img");
        img.className = "hrte-embed-image";
        img.src = app.vault.getResourcePath(dest);
        img.alt = alias || dest.basename;
        if (/^\d+$/.test(alias)) {
          img.style.maxWidth = `${alias}px`;
        }
        wrapper.appendChild(img);
      } else {
        const badge = document.createElement("span");
        badge.className = "hrte-embed-badge";
        badge.textContent = alias ? `![[${target}|${alias}]]` : `![[${target}]]`;
        wrapper.appendChild(badge);
      }

      const onClick = (e: MouseEvent) => {
        if (!app || !target) return;
        e.preventDefault();
        e.stopPropagation();
        void app.workspace.openLinkText(cleanLink, sourcePath, e.metaKey || e.ctrlKey);
      };

      wrapper.addEventListener("click", onClick);

      return {
        dom: wrapper,
        destroy() {
          wrapper.removeEventListener("click", onClick);
        },
      };
    };
  },

  addCommands() {
    return {
      insertEmbed:
        (target: string, alias?: string) =>
        ({ chain }) => {
          const cleanTarget = target.trim();
          if (!cleanTarget) return false;
          return chain()
            .insertContent({
              type: this.name,
              attrs: {
                target: cleanTarget,
                alias: alias?.trim() ?? "",
              },
            })
            .run();
        },
    };
  },
});

export const ObsidianTag = Node.create({
  name: "obsidianTag",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      tag: {
        default: "",
        parseHTML: (el) => (el.getAttribute("data-tag") ?? "").replace(/^#/, ""),
        renderHTML: (attrs) => ({ "data-tag": String(attrs.tag ?? "").replace(/^#/, "") }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-obsidian-tag="true"]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const clean = String(node.attrs.tag ?? "").replace(/^#/, "");
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        "data-obsidian-tag": "true",
        class: "hrte-tag tag",
      }),
      `#${clean}`,
    ];
  },

  addCommands() {
    return {
      insertObsidianTag:
        (tag: string) =>
        ({ chain }) => {
          const clean = tag.trim().replace(/^#/, "");
          if (!clean) return false;
          return chain()
            .insertContent({
              type: this.name,
              attrs: { tag: clean },
            })
            .run();
        },
    };
  },
});
