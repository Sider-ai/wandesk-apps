# Meetings (`meetings`)

Create meeting links, check devices and manage an active call. Run JavaScript with `app_run(app_id="meetings", code)`.

## Unified Command Registry

**L1 shortcuts** — `app.overview()`, `await app.startInstantMeeting()`, `app.openPrejoin({ mode, code })` and `app.goHome()`.

**L2 discovery and execution**
- `app.commands()` returns `{ total, groups: { group: [ids] } }`.
- Pass a group, comma-separated groups such as `'meeting,link'`, `'all'` or `'*'` for `{ commands: [{ id, group, summary, args }] }`.
- A keyword matches IDs, groups, summaries and argument names, ignoring case.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Unknown IDs throw with nearby suggestions.

## Constants & Direct-Build Reference (Zero-Probe)

- `link.create` generates a 3-4-3 lowercase letter code and a URL ending in `#/m/<code>`. It starts no call. `link.parse` accepts a code or link and also normalizes 4-4-4 room codes.
- `meeting.prejoin` defaults to `mode: 'join'` with a required `code`. Use `mode: 'create'` for a new meeting. `meeting.start` may show prejoin if the account or saved name is unavailable. Check `active` before controlling media.
- Join defaults are `joinMuted: false`, `joinCamOff: false` and `noiseSuppression: true`. Live microphone and camera commands take `{ on: boolean }`. Use `meeting.leave` before navigating home.
- `calendar.list` takes numeric `from` and `to` in Unix milliseconds and requests up to 500 events from Calendar.
- Generate a link and pass its code directly to the device check.

```js
const { code, url } = await app.exec('link.create');
await app.exec('meeting.prejoin', { mode: 'join', code });
return { url };
```
