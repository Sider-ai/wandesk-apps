# signatures · 业务数据

签署文档与模板。fields.signerId 对应同文档下的 signers，audit 保存签署轨迹。原始和已签 PDF、签名图像在云盘。

无金额。sentAt 和 completedAt 为 Unix 毫秒。 日历日期按应用当地日期读取，数值型 createdAt、updatedAt 为 Unix 毫秒，布尔值为 1 或 0。

在当前用户的 Space DO 内用 db_sql 只读查询，无需打开窗口。首次使用前可能尚未建表。先核对 sqlite_master 和 PRAGMA table_info。所有表名用双引号引用。

| 表 | 业务列（名称后为 SQLite 类型） |
|---|---|
| signatures__documents | title TEXT, fileName TEXT, pageCount REAL, note TEXT, status TEXT, signOrder REAL, pdfAbsPath TEXT, createdAt REAL, updatedAt REAL, sentAt REAL, completedAt REAL |
| signatures__templates | title TEXT, fileName TEXT, pageCount REAL, createdAt REAL |
| signatures__signers | name TEXT, email TEXT, status TEXT, signedAt REAL |
| signatures__fields | signerId TEXT, type TEXT, page REAL, x REAL, y REAL, width REAL, height REAL, required REAL |
| signatures__audit | kind TEXT, type TEXT, signerId TEXT, at REAL |

recordId 为业务标识，有独立 id 的记录沿用原值。无独立编号的子项按父记录和 positionIndex 排序定位。id 和 revision 只用于数据库行和并发控制。scopeKey 区分集合或分区，子项以相同 scopeKey 和 parentKey = 父行.rowKey 精确关联，parentRecordId 是父记录标识。

- documents.signers → signers
- documents.fields → fields
- documents.audit → audit

signatures__details 保存其余嵌套项，relationKey 指明所属字段，scalar 为单值，attributes 为扩展标量。shape 描述字段类型和顺序。signatures__partitions 记录分区版本，不计入业务统计。

~~~sql
SELECT status,count(*) FROM signatures__documents GROUP BY status
~~~

跨应用分析需有明确外部标识或用户核实的唯一映射，不能按同名、相同本地编号推断。金额按币种分别统计。修改、撤销、导入和关联更新通过 APP.md 列出的业务动作执行，遵守原有授权与确认，不直接改表。
