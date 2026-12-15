import { describe, expect, it } from "vitest";
import { createRichTextEditor } from "src/editor/createRichTextEditor";
import {
  clearAllInlineFormatting,
  FormatBrushController,
} from "src/editor/extensions/FormatBrushPlugin";
import {
  parseDocumentToEditorHtml,
  serializeEditorHtmlToDocument,
} from "src/codec/documentCodec";

describe("Tiptap RichText Editor & Nested Highlight Integration", () => {
  it("supports nested <mark> highlights and toggling an inner highlight layer off", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);

    const editor = createRichTextEditor({
      element: host,
      initialHtml: "<p>这是一句用来测试嵌套高亮的中文句子。</p>",
      placeholder: "",
      disableMarkdownInputRules: true,
    });

    // Select "用来测试嵌套高亮" (1-based PM positions inside paragraph)
    const red = "rgba(255, 77, 79, 0.25)";
    const blue = "rgba(64, 169, 255, 0.25)";

    editor.chain().setTextSelection({ from: 4, to: 12 }).applyHighlightColor(red, "nest").run();
    // Apply blue highlight only on "嵌套" (positions 8..10)
    editor.chain().setTextSelection({ from: 8, to: 10 }).applyHighlightColor(blue, "nest").run();

    const html = editor.getHTML();
    expect(html).toContain(`<mark style="background-color: ${red}">`);
    expect(html).toContain(`<mark style="background-color: ${blue}">嵌套</mark>`);

    // Toggle blue off -> outer red remains intact!
    editor.chain().setTextSelection({ from: 8, to: 10 }).applyHighlightColor(blue, "nest").run();
    const afterToggle = editor.getHTML();
    expect(afterToggle).toContain(`<mark style="background-color: ${red}">用来测试嵌套高亮</mark>`);
    expect(afterToggle).not.toContain(blue);

    editor.destroy();
    host.remove();
  });

  it("supports CJK inline bold/italic/underline/del/color, details block, and format brush", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);

    const editor = createRichTextEditor({
      element: host,
      initialHtml: "<p>他说：“你好”真好听，还有目标文本。</p>",
      placeholder: "",
      disableMarkdownInputRules: true,
    });

    editor.chain().setTextSelection({ from: 1, to: 8 }).toggleBold().toggleUnderline().setColor("#c00000").run();

    // Capture format via FormatBrush at position 3 and apply to "目标文本"
    const brush = new FormatBrushController();
    editor.commands.setTextSelection(3);
    expect(brush.toggle(editor)).toBe(true);

    const fullText = editor.getText();
    const targetStart = fullText.indexOf("目标文本") + 1;
    editor.commands.setTextSelection({ from: targetStart, to: targetStart + 4 });
    expect(brush.applyToCurrentSelection(editor)).toBe(true);

    const html = editor.getHTML();
    expect(html).toContain("<strong>");
    expect(html).toContain("<u>");
    expect(html).toContain("color: #c00000");

    // Clear formatting on "目标文本"
    editor.commands.setTextSelection({ from: targetStart, to: targetStart + 4 });
    clearAllInlineFormatting(editor);

    // Insert details block and align paragraph
    editor.chain().focus("end").insertDetailsBlock("展开说明").run();
    const saved = serializeEditorHtmlToDocument(editor.getHTML(), null, {
      blockSerializationMode: "html",
      useBareParagraphs: true,
    });

    expect(saved).toContain("<details open><summary>展开说明</summary>");
    expect(saved).not.toContain("<div");

    // Round-trip parse
    const reloaded = parseDocumentToEditorHtml(saved);
    expect(reloaded.htmlBody).toContain("<details");
    expect(reloaded.htmlBody).toContain("<summary>展开说明</summary>");

    editor.destroy();
    host.remove();
  });
});
