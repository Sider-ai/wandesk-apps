# 演示文稿（`presentation`）

编辑 PPTX、调整版式和主题。用页面快照核对结构，用截图检查文本溢出与图层遮挡。

在 `desktop_app_run` 的异步代码中直接使用 `app`。

## 常用操作

- `app.overview()` 查看 slideCount、slideIndex、theme、snapshot、name、path 和 saved。
- `app.slides` 等同于 `app.P.getSlides(app.pres)`。数组下标从 0 开始，工具页码从 1 开始。
- `await app.tool("read_slide", {slide:1})` 查看对象 ID、位置和文字。
- `await app.tool("add_slide", {layout:"title",title:"季度回顾"})` 在当前页后插入。
- `await app.tool("set_text", {slide,id,text})` 修改指定文本对象。
- `await app.saveToCloud(nameOrPath)` 明确保存 PPTX，检查返回路径。

## 示例

```js
const position = app.slides.length + 1;
const r = await app.tool("add_slide",{layout:"content",position,title:"计划",body:"确认预算\n安排交付"});
if (!r.ok) throw Error(r.content);
return await app.tool("read_slide",{slide:position});
```

## 专题目录

- [页面顺序与版式](help/slides-layout.md)（`slides-layout`） 选用标题页、内容页、分栏页或空白页，插入、移动并核对页码。
- [形状、文字与表格](help/shapes-text.md)（`shapes-text`） 按英寸定位对象，用磅值设置字号和轮廓，按 ID 修改文字。
- [图片与原生图表](help/media-charts.md)（`media-charts`） 通过演示引擎读取图片字节和系列数据，在编辑事务中插入图表。
- [主题、保存与导出](help/themes-export.md)（`themes-export`） 选择当前支持的主题，区分云端 PPTX、PDF 与图片输出。
