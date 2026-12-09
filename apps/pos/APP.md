# 收银台（pos）

门店收银与商品目录管理应用，支持商品/分类/税率配置、加购折扣、小票结账与每日对账。通过 `desktop_app_run(app_id="pos", code)` 直接操控。

## `app` 上有什么
- `app.overview()`：返回当前币种、商品列表、分类列表与税率配置。
- `app.listProducts()` / `await app.addProduct({ name, price, categoryId?, sku?, favorite? })` / `await app.updateProduct(id, patch)` / `await app.deleteProduct(id)`
- `app.listCategories()` / `await app.addCategory(name)`
- `await app.addTax({ name, rate })`
- `app.store`：完整 POS Store 实例。
