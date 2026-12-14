# 打开与整理页面

打开云盘 PDF，核对编辑器状态，并在页面网格中旋转、复制和提取页面。

## 打开

- `await app.openPath(path)` 接受云盘文件路径字符串，例如 /Documents/报告.pdf。
- 入口读取文件后交给桌面打开流程，返回 ok、path、name。
- 使用完整文件名，打开器按后缀识别文件。文件夹不能作为 PDF 打开。
- PDF 文件大小上限为 100 MiB，内部页数限制常量为 1000。
- PNG 和 JPEG 走图片导入流程，单张图片上限为 20 MiB。
- 先处理当前编辑器未保存的内容，再打开新文件。

## 确认状态

- `app.editor` 可能为空，每次打开后重新获取。
- `await app.editor.ready` 等待加载，ready 是 Promise 属性。
- `app.editor.name` 返回文件名，显示标题可能来自文档元数据。
- `app.editor.dirty` 包含未提交草稿和保存中的状态。
- 打开请求的返回值不能代替对实际文件名和页面的核对。
- 当前公开对象不提供页数和页面数组，页码请从界面读取。

## 整理页面

- 打开 Organize pages，先核对目标缩略图。未选中时部分操作作用于当前页。
- Rotate clockwise 顺时针转 90°，Rotate counterclockwise 逆时针转 90°。
- Duplicate pages 将副本放在各自原页之后，选区保留在原页。
- Delete pages 要求保留至少一页，删除前先核对选择范围。
- Extract pages 按原始页序去重后提取，下载文件需另外检查。
- 页面组装和内容复制分别受权限限制。
- 旋转、删除与提取属于内部操作，无法从 app.editor 直接调用。

## 打开并确认目标文件

```js
const path = "/Documents/报告.pdf";
if (app.editor?.dirty) throw Error("当前文件还有待处理的修改");
const r = await app.openPath(path);
const e = app.editor;
if (!e) throw Error("没有可用编辑器");
await e.ready;
return {requested:r.name,opened:e.name};
```

## 整理后保存

```js
const e = app.editor;
if (!e) throw Error("未打开 PDF");
await e.ready;
if (app.editor !== e) throw Error("文件已切换");
await e.save();
return {name:e.name,dirty:e.dirty};
```

## 核对结果

1. 按文件名和首页内容检查目标。
2. 对照缩略图核对页序与旋转方向。
3. 提取时检查下载文件，原文档的 dirty 不代表下载是否成功。
4. 遇到密码或权限提示先完成界面操作。

## 源码位置

- `src/main.js`
- `src/editor.js`
- `src/organize-view.js`
- `src/core/file-limits.js`
