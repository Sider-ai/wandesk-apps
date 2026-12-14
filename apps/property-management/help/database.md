# property-management · 业务数据

房产、单元和租约。propertyId 指向 properties，unitId 指向 units，tenantIds 为承租人关联。流水的 leaseId 指向租约，分录按 accountId 关联科目。

金额以分计，时间字符串按原时区读取，时长 minutes 以分钟计。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

在当前用户的 Space DO 内用 db_sql 只读查询，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| property-management__accounts | createdAt TEXT, updatedAt TEXT, number TEXT, name TEXT, type TEXT, active REAL, system REAL, bank REAL, role TEXT, description TEXT |
| property-management__team | createdAt TEXT, updatedAt TEXT, name TEXT, role TEXT, email TEXT, phone TEXT, color TEXT |
| property-management__owners | createdAt TEXT, updatedAt TEXT, kind TEXT, firstName TEXT, lastName TEXT, managementFee REAL, agreementStart TEXT, company TEXT |
| property-management__properties | createdAt TEXT, updatedAt TEXT, name TEXT, type TEXT, managerId TEXT, bankAccountId TEXT, reserve REAL, active REAL, yearBuilt REAL, description TEXT, singleUnit REAL |
| property-management__units | createdAt TEXT, updatedAt TEXT, propertyId TEXT, name TEXT, beds REAL, baths REAL, sqft REAL, marketRent REAL |
| property-management__tenants | createdAt TEXT, updatedAt TEXT, firstName TEXT, lastName TEXT, company TEXT |
| property-management__leases | createdAt TEXT, updatedAt TEXT, number REAL, propertyId TEXT, unitId TEXT, type TEXT, start TEXT, end TEXT, deposit REAL, signedOn TEXT, lateFeesThrough TEXT |
| property-management__vendors | createdAt TEXT, updatedAt TEXT, company TEXT, firstName TEXT, lastName TEXT, category TEXT, accountId TEXT, insuranceExpires TEXT, active REAL |
| property-management__work_orders | createdAt TEXT, updatedAt TEXT, number REAL, title TEXT, description TEXT, propertyId TEXT, unitId TEXT, vendorId TEXT, assigneeId TEXT, status TEXT, priority TEXT, dueDate TEXT, entry TEXT, requestedBy TEXT, completedOn TEXT, cost REAL |
| property-management__tasks | createdAt TEXT, updatedAt TEXT, number REAL, title TEXT, kind TEXT, status TEXT, priority TEXT, dueDate TEXT, assigneeId TEXT, category TEXT, propertyId TEXT, unitId TEXT, tenantId TEXT, description TEXT, ownerId TEXT, leaseId TEXT |
| property-management__applicants | createdAt TEXT, updatedAt TEXT, firstName TEXT, lastName TEXT, email TEXT, phone TEXT, unitId TEXT, propertyId TEXT, status TEXT, appliedOn TEXT, moveIn TEXT, income REAL, employer TEXT, source TEXT |
| property-management__events | createdAt TEXT, updatedAt TEXT, title TEXT, date TEXT, start TEXT, end TEXT, propertyId TEXT, notes TEXT |
| property-management__inspections | createdAt TEXT, updatedAt TEXT, propertyId TEXT, unitId TEXT, type TEXT, date TEXT, inspectorId TEXT, status TEXT |
| property-management__budgets | createdAt TEXT, updatedAt TEXT, propertyId TEXT, year REAL |
| property-management__messages | createdAt TEXT, updatedAt TEXT, kind TEXT, subject TEXT, body TEXT, propertyId TEXT, at TEXT, status TEXT |
| property-management__transactions | createdAt TEXT, updatedAt TEXT, kind TEXT, date TEXT, memo TEXT, ref TEXT, leaseId TEXT, propertyId TEXT, unitId TEXT, method TEXT, payer TEXT, bankAccountId TEXT, dueDate TEXT, auto REAL, vendorId TEXT, payee TEXT, ownerId TEXT |
| property-management__lines | accountId TEXT, amount REAL, debit REAL, credit REAL, memo TEXT |
| property-management__tenancies | scalar（单值）或 attributes（扩展属性） |
| property-management__allocations | transactionId TEXT, amount REAL |
| property-management__meta | scalar（单值）或 attributes（扩展属性） |
| property-management__seq | scalar（单值）或 attributes（扩展属性） |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- transactions.lines → lines
- leases.tenantIds → tenancies
- transactions.allocations → allocations

property-management__details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。property-management__partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT propertyId,count(*) FROM "property-management__leases" GROUP BY propertyId
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。修改、撤销、导入和关联更新通过 APP.md 列出的业务动作执行，遵守原有授权与确认，不直接改表。
