import { App, FuzzySuggestModal, Modal, Notice, Setting, TFile } from "obsidian";
import { t } from "src/i18n/translations";
import type { UiLanguage } from "src/settings/settingsData";
import { validateSafeUrl } from "src/html/whitelist";

export class LinkInputModal extends Modal {
  private url: string;
  private text: string;
  private lang: UiLanguage;
  private onSubmit: (url: string, text: string) => void;
  private onRemove?: () => void;

  constructor(
    app: App,
    initialUrl: string,
    initialText: string,
    lang: UiLanguage,
    onSubmit: (url: string, text: string) => void,
    onRemove?: () => void
  ) {
    super(app);
    this.url = initialUrl;
    this.text = initialText;
    this.lang = lang;
    this.onSubmit = onSubmit;
    this.onRemove = onRemove;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h3", { text: t("insertLink", this.lang) });

    new Setting(contentEl)
      .setName(t("linkUrlPrompt", this.lang))
      .addText((text) => {
        text
          .setPlaceholder("https://example.com")
          .setValue(this.url)
          .onChange((val) => {
            this.url = val.trim();
          });
        text.inputEl.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            this.trySubmit();
          }
        });
        window.setTimeout(() => text.inputEl.focus(), 20);
      });

    new Setting(contentEl)
      .setName(t("linkTextPrompt", this.lang))
      .addText((text) => {
        text.setValue(this.text).onChange((val) => {
          this.text = val;
        });
      });

    const footerSetting = new Setting(contentEl)
      .addButton((btn) =>
        btn
          .setButtonText(t("confirm", this.lang))
          .setCta()
          .onClick(() => this.trySubmit())
      )
      .addButton((btn) =>
        btn.setButtonText(t("cancel", this.lang)).onClick(() => this.close())
      );

    if (this.url && this.onRemove) {
      footerSetting.addButton((btn) =>
        btn
          .setButtonText(t("removeLink", this.lang))
          .setWarning()
          .onClick(() => {
            this.onRemove?.();
            this.close();
          })
      );
    }
  }

  private trySubmit(): void {
    const safeUrl = validateSafeUrl(this.url, false);
    if (!safeUrl) {
      new Notice(t("invalidUrlNotice", this.lang));
      return;
    }
    this.onSubmit(safeUrl, this.text.trim());
    this.close();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

export class WikilinkPickerModal extends FuzzySuggestModal<TFile> {
  private onChoose: (target: string) => void;

  constructor(app: App, onChoose: (target: string) => void) {
    super(app);
    this.onChoose = onChoose;
  }

  getItems(): TFile[] {
    return this.app.vault.getMarkdownFiles();
  }

  getItemText(file: TFile): string {
    return file.path;
  }

  onChooseItem(file: TFile): void {
    this.onChoose(file.basename);
  }
}
