# 页面顺序与版式

选用标题页、内容页、分栏页或空白页，插入、移动并核对页码。

## 页码

- `app.overview().slideIndex` 是当前页的零基索引。
- `app.P.getSlides(app.pres)` 返回按当前顺序排列的页面。
- `await app.tool("get_presentation")` 获取整篇概要和页面尺寸。
- `await app.tool("read_slide", {slide})` 的 slide 从 1 开始，省略时读当前页。
- `await app.tool("select", {slide, ids})` 跳转并可选择对象。
- 页面增删后重新读取顺序，避免沿用旧页码。

## 添加

- `await app.tool("add_slide", args)` 使用 layout 和可选 position。
- position 范围为 1 到当前页数加 1，默认在当前页后。工具上限 300 页。
- title 版式用 title 和 body 表示大标题与副标题。
- content 版式用 title 和 body 表示标题和正文，正文以换行分段。
- section 用作章节分隔，blank 只保留背景。
- columns 须给 columns 数组，1 到 3 项，每项含 heading，可加 body。
- kicker 为标题上方短标签，footer 为页脚，notes 为演讲者备注。

## 管理

- `duplicate_slide` 接收 slide 与可选 position，默认复制到原页之后。
- `move_slide` 接收 slide 和目标页码 to。
- `delete_slides` 接收页码数组 slides，至少保留一页。
- `set_notes` 接收 slide 和 notes 字符串。
- `set_slide_properties` 用 slides 数组指定页面或设 all 为 true。
- hidden 控制放映时跳过，background 为 #RRGGBB。
- transition 支持 none、fade、push、zoom。

## 追加双栏对比

```js
const position = app.slides.length + 1;
const columns = [{heading:"上月",body:"完成调研"},{heading:"本月",body:"开始交付"}];
const r = await app.tool("add_slide",{layout:"columns",position,title:"进展",columns});
if (!r.ok) throw Error(r.content);
return await app.tool("read_slide",{slide:position});
```

## 给当前页加演讲提示

```js
const slide = app.overview().slideIndex + 1;
const r = await app.tool("set_notes",{slide,notes:"先说明口径，再看两组数据。"});
if (!r.ok) throw Error(r.content);
return await app.tool("read_slide",{slide});
```

## 核对结果

1. 工具返回 ok、changed 和字符串 content。
2. 复核页数和页面顺序，再决定是否删除原空白页。
3. 截图检查长标题和分栏正文有没有截断。
4. 按当前顺序检查备注与放映隐藏状态。

## 源码位置

- `src/wandesk-app.js`
- `src/app-tools.js`
- `src/model.js`
- `src/main.js`
