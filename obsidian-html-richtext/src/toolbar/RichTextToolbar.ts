import type { Editor } from "@tiptap/core";
import { App, Notice, setIcon } from "obsidian";
import {
  clearAllInlineFormatting,
  FormatBrushController,
} from "src/editor/extensions/FormatBrushPlugin";
import { t, type TranslationKey } from "src/i18n/translations";
import type { HtmlRichTextSettings } from "src/settings/settingsData";
import { LinkInputModal, WikilinkPickerModal } from "src/toolbar/modals";
import {
  FONT_STANDARD_COLORS,
  FONT_THEME_COLORS,
  HIGHLIGHT_OPAQUE_COLORS,
  HIGHLIGHT_TRANSLUCENT_COLORS,
} from "src/toolbar/palettes";

export interface ToolbarControllerOptions {
  app: App;
  editor: Editor;
  containerEl: HTMLElement;
  editorHostEl: HTMLElement;
  formatBrush: FormatBrushController;
  getSettings: () => HtmlRichTextSettings;
  onUpdateSetting?: <K extends keyof HtmlRichTextSettings>(
    key: K,
    value: HtmlRichTextSettings[K]
  ) => Promise<void>;
}

interface ToolbarActionDef {
  id: string;
  labelKey: TranslationKey;
  icon: string;
  group?: "inline" | "block" | "history";
  isActive?: () => boolean;
  onClick: (btnEl: HTMLElement, e: MouseEvent) => void;
  hasDropdown?: boolean;
}

/**
 * Renders and manages both the Editing Toolbar-style Top Pinned Toolbar (with overflow popover)
 * and the Selection Floating ("Following") Toolbar on top of a Tiptap Editor instance.
 */
export class RichTextToolbarController {
  private opts: ToolbarControllerOptions;
  private topBarEl: HTMLElement | null = null;
  private topPrimaryEl: HTMLElement | null = null;
  private topOverflowBtn: HTMLElement | null = null;
  private followingBarEl: HTMLElement | null = null;
  private activePopoverEl: HTMLElement | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private buttonRefs: Map<string, HTMLElement[]> = new Map();
  private lastFontColor = "#c00000";
  private lastHighlightColor = "rgba(255, 248, 143, 0.75)";
  private isDestroyed = false;

  private boundDocMouseDown: (e: MouseEvent) => void;
  private boundFormatBrushUnsub: (() => void) | null = null;

