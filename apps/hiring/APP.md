# Hiring (`hiring`)

Read `help/database.md` with `app_help(app_id="hiring", topic="database")` before using `db_sql` with `database="hiring"`. Check relationships and revision fields before writing. No open window is required.


Applicant tracking system (ATS) for job openings, candidate pipelines, interviews, scorecards, and offers. Control via `desktop_app_run(app_id="hiring", code)`.

## Exposed `app` API
- `app.overview()`: Company name, job openings, and candidates.
- **Jobs**: `app.listJobs()`, `await app.addJob({ title, department?, location?, type?: "Full-time"|"Part-time"|"Contract"|"Internship", workMode?: "Onsite"|"Hybrid"|"Remote", status?: "open"|"draft"|"closed", description?, salaryMin?, salaryMax?, currency? })`, `await app.updateJob(id, patch)`, `await app.deleteJob(id)`
- **Candidates**: `app.listCandidates()`, `await app.addCandidate({ name, jobId, email?, phone?, source?, notes?, tags? })`, `await app.updateCandidate(id, patch)`, `await app.moveStage(id, stage)`, `await app.advanceStage(id)`, `await app.rejectCandidate(id, { reason? })`, `await app.addCandidateNote(id, text)`
- **Interviews & Scorecards**: `await app.scheduleInterview({ candidateId, date: "YYYY-MM-DD", start: "14:00", end: "15:00", type?: "video"|"phone"|"onsite", interviewers?, notes? })`, `await app.addScorecard({ candidateId, interviewId?, author, recommendation, notes })`

## Golden Pattern
```js
const job = await app.addJob({ title: 'Senior Frontend Engineer', department: 'Engineering', location: 'Remote', type: 'Full-time', workMode: 'Remote', status: 'open', salaryMin: 160000, salaryMax: 210000, currency: 'USD' });
const c1 = await app.addCandidate({ name: 'Jordan Lee', jobId: job.id, email: 'jordan@example.com', source: 'Referral' });
await app.advanceStage(c1.id);
await app.scheduleInterview({ candidateId: c1.id, date: '2026-12-12', start: '14:00', end: '15:00', type: 'video', notes: 'Technical screen' });
return app.overview();
```
