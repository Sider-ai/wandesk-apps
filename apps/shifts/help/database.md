# shifts · 业务数据

员工排班。assigneeId 指向 employees，swaps 和 attendance 按 shiftId 指向 shifts。availability.employeeId 对应员工。

金额为币种主单位，排班 start、end 为当地时间，breakMinutes 为分钟。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

在当前用户的 Space DO 内用 db_sql 只读查询，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| shifts__employees | name TEXT, role TEXT, targetHours REAL, maxHours REAL, hourlyRate REAL, email TEXT, phone TEXT, color TEXT, active REAL, createdAt TEXT |
| shifts__shifts | date TEXT, start TEXT, end TEXT, role TEXT, assigneeId TEXT, note TEXT, breakMinutes REAL, createdAt TEXT |
| shifts__swaps | shiftId TEXT, fromEmployeeId TEXT, toEmployeeId TEXT, reason TEXT, status TEXT, createdAt TEXT |
| shifts__attendance | shiftId TEXT, clockIn TEXT, clockOut TEXT, breakMinutes REAL, note TEXT |
| shifts__availability | employeeId TEXT |
| shifts__timesheets | scalar（单值）或 attributes（扩展属性） |
| shifts__availability_map | scalar（单值）或 attributes（扩展属性） |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- timesheets.rows → attendance
- availability_map.rows → availability

shifts__details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。shifts__partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT assigneeId,count(*) FROM "shifts__shifts" GROUP BY assigneeId
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。修改、撤销、导入和关联更新通过 APP.md 列出的业务动作执行，遵守原有授权与确认，不直接改表。
