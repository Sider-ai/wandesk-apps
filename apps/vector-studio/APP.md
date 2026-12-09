# 矢量设计（vector-studio）

专业级浏览器矢量图形与 SVG 排版工具（类似 Illustrator / Figma 矢量画板），支持多图层、贝塞尔路径、渐变、文字与 SVG 完整导入导出。通过 `desktop_app_run(app_id="vector-studio", code)` 直接操控。

## `app` 上有什么
- `app.overview()`：查看所有打开的画板文档及当前活动文档尺寸与图层数。
- `app.newDocument({ name?, width?, height? })`：新建空白矢量画板。
- `app.importSvg(svgText, { name? })`：**最推荐！** 将任意标准 `<svg viewBox="...">...</svg>` 字符串解析为原生可编辑矢量文档并居中适配视口。
- `app.addSvgNodes(svgText)`：向当前文档活动图层追加 SVG 矢量节点。
- `app.exportSvg(opts?)`：导出当前文档为完整 SVG 字符串。
- `app.saveToCloud(path?)`：将当前文档导出为 `.svg` 并直接写入用户云盘（不弹保存框）。

## 常用写法
```js
// 一段代码生成高颜值可编辑矢量 Logo / 海报并保存到云盘
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400" width="800" height="400">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1e3a8a"/>
    </linearGradient>
  </defs>
  <rect width="800" height="400" rx="24" fill="url(#bg)"/>
  <circle cx="140" cy="200" r="64" fill="#38bdf8" opacity="0.9"/>
  <text x="240" y="190" fill="#ffffff" font-family="sans-serif" font-size="48" font-weight="700">Wandesk Studio</text>
  <text x="240" y="242" fill="#93c5fd" font-family="sans-serif" font-size="22">矢量创意 · 一键直出</text>
</svg>`;
const res = app.importSvg(svg, { name: '品牌主视觉' });
await app.saveToCloud('VectorStudio/品牌主视觉.svg');
return res;
```
