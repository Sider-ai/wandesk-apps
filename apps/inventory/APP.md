# 库存管理（inventory）

商品 SKU 库存台账与多仓管理应用，支持商品录入、SKU 检索、库存预警、批次盘点与云端同步。通过 `desktop_app_run(app_id="inventory", code)` 直接操控。

## `app` 上有什么
- `app.overview()`：返回商品总数、仓库列表与商品列表。
- `app.listProducts()`：列出全部商品。
- `await app.addProduct({ name, sku?, quantity?, minQuantity?, unitCost?, price?, category?, notes? })`：新增商品。
- `await app.updateProduct(id, patch)` / `await app.deleteProduct(id)`：更新或删除商品。
- `app.productBySku(sku)`：按 SKU 查找商品。
- `app.store`：完整库存 Store 实例（含仓库、分类、出入库流水方法）。
