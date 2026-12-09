# 邮件（email）

云端邮件客户端，支持收发邮件、草稿箱与富文本撰写。通过 `desktop_app_run(app_id="email", code)` 直接操控。

## `app` 上有什么
- `app.compose({ to, cc?, subject, body })`：打开撰写窗口并预填收件人、主题与正文（自动保存到草稿箱）。
- `app.drafts`：草稿存储对象。
- `app.ui` / `app.settings` / `app.mailPath`：界面与账户设置实例。

## 示例
```js
app.compose({
  to: 'ceo@company.example',
  subject: 'Q4 复盘与预算汇报',
  body: '您好，附上本季度复盘与下季度预算摘要……',
});
return { ok: true };
```
