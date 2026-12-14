# 主题、保存与导出

选择当前支持的主题，区分云端 PPTX、PDF 与图片输出。

## 选择主题

- `app.THEMES` 是以主题 ID 为键的对象。
- `app.overview().theme` 返回当前主题。
- `await app.tool("apply_theme", {theme})` 接受 studio、cobalt、clay、midnight。
- 传键名，大小写须一致。界面名称可从对应项的 name 读取。
- 主题作用于整篇，涉及多页时先检查现有背景和品牌色。
- 重复应用相同主题可能返回 changed 为 false。

## 云端保存

- `await app.saveToCloud(nameOrPath)` 等待编辑完成并序列化为 PPTX。
- 省略参数时使用当前名称与绑定路径。
- 只有文件名时清理名称，交由云端文件服务确定路径。
- 含斜杠的路径缺少 .pptx 时自动追加扩展名。
- `await app.tool("save_cloud", {path, name})` 优先使用非空 path。
- 成功返回 ok、path 和 name，路径会回写到当前文件。
- 自动保存通常在编辑暂停 1400 毫秒后尝试，离线或冲突时可能延迟。

## 导出选择

- `app.overview().saved` 要求当前修订已保存且具有路径。
- 交付可继续编辑的源文件时使用 saveToCloud。
- 导出 PDF 请在文件导出界面选择 PDF document。
- 可根据交付对象选择幻灯片、备注页、讲义或大纲。
- 需要位图时选 PNG pictures，检查实际页面范围。
- 高层工具没有导出 PDF 的动作，传 .pdf 路径仍会追加 .pptx。

## 列出可用主题

```js
const current = app.overview().theme;
const themes = Object.entries(app.THEMES).map(([key,t]) => ({key,name:t.name}));
return {current,themes};
```

## 应用主题并保存当前文件

```js
const r = await app.tool("apply_theme",{theme:"cobalt"});
if (!r.ok) throw Error(r.content);
const file = await app.saveToCloud();
return {file,saved:app.overview().saved};
```

## 核对结果

1. 查看改色后深色页上的文字对比度。
2. 保存前确认当前文件允许更新。
3. 对照返回路径和 overview 中的路径。
4. 若保存期间又有修改，重新核对 saved。

## 源码位置

- `src/wandesk-app.js`
- `src/app-tools.js`
- `src/main.js`
- `src/model.js`
- `src/export/file-tools.js`
