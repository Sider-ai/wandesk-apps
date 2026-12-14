# time-tracking · 业务数据

工时通过 entries.projectId 关联 projects，项目和账单通过 clientId 关联 clients。运行中的计时器另见 timer。

seconds 为秒，rate 为每小时币种主单位。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

使用 db_sql 访问此应用的独立数据库，参数 database="time-tracking"，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| clients | name TEXT, rate REAL, currency TEXT, archived REAL |
| projects | name TEXT, clientId TEXT, rate REAL, billable REAL, archived REAL |
| months | scalar（单值）或 attributes（扩展属性） |
| timer | startedAt REAL, projectId TEXT, task TEXT, notes TEXT, billable REAL |
| backups | date TEXT, size REAL |
| invoices | number TEXT, clientId TEXT, currency TEXT, total REAL, date TEXT, createdAt REAL |
| entries | date TEXT, projectId TEXT, task TEXT, notes TEXT, seconds REAL, startedAt REAL, endedAt REAL, billable REAL, rate REAL, invoicedAt REAL, lockedRate REAL, lockedCurrency TEXT, createdAt REAL, updatedAt REAL |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。


details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT projectId,SUM(seconds)/3600.0 FROM "entries" WHERE billable=1 GROUP BY projectId
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。写入前核对关联记录、分区版本和业务规则。跨应用查询需分别读取各库。
