# 图片与原生图表

通过演示引擎读取图片字节和系列数据，在编辑事务中插入图表。

## 模型与事务

- `app.P.getSlideShapes(slide)` 枚举页面对象，slide 取自 app.slides。
- `app.P.getShapeId(shape)` 和 `app.P.getShapeKind(shape)` 读取编号与类别。
- `await app.env.edit(work)` 将当前 pres 传给回调，返回 applied、result、step。
- 在回调内重取目标页，返回 ID 等简单数据，避免传出完整模型。
- `app.P.inches(value)` 把英寸换成 EMU，1 英寸等于 914400 EMU。
- 高层工具列表没有 add_image 或 add_chart。

## 图片

- `app.P.addSlideImage(slide, bytes, opts)` 返回新对象。
- bytes 为 Uint8Array，opts 必填 x、y、w、h，单位均为 EMU。
- 可选 name、format、fit。fit 支持 fill 或 contain。
- format 接受 png、jpeg、gif、bmp、tiff、webp、svg，省略时检测文件头。
- `app.P.getShapeImageBytes(shape)` 返回 Uint8Array 或 null。
- 图片类型为 picture，未解析到包内资源时也可能返回 null。

## 图表

- `app.P.addSlideChart(slide, {spec,x,y,w,h,name})` 使用 EMU，name 可省。
- spec 含 kind、categories、series，可选 title。
- kind 类型定义含 bar、column、line、pie、doughnut、area、scatter、radar、bubble。
- 每个系列含 name、values，数值须有限，空点用 null。
- `app.P.getShapeChartKind(shape)` 和 `app.P.getShapeChartCategories(shape)` 读类型与分类。
- `app.P.getShapeChartSeriesNames(shape)` 返回系列名数组或 null。
- `app.P.getShapeChartSeriesValues(shape, seriesName)` 按名称取值。
- 散点、气泡的 values 是纵轴，横轴数据见 `app.P.getShapeChartSpec(shape)` 中的 series。

## 统计当前页图片大小

```js
const P = app.P;
const slide = app.slides[app.overview().slideIndex];
return P.getSlideShapes(slide).filter(s => P.getShapeKind(s) === "picture")
  .map(s => ({id:P.getShapeId(s),bytes:P.getShapeImageBytes(s)?.byteLength}));
```

## 在当前空白页插入柱形图

```js
const P = app.P, i = app.overview().slideIndex;
const spec = {kind:"column",categories:["一月","二月"],series:[{name:"收入",values:[12,18]}]};
const r = await app.env.edit(pres => {
  const s = P.addSlideChart(P.getSlides(pres)[i],{spec,x:P.inches(1),y:P.inches(1),w:P.inches(7),h:P.inches(4)});
  return P.getShapeId(s);
});
return {applied:r.applied,id:r.result};
```

## 核对结果

1. 核对当前页和可用空间。
2. 按系列名称回读，检查空点和分类顺序。
3. 检查图片拉伸、图例遮挡和轴标题。
4. 保存 PPTX 后检查图表仍可编辑。

## 源码位置

- `src/wandesk-app.js`
- `src/app-tools.js`
- `src/main.js`
- `src/charts/chart-tools.js`
- `src/../lib/pptx/src/api/fn/charts.ts`
- `src/../lib/pptx/src/api/fn/shape-authoring.ts`
