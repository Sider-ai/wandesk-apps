# inventory · 业务数据

库存。stock.locationId 对应 locations，库存及供应来源按 parentRecordId 关联 products。activity.productId 指向产品，orders.supplierId 指向供应商。盘点和出入库通过应用核算。

金额为币种主单位，数量按产品 unit，at 为 Unix 毫秒。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

在当前用户的 Space DO 内用 db_sql 只读查询，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| inventory__products | name TEXT, sku TEXT, barcode TEXT, category TEXT, unit TEXT, quantity REAL, locationId TEXT, supplierId TEXT, familyId TEXT, cost REAL, price REAL, lowStock REAL, reorderQty REAL, archived REAL, createdAt REAL, updatedAt REAL |
| inventory__stock | locationId TEXT, qty REAL |
| inventory__families | name TEXT, category TEXT |
| inventory__locations | name TEXT, note TEXT |
| inventory__suppliers | name TEXT, contact TEXT, email TEXT, phone TEXT, website TEXT, leadTimeDays REAL, minOrder REAL |
| inventory__activity | at REAL, kind TEXT, productId TEXT, locationId TEXT, name TEXT, unit TEXT, delta REAL, quantity REAL, note TEXT, reason TEXT, cost REAL, price REAL |
| inventory__archives | month TEXT, count REAL |
| inventory__orders | supplierId TEXT, supplierName TEXT, reference TEXT, status TEXT, orderedAt REAL, receivedAt REAL, closedAt REAL |
| inventory__order_lines | productId TEXT, name TEXT, sku TEXT, code TEXT, unit TEXT, qty REAL, received REAL, price REAL |
| inventory__sources | supplierId TEXT, code TEXT, price REAL, packSize REAL, leadTimeDays REAL, preferred REAL |
| inventory__components | productId TEXT, qty REAL |
| inventory__counts | startedAt REAL, updatedAt REAL, blind REAL |
| inventory__count_lines | productId TEXT, name TEXT, sku TEXT, unit TEXT, bin TEXT, expected REAL, counted REAL |
| inventory__stocktakes | startedAt REAL, committedAt REAL, counted REAL, value REAL |
| inventory__takeout | startedAt REAL, updatedAt REAL, reason TEXT, locationId TEXT, note TEXT |
| inventory__takeout_lines | productId TEXT, name TEXT, sku TEXT, barcode TEXT, unit TEXT, qty REAL, price REAL, reason TEXT, locationId TEXT |
| inventory__snapshots | name TEXT, at REAL |
| inventory__backups | name TEXT, at REAL |
| inventory__backup | name TEXT, at REAL |
| inventory__op | clock REAL |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- products.stock → stock
- products.sources → sources
- products.components → components
- orders.lines → order_lines
- counts.rows → count_lines
- takeout.lines → takeout_lines

inventory__details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。inventory__partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT p.sku,s.locationId,s.qty FROM inventory__stock s JOIN inventory__products p ON p.recordId=s.parentRecordId AND p.scopeKey=s.scopeKey
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。修改、撤销、导入和关联更新通过 APP.md 列出的业务动作执行，遵守原有授权与确认，不直接改表。
