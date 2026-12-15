import { Node, mergeAttributes } from "@tiptap/core";
import { DOMParser as PmDOMParser } from "@tiptap/pm/model";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    obsidianDetails: {
      insertDetailsBlock: (defaultSummary?: string) => ReturnType;
      toggleDetailsOpen: () => ReturnType;
    };
  }
}

export const ObsidianDetailsSummary = Node.create({
  name: "detailsSummary",
  content: "inline*",
  defining: true,
  selectable: false,
  isolating: true,

  parseHTML() {
    return [{ tag: "summary" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["summary", mergeAttributes(HTMLAttributes, { class: "hrte-details-summary" }), 0];
  },

  addKeyboardShortcuts() {
    return {
      // Pressing Enter inside <summary> moves focus into the details body paragraph
      Enter: ({ editor }) => {
        const { state } = editor;
        const { $from } = state.selection;
        if ($from.parent.type.name !== this.name) return false;

        const detailsPos = $from.before($from.depth - 1);
        const detailsNode = state.doc.nodeAt(detailsPos);
        if (!detailsNode || detailsNode.type.name !== "details") return false;

        // Open the details block if closed and move selection to first content child
        const summaryEnd = detailsPos + 1 + $from.parent.nodeSize;
        const tr = state.tr.setNodeMarkup(detailsPos, undefined, {
          ...detailsNode.attrs,
          open: true,
        });
        const targetPos = Math.min(summaryEnd + 2, tr.doc.content.size);
        editor.view.dispatch(tr);
        editor.commands.setTextSelection(targetPos);
        return true;
      },
    };
  },
});

export const ObsidianDetailsContent = Node.create({
  name: "detailsContent",
  content: "block+",
  defining: true,
  selectable: false,

  parseHTML() {
    return [
      {
        tag: "div[data-details-content]",
      },
    ];
  },

  renderHTML() {
    // Emit transparent fragment-like wrapper in editor; serializer flattens it inside <details>
    return ["div", { "data-details-content": "true", class: "hrte-details-content" }, 0];
  },
});

/**
 * Obsidian-compatible <details><summary>...</summary>...</details> collapsible block.
 */
export const ObsidianDetails = Node.create({
  name: "details",
  group: "block",
  content: "detailsSummary detailsContent",
  defining: true,
  isolating: true,

  addAttributes() {
    return {
      open: {
        default: true,
        parseHTML: (element) => element.hasAttribute("open"),
        renderHTML: (attributes) => (attributes.open ? { open: "" } : {}),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "details",
        getContent: (dom, schema) => {
          const el = dom as HTMLElement;
          const summaryEl = el.querySelector(":scope > summary");
          const summaryFrag = schema.nodes.detailsSummary
            ? undefined
            : undefined;
          void summaryFrag;

          // Build clean DOM structure so ProseMirror parses summary + content reliably
          const wrapper = el.ownerDocument.createElement("div");
          const sumClone = el.ownerDocument.createElement("summary");
          if (summaryEl) {
            sumClone.innerHTML = summaryEl.innerHTML;
          } else {
            sumClone.textContent = "Details";
          }

          const contentDiv = el.ownerDocument.createElement("div");
          contentDiv.setAttribute("data-details-content", "true");

          const bodyNodes = Array.from(el.childNodes).filter((n) => n !== summaryEl);
          if (bodyNodes.length === 0) {
            const p = el.ownerDocument.createElement("p");
            contentDiv.appendChild(p);
          } else {
            // Wrap stray inline nodes into <p> so detailsContent `block+` constraint holds
            let currentP: HTMLParagraphElement | null = null;
            const flushP = () => {
              if (currentP) {
                contentDiv.appendChild(currentP);
                currentP = null;
              }
            };
            const blockSet = new Set([
              "p", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "hr",
              "ul", "ol", "table", "pre", "details",
            ]);
            for (const child of bodyNodes) {
              if (child.nodeType === 1 && blockSet.has((child as Element).tagName.toLowerCase())) {
                flushP();
                contentDiv.appendChild(child.cloneNode(true));
              } else if (child.nodeType === 1 && (child as Element).tagName.toLowerCase() === "br") {
                flushP();
              } else {
                const text = child.textContent ?? "";
                if (child.nodeType === 3 && !text.trim() && !currentP) {
                  continue;
                }
                if (!currentP) currentP = el.ownerDocument.createElement("p");
                currentP.appendChild(child.cloneNode(true));
              }
            }
            flushP();
            if (contentDiv.children.length === 0) {
              contentDiv.appendChild(el.ownerDocument.createElement("p"));
            }
          }

          wrapper.appendChild(sumClone);
          wrapper.appendChild(contentDiv);

          return PmDOMParser.fromSchema(schema).parseSlice(wrapper).content;
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ["details", mergeAttributes(HTMLAttributes, { class: "hrte-details" }), 0];
  },

  addNodeView() {
    return ({ node, getPos, editor }) => {
      const dom = document.createElement("details");
      dom.className = "hrte-details";
      if (node.attrs.open) {
        dom.setAttribute("open", "");
      }

      const contentDOM = dom;

      const handleClick = (e: MouseEvent) => {
        const target = e.target as HTMLElement | null;
        if (!target) return;
        const summary = target.closest("summary");
        if (!summary || !dom.contains(summary)) return;

        // Toggle open state only when clicking near the disclosure marker (left 24px)
        const rect = summary.getBoundingClientRect();
        const clickInMarker = e.clientX - rect.left <= 24;
        if (clickInMarker) {
          e.preventDefault();
          const pos = typeof getPos === "function" ? getPos() : null;
          if (typeof pos === "number") {
            const nextOpen = !dom.hasAttribute("open");
            editor.view.dispatch(
              editor.state.tr.setNodeMarkup(pos, undefined, {
                ...node.attrs,
                open: nextOpen,
              })
            );
          }
        } else {
          // Prevent browser native <summary> click from toggling unexpectedly while typing
          e.preventDefault();
        }
      };

      dom.addEventListener("click", handleClick);

      return {
        dom,
        contentDOM,
        update(updatedNode) {
          if (updatedNode.type.name !== "details") return false;
          if (updatedNode.attrs.open) {
            dom.setAttribute("open", "");
          } else {
            dom.removeAttribute("open");
          }
          return true;
        },
        destroy() {
          dom.removeEventListener("click", handleClick);
        },
      };
    };
  },

  addCommands() {
    return {
      insertDetailsBlock:
        (defaultSummary = "Details") =>
        ({ chain }) => {
          return chain()
            .insertContent({
              type: this.name,
              attrs: { open: true },
              content: [
                {
                  type: "detailsSummary",
                  content: [{ type: "text", text: defaultSummary }],
                },
                {
                  type: "detailsContent",
                  content: [{ type: "paragraph" }],
                },
              ],
            })
            .run();
        },
      toggleDetailsOpen:
        () =>
        ({ state, dispatch }) => {
          const { $from } = state.selection;
          for (let d = $from.depth; d > 0; d--) {
            const node = $from.node(d);
            if (node.type.name === this.name) {
              const pos = $from.before(d);
              if (dispatch) {
                dispatch(
                  state.tr.setNodeMarkup(pos, undefined, {
                    ...node.attrs,
                    open: !node.attrs.open,
                  })
                );
              }
              return true;
            }
          }
          return false;
        },
    };
  },
});
