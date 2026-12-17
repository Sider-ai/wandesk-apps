# Hiring (`hiring`)

Run JavaScript with `app_run(app_id="hiring", code)`. For direct SQL without an open window, read [the database guide](help/database.md) before using `db_sql` with `database="hiring"`.

## Unified Command Registry

- **L1 shortcuts** remain available on `app`. Use `app.overview()` for a snapshot. The store is available as `app.store`.
  - Jobs and candidates support `listJobs()`, `addJob(data)`, `updateJob(id, patch)`, `deleteJob(id)`, `listCandidates()`, `addCandidate(data)` and `updateCandidate(id, patch)`.
  - Pipeline shortcuts are `moveStage(id, stage)`, `advanceStage(id)`, `rejectCandidate(id, opts)`, `addCandidateNote(id, text)`, `scheduleInterview(data)` and `addScorecard(data)`.
- **L2 discovery** uses `app.commands()` for counts and grouped IDs, `app.commands('candidate')` for group schemas, `app.commands('create')` for keyword search and `app.commands('*')` for all schemas.
- **L2 execution** uses `await app.exec(id, args)`. Pass named fields directly. Success returns `{ ok: true, id, ...result }` where `id` is the command ID. Unknown IDs throw with nearby suggestions.
- Use `project.overview` for a snapshot and `view.open` with `{ name }` to navigate. Its schema lists valid names.

## Constants & Direct-Build Reference (Zero-Probe)

- `job.create` needs a title. Defaults are `Full-time`, `Onsite`, `USD` and `open`. Status accepts `draft|open|closed`.
- Pass `job.id` to `candidate.create` with a name. The default pipeline is `applied → screen → interview → offer → hired`. Use `candidate.advance` for configured pipelines or `candidate.move` with an explicit stage key.
- `interview.create` takes `candidateId`, local `date` (YYYY-MM-DD), `start` and `end` (HH:mm). Types are `video` (default), `phone` and `onsite`.
- `scorecard.create` takes `candidateId`, `author` and `recommendation` (`strong_yes|yes|no|strong_no`).

```js
const { job } = await app.exec('job.create', { title: 'Designer' });
const { candidate } = await app.exec('candidate.create', { jobId: job.id, name: 'Alex' });
return await app.exec('candidate.advance', { id: candidate.id });
```
