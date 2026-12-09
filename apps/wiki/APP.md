# 知识库（wiki）

团队与个人块级知识库，支持嵌套页面树与结构化页面。通过 `desktop_app_run(app_id="wiki", code)` 直接操控。

## `app` 上有什么
- `app.listSpaces()`：获取所有空间（个人/共享）。
- `await app.createPage(space, { parent?: parentPageId, title, kind?: 'page' })`：新建页面或嵌套子页面（`space` 传 `null` 默认使用个人空间）。
- `app.openPage(space, pageId)`：在界面打开指定页面。
- `app.ws` / `app.ui`：底层 Workspace 与 UI 实例。

## 示例
```js
const root = await app.createPage(null, { title: '产品发布 SOP' });
const child = await app.createPage(null, { parent: root.id, title: '上线前检查清单' });
app.openPage(null, child.id);
return { rootId: root.id, childId: child.id };
```
