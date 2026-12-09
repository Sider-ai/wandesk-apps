# 笔记（notes）

多笔记本、多分区、无限层级的富文本云端笔记应用。通过 `desktop_app_run(app_id="notes", code)` 直接操控。

## `app` 上有什么
- `app.listNotebooks()`：返回全部笔记本列表。
- `app.createNotebook(name, opts?)`：新建笔记本。
- `app.createSection(notebookId, { name, color? })`：在笔记本下新建分区。
- `app.createPage(sectionId, { title, outlines? })`：在分区下新建页面。
- `app.openPage(pageId)`：打开并聚焦指定页面。
- `app.store` / `app.ui`：底层 Store 与 UI 实例。

## 示例
```js
const nb = app.createNotebook('工作纪要');
const sec = app.createSection(nb.id, { name: '2026 Q4' });
const page = app.createPage(sec.id, { title: '周会纪要' });
app.openPage(page.id);
return { notebookId: nb.id, sectionId: sec.id, pageId: page.id };
```
