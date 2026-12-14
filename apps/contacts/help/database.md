# contacts · 业务数据

通讯录。每个联系人可有多个邮箱、电话和地址。跨应用关联只能使用已核实且双方唯一的邮箱等明确标识。

无金额。生日按原始日历日期。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

在当前用户的 Space DO 内用 db_sql 只读查询，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| contacts__contacts | firstName TEXT, lastName TEXT, nickname TEXT, company TEXT, jobTitle TEXT, birthday TEXT, notes TEXT, photoPath TEXT, favorite REAL, createdAt REAL, updatedAt REAL |
| contacts__emails | label TEXT, value TEXT |
| contacts__phones | label TEXT, value TEXT |
| contacts__addresses | label TEXT, country TEXT, street TEXT, street2 TEXT, city TEXT, state TEXT, postalCode TEXT, poBox TEXT |
| contacts__urls | label TEXT, value TEXT |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- contacts.emails → emails
- contacts.phones → phones
- contacts.addresses → addresses
- contacts.urls → urls

contacts__details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。contacts__partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT c.recordId,c.company,e.value FROM contacts__contacts c JOIN contacts__emails e ON c.rowKey=e.parentKey AND c.scopeKey=e.scopeKey
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。修改、撤销、导入和关联更新通过 APP.md 列出的业务动作执行，遵守原有授权与确认，不直接改表。
