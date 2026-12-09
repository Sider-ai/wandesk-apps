# 客服工单（help-desk）

团队客服工单与客户支持系统，支持工单创建、优先级与状态流转、客服回复与内部备注。通过 `desktop_app_run(app_id="help-desk", code)` 直接操控。

## `app` 上有什么
- `app.overview()`：返回当前客服台名称、当前客服信息、工单列表与客户列表。
- `app.listTickets()`：返回当前客服台全部工单。
- `await app.createTicket({ subject, body, priority?: "low"|"normal"|"high"|"urgent", status?: "open"|"pending"|"solved", requester?: { name, email } })`：新建工单。
- `await app.updateTicket(id, { status?, priority?, assignee?, tags? })`：更新工单状态、优先级或负责人。
- `await app.replyTicket(id, text)`：向指定工单发送回复。
- `await app.ticketAction(id, action, body)`：执行工单动作（如 `"reply"`、`"note"` 等）。
- `await app.createDesk({ name, agentName? })`：首次进入无客服台时快速初始化一个本地客服台。

## 常用写法
```js
const res = await app.createTicket({
  subject: '企业版 SSO 登录回调报错 403',
  body: '客户配置 Okta SAML 后回调提示 403，请尽快排查。',
  priority: 'high',
  requester: { name: '赵经理', email: 'zhao@client.com' },
});
if (res?.ticket?.id) {
  await app.replyTicket(res.ticket.id, '已收到您的反馈，技术团队正在核查 SAML 回调配置，预计 30 分钟内回复。');
}
return app.overview();
```
