# survey · 业务数据

entries.entryKey 对应 surveys.recordId，folder 对应 folders.entryKey。问卷含分页和问题，choices 的 relationKey 区分选项、行和列。responses 仅覆盖当前空间内已接收的答卷，按 answers.questionId 核对题目。

at、publishedAt、startedAt 和 submittedAt 使用 Unix 毫秒。responses 是列表显示数量。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

在当前用户的 Space DO 内用 db_sql 只读查询，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| survey__catalog | scalar（单值）或 attributes（扩展属性） |
| survey__entries | entryKey TEXT, title TEXT, status TEXT, folder TEXT, questions REAL, pages REAL, responses REAL, collectors REAL, createdAt REAL, updatedAt REAL, publishedAt REAL |
| survey__folderList | scalar（单值）或 attributes（扩展属性） |
| survey__folders | entryKey TEXT, name TEXT, at REAL |
| survey__channels | scalar（单值）或 attributes（扩展属性） |
| survey__collectors | entryKey TEXT, name TEXT, status TEXT, type TEXT, createdAt REAL |
| survey__surveys | title TEXT, description TEXT, createdAt REAL, updatedAt REAL |
| survey__pages | title TEXT, description TEXT, randomize REAL |
| survey__questions | type TEXT, title TEXT, description TEXT, required REAL, scale REAL, min REAL, max REAL, step REAL |
| survey__choices | label TEXT, weight REAL |
| survey__responses | collectorId TEXT, startedAt REAL, submittedAt REAL, status TEXT |
| survey__answers | questionId TEXT, value TEXT |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- catalog.rows → entries
- folderList.rows → folders
- channels.rows → collectors
- surveys.pages → pages
- pages.questions → questions
- questions.choices → choices
- questions.rows → choices
- questions.columns → choices
- responses.answers → answers

survey__details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。survey__partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT title, status, responses FROM survey__entries ORDER BY updatedAt DESC
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。修改、撤销、导入和关联更新通过 APP.md 列出的业务动作执行，遵守原有授权与确认，不直接改表。
