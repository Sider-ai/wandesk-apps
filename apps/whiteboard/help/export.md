# 同步与导出

确认云端同步状态，按画板、选区或画框导出图片、PDF 和可编辑文件。

## 保存当前画板

- `app.save({outlined = false} = {})` 触发保存，不能据此确认云端已写入。
- `await app.saveToCloud(title)` 可选传入新标题，先确认当前画板。
- 非空标题会去除首尾空格并截到 120 个字符串代码单元。
- `await app.tool("save_cloud", {title})` 调用同一保存入口。
- 返回 ok、id、title、cloudSynced、itemCount。
- 没有打开画板时 saveToCloud 抛错，未连接云盘时 cloudSynced 可能为 false。

## 导出范围

- `app.tools` 列出可调用动作，文件导出使用界面 Export board。
- board 包含整张画板，远处零散对象可能扩大边界。
- selection 要求先选中对象，region 要先定义导出区域。
- frames 用于分画框导出，检查顺序与范围。
- PNG 与 JPEG 输出位图，最长边上限 16384 像素。
- SVG 保留可选文字和嵌入图片，多个画框纵向排列。
- JSON 可重新导入，XLSX 和 CSV 用于表格数据。

## PDF 选项

- 页面可选 Letter、Legal、Tabloid、A4、A3 或适应内容。
- 方向可自动判断或指定横向、纵向。
- 比例可选可读细节、每个区域一页，或 25%、50%、75%、100%、150%、200%。
- 边距 narrow、normal、wide 分别为 18、28、48 pt。
- raster 保持画板像素外观，vector 支持文字选择，字体替换可能影响间距。
- 较大区域可能拆页，先检查预计页数和分界线。

## 导出前确认画板范围

```js
const b = await app.tool("get_board");
if (!b.open) throw Error("请先打开画板");
if (b.itemCount) app.fit();
return {id:b.id,title:b.title,count:b.itemCount};
```

## 保留原标题并检查同步

```js
const id = app.current?.id;
if (!id) throw Error("没有打开画板");
const saved = await app.saveToCloud();
if (id !== saved.id || !saved.cloudSynced) throw Error("请核对云端画板");
return saved;
```

## 核对结果

1. 对照画板 ID 与标题，避免重名误判。
2. 确认导出范围包含连接线、标签和必要的上下文。
3. 放大检查 PDF 边缘、字号和分页。
4. 需要后续编辑时保留画板或 JSON。

## 源码位置

- `src/main.js`
- `src/features.js`
- `src/export.js`
- `src/export-sheet.js`
