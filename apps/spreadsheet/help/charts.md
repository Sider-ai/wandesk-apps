# 图表与数据系列

通过数据区域创建图表，用图表 ID 修改图例、尺寸和系列样式。

## 创建图表

- `await app.tool("create_chart", args)` 使用 data_range 与 type。
- data_range 是 A1 地址，须包含有效数据。
- anchor_cell 对应图表左上角，必须和数据在同一张表。
- 省略锚点时引擎在已用数据右侧安排位置。
- title、x_title、y_title 分别设置图名和横纵轴标题。
- stacked 为布尔值，创建柱形、条形或面积图时可启用。

## 类型与方向

- 基础类型有 column、bar、line、area、pie、donut。
- 还可用 scatter、combo、histogram、waterfall、radar、bubble。
- 层次和统计类型包括 treemap、sunburst、boxWhisker、funnel、stock、surface。
- series_in 取 columns 或 rows，省略时推断。
- first_column 取 categories、series 或 auto。
- 年份等连续数字易被推断为分类，需要绘成数据时指定 series。

## 更新

- `await app.tool("update_chart", args)` 的 chart 传图表 ID 或唯一标题。
- 用 `get_sheet_details` 或 `get_workbook_info` 查 ID。
- width、height 为像素，最小宽度 160，最小高度 120。
- legend 可选 bottom、top、right、none。
- series_styles 数组中每项的 series 是名称或从 1 开始的序号。
- color 用 #rrggbb，marker_size 为 2 到 72 pt，line_width 为 0.25 到 15 pt。
- 更新数据范围须留在原工作表。

## 从已有数据生成折线图

```js
const r = await app.tool("create_chart",{data_range:"A1:C13",type:"line",
  title:"月度趋势",anchor_cell:"E2",series_in:"columns",first_column:"categories"});
if (!r.ok) throw Error(r.content);
return await app.tool("get_sheet_details",{sheet:app.overview().activeSheet});
```

## 调整唯一标题对应的图表

```js
const series_styles = [{series:1,color:"#2563EB",line_width:2,marker_size:5}];
const r = await app.tool("update_chart",{chart:"月度趋势",legend:"bottom",width:640,height:360,series_styles});
if (!r.ok) throw Error(r.content);
return r.content;
```

## 核对结果

1. 核对横轴分类与系列名。
2. 检查图表有没有遮住数据。
3. 标题重复时使用 ID，避免改错对象。
4. 保存 XLSX 后核对工作表中的图表位置。

## 源码位置

- `src/lib/wandesk-app.js`
- `src/core/aitools.js`
- `src/core/charts.js`
- `src/core/workbook.js`
