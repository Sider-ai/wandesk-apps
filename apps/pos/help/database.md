# pos · 业务数据

收银。sales 是收据，按 type 区分销售与退款，排除作废记录。lines.productId 关联 products，sales.customerId 关联 customers，支付拆分见 payments。settlements 只记录库存操作的保存回执，不计入收入。

金额按收据币种主单位，at 为 Unix 毫秒。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

使用 db_sql 访问此应用的独立数据库，参数 database="pos"，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| settlements | at REAL |
| products | name TEXT, sku TEXT, price REAL, cost REAL, stock REAL, categoryId TEXT, taxId TEXT, slot TEXT, barcode TEXT |
| categories | name TEXT |
| taxes | name TEXT, rate REAL |
| discounts | name TEXT, type TEXT, value REAL |
| customers | name TEXT, email TEXT, phone TEXT |
| credit | customerId TEXT, receiptId TEXT, amount REAL, at REAL |
| months | scalar（单值）或 attributes（扩展属性） |
| holds | name TEXT, at REAL |
| draft | at REAL |
| drawers | scalar（单值）或 attributes（扩展属性） |
| stock_months | scalar（单值）或 attributes（扩展属性） |
| stocktake | startedAt REAL |
| stocktake_months | scalar（单值）或 attributes（扩展属性） |
| snapshots | name TEXT, path TEXT, at REAL |
| sales | number TEXT, date TEXT, at REAL, currency TEXT, type TEXT, customerId TEXT, subtotal REAL, total REAL, tax REAL, discountAmount REAL, voided REAL, voidedAt REAL, originalId TEXT, note TEXT |
| lines | productId TEXT, name TEXT, unitPrice REAL, qty REAL, unitCost REAL, subtotal REAL, taxRate REAL, discountAmount REAL, tax REAL, total REAL |
| payments | method TEXT, amount REAL |
| drawer | date TEXT, openedAt REAL, closedAt REAL, opening REAL, closing REAL |
| stock | date TEXT, productId TEXT, at REAL, delta REAL, quantity REAL, reason TEXT |
| counts | date TEXT, at REAL, counted REAL |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- sales.lines → lines
- sales.payments → payments

details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT type,currency,SUM(total) FROM sales WHERE voidedAt IS NULL GROUP BY type,currency
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。写入前核对关联记录、分区版本和业务规则。跨应用查询需分别读取各库。
