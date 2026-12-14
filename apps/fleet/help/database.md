# fleet · 业务数据

车辆运营。vehicleId 指向 vehicles，contactId 指向联系人，vendorId 指向供应商。燃料、里程、维修按实际日期查询。

金额以分计，时间字符串按原时区读取，时长 minutes 以分钟计。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

使用 db_sql 访问此应用的独立数据库，参数 database="fleet"，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| vehicles | createdAt TEXT, updatedAt TEXT, name TEXT, vin TEXT, plate TEXT, registrationState TEXT, type TEXT, fuelType TEXT, year REAL, make TEXT, model TEXT, trim TEXT, color TEXT, status TEXT, groupId TEXT, ownership TEXT, operatorId TEXT, meterUnit TEXT, meter REAL, meterDate TEXT, inServiceDate TEXT, inServiceMeter REAL, estServiceLifeMonths REAL, estServiceLifeMeter REAL, estResaleValue REAL, notes TEXT, archived REAL |
| contacts | createdAt TEXT, updatedAt TEXT, firstName TEXT, lastName TEXT, email TEXT, phone TEXT, groupId TEXT, jobTitle TEXT, employeeNumber TEXT, startDate TEXT, archived REAL, hourlyRate REAL |
| vendors | createdAt TEXT, updatedAt TEXT, name TEXT, address TEXT, phone TEXT, email TEXT, website TEXT, contactName TEXT, archived REAL |
| assignments | createdAt TEXT, updatedAt TEXT, vehicleId TEXT, contactId TEXT, start TEXT, notes TEXT, end TEXT |
| meters | createdAt TEXT, updatedAt TEXT, vehicleId TEXT, date TEXT, value REAL, note TEXT, void REAL |
| fuel | createdAt TEXT, updatedAt TEXT, vehicleId TEXT, kind TEXT, date TEXT, time TEXT, meter REAL, volume REAL, price REAL, total REAL, fuelType TEXT, vendorId TEXT, partial REAL, reset REAL, reference TEXT, notes TEXT, by TEXT |
| expenses | createdAt TEXT, updatedAt TEXT, vehicleId TEXT, date TEXT, type TEXT, amount REAL, notes TEXT |
| issues | createdAt TEXT, updatedAt TEXT, number REAL, vehicleId TEXT, summary TEXT, description TEXT, priority TEXT, status TEXT, reportedDate TEXT, reportedBy TEXT, assigneeId TEXT, dueDate TEXT, resolvedAt TEXT |
| inspection_forms | createdAt TEXT, updatedAt TEXT, name TEXT, description TEXT, color TEXT, archived REAL |
| inspections | createdAt TEXT, updatedAt TEXT, formId TEXT, formName TEXT, vehicleId TEXT, date TEXT, startedAt TEXT, submittedAt TEXT, by TEXT, meter REAL, failed REAL |
| service_tasks | createdAt TEXT, updatedAt TEXT, name TEXT, category TEXT, description TEXT, archived REAL |
| service_programs | createdAt TEXT, updatedAt TEXT, name TEXT, description TEXT, archived REAL |
| reminders | createdAt TEXT, updatedAt TEXT, vehicleId TEXT, taskId TEXT, programId TEXT, scheduleId TEXT, meterInterval REAL, lastDate TEXT, lastMeter REAL, startDate TEXT, startMeter REAL |
| renewals | createdAt TEXT, updatedAt TEXT, kind TEXT, vehicleId TEXT, type TEXT, dueDate TEXT, notes TEXT, contactId TEXT |
| service_entries | createdAt TEXT, updatedAt TEXT, vehicleId TEXT, date TEXT, startDate TEXT, meter REAL, vendorId TEXT, repairClass TEXT, reference TEXT, taxPercent REAL, notes TEXT |
| work_orders | createdAt TEXT, updatedAt TEXT, number REAL, vehicleId TEXT, status TEXT, repairClass TEXT, issueDate TEXT, startDate TEXT, dueDate TEXT, assigneeId TEXT, meter REAL, taxPercent REAL, notes TEXT, vendorId TEXT |
| parts | createdAt TEXT, updatedAt TEXT, number TEXT, description TEXT, category TEXT, manufacturer TEXT, mpn TEXT, unit TEXT, unitCost REAL, archived REAL |
| purchase_orders | createdAt TEXT, updatedAt TEXT, number REAL, vendorId TEXT, status TEXT, date TEXT, expectedDate TEXT, location TEXT, taxPercent REAL, shipping REAL, notes TEXT |
| comments | text TEXT, body TEXT, at REAL |
| items | partId TEXT, taskId TEXT, name TEXT, qty REAL, unitCost REAL |
| results | itemId TEXT, label TEXT, type TEXT, value TEXT, pass REAL, note TEXT |
| meta | scalar（单值）或 attributes（扩展属性） |
| seq | scalar（单值）或 attributes（扩展属性） |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- work_orders.lineItems → items
- service_entries.lineItems → items
- purchase_orders.items → items
- inspections.results → results

details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT vehicleId,count(*) FROM "fuel" GROUP BY vehicleId
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。写入前核对关联记录、分区版本和业务规则。跨应用查询需分别读取各库。
