# contracts · 业务数据

合同的 contactId 关联联系人，履约义务、续期历史与附件按父记录关联。deletedAt 非空为回收站。

value 为合同币种主单位，按 billing 周期理解。termMonths 为月数，noticeDays 为天数。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

在当前用户的 Space DO 内用 db_sql 只读查询，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| contracts__contracts | title TEXT, contactId TEXT, type TEXT, status TEXT, value REAL, currency TEXT, billing TEXT, startDate TEXT, endDate TEXT, autoRenew REAL, termMonths REAL, noticeDays REAL, notes TEXT, createdAt REAL, updatedAt REAL, deletedAt REAL |
| contracts__contacts | name TEXT, email TEXT, company TEXT, phone TEXT, notes TEXT, deletedAt REAL |
| contracts__obligations | text TEXT, due TEXT, done REAL, owner TEXT |
| contracts__documents | name TEXT, path TEXT, type TEXT, size REAL, deletedAt REAL |
| contracts__terms | start TEXT, end TEXT, ending TEXT |
| contracts__decisions | kind TEXT, date TEXT |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- contracts.obligations → obligations
- contracts.documents → documents
- contracts.termHistory → terms
- contracts.decision → decisions

contracts__details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。contracts__partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT currency,billing,SUM(value) FROM contracts__contracts WHERE deletedAt IS NULL GROUP BY currency,billing
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。修改、撤销、导入和关联更新通过 APP.md 列出的业务动作执行，遵守原有授权与确认，不直接改表。
