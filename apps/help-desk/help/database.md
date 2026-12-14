# help-desk · 业务数据

scopeKey 的 hd:服务台编号: 前缀限定服务台，同一服务台内 events.ticket 指向 tickets.recordId，requester 指向 customers.recordId，org 指向 organizations.recordId。工单统计需排除 deleted、spam 和已合并的工单。知识库正文和附件单独存放，changes 为同步记录。

at、joinedAt、solvedAt、closedAt 为 Unix 毫秒，autoCloseDays 按天，size 按字节。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

在当前用户的 Space DO 内用 db_sql 只读查询，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| help-desk__desks | name TEXT, owner TEXT, timezone TEXT, createdAt REAL, autoCloseDays REAL |
| help-desk__members | scalar（单值）或 attributes（扩展属性） |
| help-desk__agents | uuid TEXT, name TEXT, username TEXT, role TEXT, active REAL, joinedAt REAL |
| help-desk__subscriptions | scalar（单值）或 attributes（扩展属性） |
| help-desk__subscriptionsByDesk | server TEXT, desk TEXT, name TEXT, role TEXT, at REAL |
| help-desk__rules | name TEXT, type TEXT |
| help-desk__counters | t REAL, u REAL, o REAL, a REAL |
| help-desk__changes | k TEXT, r REAL, at REAL, by TEXT |
| help-desk__tickets | subject TEXT, status TEXT, priority TEXT, type TEXT, requester REAL, org REAL, assignee TEXT, group TEXT, via TEXT, createdAt REAL, updatedAt REAL, solvedAt REAL, closedAt REAL, spam REAL, deleted REAL, mergedInto REAL, ver REAL |
| help-desk__events | ticket REAL, kind TEXT, at REAL, public REAL, text TEXT |
| help-desk__customers | name TEXT, email TEXT, uuid TEXT, org REAL, createdAt REAL, updatedAt REAL |
| help-desk__organizations | name TEXT, createdAt REAL, updatedAt REAL |
| help-desk__articles | title TEXT, status TEXT, author TEXT, createdAt REAL, updatedAt REAL, views REAL, up REAL, down REAL |
| help-desk__files | name TEXT, path TEXT, mime TEXT, size REAL, createdAt REAL |
| help-desk__lookup | scalar（单值）或 attributes（扩展属性） |
| help-desk__transient | scalar（单值）或 attributes（扩展属性） |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- members.rows → agents
- subscriptions.rows → subscriptionsByDesk

help-desk__details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。help-desk__partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT status, COUNT(*) FROM "help-desk__tickets" WHERE deleted IS NULL AND spam=0 AND mergedInto IS NULL GROUP BY status
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。修改、撤销、导入和关联更新通过 APP.md 列出的业务动作执行，遵守原有授权与确认，不直接改表。
