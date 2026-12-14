# PDF 编辑器（`pdf`）

打开云盘 PDF，在界面整理页面、批注和填写表单。页面内容由渲染层显示，核对版面请使用截图。

在 `desktop_app_run` 的异步代码中直接使用 `app`。

## 常用操作

- `await app.openPath(path)` 以云盘绝对路径打开文件，返回 ok、path 和 name。
- `app.editor` 为当前编辑器对象，未打开文件时为 null。
- `await app.editor.ready` 等待加载和初始视图处理完成。
- `app.editor.name` 读取文件名，`app.editor.dirty` 判断是否还有待处理的修改。
- `await app.editor.save()` 等待保存，随后再次检查 dirty。

页面操作、批注、表单和下载使用编辑器界面。当前公开对象没有通用工具分派方法。

## 示例

```js
if (app.editor?.dirty) throw Error("请先处理当前文件的修改");
const opened = await app.openPath("/Documents/报告.pdf");
const e = app.editor;
if (!e) throw Error("未打开 PDF");
await e.ready;
return {path:opened.path,name:e.name,dirty:e.dirty};
```

## 专题目录

- [打开与整理页面](help/pages.md)（`pages`） 打开云盘 PDF，核对编辑器状态，并在页面网格中旋转、复制和提取页面。
- [文字标记与批注](help/annotations.md)（`annotations`） 选择高亮、下划线、删除线或便签，保存并交换批注。
- [表单、保存与导出](help/forms-export.md)（`forms-export`） 区分填写、设计、扁平化与图片导出，等待草稿和保存操作完成。
