# 命名样式与列表

按文档实际样式 ID 应用标题、字符样式和多级列表。

## 读取当前样式表

- `app.engine.model.styles.definitions` 按样式 ID 存放定义。
- 对象的键是命令参数，显示名可能本地化。
- `type` 为 paragraph 的定义可用于段落。
- `type` 为 character 的定义可用于字符。
- `app.engine.model.styles.defaultParagraph` 给出默认段落样式。
- 导入文件可能使用自定义 ID。切换文件后重新读取定义。

## 应用样式

- `app.engine.setParagraphStyle(id)` 作用于选中的段落。
- 常见一级标题 ID 为 Heading1，二级为 Heading2，先确认存在。
- 传空字符串恢复默认段落样式。
- `app.engine.setCharacterStyle(id)` 作用于字符选区。
- `app.engine.createParagraphStyle(name, basedOn)` 基于现有段落样式创建。
- `app.engine.createCharacterStyle(name, basedOn)` 基于字符样式创建。
- 直接格式可能覆盖继承的外观，修改共享定义前检查其他段落。

## 列表和层级

- `app.engine.toggleList(kind)` 切换选中段落的列表状态。
- 项目符号用 bullet，编号用 number。
- `app.engine.changeListLevel(delta)` 使用相对层级，深入一级传 1，提升传 -1。
- 重复切换可能取消列表。先确认当前选区。
- `app.engine.setParagraphFormat({outlineLevel: 0})` 设置大纲一级。
- 大纲值为 0 到 9 的整数，0 到 8 对应一到九级，9 表示正文。
- 大纲级别与列表缩进分别控制目录结构和编号。

## 列出段落样式

```js
const s = app.engine.model.styles;
const ids = Object.keys(s.definitions).filter(id => s.definitions[id].type === "paragraph");
return {defaultId:s.defaultParagraph, ids};
```

## 为当前段落设置一级标题

```js
const e = app.engine;
const id = "Heading1";
if (e.model.styles.definitions[id]?.type !== "paragraph") throw Error("文档缺少一级标题样式");
e.setParagraphStyle(id);
return e.model.selectedParagraphs.map(p => p.styleId);
```

## 核对结果

1. 核对选区中的每个段落，避免连带改变正文。
2. 同一有效样式重复应用可能不产生新修改。
3. 更换段落样式会重置输入格式，需要局部强调时最后设置。
4. 检查大纲和页面外观，再等待保存。

## 源码位置

- `src/main.js`
- `src/engine/canvas-editor.js`
- `src/engine/model.js`
- `src/engine/document-themes.js`
- `src/views/editor.js`
