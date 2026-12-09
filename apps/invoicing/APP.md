# 发票开具（invoicing）

企业发票、报价单与客户收款管理。通过 `desktop_app_run(app_id="invoicing", code)` 直接操控。

## `app` 上有什么
- `app.listClients()` / `await app.addClient({ name, email?, address?, phone? })`：查询或新建客户。
- `app.listDocs()`：列出已有发票/报价单。
- `await app.saveDoc(doc)`：新建或更新发票/报价单并持久化到云端。
  - 常用字段：`{ id, kind: 'invoice' | 'quote', number: 'INV-0001', status: 'draft' | 'sent' | 'paid', clientId, issueDate: 'YYYY-MM-DD', dueDate: 'YYYY-MM-DD', currency: 'CNY' | 'USD', lines: [{ id, description, quantity, unitPrice, taxRate? }], notes? }`。
- `await app.deleteDoc(id)` / `await app.addPayment(docId, { amount, date, method? })`。
- `app.store`：底层 `Store` 实例（可查 `app.store.settings`、`app.store.nextNumber('invoice')`）。

## 建客户并开具多行明细发票示例
```js
const client = await app.addClient({ name: '星辰科技有限公司', email: 'finance@star.example' });
const doc = {
  id: crypto.randomUUID(),
  kind: 'invoice',
  number: 'INV-0001',
  status: 'draft',
  clientId: client.id,
  issueDate: '2026-12-09',
  dueDate: '2026-12-23',
  currency: 'CNY',
  lines: [
    { id: crypto.randomUUID(), description: 'UI 设计服务', quantity: 2, unitPrice: 30000, taxRate: 0 },
    { id: crypto.randomUUID(), description: '前端开发', quantity: 1, unitPrice: 120000, taxRate: 0 },
  ],
};
await app.saveDoc(doc);
return { clientId: client.id, invoiceNumber: doc.number, total: 180000 };
```
