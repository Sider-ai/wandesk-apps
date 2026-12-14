# calendar · 业务数据

日程和日历任务。events 存系列主事件，重复规则、排除日期和单次覆盖均需参与展开，直接计数为系列数。guests 是邀请名单。

start、end、due 为 Unix 毫秒。全天按本地时区展开，无金额。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

使用 db_sql 访问此应用的独立数据库，参数 database="calendar"，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| events | title TEXT, description TEXT, location TEXT, start REAL, end REAL, allDay REAL, color TEXT, ooo REAL, declined REAL, createdAt REAL, updatedAt REAL |
| tasks | title TEXT, notes TEXT, due REAL, allDay REAL, done REAL, color TEXT, createdAt REAL, updatedAt REAL |
| guests | name TEXT, email TEXT, status TEXT |
| recurrence | freq TEXT, interval REAL, count REAL, until REAL |
| exdates | scalar（单值）或 attributes（扩展属性） |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- events.guests → guests
- events.recurrence → recurrence
- events.exdates → exdates

details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT title,start,end FROM events ORDER BY start LIMIT 20
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。写入前核对关联记录、分区版本和业务规则。跨应用查询需分别读取各库。
