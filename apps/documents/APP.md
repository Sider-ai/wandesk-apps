# Documents (`documents`) — APP.md

原生富文本 Word 处理器，支持 `.docx` / `.md` / `.txt` 文档排版、标题样式、列表、表格、批注与自动云端保存。

## 推荐工作流
- **创建/改写完整文档（最稳最快）**：
  1. 用 `desktop_write_file` 将完整 Markdown 文档写入 `/Documents/<文件名>.md`（支持多级标题 `#/##/###`、加粗、列表、表格、代码块）。
  2. 调用 `desktop_open_app(app_id="documents", file_path="/Documents/<文件名>.md")` 在后台静默打开，用户点击「查看」即可在 Word 编辑器里排版、继续编辑或导出 `.docx` / `.pdf`。
- **查看当前打开的文档界面**：
  - 调用 `desktop_app_call(app_id="documents", action="get_ui_snapshot", args={})` 读取当前编辑器的标题、正文摘要与按钮。
