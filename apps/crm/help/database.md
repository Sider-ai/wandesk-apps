# crm · 业务数据

公司、联系人、商机、活动与跟进。companyId、contactId、dealId 分别指向 companies、contacts、deals 的 recordId。主联系人见 deals.contactId，全部参与人和角色见 deal_contacts。trash 是回收站，backup 是导入前快照，均排除在当前业绩外。

value 为账户币种主单位，billing 区分一次性、月付、年付，term 为月数，不能直接当作回款。confidence 为 0 到 1。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

使用 db_sql 访问此应用的独立数据库，参数 database="crm"，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| companies | name TEXT, industry TEXT, website TEXT, size TEXT, notes TEXT, createdAt REAL |
| contacts | name TEXT, title TEXT, email TEXT, phone TEXT, companyId TEXT, source TEXT, status TEXT, notes TEXT, createdAt REAL |
| deals | name TEXT, value REAL, stage TEXT, contactId TEXT, companyId TEXT, expectedClose TEXT, notes TEXT, createdAt REAL, updatedAt REAL, closedAt REAL, closeReason TEXT, closeReasonNote TEXT, confidence REAL, billing TEXT, term REAL |
| activities | type TEXT, date TEXT, summary TEXT, notes TEXT, contactId TEXT, companyId TEXT, dealId TEXT, createdAt REAL |
| tasks | title TEXT, due TEXT, dueTime TEXT, done REAL, doneAt REAL, contactId TEXT, dealId TEXT, createdAt REAL, templateId TEXT, spawnedId TEXT |
| templates | name TEXT, subject TEXT, body TEXT, createdAt REAL |
| attachments | name TEXT, path TEXT, size REAL, type TEXT, contactId TEXT, companyId TEXT, dealId TEXT, uploadedAt REAL |
| trash | kind TEXT, at REAL, name TEXT |
| backup | at REAL, reason TEXT |
| deal_contacts | contactId TEXT, role TEXT |
| stage_history | stage TEXT, at REAL |
| repeats | every REAL, unit TEXT |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- deals.contacts → deal_contacts
- deals.stageHistory → stage_history
- tasks.repeat → repeats

details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT c.name, SUM(d.value) FROM deals d JOIN companies c ON c.recordId=d.companyId WHERE d.stage='won' GROUP BY c.recordId,c.name
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。写入前核对关联记录、分区版本和业务规则。跨应用查询需分别读取各库。
