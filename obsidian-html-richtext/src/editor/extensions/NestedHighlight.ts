import { Mark, mergeAttributes } from "@tiptap/core";
import { validateCssColor } from "src/html/whitelist";
import type { HighlightNestMode } from "src/settings/settingsData";

export interface NestedHighlightOptions {
  HTMLAttributes: Record<string, unknown>;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    nestedHighlight: {
      /**
       * Apply or toggle a highlight color, optionally nesting inside existing highlights.
       */
      applyHighlightColor: (color: string, mode?: HighlightNestMode) => ReturnType;
      /**
       * Remove a specific highlight color layer, or all highlights if no color given.
       */
      clearHighlightColor: (color?: string) => ReturnType;
    };
  }
}

/**
 * Nested multi-color <mark style="background-color: ..."> mark.
 * Uses `excludes: ""` so multiple highlight layers with different colors can nest cleanly
 * (e.g., red sentence highlight containing blue highlighted words) without delimiter conflicts.
 */
export const NestedHighlight = Mark.create<NestedHighlightOptions>({
  name: "nestedHighlight",

  // Empty string disables mutual exclusion — allowing <mark> inside <mark> for distinct colors
  excludes: "",

  spanning: true,

  addOptions() {
    return {
      HTMLAttributes: {},
    };
  },

  addAttributes() {
    return {
      color: {
        default: "rgba(255, 248, 143, 0.75)",
        parseHTML: (element) => {
          const styleColor =
            element.style?.backgroundColor ||
            element.style?.background ||
            element.getAttribute("data-color");
          return validateCssColor(styleColor) ?? "rgba(255, 248, 143, 0.75)";
        },
        renderHTML: (attributes) => {
          const color = validateCssColor(String(attributes.color ?? ""));
          if (!color) return {};
          return {
            style: `background-color: ${color}`,
          };
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "mark",
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ["mark", mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0];
  },

  addCommands() {
    return {
      applyHighlightColor:
        (color: string, mode: HighlightNestMode = "nest") =>
        ({ state, tr, dispatch }) => {
          const safeColor = validateCssColor(color);
          if (!safeColor) return false;

          const markType = this.type;
          const { from, to, empty } = state.selection;

          if (empty) {
            const stored = state.storedMarks ?? state.selection.$from.marks();
            const existingSame = stored.find(
              (m) => m.type === markType && m.attrs.color === safeColor
            );
            let nextMarks = stored;
            if (existingSame) {
              nextMarks = stored.filter((m) => m !== existingSame);
            } else {
              if (mode === "replace") {
                nextMarks = stored.filter((m) => m.type !== markType);
              }
              nextMarks = markType.create({ color: safeColor }).addToSet(nextMarks);
            }
            if (dispatch) {
              dispatch(tr.setStoredMarks(nextMarks));
            }
            return true;
          }

          // Check whether the entire selection already carries this exact color layer
          let allHaveSameColor = true;
          state.doc.nodesBetween(from, to, (node) => {
            if (!node.isText) return;
            const hasSame = node.marks.some(
              (m) => m.type === markType && m.attrs.color === safeColor
            );
            if (!hasSame) allHaveSameColor = false;
          });

          if (dispatch) {
            if (allHaveSameColor) {
              // Toggle off only this specific color layer while keeping outer highlights intact
              state.doc.nodesBetween(from, to, (node, pos) => {
                if (!node.isText) return;
                const segFrom = Math.max(from, pos);
                const segTo = Math.min(to, pos + node.nodeSize);
                for (const m of node.marks) {
                  if (m.type === markType && m.attrs.color === safeColor) {
                    tr.removeMark(segFrom, segTo, m);
                  }
                }
              });
            } else {
              if (mode === "replace") {
                tr.removeMark(from, to, markType);
              }
              tr.addMark(from, to, markType.create({ color: safeColor }));
            }
            dispatch(tr);
          }
          return true;
        },

      clearHighlightColor:
        (color?: string) =>
        ({ state, tr, dispatch }) => {
          const markType = this.type;
          const { from, to, empty } = state.selection;

          if (empty) {
            const stored = state.storedMarks ?? state.selection.$from.marks();
            const filtered = color
              ? stored.filter((m) => !(m.type === markType && m.attrs.color === color))
              : stored.filter((m) => m.type !== markType);
            if (dispatch) {
              dispatch(tr.setStoredMarks(filtered));
            }
            return true;
          }

          if (dispatch) {
            if (!color) {
              tr.removeMark(from, to, markType);
            } else {
              state.doc.nodesBetween(from, to, (node, pos) => {
                if (!node.isText) return;
                const segFrom = Math.max(from, pos);
                const segTo = Math.min(to, pos + node.nodeSize);
                for (const m of node.marks) {
                  if (m.type === markType && m.attrs.color === color) {
                    tr.removeMark(segFrom, segTo, m);
                  }
                }
              });
            }
            dispatch(tr);
          }
          return true;
        },
    };
  },
});
