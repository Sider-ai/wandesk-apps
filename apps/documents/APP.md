# 文档（documents）

原生富文本 Word 处理器，支持 `.docx` / `.md` / `.txt` 文档排版、标题样式、列表、表格、批注与自动云端保存。

## 推荐工作流
- **创建/改写完整文档（最稳最快）**：
  1. 用 `desktop_write_file` 将完整 Markdown 文档写入 `/Documents/<文件名>.md`（支持多级标题、加粗、列表、表格、代码块）。
  2. 调用 `desktop_open_app(app_id="documents", file_path="/Documents/<文件名>.md")` 打开文档。
- **读取或操作当前编辑器界面**：
  通过 `desktop_app_run(app_id="documents", code)` 直接读取或操作文档：
```js
return { title: document.title, ui: snapshot() };
```
