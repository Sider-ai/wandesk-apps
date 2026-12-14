# 形状、文字与表格

按英寸定位对象，用磅值设置字号和轮廓，按 ID 修改文字。

## 定位

- `await app.tool("add_text", {slide,text,x,y,w,h})` 添加文本框。
- 左上角为原点，x 向右、y 向下，坐标和宽高以英寸计。
- `app.P.getSlideSize(app.pres)` 返回 EMU 尺寸，1 英寸为 914400 EMU。
- w 和 h 至少 0.05 英寸，最大为页面对应尺寸的三倍。
- `add_line` 用 x1、y1、x2、y2 指定两端，width 为 pt，arrow 为布尔值。
- `read_slide` 的 content 列出对象 ID，编辑时连同 slide 一起传入。

## 形状

- `await app.tool("add_shape", args)` 需要 shape、x、y、w、h，可加 slide、text。
- 常用 rect、roundRect、ellipse、triangle、rtTriangle、diamond。
- 其他形状有 pentagon、hexagon、octagon、star5、heart、cloud、plus、wedgeRectCallout。
- 箭头有 rightArrow、leftArrow、upArrow、downArrow、leftRightArrow、chevron。
- fill 和 outline_color 接受 #RRGGBB 或 none，outline_width 用 pt。
- `add_table` 用 rows 二维文字数组，最多 60 行 20 列，header_row 默认 true。

## 文字

- `set_text` 使用 slide、id、text，换行新建段落，表格文字用 set_table_cells。
- `format_text` 使用 slide、ids 数组和格式参数。
- font 为 1 到 64 字符字体名，size 为 1 到 400 pt，精确到 0.1 pt。
- color 传 #RRGGBB，bold、italic、underline、strikethrough 为布尔值。
- align 取 left、center、right、justify。
- vertical_align 取 top、middle、bottom，list 取 bullet、number、none。
- 文本不会自动缩到框内，每行预留约字号乘 1.2 再除以 72 英寸。

## 在当前页放置标题

```js
const slide = app.overview().slideIndex + 1;
const r = await app.tool("add_text",{slide,x:0.7,y:0.4,w:8,h:0.8,text:"产品路线图",size:32,bold:true});
if (!r.ok) throw Error(r.content);
return await app.tool("read_slide",{slide});
```

## 放置流程节点

```js
const slide = app.overview().slideIndex + 1;
const r = await app.tool("add_shape",{slide,shape:"roundRect",text:"交付",
  x:1,y:2,w:2.6,h:1,fill:"#DDEAFE",outline_color:"#2255AA"});
if (!r.ok) throw Error(r.content);
return r.content;
```

## 核对结果

1. 先检查目标位置是否空闲。
2. 区分单个 id 和数组 ids。
3. 检查换行、居中和字体替代。
4. 在截图中确认形状没有遮挡已有内容。

## 源码位置

- `src/wandesk-app.js`
- `src/app-tools.js`
- `src/model.js`
