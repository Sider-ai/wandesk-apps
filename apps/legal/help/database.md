# legal · 业务数据

案件的 clientId 指向 contacts。活动、账单和收款以 matterId 关联 matters，billId 指向 bills。

金额以分计，时间字符串按原时区读取，时长 minutes 以分钟计。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

使用 db_sql 访问此应用的独立数据库，参数 database="legal"，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| users | name TEXT, role TEXT, rateCents REAL, color TEXT, targetHours REAL, email TEXT, active REAL, createdAt TEXT |
| contacts | type TEXT, firstName TEXT, lastName TEXT, createdAt TEXT, companyName TEXT, website TEXT, jobTitle TEXT, companyId TEXT |
| matters | number REAL, clientId TEXT, description TEXT, practiceAreaId TEXT, stageId TEXT, status TEXT, openDate TEXT, closedDate TEXT, pendingDate TEXT, responsibleId TEXT, originatingId TEXT, staffId TEXT, clientRef TEXT, location TEXT, solDate TEXT, solSatisfied REAL, trustMinimumCents REAL, createdAt TEXT, displayNumber TEXT |
| activities | kind TEXT, date TEXT, userId TEXT, matterId TEXT, categoryId TEXT, description TEXT, minutes REAL, rateCents REAL, billable REAL, createdAt TEXT, amountCents REAL, billId TEXT, qty REAL, priceCents REAL |
| bills | number REAL, matterId TEXT, clientId TEXT, issueDate TEXT, dueDate TEXT, status TEXT, taxRate REAL, taxName TEXT, taxExpenses REAL, message TEXT, periodFrom TEXT, periodTo TEXT, sentAt TEXT, createdAt TEXT |
| payments | date TEXT, billId TEXT, matterId TEXT, contactId TEXT, amountCents REAL, method TEXT, reference TEXT, accountId TEXT, createdAt TEXT |
| transactions | accountId TEXT, type TEXT, date TEXT, amountCents REAL, matterId TEXT, contactId TEXT, description TEXT, paymentId TEXT, billId TEXT, createdAt TEXT, method TEXT, reference TEXT, payee TEXT |
| accounts | name TEXT, type TEXT, institution TEXT, last4 TEXT, openingBalanceCents REAL, isDefault REAL, createdAt TEXT |
| tasks | name TEXT, description TEXT, matterId TEXT, assigneeId TEXT, dueDate TEXT, priority TEXT, done REAL, createdAt TEXT, completedAt TEXT |
| events | title TEXT, kind TEXT, date TEXT, allDay REAL, start TEXT, end TEXT, matterId TEXT, location TEXT, description TEXT, reminder REAL, createdAt TEXT |
| notes | matterId TEXT, subject TEXT, body TEXT, date TEXT, authorId TEXT, createdAt TEXT |
| communications | kind TEXT, subject TEXT, date TEXT, time TEXT, matterId TEXT, toUserId TEXT, fromUserId TEXT, minutes REAL, body TEXT, createdAt TEXT, contactId TEXT, direction TEXT |
| documents | matterId TEXT, name TEXT, category TEXT, folder TEXT, description TEXT, authorId TEXT, createdAt TEXT |
| task_lists | name TEXT, practiceAreaId TEXT, createdAt TEXT |
| templates | name TEXT, category TEXT, body TEXT, createdAt TEXT |
| lines | activityId TEXT, description TEXT, qty REAL, rateCents REAL, amountCents REAL |
| files | name TEXT, path TEXT, size REAL |
| meta | scalar（单值）或 attributes（扩展属性） |
| seq | scalar（单值）或 attributes（扩展属性） |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- bills.lines → lines
- documents.file → files

details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT matterId,count(*) FROM "activities" GROUP BY matterId
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。写入前核对关联记录、分区版本和业务规则。跨应用查询需分别读取各库。
