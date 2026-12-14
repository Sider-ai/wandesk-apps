# email · 业务数据

邮件、附件与草稿正文不入表。flags.messageId 和 snoozes.name 中双连字符前的消息标识对应。scopeKey 按 :read: 或 :star: 区分已读或星标，changed 正数表示开启、负数表示关闭。snoozes 保存提醒，origins 指向原文件夹，awakened 是已唤醒邮件。

changed 的绝对值是 Unix 秒，until 与 at 为 Unix 毫秒，day 为邮件目录日期。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

在当前用户的 Space DO 内用 db_sql 只读查询，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| email__flagSets | scalar（单值）或 attributes（扩展属性） |
| email__flags | messageId TEXT, changed REAL |
| email__snoozes | until REAL, path TEXT, name TEXT, day TEXT, previews REAL |
| email__origins | box TEXT, path TEXT, day TEXT |
| email__awakened | at REAL, path TEXT |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- flagSets.entries → flags
- snoozes.from → origins

email__details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。email__partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT name, until FROM email__snoozes ORDER BY until
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。修改、撤销、导入和关联更新通过 APP.md 列出的业务动作执行，遵守原有授权与确认，不直接改表。
