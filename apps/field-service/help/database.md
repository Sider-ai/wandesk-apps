# field-service · 业务数据

客户与派工。clientId 指向 clients，jobId 指向 jobs，payments.invoiceId 指向 invoices。报价与开票项目分表。

金额以分计，时间字符串按原时区读取，时长 minutes 以分钟计。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

在当前用户的 Space DO 内用 db_sql 只读查询，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| field-service__team | name TEXT, email TEXT, phone TEXT, role TEXT, color TEXT, laborRate REAL, active REAL |
| field-service__products | active REAL, name TEXT, kind TEXT, description TEXT, unitPrice REAL, unitCost REAL, taxable REAL |
| field-service__clients | firstName TEXT, lastName TEXT, company TEXT, useCompanyName REAL, billingSame REAL, leadSource TEXT, notes TEXT, createdAt TEXT, updatedAt TEXT |
| field-service__jobs | number REAL, clientId TEXT, propertyId TEXT, title TEXT, instructions TEXT, billing TEXT, createdAt TEXT, quoteId TEXT |
| field-service__quotes | number REAL, clientId TEXT, propertyId TEXT, title TEXT, taxRate REAL, status TEXT, sentAt TEXT, approvedAt TEXT, createdAt TEXT, jobId TEXT, message TEXT |
| field-service__invoices | number REAL, clientId TEXT, propertyId TEXT, subject TEXT, taxRate REAL, issueDate TEXT, terms TEXT, dueDate TEXT, sentAt TEXT, createdAt TEXT |
| field-service__payments | invoiceId TEXT, clientId TEXT, amount REAL, method TEXT, date TEXT, reference TEXT, createdAt TEXT |
| field-service__requests | number REAL, clientId TEXT, propertyId TEXT, title TEXT, details TEXT, source TEXT, createdAt TEXT |
| field-service__expenses | date TEXT, title TEXT, category TEXT, amount REAL, paidBy TEXT, notes TEXT, createdAt TEXT, jobId TEXT |
| field-service__time_entries | memberId TEXT, date TEXT, start TEXT, end TEXT, notes TEXT, createdAt TEXT |
| field-service__events | kind TEXT, title TEXT, date TEXT, start TEXT, end TEXT, notes TEXT |
| field-service__items | productId TEXT, name TEXT, description TEXT, qty REAL, unitPrice REAL, unitCost REAL, taxable REAL |
| field-service__visits | date TEXT, start TEXT, end TEXT, status TEXT |
| field-service__properties | name TEXT, street TEXT, city TEXT, state TEXT, postalCode TEXT |
| field-service__meta | scalar（单值）或 attributes（扩展属性） |
| field-service__seq | scalar（单值）或 attributes（扩展属性） |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- jobs.visits → visits
- clients.properties → properties
- jobs.items → items
- invoices.items → items
- quotes.items → items

field-service__details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。field-service__partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT clientId,count(*) FROM "field-service__jobs" GROUP BY clientId
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。修改、撤销、导入和关联更新通过 APP.md 列出的业务动作执行，遵守原有授权与确认，不直接改表。
