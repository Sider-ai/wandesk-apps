# 插图与尺寸

从云盘或网址插入图片，在 pt、厘米与 EMU 之间换算。

## 来源

- `await app.insertImage(source, opts)` 在当前编辑器插入一张图片。
- `source` 可用云盘路径，如 `/Pictures/cover.png`。
- 相对路径会补前导斜杠，按云盘根目录读取。
- HTTP 和 HTTPS 地址走浏览器 fetch，响应须成功并允许跨域读取。
- `data:image/...` 由 fetch 解码，须提供完整数据。
- 外链受限时，使用已有的云盘图片。

## 高层尺寸

- `opts` 可省略，支持 widthPt、heightPt、widthCm、heightCm、alt。
- 每个方向独立选择正值，pt 优先于 cm。
- 1 pt 等于 12700 EMU，1 cm 等于 360000 EMU。
- 只给宽度时读取位图比例，读取失败按宽度的 0.75 计算高度。
- 只给高度不会触发自定义尺寸。
- 同时给宽高会直接指定两边，比例不一致可能变形。
- alt 是替代文本，图注需在正文中单独排版。

## 调整已有图片

- `app.engine.setImageProperties(patch)` 要求选中一张图片。
- `width`、`height` 使用整数 EMU。改宽时同时按原比例计算高。
- `alt` 为文本，flipH 与 flipV 为布尔值。
- `app.engine.model.selectedImage` 可读选中图的原尺寸。
- 内嵌图片不能用 anchor 移动到任意坐标。
- 保留的组合绘图可能禁止修改内部属性。

## 按版心宽度插入

```js
const r = await app.insertImage("/Pictures/cover.png", {
  widthCm: 12, alt: "封面"
});
return {width:r.widthPt, height:r.heightPt, count:r.images};
```

## 等比缩放已选图片

```js
const e = app.engine;
const image = e.model.selectedImage;
if (!image?.width) throw Error("请选择一张图片");
const width = 288 * 12700;
const height = Math.round(image.height * width / image.width);
return e.setImageProperties({width, height});
```

## 核对结果

1. 插入失败会抛错，避免盲目重试造成重复。
2. 返回 widthPt 和 heightPt 取整，未传尺寸时可为 null。
3. images 是资源集合大小，重复使用同一资源时用截图核对位置。
4. Markdown 批量插图用 `![说明](/Pictures/cover.png)`，检查返回的 failedImages。
5. 切换文件前等待保存。

## 源码位置

- `src/main.js`
- `src/engine/canvas-editor.js`
- `src/engine/model.js`
