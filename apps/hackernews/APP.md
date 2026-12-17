# Hacker News (hackernews)

Browse Algolia headlines, save favorites, and read AI analyses. Favorites and analysis history persist in Wandesk KV.

## Unified Command Registry

Use the open window through `app_run`.

- L1 shortcuts — `app.overview()` returns view, source, loading state, error, and headline count.
- L2 discovery — `app.commands()` returns `{ total, groups }` with IDs by group.
  Pass one group, comma-separated groups, `all`, or `*` for `{ commands: [{ id, group, summary, args }] }`.
  Other keywords match IDs, groups, summaries, and argument names.
- L2 execution — `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Unknown IDs throw with suggestions.
- Groups — `news`, `feed`, `story`, `favorite`, `history`, `view`.

## Constants & Direct-Build Reference (Zero-Probe)

- The initial view is `list` and the source is Top. `feed.load` accepts Top (front page), New (stories by date), or Ask (Ask HN). Omit source to refresh. Requests ask for 30 hits and skip untitled items.
- `feed.list` reads the current snapshot. Await `feed.load` for fresh results. Pass a hit's string `objectID` as `storyId` to story and favorite commands.
- `story.open` opens the article or falls back to its discussion. Set `comments: true` to go straight to comments. `story.analyze` reuses saved analysis before requesting AI.
- `view.show` accepts list, fav, or history. Keep up to 200 favorites and 100 analyses. Use the history row's `story_id` as `storyId` for `history.open`.
- Load Ask HN and save the first available headline in one run.

```js
const { hits } = await app.exec('feed.load', { source: 'Ask' });
return hits.length ? await app.exec('favorite.add', { storyId: hits[0].objectID }) : hits;
```
