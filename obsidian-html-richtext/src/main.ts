import { MarkdownView, Plugin, TFile, WorkspaceLeaf } from "obsidian";
import { clearAllInlineFormatting } from "src/editor/extensions/FormatBrushPlugin";
import { t } from "src/i18n/translations";
import { DEFAULT_SETTINGS, type HtmlRichTextSettings } from "src/settings/settingsData";
import { HtmlRichTextSettingTab } from "src/settings/SettingsTab";
import { RichTextView, VIEW_TYPE_HTML_RICHTEXT } from "src/view/RichTextView";

export default class HtmlRichTextPlugin extends Plugin {
  public settings: HtmlRichTextSettings = { ...DEFAULT_SETTINGS };

  /**
   * Leaves explicitly switched to native Markdown/source view for a given file path
   * so active-leaf-change takeover doesn't immediately force them back.
   */
  private nativeBypassByLeaf = new WeakMap<WorkspaceLeaf, string>();
  private switchingLeaves = new WeakSet<WorkspaceLeaf>();
  private injectedNativeActionLeaves = new WeakSet<WorkspaceLeaf>();

  async onload(): Promise<void> {
    await this.loadSettings();

    this.registerView(
      VIEW_TYPE_HTML_RICHTEXT,
      (leaf) => new RichTextView(leaf, this)
    );

    this.addSettingTab(new HtmlRichTextSettingTab(this.app, this));

    this.addRibbonIcon("type", t("pluginTitle", this.settings.language), () => {
      const leaf = this.app.workspace.getActiveViewOfType(MarkdownView)?.leaf
        ?? this.app.workspace.getActiveViewOfType(RichTextView)?.leaf;
      if (leaf) {
        void this.toggleLeafView(leaf);
      }
    });

    this.registerCommands();

    this.registerEvent(
      this.app.workspace.on("active-leaf-change", (leaf) => {
        if (!leaf) return;
        this.handleLeafChange(leaf);
      })
    );

    this.registerEvent(
      this.app.workspace.on("file-open", (file) => {
        if (!file) return;
        const activeLeaf = this.app.workspace.getMostRecentLeaf();
        if (activeLeaf) {
          this.handleLeafChange(activeLeaf);
        }
      })
    );

    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, file) => {
        if (file instanceof TFile && file.extension === "md") {
          menu.addItem((item) => {
            item
              .setTitle(t("switchToRichTextView", this.settings.language))
              .setIcon("type")
              .onClick(() => {
                const leaf = this.app.workspace.getLeaf(false);
                void this.switchLeafToRichTextView(leaf, file);
              });
          });
        }
      })
    );

    this.app.workspace.onLayoutReady(() => {
      if (this.settings.takeOverMarkdownByDefault) {
        this.app.workspace.iterateAllLeaves((leaf) => {
          this.handleLeafChange(leaf);
        });
      }
    });
  }

  private registerCommands(): void {
    const lang = this.settings.language;

    this.addCommand({
      id: "toggle-richtext-native-view",
      name: `${t("switchToRichTextView", lang)} / ${t("switchToNativeView", lang)}`,
      callback: () => {
        const leaf =
          this.app.workspace.getActiveViewOfType(RichTextView)?.leaf ??
          this.app.workspace.getActiveViewOfType(MarkdownView)?.leaf;
        if (leaf) {
          void this.toggleLeafView(leaf);
        }
      },
    });

    this.addCommand({
      id: "convert-legacy-markdown-to-html",
      name: t("convertLegacyMarkdown", lang),
      checkCallback: (checking) => {
        const view = this.app.workspace.getActiveViewOfType(RichTextView);
        if (!view) return false;
        if (!checking) {
          view.convertCurrentLegacyMarkdown();
        }
        return true;
      },
    });

    const addEditorCommand = (
      id: string,
      name: string,
      run: (view: RichTextView) => void
    ) => {
      this.addCommand({
        id,
        name,
        checkCallback: (checking) => {
          const view = this.app.workspace.getActiveViewOfType(RichTextView);
          if (!view?.editor) return false;
          if (!checking) run(view);
          return true;
        },
      });
    };

    addEditorCommand("richtext-bold", t("bold", lang), (v) =>
      v.editor?.chain().focus().toggleBold().run()
    );
    addEditorCommand("richtext-italic", t("italic", lang), (v) =>
      v.editor?.chain().focus().toggleItalic().run()
    );
    addEditorCommand("richtext-underline", t("underline", lang), (v) =>
      v.editor?.chain().focus().toggleUnderline().run()
    );
    addEditorCommand("richtext-strike", t("strikethrough", lang), (v) =>
      v.editor?.chain().focus().toggleStrike().run()
    );
    addEditorCommand("richtext-code", t("inlineCode", lang), (v) =>
      v.editor?.chain().focus().toggleCode().run()
    );
    addEditorCommand("richtext-details", t("detailsBlock", lang), (v) =>
      v.editor
        ?.chain()
        .focus()
        .insertDetailsBlock(t("detailsSummaryDefault", this.settings.language))
        .run()
    );
    addEditorCommand("richtext-table", t("insertTable", lang), (v) =>
      v.editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
    );
    addEditorCommand("richtext-clear-formatting", t("clearFormatting", lang), (v) => {
      if (v.editor) {
        clearAllInlineFormatting(v.editor);
        v.editor.commands.focus();
      }
    });
  }

  private handleLeafChange(leaf: WorkspaceLeaf): void {
    // Only act on main workspace tabs, never sidebar backlinks/outline leaves
    if (leaf.getRoot() !== this.app.workspace.rootSplit) return;
    if (this.switchingLeaves.has(leaf)) return;

    const viewType = leaf.view.getViewType();
    if (viewType !== "markdown") return;

    const mdView = leaf.view as MarkdownView;
    const file = mdView.file;
    if (!file || file.extension !== "md") return;

    this.ensureNativeSwitchAction(leaf, mdView);

    if (!this.settings.takeOverMarkdownByDefault) return;

    const bypassedPath = this.nativeBypassByLeaf.get(leaf);
    if (bypassedPath === file.path) return;

    void this.switchLeafToRichTextView(leaf, file);
  }

  private ensureNativeSwitchAction(leaf: WorkspaceLeaf, mdView: MarkdownView): void {
    if (this.injectedNativeActionLeaves.has(leaf)) return;
    this.injectedNativeActionLeaves.add(leaf);
    mdView.addAction(
      "type",
      t("switchToRichTextView", this.settings.language),
      () => {
        if (mdView.file) {
          void this.switchLeafToRichTextView(leaf, mdView.file);
        }
      }
    );
  }

  public async toggleLeafView(leaf: WorkspaceLeaf): Promise<void> {
    if (leaf.view instanceof RichTextView) {
      await this.switchLeafToNativeView(leaf, leaf.view.file);
    } else if (leaf.view instanceof MarkdownView && leaf.view.file) {
      await this.switchLeafToRichTextView(leaf, leaf.view.file);
    }
  }

  public async switchLeafToRichTextView(leaf: WorkspaceLeaf, file: TFile): Promise<void> {
    if (this.switchingLeaves.has(leaf)) return;
    this.switchingLeaves.add(leaf);
    this.nativeBypassByLeaf.delete(leaf);

    try {
      await leaf.setViewState({
        type: VIEW_TYPE_HTML_RICHTEXT,
        active: true,
        state: { file: file.path },
      });
    } finally {
      this.switchingLeaves.delete(leaf);
    }
  }

  public async switchLeafToNativeView(leaf: WorkspaceLeaf, file: TFile | null): Promise<void> {
    if (!file || this.switchingLeaves.has(leaf)) return;
    this.switchingLeaves.add(leaf);
    this.nativeBypassByLeaf.set(leaf, file.path);

    try {
      if (leaf.view instanceof RichTextView) {
        await leaf.view.save();
      }
      await leaf.setViewState({
        type: "markdown",
        active: true,
        state: {
          file: file.path,
          mode: "source",
        },
      });
    } finally {
      this.switchingLeaves.delete(leaf);
    }
  }

  public refreshOpenViews(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_HTML_RICHTEXT)) {
      if (leaf.view instanceof RichTextView) {
        leaf.view.refreshSettings();
      }
    }
  }

  async loadSettings(): Promise<void> {
    const loaded = (await this.loadData()) as Partial<HtmlRichTextSettings> | null;
    this.settings = {
      ...DEFAULT_SETTINGS,
      ...(loaded ?? {}),
      customFontColors:
        loaded?.customFontColors && loaded.customFontColors.length === 5
          ? (loaded.customFontColors as HtmlRichTextSettings["customFontColors"])
          : [...DEFAULT_SETTINGS.customFontColors],
      customHighlightColors:
        loaded?.customHighlightColors && loaded.customHighlightColors.length === 5
          ? (loaded.customHighlightColors as HtmlRichTextSettings["customHighlightColors"])
          : [...DEFAULT_SETTINGS.customHighlightColors],
    };
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  onunload(): void {
    // Restore custom RichText leaves back to native markdown view cleanly on plugin disable/unload
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_HTML_RICHTEXT)) {
      const view = leaf.view as RichTextView;
      const filePath = view.file?.path;
      if (filePath) {
        void leaf.setViewState({
          type: "markdown",
          state: { file: filePath },
        });
      }
    }
  }
}
