# 白板（`whiteboard`）

创建流程图与协作画板。画布对象用 get_board 读取，布局和遮挡用截图确认。

在 `desktop_app_run` 的异步代码中直接使用 `app`。

## 常用操作

- `await app.tool("list_boards")` 列出画板和 currentId。
- `await app.tool("open_board", {id})` 打开指定画板。
- `await app.tool("get_board")` 查看当前画板的对象摘要，完整属性见 `app.current.items`。
- `await app.tool("create_board", {title,items})` 新建并打开画板。
- `await app.tool("add_items", {items})` 追加对象，未打开画板会新建。
- `await app.saveToCloud(title)` 可重命名并尝试同步，检查 cloudSynced。

## 示例

```js
const items = [
  {type:"rect",x:80,y:80,w:160,h:80,text:"提交"},
  {type:"arrow",x:240,y:120,w:100,h:0,endCap:"arrow"},
  {type:"diamond",x:340,y:60,w:180,h:120,text:"通过？"}
];
return await app.tool("create_board",{title:"审批流程",items});
```

## 专题目录

- [画板与对象](help/elements.md)（`elements`） 创建、追加、修改和删除对象，核对 ID 与实际写入数量。
- [布局与连接线](help/layout-connectors.md)（`layout-connectors`） 按画布坐标放置节点，计算水平、垂直和反向箭头。
- [同步与导出](help/export.md)（`export`） 确认云端同步状态，按画板、选区或画框导出图片、PDF 和可编辑文件。
