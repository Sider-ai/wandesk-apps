# 云端保存与导出

判断自动保存状态，区分另存 Word、整篇导入和文本替换。

## 自动保存

- `app.overview()` 提供 path、name 和 dirty 等信息。
- `app.doc.status` 可为 saved、unsaved、saving、error 或 offline。
- 新文档首次编辑后自动在应用文件夹创建文件，已有可写文档通常保存到原路径。
- 保存延迟取上次保存耗时的三倍，限制在 1500 到 30000 毫秒。
- 连续编辑也有调度上限。离线或输入法合成期间可能等待更久。
- `await app.doc.flush()` 等待待写修改与版本快照，失败时处理异常。

## 另存与切换

- `await app.saveAs(path, {overwrite = true} = {})` 保存当前文档并切换绑定路径。
- 相对名会补 /Documents/，没有扩展名时补 .docx。
- 默认允许覆盖，保留现有目标文件请显式传 false。
- 成功结果含 ok、path、name、size 和 images，size 按字节计。
- `await app.openPath(path)` 打开文件，`await app.reopen(path)` 重新加载。
- 切换前先 flush，切换后重新获取 app.doc 和 app.engine。

## 导入和文本替换

- `await app.writeMarkdown(markdown, path)` 处理内嵌图片后写入。
- .docx 目标会导入到编辑器并立即覆盖保存。旧编辑内容可能被丢弃。
- .md 目标写文本并重载。不要靠更换文件扩展名转换为 PDF。
- `await app.readFile(path)` 返回 path 和 text，适合 .md 或 .txt。
- `await app.replaceInFile(replacements, path)` 接收单个对象或有序数组。
- 每项含 find、replace 和可选 all。默认替换所有精确匹配，false 只替换首处。
- 空 find 会跳过，内容未变化时不会重写。
- 需要 PDF 时使用界面的 Print / Save as PDF。

## 等待当前编辑落盘

```js
const doc = app.doc;
if (!doc) throw Error("未打开文档");
await doc.flush();
return {status:doc.status, ...app.overview()};
```

## 另存副本并核对路径

```js
const path = "/Documents/月报副本.docx";
const r = await app.saveAs(path, {overwrite:false});
return {path:r.path, size:r.size, active:app.path};
```

## 核对结果

1. 保存前核对目标名，避免覆盖。
2. 检查返回 path 和当前绑定路径是否一致。
3. 批量导入检查 failedImages，文本替换检查 changed 和 stats。
4. 保存失败保留窗口和当前修改，恢复联网后再确认。

## 源码位置

- `src/main.js`
- `src/engine/canvas-editor.js`
- `src/lib/doc.js`
- `src/lib/cloud.js`
