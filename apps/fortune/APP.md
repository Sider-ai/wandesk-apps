# I Ching

## Unified Command Registry

- L1 shortcuts are `await app.overview()` and `await app.saveToCloud()`, mapped to `project.overview` and `project.save`.
- L2 discovery with `app.commands()` returns `{ total, groups }`, with IDs grouped by name.
- Pass one group, comma-separated groups, `"all"` or `"*"` for `{ commands: [{ id, group, summary, args }] }`.
- A keyword matches IDs, groups, summaries and argument names. Matching ignores case.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Unknown IDs throw with nearby suggestions.

## Constants & Direct-Build Reference (Zero-Probe)

- With no cached reading the question is empty and the phase is `idle`. A cast proceeds through `shaking`, `reading` and `done`.
- Pass a nonempty `question` to `chart.cast` once. It animates six three-coin tosses, requests an AI interpretation and returns the completed cast.
- `chart.toss` samples one independent line. Each coin contributes 2 or 3. Totals 6 and 8 mean yin (0), 7 and 9 mean yang (1). Only 6 and 9 change.
- `chart.lookup` takes six binary `lines` **bottom first**. The first three form the lower trigram. Indices run from 0 (Kun) to 7 (Qian).
- `chart.current` returns the displayed chart with `yaos` and `changing` **top first**. `query.reading` returns the question and reading.
- Reading fields are `signName, signPoem, good, bad, advice`. Invalid or unavailable AI output falls back to a Neutral reading.
- The last cast reopens from local storage. `view.reset` clears that local copy. Explicit cloud save backs up the question and reading under `lastCast`. Read it with `query.saved`.
- For entertainment only.

```js
const { hexName, reading } = await app.exec("chart.cast", { question: "How can I approach a new project?" });
```
