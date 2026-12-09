# 合同管理（contracts）

企业合同台账与履约提醒应用，管理服务协议、供应商合同、NDA、续签提醒与关键履约义务。通过 `desktop_app_run(app_id="contracts", code)` 直接操控。

## `app` 上有什么
- `app.overview()`：返回当前币种、合同数量、联系人数量及列表。
- **合同**：`app.listContracts()`、`await app.addContract({ title, counterparty, type?: "service"|"vendor"|"nda"|"employment"|"lease"|"license"|"other", status?: "active"|"draft"|"terminated", startDate?, endDate?, value?, currency?, billingPeriod?: "one-time"|"monthly"|"quarterly"|"annual", autoRenew?, noticeDays?, summary?, notes? })`、`await app.updateContract(id, patch)`、`await app.deleteContract(id)`
- **履约义务与续签决策**：`await app.addObligations(contractId, [{ title, dueDate, owner?: "us"|"them"|"mutual", repeat?: "none"|"monthly"|"quarterly"|"annually" }])`、`await app.setObligation(contractId, obligationId, patch)`、`await app.recordDecision(contractId, { kind, note?, until? })`
- **签约方联系人**：`app.listContacts()`、`await app.addContact({ name, company?, role?, email?, phone? })`

## 常用写法
```js
const c = await app.addContract({
  title: '2027 年度云服务采购协议',
  counterparty: '云帆科技有限公司',
  type: 'vendor',
  status: 'active',
  startDate: '2026-12-09',
  endDate: '2027-12-08',
  value: 120000,
  billingPeriod: 'annual',
  autoRenew: true,
  noticeDays: 30,
  summary: '含 99.95% SLA 与 7x24 技术支持',
});
await app.addObligations(c.id, [
  { title: '首期年费支付', dueDate: '2026-12-20', owner: 'us' },
  { title: '季度 SLA 履约报告提交', dueDate: '2027-03-31', owner: 'them', repeat: 'quarterly' },
]);
return app.overview();
```
