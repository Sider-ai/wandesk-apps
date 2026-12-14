# 纸张、页边距与分节

设置页面方向、分栏、页眉页脚距离，并定位页码选项。

## 页面几何

- `app.engine.setPageSettings(patch, options)` 修改页面设置。
- `app.engine.model.sectionPageSettings` 读取当前节的设置。
- width、height、top、right、bottom、left 均用整数 twip。
- 1 pt 为 20 twip，1 英寸为 1440 twip。
- A4 纵向为 11906 × 16838，Letter 为 12240 × 15840，Legal 为 12240 × 20160。
- orientation 用 portrait 或 landscape，横向时同时指定横向宽高。
- gutter 为装订线预留距离。

## 应用范围

- 底层签名为 `app.engine.model.setPageSettings(patch, {scope, section, breakType = "nextPage"} = {})`。
- scope 为 document 时作用于整篇，section 时作用于指定节或选区涉及的节。
- section 索引从 0 起。`app.engine.sectionOfPage()` 返回光标所在页的节号。
- forward 从当前位置向后应用，selection 仅对非空选区应用。
- 后两种范围可能插入分节符。普通分页用 `app.engine.insertPageBreak()`。
- 单节默认 document，多节默认 section。

## 栏与页眉页脚

- columns 传 null 恢复单栏。等宽分栏需提供 count、equalWidth、space、separator。
- count 取 1 到 45，space 为非负整数 twip，separator 为布尔值。
- 非等宽时 entries 长度必须等于 count，每项含正整数 width 和非负整数 space。
- header 和 footer 是距纸张边缘的距离，默认各 720 twip。
- `app.engine.setStoryOptions({section, firstPageDifferent, evenAndOdd, pageNumbering} = {})` 更新编辑会话中的页眉页脚设置。
- firstPageDifferent 按节生效，evenAndOdd 作用于文档。
- pageNumbering 控制现有 PAGE 域格式和起始值，不能凭空插入域。
- 该方法只更新会话，持久化页码和页眉正文请用编辑器相应命令。

## 当前节改用 A4 纵向

```js
const e = app.engine;
const ok = e.setPageSettings({width:11906,height:16838,orientation:"portrait",
  left:1440,right:1440,top:1440,bottom:1440}, {scope:"section",section:e.sectionOfPage()});
return {ok, width:e.model.sectionPageSettings.width};
```

## 整篇分两栏

```js
const e = app.engine;
const columns = {count:2, equalWidth:true, space:720, separator:false};
if (!e.setPageSettings({columns}, {scope:"document"})) throw Error("分栏失败");
return e.model.sectionPageSettings.columns;
```

## 核对结果

1. 从每节首尾抽查页面方向。
2. 确认边距和栏间距未挤占全部正文空间。
3. 检查首页与奇偶页上的页码是否符合预期。
4. 保存后重新打开检查分节符和页数。

## 源码位置

- `src/main.js`
- `src/engine/canvas-editor.js`
- `src/engine/model.js`
- `src/engine/page-settings.js`
- `src/engine/section-columns.js`
