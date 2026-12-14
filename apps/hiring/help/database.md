# hiring · 业务数据

候选人按 jobId 关联 jobs。面试、评价与录用通过 candidateId 关联 candidates，scorecards.interviewId 指向 interviews。

薪资与奖金为 currency 指定币种的主单位。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

在当前用户的 Space DO 内用 db_sql 只读查询，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| hiring__jobs | title TEXT, department TEXT, location TEXT, type TEXT, workMode TEXT, description TEXT, salaryMin REAL, salaryMax REAL, currency TEXT, status TEXT, createdAt TEXT |
| hiring__candidates | name TEXT, email TEXT, phone TEXT, jobId TEXT, stage TEXT, status TEXT, source TEXT, link TEXT, notes TEXT, createdAt TEXT, stageChangedAt TEXT |
| hiring__interviews | candidateId TEXT, jobId TEXT, date TEXT, start TEXT, end TEXT, type TEXT, location TEXT, meetingLink TEXT, notes TEXT, createdAt TEXT |
| hiring__scorecards | candidateId TEXT, interviewId TEXT, jobId TEXT, author TEXT, recommendation TEXT, notes TEXT, createdAt TEXT |
| hiring__offers | candidateId TEXT, jobId TEXT, salary REAL, currency TEXT, bonus REAL, equity TEXT, startDate TEXT, expires TEXT, notes TEXT, status TEXT, sentAt TEXT, signerName TEXT, createdAt TEXT, signedAt TEXT, resolvedAt TEXT |
| hiring__plans | scalar（单值）或 attributes（扩展属性） |
| hiring__onboarding | candidateId TEXT, startDate TEXT |
| hiring__history | stage TEXT, at TEXT, from TEXT, to TEXT |
| hiring__attachments | name TEXT, path TEXT, size REAL |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- candidates.history → history
- candidates.attachments → attachments
- plans.rows → onboarding

hiring__details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。hiring__partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT jobId,count(*) FROM "hiring__candidates" GROUP BY jobId
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。修改、撤销、导入和关联更新通过 APP.md 列出的业务动作执行，遵守原有授权与确认，不直接改表。
