# cap-table · 业务数据

registry.activeId 指向 companies.recordId。按 scopeKey 中 captable:公司编号: 限定单一公司，securities.stakeholderId 和 classId 指向该公司持有人和股类的 recordId。转让、拆股、行权、到期、注销与清算需用应用计算，不能简单相加。events 为审计事件，按相同事务编号核对 decisions 的 completed 状态。

参数为 captable:公司编号:securities:v1。quantity 为证券单位数，单价和投资额按 company.currency 主单位，recordedAt 为 ISO 时间，date 与 effectiveDate 是业务日期。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

在当前用户的 Space DO 内用 db_sql 只读查询，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| cap-table__registry | activeId TEXT |
| cap-table__companies | label TEXT, createdAt REAL |
| cap-table__company | name TEXT, entityType TEXT, jurisdiction TEXT, currency TEXT, incorporated TEXT, poolAuthorized REAL |
| cap-table__plans | name TEXT, reserve REAL, createdAt REAL |
| cap-table__valuations | date TEXT, pricePerShare REAL, value REAL |
| cap-table__splits | date TEXT, numerator REAL, denominator REAL |
| cap-table__classes | name TEXT, kind TEXT, authorized REAL, pricePerShare REAL, conversionPrice REAL |
| cap-table__stakeholders | name TEXT, email TEXT, type TEXT, departed TEXT, createdAt REAL |
| cap-table__securities | stakeholderId TEXT, classId TEXT, planId TEXT, kind TEXT, label TEXT, date TEXT, quantity REAL, pricePerShare REAL, cashInvested REAL, strikePrice REAL, principal REAL, cap REAL, discount REAL, createdAt REAL, cancelledDate TEXT, convertedAt TEXT |
| cap-table__scenarios | name TEXT, createdAt REAL, updatedAt REAL |
| cap-table__exits | name TEXT, createdAt REAL, updatedAt REAL |
| cap-table__hiring | name TEXT, createdAt REAL, updatedAt REAL |
| cap-table__activity | action TEXT, at REAL |
| cap-table__restorePoints | label TEXT, at REAL |
| cap-table__audit | latest TEXT, count REAL |
| cap-table__events | companyId TEXT, recordedAt TEXT, effectiveDate TEXT, operation TEXT, source TEXT, explanation TEXT |
| cap-table__nodes | companyId TEXT, previous TEXT, recordedAt TEXT, operation TEXT |
| cap-table__decisions | status TEXT, at TEXT |
| cap-table__intents | scalar（单值）或 attributes（扩展属性） |
| cap-table__changes | field TEXT, effectiveDate TEXT |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- registry.companies → companies
- company.plans → plans
- company.valuations → valuations
- company.splits → splits
- events.changes → changes

cap-table__details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。cap-table__partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT kind,COUNT(*) FROM "cap-table__securities" WHERE scopeKey=? GROUP BY kind
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。修改、撤销、导入和关联更新通过 APP.md 列出的业务动作执行，遵守原有授权与确认，不直接改表。
