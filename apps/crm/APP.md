# 客户关系管理（crm）

企业级 CRM 应用，管理公司客户、联系人、商机销售漏斗、跟进记录与待办任务，数据实时同步云端。通过 `desktop_app_run(app_id="crm", code)` 直接操控。

## `app` 上有什么
- `app.overview()`：返回销售阶段列表（`stages`）、数量统计及公司/联系人/商机列表。
- **公司**：`app.listCompanies()`、`await app.addCompany({ name, industry?, website?, size?, notes?, tags? })`、`await app.updateCompany(id, patch)`、`await app.deleteCompany(id)`
- **联系人**：`app.listContacts()`、`await app.addContact({ name, title?, email?, phone?, companyId?, status?: "lead"|"active"|"customer"|"lost", notes?, tags? })`、`await app.updateContact(id, patch)`、`await app.deleteContact(id)`
- **商机（Deals）**：`app.listDeals()`、`await app.addDeal({ name, value, stage?, companyId?, contactId?, expectedClose?, billing?: "one-time"|"monthly"|"annual", notes?, tags? })`、`await app.updateDeal(id, patch)`、`await app.moveDeal(id, stageId)`、`await app.deleteDeal(id)`
- **跟进与任务**：`await app.addActivity({ type: "meeting"|"call"|"email"|"note", date?, summary, notes?, contactId?, companyId?, dealId? })`、`await app.addTask({ title, due?, contactId?, dealId? })`

## 常用写法
```js
const ov = app.overview();
const co = await app.addCompany({ name: '星辰科技', industry: 'SaaS', size: '200-500' });
const ct = await app.addContact({ name: '林晨', title: '采购总监', email: 'lin@xingchen.io', companyId: co.id, status: 'active' });
const stageId = ov.stages[1]?.id || ov.stages[0]?.id;
const deal = await app.addDeal({ name: '星辰科技年度企业版', value: 180000, stage: stageId, companyId: co.id, contactId: ct.id, expectedClose: '2026-12-31' });
await app.addActivity({ type: 'meeting', summary: '完成产品演示与报价确认', companyId: co.id, dealId: deal.id });
return app.overview();
```
