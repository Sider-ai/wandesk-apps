# 文档（documents）

原生富文本 Word 处理器，支持 `.docx` / `.md` / `.txt` 文档排版、标题样式、列表、表格、批注与自动云端保存。通过 `desktop_app_run(app_id="documents", code)` 直接操控，修改后原地热重载刷新界面，**无需关闭再重开窗口**。

## `app` 上有什么
- `app.overview()`：返回当前视图类型 `kind`、打开的文件路径 `path`、文档名 `name`、标题与脏状态。
- `app.getText()`：直接导出编辑器当前渲染的完整纯文本（**注意：文档正文由 Canvas 引擎渲染，`document.body.innerText` 不包含正文，核对显示内容请务必用 `app.getText()`**）。
- `app.readFile(path?)`：读取当前已打开文件（或指定路径）的 UTF-8 原文，返回 `{ path, text }`。
- `app.writeMarkdown(markdown, path?)`：将完整 Markdown 写入当前文件（或指定路径），并**自动在当前窗口原地热重载刷新显示**。
- `app.replaceInFile(replacements, path?)`：在当前文档原地执行一处或多处精确替换、自动保存并热重载刷新显示。
  - `replacements`：`[{ find: "旧内容", replace: "新内容", all?: true }]`（也支持单个对象），返回 `{ ok, path, changed, stats, length }`。
- `app.reopen(path?)`：当通过 `desktop_write_file` 更新了底层磁盘文件后，原地热重载当前编辑器以显示最新内容（等待引擎就绪后返回）。
- `app.openPath(path)`：在当前窗口打开云盘中的指定文档路径。

## 推荐工作流
- **新建完整文档（一次落盘并打开）**：
  1. 用 `desktop_write_file` 将完整 Markdown 文档写入 `/Documents/<文件名>.md`。
  2. 调用 `desktop_open_app(app_id="documents", file_path="/Documents/<文件名>.md")` 打开文档。
- **局部精修已打开的文档（最稳最快，1 次代码调用完成读写 + 保存 + 界面热刷新 + 正文核对）**：
```js
const res = await app.replaceInFile([
  { find: '120 万元', replace: '135 万元' },
  { find: '| 华南 | 30 | 25.00% |', replace: '| 华南 | 45 | 33.33% |' },
]);
const live = app.getText();
return { res, has135: live.includes('135') };
```
