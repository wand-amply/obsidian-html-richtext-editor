import { App, PluginSettingTab, Setting } from "obsidian";
import { t } from "src/i18n/translations";
import type HtmlRichTextPlugin from "src/main";
import type {
  BlockSerializationMode,
  HighlightNestMode,
  ToolbarAestheticStyle,
  ToolbarPositionStyle,
  UiLanguage,
} from "src/settings/settingsData";

export class HtmlRichTextSettingTab extends PluginSettingTab {
  private plugin: HtmlRichTextPlugin;

  constructor(app: App, plugin: HtmlRichTextPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    const lang = this.plugin.settings.language;

    containerEl.createEl("h2", { text: t("settingsTitle", lang) });

    new Setting(containerEl)
      .setName(t("settingLanguageName", lang))
      .setDesc(t("settingLanguageDesc", lang))
      .addDropdown((dd) =>
        dd
          .addOption("auto", t("langAuto", lang))
          .addOption("zh-cn", t("langZh", lang))
          .addOption("en", t("langEn", lang))
          .setValue(this.plugin.settings.language)
          .onChange(async (val) => {
            this.plugin.settings.language = val as UiLanguage;
            await this.plugin.saveSettings();
            this.display();
            this.plugin.refreshOpenViews();
          })
      );

    new Setting(containerEl)
      .setName(t("settingTakeOverName", lang))
      .setDesc(t("settingTakeOverDesc", lang))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.takeOverMarkdownByDefault)
          .onChange(async (val) => {
            this.plugin.settings.takeOverMarkdownByDefault = val;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName(t("settingToolbarPosName", lang))
      .setDesc(t("settingToolbarPosDesc", lang))
      .addDropdown((dd) =>
        dd
          .addOption("both", t("posBoth", lang))
          .addOption("top", t("posTop", lang))
          .addOption("following", t("posFollowing", lang))
          .setValue(this.plugin.settings.positionStyle)
          .onChange(async (val) => {
            this.plugin.settings.positionStyle = val as ToolbarPositionStyle;
            await this.plugin.saveSettings();
            this.plugin.refreshOpenViews();
          })
      );

    new Setting(containerEl)
      .setName(t("settingAestheticName", lang))
      .setDesc(t("settingAestheticDesc", lang))
      .addDropdown((dd) =>
        dd
          .addOption("default", t("aestheticDefault", lang))
          .addOption("tiny", t("aestheticTiny", lang))
          .addOption("glass", t("aestheticGlass", lang))
          .setValue(this.plugin.settings.aestheticStyle)
          .onChange(async (val) => {
            this.plugin.settings.aestheticStyle = val as ToolbarAestheticStyle;
            await this.plugin.saveSettings();
            this.plugin.refreshOpenViews();
          })
      );

    new Setting(containerEl)
      .setName(t("settingIconSizeName", lang))
      .setDesc(t("settingIconSizeDesc", lang))
      .addSlider((slider) =>
        slider
          .setLimits(14, 24, 1)
          .setValue(this.plugin.settings.toolbarIconSize)
          .setDynamicTooltip()
          .onChange(async (val) => {
            this.plugin.settings.toolbarIconSize = val;
            await this.plugin.saveSettings();
            this.plugin.refreshOpenViews();
          })
      );

    new Setting(containerEl)
      .setName(t("settingBlockModeName", lang))
      .setDesc(t("settingBlockModeDesc", lang))
      .addDropdown((dd) =>
        dd
          .addOption("html", t("blockModeHtml", lang))
          .addOption("hybrid", t("blockModeHybrid", lang))
          .setValue(this.plugin.settings.blockSerializationMode)
          .onChange(async (val) => {
            this.plugin.settings.blockSerializationMode = val as BlockSerializationMode;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName(t("settingBareParagraphName", lang))
      .setDesc(t("settingBareParagraphDesc", lang))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.useBareParagraphs)
          .onChange(async (val) => {
            this.plugin.settings.useBareParagraphs = val;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName(t("settingHighlightNestName", lang))
      .setDesc(t("settingHighlightNestDesc", lang))
      .addDropdown((dd) =>
        dd
          .addOption("nest", t("highlightNest", lang))
          .addOption("replace", t("highlightReplace", lang))
          .setValue(this.plugin.settings.highlightNestMode)
          .onChange(async (val) => {
            this.plugin.settings.highlightNestMode = val as HighlightNestMode;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName(t("settingDisableMdInputName", lang))
      .setDesc(t("settingDisableMdInputDesc", lang))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.disableMarkdownInputRules)
          .onChange(async (val) => {
            this.plugin.settings.disableMarkdownInputRules = val;
            await this.plugin.saveSettings();
            this.plugin.refreshOpenViews();
          })
      );

    new Setting(containerEl)
      .setName(t("settingNotifySanitizeName", lang))
      .setDesc(t("settingNotifySanitizeDesc", lang))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.notifyOnSanitizedHtml)
          .onChange(async (val) => {
            this.plugin.settings.notifyOnSanitizedHtml = val;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName(t("settingShowFrontmatterName", lang))
      .setDesc(t("settingShowFrontmatterDesc", lang))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.showFrontmatterBar)
          .onChange(async (val) => {
            this.plugin.settings.showFrontmatterBar = val;
            await this.plugin.saveSettings();
            this.plugin.refreshOpenViews();
          })
      );

    new Setting(containerEl)
      .setName(t("settingShowFooterName", lang))
      .setDesc(t("settingShowFooterDesc", lang))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.showFooterStatus)
          .onChange(async (val) => {
            this.plugin.settings.showFooterStatus = val;
            await this.plugin.saveSettings();
            this.plugin.refreshOpenViews();
          })
      );

    // Custom font colors
    const fcSetting = new Setting(containerEl).setName(t("settingCustomFontColors", lang));
    this.plugin.settings.customFontColors.forEach((color, idx) => {
      fcSetting.addText((txt) =>
        txt.setValue(color).onChange(async (val) => {
          this.plugin.settings.customFontColors[idx] = val.trim() || color;
          await this.plugin.saveSettings();
        })
      );
    });

    // Custom highlight colors
    const bgSetting = new Setting(containerEl).setName(t("settingCustomBgColors", lang));
    this.plugin.settings.customHighlightColors.forEach((color, idx) => {
      bgSetting.addText((txt) =>
        txt.setValue(color).onChange(async (val) => {
          this.plugin.settings.customHighlightColors[idx] = val.trim() || color;
          await this.plugin.saveSettings();
        })
      );
    });
  }
}
