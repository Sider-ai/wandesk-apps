# 画板与对象

创建、追加、修改和删除对象，核对 ID 与实际写入数量。

## 画板

- `await app.tool(action, args = {})` 按动作返回不同对象。
- `list_boards` 返回 currentId 和 boards，`open_board` 接受 id。
- `get_board` 返回 open。未打开时附带可用画板列表。
- `create_board` 接收 title 和 items，创建后打开，未给标题时使用 Untitled board。
- `add_items` 接收 items，未打开任何画板时会创建画板。
- 两种写入动作每次只处理前 200 项，大批量需分批。

## 对象结构

- `app.sanitizeItem(raw, idx)` 生成规范对象，idx 为布局序号，从 0 开始。
- type 支持 note、rect、ellipse、text、arrow。未知且非自定义形状时使用 note。
- 矩形可用 shape 指定 diamond、terminator、cylinder、parallelogram 等轮廓。
- 也可直接用自定义形状名作 type，引擎会转换为 rect 和 shape。
- color 使用带 # 的六位十六进制颜色。
- fontSize 按画布像素计，取整并限制在 10 到 72。
- 普通文本最多 4000 个字符串代码单元，箭头标签最多 200 个。
- 省略 id 可生成唯一标识，显式指定时避免与已有对象冲突。

## 更新和删除

- `update_items` 接收 updates 数组，每项必须有现存对象的 id。
- 可以改 x、y、w、h、text、fontSize、color，矩形可以改 shape。
- 没有匹配到的 ID 会跳过。检查 updatedIds。
- `delete_items` 接收 ids 数组，返回 boardId、removed 和 totalItems。
- 只删除已核实的对象，先保存对应画板 ID，避免误操作同名白板。
- `app.mutate(fn, options)` 通过无参数回调编辑 `app.current`，只读共享画板可能拒绝。

## 预览规范化结果，不写入画板

```js
const raw = {type:"diamond",text:"是否通过",color:"#FEF08A",fontSize:20};
const item = app.sanitizeItem(raw,0);
return {type:item.type,shape:item.shape,w:item.w,h:item.h};
```

## 在当前画板添加便签并调整颜色

```js
if (!app.current) throw Error("请先打开画板");
const r = await app.tool("add_items",{items:[{type:"note",x:80,y:80,text:"交付日期"}]});
if (app.current.id !== r.boardId || !r.added.length) throw Error("请核对画板");
const id = r.added[0].id;
return await app.tool("update_items",{updates:[{id,color:"#DBEAFE"}]});
```

## 核对结果

1. 对照 itemCount 或 totalItems，确认没有截断。
2. 按返回 ID 回读对象，检查文字和颜色。
3. get_board 摘要省略 shape，核对轮廓请读 app.current.items。
4. 写入成功后再确认云端状态。

## 源码位置

- `src/main.js`
- `src/shapes.js`
- `src/geometry.js`
