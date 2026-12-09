# 财务记账（accounting）

复式记账与中小微企业财务管理应用，支持科目表、客户/供应商往来、商品服务目录、收支凭证与财务报表，自动同步云端。通过 `desktop_app_run(app_id="accounting", code)` 直接操控。

## `app` 上有什么
- `app.overview()`：返回公司信息、币种、科目表与余额、客户/供应商数量与凭证总数。
- **会计科目**：`app.listAccounts()`、`app.saveAccount(a)`、`app.accountBalance(id)`
- **客户/供应商**：`app.listContacts("customer"|"vendor")`、`app.saveContact({ kind: "customer"|"vendor", name, email?, phone? })`
- **商品/服务项**：`app.listItems()`、`app.saveItem({ name, rate, description?, incomeAccountId? })`
- **凭证与交易**：`app.listTxns()`、`app.putTxn(record)`、`app.removeTxn(id)`、`await app.flush()`（立即落盘同步云端）

## 常用写法
```js
const ov = app.overview();
const c = app.saveContact({ kind: 'customer', name: '远景数据科技', email: 'finance@yuanjing.cn' });
await app.flush();
return { company: ov.company, customer: c, accountCount: ov.accounts.length };
```
