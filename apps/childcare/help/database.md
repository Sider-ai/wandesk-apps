# childcare · 业务数据

学生的 roomId 指向班级 rooms。日常活动、考勤、家庭消息、账单和收款由 studentId 关联 students，家庭联系人通过 studentIds 关联。

金额以分计，时间字符串按原时区读取，时长 minutes 以分钟计。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

使用 db_sql 访问此应用的独立数据库，参数 database="childcare"，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| rooms | name TEXT, ageRange TEXT, ratio REAL, capacity REAL, color TEXT, order REAL |
| staff | firstName TEXT, lastName TEXT, title TEXT, email TEXT, phone TEXT, hireDate TEXT, active REAL |
| students | firstName TEXT, lastName TEXT, preferredName TEXT, birthday TEXT, gender TEXT, status TEXT, roomId TEXT, startDate TEXT, allergies TEXT, medications TEXT, dietary TEXT, conditions TEXT, address TEXT, staffNotes TEXT |
| guardians | firstName TEXT, lastName TEXT, relation TEXT, email TEXT, phone TEXT, canPickup REAL, emergency REAL, primary REAL, billing REAL |
| plans | name TEXT, amountCents REAL, frequency TEXT, description TEXT |
| events | title TEXT, date TEXT, allDay REAL, kind TEXT, description TEXT, start TEXT, end TEXT |
| menus | weekStart TEXT, notes TEXT |
| invoices | number REAL, studentId TEXT, issueDate TEXT, dueDate TEXT, period TEXT, status TEXT, createdAt TEXT, updatedAt TEXT |
| payments | studentId TEXT, amountCents REAL, date TEXT, method TEXT, reference TEXT, kind TEXT, createdAt TEXT, updatedAt TEXT |
| announcements | title TEXT, body TEXT, author TEXT, at TEXT, pinned REAL |
| threads | lastAt TEXT, lastText TEXT, lastFrom TEXT, lastAuthor TEXT, staffReadAt TEXT |
| attendance | kind TEXT, staffId TEXT, roomId TEXT, createdAt TEXT, updatedAt TEXT, studentId TEXT |
| activities | type TEXT, studentId TEXT, roomId TEXT, day TEXT, at TEXT, by TEXT, byId TEXT, createdAt TEXT, updatedAt TEXT, note TEXT, staffOnly REAL, groupId TEXT |
| messages | studentId TEXT, at TEXT, from TEXT, author TEXT, text TEXT, createdAt TEXT, updatedAt TEXT |
| items | name TEXT, description TEXT, amountCents REAL, qty REAL, rateCents REAL |
| family | scalar（单值）或 attributes（扩展属性） |
| checkins | kind TEXT, at TEXT, by TEXT, note TEXT |
| meta | scalar（单值）或 attributes（扩展属性） |
| seq | scalar（单值）或 attributes（扩展属性） |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- invoices.items → items
- guardians.studentIds → family
- attendance.events → checkins

details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT roomId,count(*) FROM "students" GROUP BY roomId
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。写入前核对关联记录、分区版本和业务规则。跨应用查询需分别读取各库。
