# notes · 业务数据

notebooks、sections、pages 分别为笔记本、分区或分区组、页面索引。分区可递归。library 记录顺序，trash 为回收站。锁定分区只保留密文，正文、版本和附件在文件系统。

created、modified、deletedAt 为 ISO 时间。level 为缩进层级。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

在当前用户的 Space DO 内用 db_sql 只读查询，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| notes__library | v REAL |
| notes__notebooks | name TEXT, color TEXT, created TEXT, modified TEXT |
| notes__sections | name TEXT, type TEXT, color TEXT, locked REAL, created TEXT, modified TEXT |
| notes__pages | title TEXT, level REAL, created TEXT, modified TEXT |
| notes__trash | kind TEXT, deletedAt TEXT, notebookId TEXT, sectionId TEXT, parentId TEXT |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- notebooks.sections → sections
- sections.children → sections
- sections.pages → pages

notes__details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。notes__partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT title, modified FROM notes__pages ORDER BY modified DESC LIMIT 20
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。修改、撤销、导入和关联更新通过 APP.md 列出的业务动作执行，遵守原有授权与确认，不直接改表。
