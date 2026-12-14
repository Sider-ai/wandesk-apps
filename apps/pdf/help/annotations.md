# 文字标记与批注

选择高亮、下划线、删除线或便签，保存并交换批注。

## 确认批注目标

- `app.editor.name` 读取当前文件名，先与待审文件核对。
- `await app.editor.ready` 等待页面加载后再选择文本。
- Add comments 面板提供 Sticky note、Highlight text、Add text comment 等操作。
- 文字标记依赖可选文字。扫描页没有文字层时，可使用便签定位。
- 工具受批注权限限制，遇到只读状态先核对文件权限。
- 当前编辑器仅公开状态和保存等少量操作，没有添加批注的脚本入口。

## 标记模式

- Highlight 对应 highlight，写入 Highlight 子类型，默认不透明度为 0.32。
- Underline 对应 underline，写入 Underline 子类型，不透明度为 1。
- Strikethrough 对应 strikeout，写入 StrikeOut 子类型，不透明度为 1。
- 这些是界面模式与内部标记的对应关系，不作为 save 的参数。
- 选中文字后确认标记覆盖范围，多栏页面检查有没有跨列。
- 删除线只改变标记外观，原始文字仍在。
- 便签输入完毕后结束编辑，再核对批注面板。

## 交换批注

- Share comments 中的 Export comments (XFDF) 下载 .xfdf 文件。
- Comment summary 导出纯文本，文件名以 comments.txt 结尾。
- Import comments… 的文件选择器接受 .xfdf、.xml 和 .fdf。
- 导入文件大小上限为 50 MiB，导入前核对原 PDF 版本和页序。
- 没有可导出批注时界面给出提示。
- 导出前编辑器会等待当前任务结束并提交草稿。
- `await app.editor.save()` 保存 PDF 文件本身。

## 开始审阅前记录状态

```js
const e = app.editor;
if (!e) throw Error("请先打开待审文件");
await e.ready;
return {name:e.name,dirty:e.dirty};
```

## 写完批注后等待保存

```js
const e = app.editor;
if (!e) throw Error("没有打开文件");
await e.ready;
if (e !== app.editor) throw Error("文件已切换");
await e.save();
return {name:e.name,pending:e.dirty};
```

## 核对结果

1. 回到批注所在页检查文字位置。
2. dirty 包括待提交的便签和保存状态，无法据此计算批注数量。
3. 检查批注面板中的条目和导出文件。
4. 再次打开文件前确认没有未保存内容。

## 源码位置

- `src/main.js`
- `src/editor.js`
- `src/core/highlight.js`
- `src/core/annotation-xfdf.js`
- `src/text-selection.js`
