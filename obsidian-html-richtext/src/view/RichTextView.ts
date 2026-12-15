import type { Editor } from "@tiptap/core";
import { Notice, TextFileView, TFile, WorkspaceLeaf, setIcon } from "obsidian";
import {
  convertLegacyMarkdownToObsidianHtml,
  parseDocumentToEditorHtml,
  serializeEditorHtmlToDocument,
} from "src/codec/documentCodec";
import { createRichTextEditor } from "src/editor/createRichTextEditor";
import { FormatBrushController } from "src/editor/extensions/FormatBrushPlugin";
import { t } from "src/i18n/translations";
import type HtmlRichTextPlugin from "src/main";
import { RichTextToolbarController } from "src/toolbar/RichTextToolbar";

export const VIEW_TYPE_HTML_RICHTEXT = "html-richtext-view";

export class RichTextView extends TextFileView {
  private plugin: HtmlRichTextPlugin;
  public editor: Editor | null = null;
  private toolbar: RichTextToolbarController | null = null;
  private formatBrush = new FormatBrushController();

  private rootEl!: HTMLElement;
  private scrollerEl!: HTMLElement;
  private frontmatterEl!: HTMLElement;
  private titleEl!: HTMLElement;
  private editorHostEl!: HTMLElement;
  private footerEl!: HTMLElement;
  private suggestEl: HTMLElement | null = null;
  private suggestItems: TFile[] = [];
  private suggestSelectedIdx = 0;
  private suggestRange: { from: number; to: number } | null = null;

  private frontmatter: string | null = null;
  private isApplyingExternalData = false;
  private lastSerializedData = "";
  private frontmatterCollapsed = true;
  private frontmatterEditing = false;

  private boundKeyDown: ((e: KeyboardEvent) => void) | null = null;
  private boundMouseUp: (() => void) | null = null;

