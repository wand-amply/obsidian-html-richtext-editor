export type ToolbarPositionStyle = "top" | "following" | "both";
export type ToolbarAestheticStyle = "default" | "tiny" | "glass";
export type BlockSerializationMode = "html" | "hybrid";
export type HighlightNestMode = "nest" | "replace";
export type UiLanguage = "auto" | "zh-cn" | "en";

export interface HtmlRichTextSettings {
  /** Automatically open .md notes in the HTML RichText WYSIWYG view */
  takeOverMarkdownByDefault: boolean;
  /** Toolbar placement mode inspired by Editing Toolbar */
  positionStyle: ToolbarPositionStyle;
  /** Visual style preset inspired by Editing Toolbar */
  aestheticStyle: ToolbarAestheticStyle;
  /** Icon size in pixels */
  toolbarIconSize: number;
  /** Serialize block elements as pure HTML or Obsidian hybrid blocks */
  blockSerializationMode: BlockSerializationMode;
  /** Emit default-aligned paragraphs without <p> tags so [[wikilinks]] & #tags index in Obsidian */
  useBareParagraphs: boolean;
  /** When applying a new highlight color inside an existing highlight, nest <mark> or replace color */
  highlightNestMode: HighlightNestMode;
  /** Disable automatic Markdown input rules (e.g. typing # or ** won't convert) */
  disableMarkdownInputRules: boolean;
  /** Warn via Notice when pasted/loaded unsupported HTML tags are stripped */
  notifyOnSanitizedHtml: boolean;
  /** Show YAML frontmatter bar at top of editor */
  showFrontmatterBar: boolean;
  /** Show bottom character/word count & mode indicator */
  showFooterStatus: boolean;
  /** UI language */
  language: UiLanguage;
  /** Custom font color slots (matching Editing Toolbar's 5 custom font colors) */
  customFontColors: [string, string, string, string, string];
  /** Custom highlight color slots (matching Editing Toolbar's 5 custom highlight colors) */
  customHighlightColors: [string, string, string, string, string];
}

export const DEFAULT_SETTINGS: HtmlRichTextSettings = {
  takeOverMarkdownByDefault: true,
  positionStyle: "both",
  aestheticStyle: "default",
  toolbarIconSize: 17,
  blockSerializationMode: "html",
  useBareParagraphs: true,
  highlightNestMode: "nest",
  disableMarkdownInputRules: true,
  notifyOnSanitizedHtml: true,
  showFrontmatterBar: true,
  showFooterStatus: true,
  language: "auto",
  customFontColors: [
    "#c00000",
    "#0070c0",
    "#00b050",
    "#7030a0",
    "#e36c09",
  ],
  customHighlightColors: [
    "rgba(255, 248, 143, 0.75)",
    "rgba(255, 77, 79, 0.25)",
    "rgba(64, 169, 255, 0.25)",
    "rgba(82, 196, 26, 0.25)",
    "rgba(146, 84, 222, 0.25)",
  ],
};
