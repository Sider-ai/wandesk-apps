# PDF 编辑器（pdf）

专业 PDF 阅读、批注、高亮、签名与页面编辑工具。通过 `desktop_app_run(app_id="pdf", code)` 直接操控。

## `app` 上有什么
- `await app.openPath(path)`：直接从用户 Wandesk 云盘打开指定 PDF 文件（如 `'/Documents/report.pdf'`）。
- `app.editor`：当前打开文档的活 `Editor` 实例（未打开 PDF 时为 `null`）。
