# 表单、保存与导出

区分填写、设计、扁平化与图片导出，等待草稿和保存操作完成。

## 填写与设计

- `app.editor` 对外没有字段数组或批量赋值方法。
- 打开文件后 `await app.editor.ready`，在页面表单控件中填写。
- 填写权限和字段设计权限分开，能填值不代表能修改字段结构。
- 设计面板可添加 Text field、Check box、Radio button。
- 其他选择有 Dropdown、List box、Date field、Button 和 Signature field。
- 按钮与签名栏不能作为普通文字输入框使用。
- 自动检测后复核字段类型、位置、名称和 Tab 顺序。

## 保存流程

- `app.editor.dirty` 涵盖表单草稿、图片调整、文字与便签编辑等。
- `await app.editor.save()` 无参数，正在保存时先等待当前操作。
- 仍有修改时进入保存流程，等待页面操作并完成草稿。
- 常规自动保存等待 1300 毫秒，初始化、忙碌、正在保存等状态会阻止调度。
- 同一修订保存失败时检查提示并手动重试。
- 保存可能需要确认目标或改存副本，处理弹窗后重新检查 dirty。
- 调用时保留编辑器对象作为接收者，避免解构 save 丢失 this。

## 输出选择

- 保留可填写版本时先保存原 PDF，再对副本进行扁平化。
- Flatten 将选中的表单域或批注变成固定页面内容。
- 扁平化后相应字段不能继续填写，检查状态和勾选范围。
- 导出页面图片可选 PNG 或 JPEG。
- 分辨率可选 72、144、300 dpi，默认 144 dpi。
- 图片输出用于查看，无法继续操作表单。
- 公开 save 方法不接收文件类型或另存路径。

## 核对填写文件

```js
const e = app.editor;
if (!e) throw Error("请打开表单");
await e.ready;
return {file:e.name,pending:e.dirty};
```

## 保存并检查是否仍有修改

```js
const e = app.editor;
if (!e) throw Error("请先打开 PDF");
await e.ready;
if (app.editor !== e) throw Error("当前文件已改变");
await e.save();
if (e.dirty) throw Error("请检查保存提示");
return e.name;
```

## 核对结果

1. 检查输入值、复选状态和日期显示。
2. 确认保存到预期文件，特别是原文件不可写时。
3. 在副本上确认扁平化效果，保留原表单。
4. 导出图片后核对分辨率、页数和清晰度。

## 源码位置

- `src/main.js`
- `src/editor.js`
- `src/form-layer.js`
- `src/core/form-draft.js`
