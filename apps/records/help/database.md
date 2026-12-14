# records · 业务数据

bases.recordId 标识数据库，schemas.recordId 与之对应。records 的 scopeKey 为 bases/库编号/t/表编号/分区号.json。cells 的 fieldId 对应 fields.recordId，value 为单值，数组或对象取 links 子行。通过字段类型及其选项确认链接目标。

ct、mt 为创建和修改的 Unix 毫秒。金额与日期按用户定义字段的类型和选项解释。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

使用 db_sql 访问此应用的独立数据库，参数 database="records"，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| catalog | v REAL |
| bases | name TEXT, color TEXT, icon TEXT, starred REAL, deletedAt TEXT, createdAt REAL, updatedAt REAL |
| schemas | name TEXT, color TEXT, icon TEXT, v REAL |
| tables | name TEXT, primaryFieldId TEXT, nextNumber REAL |
| fields | name TEXT, type TEXT, description TEXT |
| views | name TEXT, type TEXT |
| chunks | v REAL |
| records | o REAL, ct REAL, mt REAL, cb TEXT, mb TEXT |
| cells | fieldId TEXT, value TEXT |
| links | scalar（单值）或 attributes（扩展属性） |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- catalog.bases → bases
- schemas.tables → tables
- tables.fields → fields
- tables.views → views
- chunks.records → records
- records.c → cells
- cells.value → links

details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT fieldId,COUNT(*) FROM cells GROUP BY fieldId
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。写入前核对关联记录、分区版本和业务规则。跨应用查询需分别读取各库。
