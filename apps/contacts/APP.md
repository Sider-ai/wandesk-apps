# 通讯录（contacts）

企业与个人联系人管理，支持批量录入、标签分组与快速检索。通过 `desktop_app_run(app_id="contacts", code)` 直接操控。

## `app` 上有什么
- `app.listContacts()`：返回全部联系人数组。
- `app.getContact(id)`：按 ID 查询联系人。
- `await app.saveContact(contact)` / `await app.saveMany(contacts)`：新建或批量保存联系人（常用字段：`{ firstName, lastName, company, title, emails: [{ value, label }], phones: [{ value, label }], tags: [] }`）。
- `await app.deleteContact(id)`：删除联系人。

## 批量导入联系人示例
```js
await app.saveMany([
  { firstName: '明', lastName: '张', company: '星辰科技', title: '产品总监', emails: [{ value: 'ming@star.example', label: 'work' }], phones: [{ value: '13800138001', label: 'mobile' }], tags: ['VIP'] },
]);
return { total: app.listContacts().length };
```
