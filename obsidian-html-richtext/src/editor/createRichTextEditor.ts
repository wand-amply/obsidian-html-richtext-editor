import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Superscript from "@tiptap/extension-superscript";
import Subscript from "@tiptap/extension-subscript";
import TextStyle from "@tiptap/extension-text-style";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableHeader from "@tiptap/extension-table-header";
import TableCell from "@tiptap/extension-table-cell";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import type { App } from "obsidian";
import { NestedHighlight } from "src/editor/extensions/NestedHighlight";
import {
  ObsidianDetails,
  ObsidianDetailsContent,
  ObsidianDetailsSummary,
} from "src/editor/extensions/ObsidianDetails";
import {
  ObsidianColor,
  ObsidianStrike,
  ObsidianTextAlign,
} from "src/editor/extensions/ObsidianFormatting";
import {
  ObsidianEmbed,
  ObsidianTag,
  ObsidianWikilink,
} from "src/editor/extensions/ObsidianKnowledgeNodes";
import { ObsidianPasteSanitizer } from "src/editor/extensions/ObsidianPasteSanitizer";
import { validateSafeUrl } from "src/html/whitelist";

export interface RichTextEditorConfig {
  element: HTMLElement;
  initialHtml: string;
  placeholder: string;
  disableMarkdownInputRules: boolean;
  app?: App;
  getSourcePath?: () => string;
  onUpdate?: (html: string) => void;
  onSelectionUpdate?: () => void;
  onSanitizedPaste?: (strippedTags: string[]) => void;
}

/**
 * Creates a Tiptap Editor configured strictly for Obsidian-supported HTML elements
 * plus Obsidian knowledge-base inline bridge nodes ([[wikilink]], ![[embed]], #tag).
 */
export function createRichTextEditor(config: RichTextEditorConfig): Editor {
  const editor = new Editor({
    element: config.element,
    content: config.initialHtml,
    enableInputRules: !config.disableMarkdownInputRules,
    enablePasteRules: false,
    editorProps: {
      attributes: {
        class: "hrte-prosemirror-editor",
        spellcheck: "true",
      },
    },
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3, 4, 5, 6],
        },
        // Disable StarterKit's default Strike so ObsidianStrike (<del>) handles it cleanly
        strike: false,
      }),
      ObsidianStrike,
      Underline,
      Superscript,
      Subscript,
      TextStyle,
      ObsidianColor,
      NestedHighlight,
      ObsidianTextAlign.configure({
        types: ["heading", "paragraph"],
        alignments: ["left", "center", "right", "justify"],
        defaultAlignment: "left",
      }),
      ObsidianDetails,
      ObsidianDetailsSummary,
      ObsidianDetailsContent,
      Table.configure({
        resizable: false,
      }),
      TableRow,
      TableHeader,
      TableCell,
      Link.configure({
        openOnClick: false,
        autolink: false,
        validate: (href) => validateSafeUrl(href, false) !== null,
        HTMLAttributes: {
          rel: "noopener noreferrer",
        },
      }),
      Image.configure({
        inline: true,
        allowBase64: true,
      }),
      Placeholder.configure({
        placeholder: config.placeholder,
      }),
      ObsidianWikilink.configure({
        app: config.app,
        getSourcePath: config.getSourcePath,
      }),
      ObsidianEmbed.configure({
        app: config.app,
        getSourcePath: config.getSourcePath,
      }),
      ObsidianTag,
      ObsidianPasteSanitizer.configure({
        onSanitized: config.onSanitizedPaste,
      }),
    ],
    onUpdate: ({ editor: instance }) => {
      config.onUpdate?.(instance.getHTML());
    },
    onSelectionUpdate: () => {
      config.onSelectionUpdate?.();
    },
  });

  return editor;
}