  constructor(opts: ToolbarControllerOptions) {
    this.opts = opts;
    this.boundDocMouseDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        this.activePopoverEl &&
        target &&
        !this.activePopoverEl.contains(target) &&
        !(target instanceof HTMLElement && target.closest(".hrte-toolbar-btn"))
      ) {
        this.closePopover();
      }
    };
    document.addEventListener("mousedown", this.boundDocMouseDown);
    this.boundFormatBrushUnsub = this.opts.formatBrush.onChange(() => {
      this.refreshStates();
    });

    this.mountToolbars();
    this.refreshStates();
  }

  private get settings(): HtmlRichTextSettings {
    return this.opts.getSettings();
  }

  private getActionDefs(): ToolbarActionDef[] {
    const { editor, app, formatBrush } = this.opts;
    const lang = this.settings.language;

    return [
      {
        id: "undo",
        labelKey: "undo",
        icon: "undo-2",
        group: "history",
        onClick: () => editor.chain().focus().undo().run(),
      },
      {
        id: "redo",
        labelKey: "redo",
        icon: "redo-2",
        group: "history",
        onClick: () => editor.chain().focus().redo().run(),
      },
      {
        id: "formatBrush",
        labelKey: "formatBrush",
        icon: "paintbrush",
        group: "history",
        isActive: () => formatBrush.isActive(),
        onClick: () => {
          const active = formatBrush.toggle(editor);
          if (active) {
            new Notice(t("formatBrushActive", lang), 2500);
          }
        },
      },
      {
        id: "clearFormatting",
        labelKey: "clearFormatting",
        icon: "eraser",
        group: "history",
        onClick: () => {
          clearAllInlineFormatting(editor);
          editor.commands.focus();
        },
      },
      {
        id: "headingDropdown",
        labelKey: "heading",
        icon: "heading",
        group: "block",
        hasDropdown: true,
        isActive: () => editor.isActive("heading"),
        onClick: (btnEl) => this.openHeadingPopover(btnEl),
      },
      {
        id: "bold",
        labelKey: "bold",
        icon: "bold",
        group: "inline",
        isActive: () => editor.isActive("bold"),
        onClick: () => editor.chain().focus().toggleBold().run(),
      },
      {
        id: "italic",
        labelKey: "italic",
        icon: "italic",
        group: "inline",
        isActive: () => editor.isActive("italic"),
        onClick: () => editor.chain().focus().toggleItalic().run(),
      },
      {
        id: "underline",
        labelKey: "underline",
        icon: "underline",
        group: "inline",
        isActive: () => editor.isActive("underline"),
        onClick: () => editor.chain().focus().toggleUnderline().run(),
      },
      {
        id: "strike",
        labelKey: "strikethrough",
        icon: "strikethrough",
        group: "inline",
        isActive: () => editor.isActive("strike"),
        onClick: () => editor.chain().focus().toggleStrike().run(),
      },
      {
        id: "code",
        labelKey: "inlineCode",
        icon: "code",
        group: "inline",
        isActive: () => editor.isActive("code"),
        onClick: () => editor.chain().focus().toggleCode().run(),
      },
      {
        id: "superscript",
        labelKey: "superscript",
        icon: "superscript",
        group: "inline",
        isActive: () => editor.isActive("superscript"),
        onClick: () => editor.chain().focus().toggleSuperscript().run(),
      },
      {
        id: "subscript",
        labelKey: "subscript",
        icon: "subscript",
        group: "inline",
        isActive: () => editor.isActive("subscript"),
        onClick: () => editor.chain().focus().toggleSubscript().run(),
      },
      {
        id: "fontColor",
        labelKey: "fontColor",
        icon: "baseline",
        group: "inline",
        hasDropdown: true,
        isActive: () => editor.isActive("textStyle"),
        onClick: (btnEl) => this.openFontColorPopover(btnEl),
      },
      {
        id: "highlightColor",
        labelKey: "highlightColor",
        icon: "highlighter",
        group: "inline",
        hasDropdown: true,
        isActive: () => editor.isActive("nestedHighlight"),
        onClick: (btnEl) => this.openHighlightColorPopover(btnEl),
      },
      {
        id: "alignDropdown",
        labelKey: "align",
        icon: "align-left",
        group: "block",
        hasDropdown: true,
        isActive: () =>
          editor.isActive({ textAlign: "center" }) ||
          editor.isActive({ textAlign: "right" }) ||
          editor.isActive({ textAlign: "justify" }),
        onClick: (btnEl) => this.openAlignPopover(btnEl),
      },
      {
        id: "bulletList",
        labelKey: "bulletList",
        icon: "list",
        group: "block",
        isActive: () => editor.isActive("bulletList"),
        onClick: () => editor.chain().focus().toggleBulletList().run(),
      },
      {
        id: "orderedList",
        labelKey: "orderedList",
        icon: "list-ordered",
        group: "block",
        isActive: () => editor.isActive("orderedList"),
        onClick: () => editor.chain().focus().toggleOrderedList().run(),
      },
      {
        id: "blockquote",
        labelKey: "blockquote",
        icon: "quote",
        group: "block",
        isActive: () => editor.isActive("blockquote"),
        onClick: () => editor.chain().focus().toggleBlockquote().run(),
      },
      {
        id: "detailsBlock",
        labelKey: "detailsBlock",
        icon: "chevrons-down-up",
        group: "block",
        isActive: () => editor.isActive("details"),
        onClick: () =>
          editor
            .chain()
            .focus()
            .insertDetailsBlock(t("detailsSummaryDefault", lang))
            .run(),
      },
      {
        id: "table",
        labelKey: "table",
        icon: "table",
        group: "block",
        hasDropdown: true,
        isActive: () => editor.isActive("table"),
        onClick: (btnEl) => this.openTablePopover(btnEl),
      },
      {
        id: "horizontalRule",
        labelKey: "horizontalRule",
        icon: "minus",
        group: "block",
        onClick: () => editor.chain().focus().setHorizontalRule().run(),
      },
      {
        id: "link",
        labelKey: "insertLink",
        icon: "link",
        group: "inline",
        isActive: () => editor.isActive("link"),
        onClick: () => {
          const existingHref = String(editor.getAttributes("link").href ?? "");
          const { from, to } = editor.state.selection;
          const selectedText = editor.state.doc.textBetween(from, to, " ");
          new LinkInputModal(
            app,
            existingHref,
            selectedText,
            lang,
            (url, label) => {
              if (editor.state.selection.empty && label) {
                editor
                  .chain()
                  .focus()
                  .insertContent({
                    type: "text",
                    text: label,
                    marks: [{ type: "link", attrs: { href: url } }],
                  })
                  .run();
              } else {
                editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
              }
            },
            () => {
              editor.chain().focus().extendMarkRange("link").unsetLink().run();
            }
          ).open();
        },
      },
      {
        id: "wikilink",
        labelKey: "insertWikilink",
        icon: "brackets",
        group: "inline",
        onClick: () => {
          new WikilinkPickerModal(app, (target) => {
            const { from, to } = editor.state.selection;
            const alias = editor.state.doc.textBetween(from, to, " ").trim();
            editor.chain().focus().insertWikilink(target, alias && alias !== target ? alias : "").run();
          }).open();
        },
      },
    ];
  }

  public rebuild(): void {
    this.destroyToolbars();
    this.mountToolbars();
    this.refreshStates();
  }

  private destroyToolbars(): void {
    this.closePopover();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.topBarEl?.remove();
    this.followingBarEl?.remove();
    this.topBarEl = null;
    this.topPrimaryEl = null;
    this.topOverflowBtn = null;
    this.followingBarEl = null;
    this.buttonRefs.clear();
  }

  private applyAestheticVars(barEl: HTMLElement): void {
    barEl.dataset.aesthetic = this.settings.aestheticStyle;
    barEl.style.setProperty("--hrte-icon-size", `${this.settings.toolbarIconSize}px`);
  }

  private createButton(def: ToolbarActionDef, compact = false): HTMLElement {
    const lang = this.settings.language;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "hrte-toolbar-btn";
    btn.dataset.actionId = def.id;
    btn.setAttribute("aria-label", t(def.labelKey, lang));
    btn.title = t(def.labelKey, lang);

    const iconSpan = btn.createSpan({ cls: "hrte-btn-icon" });
    setIcon(iconSpan, def.icon);

    if (def.id === "fontColor") {
      const swatch = btn.createSpan({ cls: "hrte-color-indicator" });
      swatch.style.backgroundColor = this.lastFontColor;
    } else if (def.id === "highlightColor") {
      const swatch = btn.createSpan({ cls: "hrte-color-indicator" });
      swatch.style.backgroundColor = this.lastHighlightColor;
    }

    if (def.hasDropdown && !compact) {
      const caret = btn.createSpan({ cls: "hrte-btn-caret" });
      setIcon(caret, "chevron-down");
    }

    // Prevent stealing focus / clearing ProseMirror text selection
    btn.addEventListener("mousedown", (e) => {
      e.preventDefault();
    });

    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      def.onClick(btn, e);
      this.refreshStates();
    });

    const list = this.buttonRefs.get(def.id) ?? [];
    list.push(btn);
    this.buttonRefs.set(def.id, list);
    return btn;
  }

  private mountToolbars(): void {
    const pos = this.settings.positionStyle;
    const defs = this.getActionDefs();

    if (pos === "top" || pos === "both") {
      const topBar = document.createElement("div");
      topBar.className = "hrte-toolbar hrte-toolbar-top";
      topBar.dataset.toolbarStyle = "top";
      this.applyAestheticVars(topBar);

      const primaryWrap = topBar.createDiv({ cls: "hrte-toolbar-items" });

      defs.forEach((def, idx) => {
        if (idx === 4 || idx === 14) {
          primaryWrap.createDiv({ cls: "hrte-toolbar-divider" });
        }
        primaryWrap.appendChild(this.createButton(def));
      });

      const moreBtn = topBar.createEl("button", {
        cls: "hrte-toolbar-btn hrte-more-btn hrte-hidden",
        attr: {
          type: "button",
          "aria-label": t("moreTools", this.settings.language),
          title: t("moreTools", this.settings.language),
        },
      });
      setIcon(moreBtn.createSpan({ cls: "hrte-btn-icon" }), "more-horizontal");
      moreBtn.addEventListener("mousedown", (e) => e.preventDefault());
      moreBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.openOverflowPopover(moreBtn);
      });

      this.opts.containerEl.insertBefore(topBar, this.opts.editorHostEl);
      this.topBarEl = topBar;
      this.topPrimaryEl = primaryWrap;
      this.topOverflowBtn = moreBtn;

      if (typeof ResizeObserver !== "undefined") {
        this.resizeObserver = new ResizeObserver(() => this.relayoutTopOverflow());
        this.resizeObserver.observe(topBar);
      }
      window.requestAnimationFrame(() => this.relayoutTopOverflow());
    }

    if (pos === "following" || pos === "both") {
      const followingBar = document.createElement("div");
      followingBar.className = "hrte-toolbar hrte-toolbar-following hrte-hidden";
      followingBar.dataset.toolbarStyle = "following";
      this.applyAestheticVars(followingBar);

      // Following bar keeps the most frequent inline + alignment actions compact
      const followingIds = new Set([
        "headingDropdown",
        "bold",
        "italic",
        "underline",
        "strike",
        "code",
        "fontColor",
        "highlightColor",
        "alignDropdown",
        "link",
        "wikilink",
        "clearFormatting",
      ]);

      for (const def of defs) {
        if (followingIds.has(def.id)) {
          followingBar.appendChild(this.createButton(def, true));
        }
      }

      this.opts.containerEl.appendChild(followingBar);
      this.followingBarEl = followingBar;
    }
  }

  private relayoutTopOverflow(): void {
    if (!this.topBarEl || !this.topPrimaryEl || !this.topOverflowBtn) return;

    const items = Array.from(this.topPrimaryEl.children) as HTMLElement[];
    for (const item of items) {
      item.classList.remove("hrte-overflow-hidden");
    }
    this.topOverflowBtn.classList.add("hrte-hidden");

    const available = this.topBarEl.clientWidth - 44;
    if (available <= 60) return;

    let used = 0;
    let overflowed = false;

    for (const item of items) {
      if (overflowed) {
        item.classList.add("hrte-overflow-hidden");
        continue;
      }
      const w = item.offsetWidth + 4;
      if (used + w > available) {
        overflowed = true;
        item.classList.add("hrte-overflow-hidden");
      } else {
        used += w;
      }
    }

    if (overflowed) {
      this.topOverflowBtn.classList.remove("hrte-hidden");
    }
  }

  public refreshStates(): void {
    if (this.isDestroyed) return;
    const defs = this.getActionDefs();

    for (const def of defs) {
      const els = this.buttonRefs.get(def.id);
      if (!els) continue;
      const active = def.isActive ? def.isActive() : false;
      for (const el of els) {
        el.classList.toggle("is-active", active);
      }
    }

    this.updateFollowingPosition();
  }

  public updateFollowingPosition(): void {
    if (!this.followingBarEl) return;
    const { editor, containerEl } = this.opts;
    const { empty, from, to } = editor.state.selection;

    if (empty || !editor.isFocused) {
      if (!this.activePopoverEl) {
        this.followingBarEl.classList.add("hrte-hidden");
      }
      return;
    }

    try {
      const startCoords = editor.view.coordsAtPos(from);
      const endCoords = editor.view.coordsAtPos(to);
      const containerRect = containerEl.getBoundingClientRect();

      this.followingBarEl.classList.remove("hrte-hidden");
      const barRect = this.followingBarEl.getBoundingClientRect();

      const centerX = (startCoords.left + endCoords.right) / 2 - containerRect.left;
      let left = centerX - barRect.width / 2;
      left = Math.max(8, Math.min(left, Math.max(8, containerRect.width - barRect.width - 8)));

      let top = startCoords.top - containerRect.top - barRect.height - 8;
      if (top < 8) {
        top = endCoords.bottom - containerRect.top + 8;
      }

      this.followingBarEl.style.left = `${Math.round(left)}px`;
      this.followingBarEl.style.top = `${Math.round(top)}px`;
    } catch {
      this.followingBarEl.classList.add("hrte-hidden");
    }
  }

  private closePopover(): void {
    if (this.activePopoverEl) {
      this.activePopoverEl.remove();
      this.activePopoverEl = null;
    }
  }

  private createPopover(anchorEl: HTMLElement, extraClass = ""): HTMLElement {
    this.closePopover();
    const pop = document.createElement("div");
    pop.className = `hrte-popover ${extraClass}`.trim();
    pop.addEventListener("mousedown", (e) => e.preventDefault());

    this.opts.containerEl.appendChild(pop);
    this.activePopoverEl = pop;

    const anchorRect = anchorEl.getBoundingClientRect();
    const hostRect = this.opts.containerEl.getBoundingClientRect();

    let left = anchorRect.left - hostRect.left;
    let top = anchorRect.bottom - hostRect.top + 6;

    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;

    window.requestAnimationFrame(() => {
      if (!this.activePopoverEl) return;
      const popRect = pop.getBoundingClientRect();
      if (popRect.right > hostRect.right - 8) {
        const adjusted = Math.max(8, hostRect.width - popRect.width - 8);
        pop.style.left = `${Math.round(adjusted)}px`;
      }
      if (popRect.bottom > hostRect.bottom - 8) {
        const aboveTop = anchorRect.top - hostRect.top - popRect.height - 6;
        if (aboveTop >= 8) {
          pop.style.top = `${Math.round(aboveTop)}px`;
        }
      }
    });

    return pop;
  }

  private openOverflowPopover(anchorEl: HTMLElement): void {
    if (!this.topPrimaryEl) return;
    const pop = this.createPopover(anchorEl, "hrte-overflow-popover");
    const defs = this.getActionDefs();
    const defMap = new Map(defs.map((d) => [d.id, d]));

    for (const child of Array.from(this.topPrimaryEl.children) as HTMLElement[]) {
      if (!child.classList.contains("hrte-overflow-hidden")) continue;
      const actionId = child.dataset.actionId;
      if (!actionId) continue;
      const def = defMap.get(actionId);
      if (!def) continue;
      const cloned = this.createButton(def, true);
      if (def.isActive?.()) cloned.classList.add("is-active");
      pop.appendChild(cloned);
    }
  }

  private openHeadingPopover(anchorEl: HTMLElement): void {
    const { editor } = this.opts;
    const lang = this.settings.language;
    const pop = this.createPopover(anchorEl, "hrte-menu-popover");

    const addOption = (label: string, active: boolean, onSelect: () => void) => {
      const item = pop.createEl("button", {
        cls: `hrte-menu-item${active ? " is-active" : ""}`,
        attr: { type: "button" },
        text: label,
      });
      item.addEventListener("click", () => {
        onSelect();
        this.closePopover();
        this.refreshStates();
      });
    };

    addOption(t("paragraph", lang), editor.isActive("paragraph"), () =>
      editor.chain().focus().setParagraph().run()
    );

    const levels: Array<[1 | 2 | 3 | 4 | 5 | 6, TranslationKey]> = [
      [1, "heading1"],
      [2, "heading2"],
      [3, "heading3"],
      [4, "heading4"],
      [5, "heading5"],
      [6, "heading6"],
    ];

    for (const [level, key] of levels) {
      addOption(`H${level} · ${t(key, lang)}`, editor.isActive("heading", { level }), () =>
        editor.chain().focus().toggleHeading({ level }).run()
      );
    }
  }

  private openAlignPopover(anchorEl: HTMLElement): void {
    const { editor } = this.opts;
    const lang = this.settings.language;
    const pop = this.createPopover(anchorEl, "hrte-menu-popover");

    const options: Array<{ align: "left" | "center" | "right" | "justify"; key: TranslationKey; icon: string }> = [
      { align: "left", key: "alignLeft", icon: "align-left" },
      { align: "center", key: "alignCenter", icon: "align-center" },
      { align: "right", key: "alignRight", icon: "align-right" },
      { align: "justify", key: "alignJustify", icon: "align-justify" },
    ];

    for (const opt of options) {
      const item = pop.createEl("button", {
        cls: `hrte-menu-item${editor.isActive({ textAlign: opt.align }) ? " is-active" : ""}`,
        attr: { type: "button" },
      });
      setIcon(item.createSpan({ cls: "hrte-menu-icon" }), opt.icon);
      item.createSpan({ text: t(opt.key, lang) });
      item.addEventListener("click", () => {
        editor.chain().focus().setTextAlign(opt.align).run();
        this.closePopover();
        this.refreshStates();
      });
    }
  }

  private openTablePopover(anchorEl: HTMLElement): void {
    const { editor } = this.opts;
    const lang = this.settings.language;
    const pop = this.createPopover(anchorEl, "hrte-menu-popover");
    const inTable = editor.isActive("table");

    const addItem = (label: string, enabled: boolean, action: () => void) => {
      const btn = pop.createEl("button", {
        cls: "hrte-menu-item",
        attr: { type: "button" },
        text: label,
      });
      btn.disabled = !enabled;
      btn.addEventListener("click", () => {
        action();
        this.closePopover();
        this.refreshStates();
      });
    };

    addItem(t("insertTable", lang), true, () =>
      editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
    );
    addItem(t("addRowAfter", lang), inTable, () =>
      editor.chain().focus().addRowAfter().run()
    );
    addItem(t("addColumnAfter", lang), inTable, () =>
      editor.chain().focus().addColumnAfter().run()
    );
    addItem(t("deleteRow", lang), inTable, () =>
      editor.chain().focus().deleteRow().run()
    );
    addItem(t("deleteColumn", lang), inTable, () =>
      editor.chain().focus().deleteColumn().run()
    );
    addItem(t("deleteTable", lang), inTable, () =>
      editor.chain().focus().deleteTable().run()
    );
  }

  private renderColorGrid(
    parent: HTMLElement,
    title: string,
    rows: string[][],
    onSelect: (color: string) => void
  ): void {
    parent.createDiv({ cls: "hrte-color-section-title", text: title });
    const grid = parent.createDiv({ cls: "hrte-color-grid" });
    for (const row of rows) {
      const rowEl = grid.createDiv({ cls: "hrte-color-row" });
      for (const color of row) {
        const swatch = rowEl.createEl("button", {
          cls: "hrte-color-swatch",
          attr: { type: "button", title: color, "aria-label": color },
        });
        swatch.style.backgroundColor = color;
        swatch.addEventListener("click", () => onSelect(color));
      }
    }
  }

  private openFontColorPopover(anchorEl: HTMLElement): void {
    const { editor } = this.opts;
    const lang = this.settings.language;
    const pop = this.createPopover(anchorEl, "hrte-color-popover");

    const topRow = pop.createDiv({ cls: "hrte-color-actions" });
    const clearBtn = topRow.createEl("button", {
      cls: "hrte-menu-item",
      attr: { type: "button" },
      text: t("clearColor", lang),
    });
    clearBtn.addEventListener("click", () => {
      editor.chain().focus().unsetColor().run();
      this.closePopover();
      this.refreshStates();
    });

    const applyFontColor = (color: string) => {
      this.lastFontColor = color;
      editor.chain().focus().setColor(color).run();
      this.updateColorIndicators();
      this.closePopover();
      this.refreshStates();
    };

    this.renderColorGrid(pop, t("themeColors", lang), FONT_THEME_COLORS, applyFontColor);
    this.renderColorGrid(pop, t("standardColors", lang), [FONT_STANDARD_COLORS], applyFontColor);
    this.renderColorGrid(pop, t("customColors", lang), [this.settings.customFontColors], applyFontColor);
  }

  private openHighlightColorPopover(anchorEl: HTMLElement): void {
    const { editor } = this.opts;
    const lang = this.settings.language;
    const pop = this.createPopover(anchorEl, "hrte-color-popover");

    const topRow = pop.createDiv({ cls: "hrte-color-actions" });
    const clearBtn = topRow.createEl("button", {
      cls: "hrte-menu-item",
      attr: { type: "button" },
      text: t("clearHighlight", lang),
    });
    clearBtn.addEventListener("click", () => {
      editor.chain().focus().clearHighlightColor().run();
      this.closePopover();
      this.refreshStates();
    });

    const nestToggleBtn = topRow.createEl("button", {
      cls: `hrte-menu-item hrte-nest-toggle${
        this.settings.highlightNestMode === "nest" ? " is-active" : ""
      }`,
      attr: { type: "button" },
      text:
        this.settings.highlightNestMode === "nest"
          ? t("nestHighlightMode", lang)
          : t("replaceHighlightMode", lang),
    });
    nestToggleBtn.addEventListener("click", async () => {
      const nextMode = this.settings.highlightNestMode === "nest" ? "replace" : "nest";
      await this.opts.onUpdateSetting?.("highlightNestMode", nextMode);
      nestToggleBtn.classList.toggle("is-active", nextMode === "nest");
      nestToggleBtn.setText(
        nextMode === "nest" ? t("nestHighlightMode", lang) : t("replaceHighlightMode", lang)
      );
    });

    const applyBg = (color: string) => {
      this.lastHighlightColor = color;
      editor
        .chain()
        .focus()
        .applyHighlightColor(color, this.settings.highlightNestMode)
        .run();
      this.updateColorIndicators();
      this.closePopover();
      this.refreshStates();
    };

    this.renderColorGrid(pop, t("translucentColors", lang), HIGHLIGHT_TRANSLUCENT_COLORS, applyBg);
    this.renderColorGrid(pop, t("highlighterColors", lang), HIGHLIGHT_OPAQUE_COLORS, applyBg);
    this.renderColorGrid(pop, t("customColors", lang), [this.settings.customHighlightColors], applyBg);
  }

  private updateColorIndicators(): void {
    for (const btn of this.buttonRefs.get("fontColor") ?? []) {
      const ind = btn.querySelector<HTMLElement>(".hrte-color-indicator");
      if (ind) ind.style.backgroundColor = this.lastFontColor;
    }
    for (const btn of this.buttonRefs.get("highlightColor") ?? []) {
      const ind = btn.querySelector<HTMLElement>(".hrte-color-indicator");
      if (ind) ind.style.backgroundColor = this.lastHighlightColor;
    }
  }

  public destroy(): void {
    this.isDestroyed = true;
    document.removeEventListener("mousedown", this.boundDocMouseDown);
    this.boundFormatBrushUnsub?.();
    this.destroyToolbars();
  }
}
