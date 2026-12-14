# projects · 业务数据

项目索引 projects 对应 boards.recordId，tasks.parentRecordId 指向项目。columnId 关联同项目下的 columns，deletedAt 非空的任务已删除。

无金额。截止日按日历日期。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

使用 db_sql 访问此应用的独立数据库，参数 database="projects"，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| projects | name TEXT, color TEXT, sample REAL, createdAt REAL |
| trash | name TEXT, color TEXT, deletedAt REAL |
| templates | name TEXT, createdAt REAL |
| boards | name TEXT, color TEXT, createdAt REAL, updatedAt REAL |
| tasks | title TEXT, columnId TEXT, description TEXT, due TEXT, dueDate TEXT, order REAL, done REAL, createdAt REAL, updatedAt REAL, deletedAt REAL |
| columns | name TEXT, title TEXT, order REAL, wipLimit REAL |
| labels | name TEXT, color TEXT |
| attachments | name TEXT, path TEXT, type TEXT, size REAL |
| comments | text TEXT, createdAt REAL |
| checklist | title TEXT, done REAL |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- boards.tasks → tasks
- boards.columns → columns
- boards.labels → labels
- tasks.attachments → attachments
- tasks.comments → comments
- tasks.checklist → checklist

details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT parentRecordId,columnId,count(*) FROM tasks WHERE deletedAt IS NULL GROUP BY parentRecordId,columnId
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。写入前核对关联记录、分区版本和业务规则。跨应用查询需分别读取各库。
