import type { Editor } from "@tiptap/core";
import type { Mark } from "@tiptap/pm/model";

const INLINE_FORMAT_MARK_NAMES = new Set([
  "bold",
  "italic",
  "underline",
  "strike",
  "code",
  "superscript",
  "subscript",
  "textStyle",
  "nestedHighlight",
]);

/**
 * Editing Toolbar-inspired Format Brush for Tiptap.
 * Captures inline HTML marks at the current cursor/selection and applies them on the next text selection.
 */
export class FormatBrushController {
  private active = false;
  private capturedMarks: Mark[] = [];
  private listeners: Set<(active: boolean) => void> = new Set();

  isActive(): boolean {
    return this.active;
  }

  onChange(listener: (active: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.active);
    }
  }

  toggle(editor: Editor): boolean {
    if (this.active) {
      this.deactivate();
      return false;
    }

    const { state } = editor;
    const { from, to, empty } = state.selection;
    let sourceMarks: readonly Mark[] = [];

    if (empty) {
      sourceMarks = state.storedMarks ?? state.selection.$from.marks();
    } else {
      // Capture marks from the first text node in selection
      state.doc.nodesBetween(from, to, (node) => {
        if (sourceMarks.length === 0 && node.isText) {
          sourceMarks = node.marks;
          return false;
        }
        return true;
      });
    }

    this.capturedMarks = sourceMarks.filter((m) =>
      INLINE_FORMAT_MARK_NAMES.has(m.type.name)
    );
    this.active = true;
    this.emit();
    return true;
  }

  deactivate(): void {
    if (!this.active) return;
    this.active = false;
    this.capturedMarks = [];
    this.emit();
  }

  /**
   * Called on mouseup after selecting target text in the editor.
   */
  applyToCurrentSelection(editor: Editor): boolean {
    if (!this.active) return false;
    const { state, view } = editor;
    const { from, to, empty } = state.selection;
    if (empty) return false;

    const tr = state.tr;
    // Clear existing inline formatting marks in target range first
    for (const markName of INLINE_FORMAT_MARK_NAMES) {
      const markType = state.schema.marks[markName];
      if (markType) {
        tr.removeMark(from, to, markType);
      }
    }

    // Apply all captured marks (including nested highlights & font color)
    for (const mark of this.capturedMarks) {
      tr.addMark(from, to, mark);
    }

    view.dispatch(tr);
    this.deactivate();
    return true;
  }
}

/**
 * Clears all inline HTML formatting marks (bold, italic, underline, strike, code, sup, sub, color, mark, link)
 * on the current selection or stored marks.
 */
export function clearAllInlineFormatting(editor: Editor): void {
  const { state, view } = editor;
  const { from, to, empty } = state.selection;

  const markTypesToClear = [
    ...INLINE_FORMAT_MARK_NAMES,
    "link",
  ];

  if (empty) {
    view.dispatch(state.tr.setStoredMarks([]));
    return;
  }

  const tr = state.tr;
  for (const name of markTypesToClear) {
    const type = state.schema.marks[name];
    if (type) {
      tr.removeMark(from, to, type);
    }
  }
  view.dispatch(tr);
}
