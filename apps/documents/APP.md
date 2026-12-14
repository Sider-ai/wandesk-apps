# 文档（`documents`）

编辑 Word 文档，导入 Markdown 并嵌入图片。正文绘制在 Canvas 上，用 `app.getText()` 查文字，用截图查版式。

在 `desktop_app_run` 的异步代码中直接使用 `app`。

## 常用操作

- `app.overview()` 查看 kind、path、name、title 和 dirty。进入编辑器后才有 `app.doc` 和 `app.engine`。
- `await app.openPath(path)` 打开云端文件。切换前先保存，换文件可能丢弃当前编辑。
- `await app.writeMarkdown(markdown, path)` 整篇写入。指定 .docx 时导入后立即覆盖保存。
- `await app.insertImage(source, opts)` 在光标处插图，常用 `{widthCm: 12, alt: "趋势图"}`。
- `await app.doc.flush()` 等待自动保存完成。`await app.saveAs(path, {overwrite: false})` 另存并绑定新路径。
- `await app.readFile(path)` 读取文本源文件。二进制 Word 文件请用编辑器打开。

## 示例

```js
if (app.doc?.dirty) await app.doc.flush();
const result = await app.writeMarkdown("# 月报\n\n本月已交付。", "/Documents/月报.docx");
return {result, text: app.getText()};
```

## 专题目录

- [字符与段落排版](help/formatting.md)（`formatting`） 设置字体、磅值、颜色、对齐和行距，区分选区与后续输入。
- [插图与尺寸](help/images.md)（`images`） 从云盘或网址插入图片，在 pt、厘米与 EMU 之间换算。
- [命名样式与列表](help/styles.md)（`styles`） 按文档实际样式 ID 应用标题、字符样式和多级列表。
- [表格与单元格](help/tables.md)（`tables`） 在光标处建表，控制列宽、重复表头和合并区域。
- [纸张、页边距与分节](help/page-setup.md)（`page-setup`） 设置页面方向、分栏、页眉页脚距离，并定位页码选项。
- [云端保存与导出](help/save-export.md)（`save-export`） 判断自动保存状态，区分另存 Word、整篇导入和文本替换。
