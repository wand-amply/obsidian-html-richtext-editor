import { describe, expect, it } from "vitest";
import {
  convertLegacyMarkdownToObsidianHtml,
  parseDocumentToEditorHtml,
  serializeEditorHtmlToDocument,
} from "src/codec/documentCodec";
import { sanitizeObsidianHtml, validateCssColor, validateSafeUrl } from "src/html/whitelist";

describe("Obsidian HTML Whitelist & Sanitizer", () => {
  it("strips dangerous tags and event attributes completely", () => {
    const dirty = `
      <p onclick="alert(1)">安全文本</p>
      <script>alert('xss')</script>
      <iframe src="https://evil.com"></iframe>
      <img src="javascript:alert(1)" onerror="alert(2)">
      <a href="javascript:void(0)">坏链接</a>
      <a href="https://obsidian.md">好链接</a>
    `;
    const res = sanitizeObsidianHtml(dirty);
    expect(res.html).not.toContain("<script");
    expect(res.html).not.toContain("<iframe");
    expect(res.html).not.toContain("onclick");
    expect(res.html).not.toContain("onerror");
    expect(res.html).not.toContain("javascript:");
    expect(res.html).toContain("<p>安全文本</p>");
    expect(res.html).toContain('<a href="https://obsidian.md">好链接</a>');
    expect(res.html).toContain("坏链接");
    expect(res.strippedTags).toContain("script");
    expect(res.strippedTags).toContain("iframe");
  });

  it("normalizes legacy HTML tags and strips unsupported wrapper tags", () => {
    const raw = `<section><center><b>加粗</b><i>斜体</i><s>删除</s><font color="#ff0000">红字</font></center></section>`;
    const res = sanitizeObsidianHtml(raw);
    expect(res.html).toContain('<p align="center">');
    expect(res.html).toContain("<strong>加粗</strong>");
    expect(res.html).toContain("<em>斜体</em>");
    expect(res.html).toContain("<del>删除</del>");
    expect(res.html).toContain('<span style="color: #ff0000">红字</span>');
    expect(res.html).not.toContain("<section");
    expect(res.strippedTags).toContain("section");
  });

  it("filters unsafe CSS properties and validates colors and URLs", () => {
    const raw = `<span style="color: #c00000; position: fixed; font-size: 999px">字</span><mark style="background-color: rgba(255, 77, 79, 0.25); background-image: url(evil)">亮</mark>`;
    const res = sanitizeObsidianHtml(raw);
    expect(res.html).toBe(
      '<span style="color: #c00000">字</span><mark style="background-color: rgba(255, 77, 79, 0.25)">亮</mark>'
    );
    expect(validateCssColor("url(javascript:alert(1))")).toBeNull();
    expect(validateCssColor("rgba(64, 169, 255, 0.3)")).toBe("rgba(64, 169, 255, 0.3)");
    expect(validateSafeUrl("obsidian://open?vault=Main")).toBe("obsidian://open?vault=Main");
    expect(validateSafeUrl("javascript:alert(1)")).toBeNull();
  });
});

describe("Document Codec (.md <-> Obsidian HTML + Knowledge Nodes)", () => {
  it("preserves YAML frontmatter, CJK inline HTML, nested <mark>, and Obsidian tokens", () => {
    const raw = [
      "---",
      "tags: [笔记, HTML]",
      "---",
      "",
      '这是<strong>他说：“你好”</strong>真好听，还有<mark style="background-color: rgba(255, 77, 79, 0.25)">外层红色<mark style="background-color: rgba(64, 169, 255, 0.3)">内层蓝色</mark>红</mark>，关联[[目标笔记|别名]]、![[配图.png]]和 #知识管理 。',
      "",
      '<p align="center">居中段落</p>',
      "",
      '<details open><summary>折叠标题</summary>折叠内容</details>',
    ].join("\n");

    const decoded = parseDocumentToEditorHtml(raw);
    expect(decoded.frontmatter).toBe("tags: [笔记, HTML]");
    expect(decoded.htmlBody).toContain('data-obsidian-wikilink="true"');
    expect(decoded.htmlBody).toContain('data-target="目标笔记"');
    expect(decoded.htmlBody).toContain('data-alias="别名"');
    expect(decoded.htmlBody).toContain('data-obsidian-embed="true"');
    expect(decoded.htmlBody).toContain('data-obsidian-tag="true"');
    expect(decoded.htmlBody).toContain('<mark style="background-color: rgba(255, 77, 79, 0.25)">');
    expect(decoded.htmlBody).toContain('<mark style="background-color: rgba(64, 169, 255, 0.3)">');

    const reserialized = serializeEditorHtmlToDocument(decoded.htmlBody, decoded.frontmatter, {
      blockSerializationMode: "html",
      useBareParagraphs: true,
    });
    expect(reserialized).toContain("---\ntags: [笔记, HTML]\n---");
    expect(reserialized).toContain("[[目标笔记|别名]]");
    expect(reserialized).toContain("![[配图.png]]");
    expect(reserialized).toContain("#知识管理");
    expect(reserialized).toContain('<p align="center">居中段落</p>');
    expect(reserialized).toContain("<details open><summary>折叠标题</summary>折叠内容</details>");
  });

  it("does not turn hex colors or code contents into #tags or wikilinks, and preserves literal * and _", () => {
    const raw = '颜色<mark style="background-color: #fff88f">高亮</mark>，代码<code>[[not-link]] #notTag</code>，公式 a_b * 2。';
    const decoded = parseDocumentToEditorHtml(raw);
    expect(decoded.htmlBody).not.toContain('data-obsidian-wikilink="true"');
    expect(decoded.htmlBody).not.toContain('data-obsidian-tag="true"');
    expect(decoded.htmlBody).toContain("a_b * 2");

    const reserialized = serializeEditorHtmlToDocument(decoded.htmlBody, null, {
      blockSerializationMode: "html",
      useBareParagraphs: true,
    });
    expect(reserialized.trim()).toBe(raw);
  });

  it("unwraps Tiptap div[data-details-content] cleanly without internal blank lines", () => {
    const tiptapHtml =
      '<details open><summary>点击展开</summary><div data-details-content="true"><p>第一行</p><p>第二行</p></div></details>';
    const saved = serializeEditorHtmlToDocument(tiptapHtml, null, {
      blockSerializationMode: "html",
      useBareParagraphs: true,
    });
    expect(saved.trim()).toBe(
      "<details open><summary>点击展开</summary>第一行<br>第二行</details>"
    );
    expect(saved).not.toContain("<div");
    expect(saved).not.toContain("\n\n");
  });

  it("converts legacy Markdown notes into Obsidian-compatible HTML cleanly", () => {
    const legacy = [
      "---",
      "title: 测试",
      "---",
      "",
      "## 二级标题",
      "",
      "正文**加粗**和==高亮==，保留[[双链]]。",
      "",
      "- 列表A",
      "- 列表B",
    ].join("\n");

    const converted = convertLegacyMarkdownToObsidianHtml(legacy);
    expect(converted).toContain("<h2>二级标题</h2>");
    expect(converted).toContain("<strong>加粗</strong>");
    expect(converted).toContain('<mark style="background-color: rgba(255, 248, 143, 0.75)">高亮</mark>');
    expect(converted).toContain("[[双链]]");
    expect(converted).toContain("<ul><li>列表A</li><li>列表B</li></ul>");
  });
});
