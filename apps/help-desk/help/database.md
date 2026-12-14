# help-desk · 业务数据

scopeKey 的 hd:服务台编号: 前缀限定服务台，同一服务台内 events.ticket 指向 tickets.recordId，requester 指向 customers.recordId，org 指向 organizations.recordId。工单统计需排除 deleted、spam 和已合并的工单。知识库正文和附件单独存放，changes 为同步记录。

at、joinedAt、solvedAt、closedAt 为 Unix 毫秒，autoCloseDays 按天，size 按字节。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

使用 db_sql 访问此应用的独立数据库，参数 database="help-desk"，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| desks | name TEXT, owner TEXT, timezone TEXT, createdAt REAL, autoCloseDays REAL |
| members | scalar（单值）或 attributes（扩展属性） |
| agents | uuid TEXT, name TEXT, username TEXT, role TEXT, active REAL, joinedAt REAL |
| subscriptions | scalar（单值）或 attributes（扩展属性） |
| subscriptionsByDesk | server TEXT, desk TEXT, name TEXT, role TEXT, at REAL |
| rules | name TEXT, type TEXT |
| counters | t REAL, u REAL, o REAL, a REAL |
| changes | k TEXT, r REAL, at REAL, by TEXT |
| tickets | subject TEXT, status TEXT, priority TEXT, type TEXT, requester REAL, org REAL, assignee TEXT, group TEXT, via TEXT, createdAt REAL, updatedAt REAL, solvedAt REAL, closedAt REAL, spam REAL, deleted REAL, mergedInto REAL, ver REAL |
| events | ticket REAL, kind TEXT, at REAL, public REAL, text TEXT |
| customers | name TEXT, email TEXT, uuid TEXT, org REAL, createdAt REAL, updatedAt REAL |
| organizations | name TEXT, createdAt REAL, updatedAt REAL |
| articles | title TEXT, status TEXT, author TEXT, createdAt REAL, updatedAt REAL, views REAL, up REAL, down REAL |
| files | name TEXT, path TEXT, mime TEXT, size REAL, createdAt REAL |
| lookup | scalar（单值）或 attributes（扩展属性） |
| transient | scalar（单值）或 attributes（扩展属性） |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- members.rows → agents
- subscriptions.rows → subscriptionsByDesk

details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT status, COUNT(*) FROM "tickets" WHERE deleted IS NULL AND spam=0 AND mergedInto IS NULL GROUP BY status
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。写入前核对关联记录、分区版本和业务规则。跨应用查询需分别读取各库。
