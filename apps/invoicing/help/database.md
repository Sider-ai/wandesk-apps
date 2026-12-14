# invoicing · 业务数据

发票和报价单以 kind 区分。clientId 指向 clients，quoteId 和 invoiceId 关联报价与发票。payments 是实际收款，逐行汇总前需区分退款。

金额为币种主单位。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

在当前用户的 Space DO 内用 db_sql 只读查询，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| invoicing__clients | name TEXT, company TEXT, email TEXT, phone TEXT, address TEXT |
| invoicing__items | name TEXT, description TEXT, qty REAL, rate REAL, price REAL |
| invoicing__recurring | clientId TEXT, freq TEXT, anchorDay REAL, nextDue TEXT, paused REAL |
| invoicing__years | scalar（单值）或 attributes（扩展属性） |
| invoicing__documents | kind TEXT, number TEXT, clientId TEXT, issueDate TEXT, dueDate TEXT, status TEXT, currency TEXT, quoteId TEXT, invoiceId TEXT, total REAL, subtotal REAL, discount REAL, tax REAL, createdAt REAL, updatedAt REAL |
| invoicing__lines | name TEXT, description TEXT, qty REAL, quantity REAL, rate REAL, price REAL, amount REAL, taxRate REAL |
| invoicing__payments | date TEXT, amount REAL, method TEXT, reference TEXT |
| invoicing__attachments | name TEXT, path TEXT, type TEXT, size REAL, addedAt REAL |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- documents.items → lines
- documents.payments → payments
- documents.attachments → attachments

invoicing__details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。invoicing__partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT d.number,d.currency,SUM(p.amount) FROM invoicing__documents d JOIN invoicing__payments p ON d.rowKey=p.parentKey AND d.scopeKey=p.scopeKey GROUP BY d.recordId,d.currency
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。修改、撤销、导入和关联更新通过 APP.md 列出的业务动作执行，遵守原有授权与确认，不直接改表。
