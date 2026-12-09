# 股权架构表（cap-table）

企业股权结构、期权池与融资估值管理应用，支持股本类别、股东名册、期权授予与估值记录。通过 `desktop_app_run(app_id="cap-table", code)` 直接操控。

## `app` 上有什么
- `app.overview()`：返回公司信息、股本类别、股东、证券发行记录与估值列表。
- `app.listStakeholders()` / `app.listShareClasses()` / `app.listSecurities()`
- `await app.addClass(input)` / `await app.addValuation(input)` / `await app.updateCompany(patch)`
- `app.store`：完整 Cap Table Store 实例。
