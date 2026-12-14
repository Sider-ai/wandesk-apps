# accounting · 业务数据

复式账簿。transactions.contactId 对应 contacts，lines.accountId 对应 accounts，lines.itemId 对应 items。发票、收款、分录由 type 区分，估价单不入账。总账借贷由业务规则计算。

金额以分计，借方为正、贷方为负。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

在当前用户的 Space DO 内用 db_sql 只读查询，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| accounting__accounts | name TEXT, number TEXT, type TEXT, subtype TEXT, parentId TEXT, role TEXT, active REAL |
| accounting__contacts | name TEXT, email TEXT, phone TEXT, type TEXT |
| accounting__items | name TEXT, sku TEXT, description TEXT, rate REAL, incomeAccountId TEXT, expenseAccountId TEXT |
| accounting__transactions | type TEXT, date TEXT, number TEXT, dueDate TEXT, contactId TEXT, accountId TEXT, memo TEXT, amount REAL, total REAL, currency TEXT, void REAL |
| accounting__bank_lines | date TEXT, accountId TEXT, description TEXT, amount REAL, txnId TEXT |
| accounting__rules | name TEXT, accountId TEXT |
| accounting__recurring | name TEXT, nextDate TEXT, frequency TEXT |
| accounting__tax_rates | name TEXT, rate REAL |
| accounting__reconciliations | date TEXT, accountId TEXT, balance REAL |
| accounting__lines | itemId TEXT, accountId TEXT, description TEXT, memo TEXT, qty REAL, rate REAL, amount REAL, debit REAL, credit REAL, contactId TEXT, taxRateId TEXT |
| accounting__logs | client TEXT, at REAL |
| accounting__sequence | scalar（单值）或 attributes（扩展属性） |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- transactions.lines → lines

accounting__details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。accounting__partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT type, count(*) FROM accounting__transactions GROUP BY type
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。修改、撤销、导入和关联更新通过 APP.md 列出的业务动作执行，遵守原有授权与确认，不直接改表。