  constructor(leaf: WorkspaceLeaf, plugin: HtmlRichTextPlugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType(): string {
    return VIEW_TYPE_HTML_RICHTEXT;
  }

  getDisplayText(): string {
    return this.file?.basename ?? t("pluginTitle", this.plugin.settings.language);
  }

  getIcon(): string {
    return "type";
  }

  async onOpen(): Promise<void> {
    const lang = this.plugin.settings.language;

    this.addAction("wand-2", t("convertLegacyMarkdown", lang), () => {
      this.convertCurrentLegacyMarkdown();
    });

    this.addAction("code-2", t("switchToNativeView", lang), () => {
      void this.plugin.switchLeafToNativeView(this.leaf, this.file);
    });

    this.contentEl.empty();
    this.contentEl.addClass("hrte-view-container");

    this.rootEl = this.contentEl.createDiv({ cls: "hrte-workspace-root" });
    this.scrollerEl = this.rootEl.createDiv({ cls: "hrte-editor-scroller" });
    const innerCol = this.scrollerEl.createDiv({ cls: "hrte-editor-column" });

    this.frontmatterEl = innerCol.createDiv({ cls: "hrte-frontmatter-bar" });
    this.titleEl = innerCol.createEl("div", {
      cls: "hrte-inline-title",
      attr: { contenteditable: "true", spellcheck: "false" },
    });
    this.bindTitleRenameEvents();

    this.editorHostEl = innerCol.createDiv({ cls: "hrte-editor-host" });
    this.footerEl = this.rootEl.createDiv({ cls: "hrte-footer-bar" });

    this.mountEditor("<p></p>");
  }

  private bindTitleRenameEvents(): void {
    this.titleEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        this.titleEl.blur();
        this.editor?.commands.focus("start");
      }
    });

    this.titleEl.addEventListener("blur", () => {
      void this.commitTitleRename();
    });
  }

  private async commitTitleRename(): Promise<void> {
    if (!this.file) return;
    const nextName = (this.titleEl.textContent ?? "").trim().replace(/[\\/:*?"<>|]/g, "");
    if (!nextName || nextName === this.file.basename) {
      this.titleEl.setText(this.file.basename);
      return;
    }
    const parentPath = this.file.parent?.path ?? "";
    const newPath =
      parentPath && parentPath !== "/"
        ? `${parentPath}/${nextName}.${this.file.extension}`
        : `${nextName}.${this.file.extension}`;
    try {
      await this.app.fileManager.renameFile(this.file, newPath);
    } catch {
      this.titleEl.setText(this.file.basename);
    }
  }

  private mountEditor(initialHtml: string): void {
    this.destroyEditor();

    const settings = this.plugin.settings;
    this.editor = createRichTextEditor({
      element: this.editorHostEl,
      initialHtml,
      placeholder: t("editorPlaceholder", settings.language),
      disableMarkdownInputRules: settings.disableMarkdownInputRules,
      app: this.app,
      getSourcePath: () => this.file?.path ?? "",
      onUpdate: (html) => {
        if (this.isApplyingExternalData) return;
        this.syncSerializedData(html);
        this.updateFooter();
        this.updateWikilinkSuggester();
      },
      onSelectionUpdate: () => {
        this.toolbar?.refreshStates();
        this.updateWikilinkSuggester();
      },
      onSanitizedPaste: (strippedTags) => {
        if (this.plugin.settings.notifyOnSanitizedHtml && strippedTags.length > 0) {
          new Notice(
            `${t("sanitizedTagsNotice", this.plugin.settings.language)}${strippedTags.join(", ")}`
          );
        }
      },
    });

    this.toolbar = new RichTextToolbarController({
      app: this.app,
      editor: this.editor,
      containerEl: this.rootEl,
      editorHostEl: this.scrollerEl,
      formatBrush: this.formatBrush,
      getSettings: () => this.plugin.settings,
      onUpdateSetting: async (key, val) => {
        this.plugin.settings[key] = val;
        await this.plugin.saveSettings();
      },
    });

    // Format brush completion on mouseup after dragging selection
    this.boundMouseUp = () => {
      if (this.editor && this.formatBrush.isActive()) {
        this.formatBrush.applyToCurrentSelection(this.editor);
        this.toolbar?.refreshStates();
      }
      window.setTimeout(() => this.toolbar?.updateFollowingPosition(), 10);
    };
    this.editorHostEl.addEventListener("mouseup", this.boundMouseUp);

    // Keyboard navigation for [[ wikilink suggester
    this.boundKeyDown = (e: KeyboardEvent) => {
      if (!this.suggestEl || this.suggestItems.length === 0) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        this.suggestSelectedIdx = (this.suggestSelectedIdx + 1) % this.suggestItems.length;
        this.renderSuggestItems();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        this.suggestSelectedIdx =
          (this.suggestSelectedIdx - 1 + this.suggestItems.length) % this.suggestItems.length;
        this.renderSuggestItems();
      } else if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        const chosen = this.suggestItems[this.suggestSelectedIdx];
        if (chosen) this.acceptWikilinkSuggestion(chosen.basename);
      } else if (e.key === "Escape") {
        e.preventDefault();
        this.closeSuggester();
      }
    };
    this.editorHostEl.addEventListener("keydown", this.boundKeyDown, true);

    this.renderFrontmatterBar();
    this.updateFooter();
  }

  private destroyEditor(): void {
    this.closeSuggester();
    if (this.boundMouseUp) {
      this.editorHostEl?.removeEventListener("mouseup", this.boundMouseUp);
      this.boundMouseUp = null;
    }
    if (this.boundKeyDown) {
      this.editorHostEl?.removeEventListener("keydown", this.boundKeyDown, true);
      this.boundKeyDown = null;
    }
    this.toolbar?.destroy();
    this.toolbar = null;
    this.editor?.destroy();
    this.editor = null;
  }

  private syncSerializedData(editorHtml: string): void {
    const serialized = serializeEditorHtmlToDocument(editorHtml, this.frontmatter, {
      blockSerializationMode: this.plugin.settings.blockSerializationMode,
      useBareParagraphs: this.plugin.settings.useBareParagraphs,
    });
    if (serialized !== this.lastSerializedData) {
      this.lastSerializedData = serialized;
      this.data = serialized;
      this.requestSave();
    }
  }

  getViewData(): string {
    if (!this.editor) return this.data;
    const serialized = serializeEditorHtmlToDocument(
      this.editor.getHTML(),
      this.frontmatter,
      {
        blockSerializationMode: this.plugin.settings.blockSerializationMode,
        useBareParagraphs: this.plugin.settings.useBareParagraphs,
      }
    );
    this.lastSerializedData = serialized;
    return serialized;
  }

  setViewData(data: string, clear: boolean): void {
    this.data = data;
    if (this.file) {
      this.titleEl?.setText(this.file.basename);
    }

    // Skip redundant re-parse if Obsidian echoes back our own saved buffer
    if (!clear && data === this.lastSerializedData && this.editor) {
      return;
    }

    const decoded = parseDocumentToEditorHtml(data);
    this.frontmatter = decoded.frontmatter;
    this.lastSerializedData = data;

    if (this.plugin.settings.notifyOnSanitizedHtml && decoded.strippedTags.length > 0) {
      new Notice(
        `${t("sanitizedTagsNotice", this.plugin.settings.language)}${decoded.strippedTags.join(", ")}`
      );
    }

    if (!this.editor || clear) {
      this.mountEditor(decoded.htmlBody);
    } else {
      this.isApplyingExternalData = true;
      try {
        this.editor.commands.setContent(decoded.htmlBody, false);
      } finally {
        this.isApplyingExternalData = false;
      }
      this.renderFrontmatterBar();
      this.updateFooter();
    }
  }

  clear(): void {
    this.frontmatter = null;
    this.lastSerializedData = "";
    if (this.editor) {
      this.isApplyingExternalData = true;
      try {
        this.editor.commands.setContent("<p></p>", false);
      } finally {
        this.isApplyingExternalData = false;
      }
    }
    this.renderFrontmatterBar();
    this.updateFooter();
  }

  public refreshSettings(): void {
    this.toolbar?.rebuild();
    this.renderFrontmatterBar();
    this.updateFooter();
    if (this.editor) {
      // Re-mount cleanly so input rule setting takes immediate effect
      const html = this.editor.getHTML();
      this.mountEditor(html);
    }
  }

  public convertCurrentLegacyMarkdown(): void {
    const raw = this.getViewData();
    const converted = convertLegacyMarkdownToObsidianHtml(raw);
    this.setViewData(converted, false);
    this.requestSave();
    new Notice(t("convertedLegacyNotice", this.plugin.settings.language));
  }

  private renderFrontmatterBar(): void {
    this.frontmatterEl.empty();
    if (!this.plugin.settings.showFrontmatterBar) {
      this.frontmatterEl.addClass("hrte-hidden");
      return;
    }
    this.frontmatterEl.removeClass("hrte-hidden");

    const lang = this.plugin.settings.language;
    const header = this.frontmatterEl.createDiv({ cls: "hrte-fm-header" });
    const toggleBtn = header.createEl("button", {
      cls: "hrte-fm-toggle",
      attr: { type: "button" },
    });
    setIcon(
      toggleBtn.createSpan({ cls: "hrte-fm-chevron" }),
      this.frontmatterCollapsed ? "chevron-right" : "chevron-down"
    );
    toggleBtn.createSpan({ text: t("propertiesLabel", lang) });

    if (this.frontmatter === null) {
      header.createSpan({ cls: "hrte-fm-empty", text: t("propertiesAddHint", lang) });
    }

    const editBtn = header.createEl("button", {
      cls: "hrte-fm-edit-btn",
      attr: { type: "button" },
      text: this.frontmatterEditing ? t("propertiesDone", lang) : t("propertiesEdit", lang),
    });

    toggleBtn.addEventListener("click", () => {
      this.frontmatterCollapsed = !this.frontmatterCollapsed;
      this.renderFrontmatterBar();
    });

    editBtn.addEventListener("click", () => {
      if (this.frontmatterEditing) {
        const textarea = this.frontmatterEl.querySelector<HTMLTextAreaElement>(".hrte-fm-textarea");
        if (textarea) {
          const val = textarea.value.trim();
          this.frontmatter = val ? textarea.value : null;
          if (this.editor) {
            this.syncSerializedData(this.editor.getHTML());
          }
        }
        this.frontmatterEditing = false;
        this.frontmatterCollapsed = this.frontmatter === null;
      } else {
        this.frontmatterEditing = true;
        this.frontmatterCollapsed = false;
      }
      this.renderFrontmatterBar();
    });

    if (!this.frontmatterCollapsed) {
      const body = this.frontmatterEl.createDiv({ cls: "hrte-fm-body" });
      if (this.frontmatterEditing) {
        const ta = body.createEl("textarea", {
          cls: "hrte-fm-textarea",
          attr: { rows: "5", spellcheck: "false", placeholder: "tags: [note]\nstatus: draft" },
        });
        ta.value = this.frontmatter ?? "";
      } else if (this.frontmatter) {
        const lines = this.frontmatter
          .split(/\r?\n/)
          .filter((l) => l.trim().length > 0);
        const list = body.createDiv({ cls: "hrte-fm-pills" });
        for (const line of lines) {
          list.createDiv({ cls: "hrte-fm-line", text: line });
        }
      }
    }
  }

  private updateFooter(): void {
    if (!this.plugin.settings.showFooterStatus) {
      this.footerEl.addClass("hrte-hidden");
      return;
    }
    this.footerEl.removeClass("hrte-hidden");
    this.footerEl.empty();

    const lang = this.plugin.settings.language;
    const text = this.editor?.getText() ?? "";
    const count = text.replace(/\s+/g, "").length;

    this.footerEl.createSpan({ cls: "hrte-mode-badge", text: t("modeBadge", lang) });
    this.footerEl.createSpan({
      cls: "hrte-char-count",
      text: `${t("charCount", lang)}: ${count}`,
    });
  }

  private updateWikilinkSuggester(): void {
    if (!this.editor || !this.editor.isFocused) {
      this.closeSuggester();
      return;
    }

    const { state } = this.editor;
    const { selection } = state;
    if (!selection.empty) {
      this.closeSuggester();
      return;
    }

    const $from = selection.$from;
    const textBefore = $from.parent.textBetween(
      Math.max(0, $from.parentOffset - 48),
      $from.parentOffset,
      undefined,
      "\ufffc"
    );
    const match = textBefore.match(/\[\[([^\]\n|]*)$/);
    if (!match) {
      this.closeSuggester();
      return;
    }

    const query = match[1].toLowerCase();
    const fromPos = selection.from - match[0].length;
    const toPos = selection.from;
    this.suggestRange = { from: fromPos, to: toPos };

    const files = this.app.vault.getMarkdownFiles();
    this.suggestItems = files
      .filter((f) => f.basename.toLowerCase().includes(query) || f.path.toLowerCase().includes(query))
      .slice(0, 8);
    this.suggestSelectedIdx = 0;

    if (this.suggestItems.length === 0) {
      this.closeSuggester();
      return;
    }

    if (!this.suggestEl) {
      this.suggestEl = document.createElement("div");
      this.suggestEl.className = "hrte-wikilink-suggester";
      this.suggestEl.addEventListener("mousedown", (e) => e.preventDefault());
      this.rootEl.appendChild(this.suggestEl);
    }

    const coords = this.editor.view.coordsAtPos(selection.from);
    const hostRect = this.rootEl.getBoundingClientRect();
    this.suggestEl.style.left = `${Math.max(8, Math.round(coords.left - hostRect.left))}px`;
    this.suggestEl.style.top = `${Math.round(coords.bottom - hostRect.top + 4)}px`;

    this.renderSuggestItems();
  }

  private renderSuggestItems(): void {
    if (!this.suggestEl) return;
    this.suggestEl.empty();

    this.suggestItems.forEach((file, idx) => {
      const btn = this.suggestEl!.createEl("button", {
        cls: `hrte-suggest-item${idx === this.suggestSelectedIdx ? " is-selected" : ""}`,
        attr: { type: "button" },
      });
      btn.createSpan({ cls: "hrte-suggest-name", text: file.basename });
      if (file.parent && file.parent.path !== "/") {
        btn.createSpan({ cls: "hrte-suggest-path", text: file.parent.path });
      }
      btn.addEventListener("click", () => {
        this.acceptWikilinkSuggestion(file.basename);
      });
    });
  }

  private acceptWikilinkSuggestion(target: string): void {
    if (!this.editor || !this.suggestRange) return;
    const { from, to } = this.suggestRange;
    this.editor
      .chain()
      .focus()
      .deleteRange({ from, to })
      .insertWikilink(target)
      .run();
    this.closeSuggester();
  }

  private closeSuggester(): void {
    if (this.suggestEl) {
      this.suggestEl.remove();
      this.suggestEl = null;
    }
    this.suggestItems = [];
    this.suggestRange = null;
  }

  async onClose(): Promise<void> {
    this.destroyEditor();
    this.contentEl.empty();
  }
}
