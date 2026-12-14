# records · 业务数据

bases.recordId 标识数据库，schemas.recordId 与之对应。records 的 scopeKey 为 bases/库编号/t/表编号/分区号.json。cells 的 fieldId 对应 fields.recordId，value 为单值，数组或对象取 links 子行。通过字段类型及其选项确认链接目标。

ct、mt 为创建和修改的 Unix 毫秒。金额与日期按用户定义字段的类型和选项解释。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

在当前用户的 Space DO 内用 db_sql 只读查询，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| records__catalog | v REAL |
| records__bases | name TEXT, color TEXT, icon TEXT, starred REAL, deletedAt TEXT, createdAt REAL, updatedAt REAL |
| records__schemas | name TEXT, color TEXT, icon TEXT, v REAL |
| records__tables | name TEXT, primaryFieldId TEXT, nextNumber REAL |
| records__fields | name TEXT, type TEXT, description TEXT |
| records__views | name TEXT, type TEXT |
| records__chunks | v REAL |
| records__records | o REAL, ct REAL, mt REAL, cb TEXT, mb TEXT |
| records__cells | fieldId TEXT, value TEXT |
| records__links | scalar（单值）或 attributes（扩展属性） |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- catalog.bases → bases
- schemas.tables → tables
- tables.fields → fields
- tables.views → views
- chunks.records → records
- records.c → cells
- cells.value → links

records__details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。records__partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT fieldId,COUNT(*) FROM records__cells GROUP BY fieldId
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。修改、撤销、导入和关联更新通过 APP.md 列出的业务动作执行，遵守原有授权与确认，不直接改表。
