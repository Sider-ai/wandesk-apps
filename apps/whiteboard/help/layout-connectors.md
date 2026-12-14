# 布局与连接线

按画布坐标放置节点，计算水平、垂直和反向箭头。

## 节点几何

- `await app.tool("add_items", {items})` 在画板坐标系中添加节点。
- x、y 使用未缩放画布像素，向右和向下为正，数值取整。
- 普通对象的 w、h 为宽和高，至少 40 × 24。
- 文本默认 320 × 48，其余非箭头默认 220 × 140。
- 省略 x 时按序号每行三列，从 120 起步，列距 280。
- 省略 y 时从 120 起步，每行增加 200。
- 追加时默认位置还取决于当前对象数量。

## 箭头几何

- `app.sanitizeItem(raw, idx)` 对 type 为 arrow 的对象保留有符号向量。
- 起点是 (x, y)，终点是 (x + w, y + h)。
- w 默认 120，h 默认 0。水平箭头用 h = 0，竖直箭头用 w = 0。
- 向左用负 w，向上用负 h，零长度箭头可能不可见。
- lineType 取 straight、elbow 或 curved。
- startCap 和 endCap 分别取 none 或 arrow。
- text 为可选标签。长标签检查与相邻节点的间距。

## 移动和重绘

- `await app.tool("update_items", {updates})` 支持修改箭头坐标、线型和端点。
- 指定起终点时用终点减起点得到 w、h。
- 按坐标创建箭头不会在参数中绑定节点 ID，移动节点后同步更新箭头。
- `app.fit()` 根据可见内容调整视口，`app.draw()` 重绘。
- `app.current.items` 可读取 lineType、startCap、endCap。
- `get_board` 返回的位置足以计算终点，但不包含上述三个属性。

## 新建自上而下的流程

```js
const items = [
  {type:"rect",x:80,y:60,w:200,h:80,text:"提交"},
  {type:"arrow",x:180,y:140,w:0,h:100,lineType:"straight",endCap:"arrow"},
  {type:"rect",x:80,y:240,w:200,h:80,text:"复核"}
];
return await app.tool("create_board",{title:"审核",items});
```

## 读取每条线的终点

```js
if (!app.current) throw Error("请先打开画板");
const arrows = app.current.items.filter(i => i.type === "arrow");
return arrows.map(i => ({id:i.id,x:i.x+i.w,y:i.y+i.h,line:i.lineType}));
```

## 核对结果

1. 对齐节点边缘的中点与箭头端点。
2. 查看缩放前后的标签可读性。
3. 检查反向箭头的负值是否保留。
4. 内容越界时先适配视口，再判断是否缺少对象。

## 源码位置

- `src/main.js`
- `src/geometry.js`
- `src/shapes.js`
