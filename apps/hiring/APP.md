# 招聘管理（hiring）

ATS 招聘与候选人管道管理应用，支持职位发布、候选人阶段推进、面试排期、面评打分与 Offer 管理。通过 `desktop_app_run(app_id="hiring", code)` 直接操控。

## `app` 上有什么
- `app.overview()`：返回公司名称、职位列表与候选人列表。
- **职位**：`app.listJobs()`、`await app.addJob({ title, department?, location?, type?: "Full-time"|"Part-time"|"Contract"|"Internship", workMode?: "Onsite"|"Hybrid"|"Remote", status?: "open"|"draft"|"closed", description?, salaryMin?, salaryMax?, currency? })`、`await app.updateJob(id, patch)`、`await app.deleteJob(id)`
- **候选人**：`app.listCandidates()`、`await app.addCandidate({ name, jobId, email?, phone?, source?, notes?, tags? })`、`await app.updateCandidate(id, patch)`、`await app.moveStage(id, stage)`、`await app.advanceStage(id)`、`await app.rejectCandidate(id, { reason? })`、`await app.addCandidateNote(id, text)`
- **面试与面评**：`await app.scheduleInterview({ candidateId, date: "YYYY-MM-DD", start: "14:00", end: "15:00", type?: "video"|"phone"|"onsite", interviewers?, notes? })`、`await app.addScorecard({ candidateId, interviewId?, author, recommendation, notes })`

## 常用写法
```js
const job = await app.addJob({ title: '高级前端工程师', department: '研发部', location: '上海', type: 'Full-time', workMode: 'Hybrid', status: 'open', salaryMin: 35000, salaryMax: 50000, currency: 'CNY' });
const c1 = await app.addCandidate({ name: '陈明', jobId: job.id, email: 'chenming@example.com', source: 'Referral' });
await app.advanceStage(c1.id);
await app.scheduleInterview({ candidateId: c1.id, date: '2026-12-12', start: '14:00', end: '15:00', type: 'video', notes: '一面技术面试' });
return app.overview();
```
