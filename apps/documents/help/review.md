# Track changes and comments

## Track changes

Turn tracking on, then edit as usual; every change is recorded with the user's name for others to accept or reject.

```js
await app.exec("review.track", { on: true });
await app.exec("doc.edit", { edits: [{ match: "Report again in June", text: "Report again in July" }] });
await app.exec("review.track", { on: false });
return (await app.exec("review.changes")).changes;
```

- `review.changes { action: "accept", number: 1 }` or `"reject"` settles one from the list; without `number`, all. Read the list again after each: the numbers move.
- Headers and footers are changed without tracking. Table merges are refused while tracking is on.

## Comments

```js
const { comments } = await app.exec("review.comment", { action: "add", match: "412,000", occurrence: 1, text: "Please check against the ticket system." });
await app.exec("review.comment", { action: "add", table: 1, row: 2, column: 4, text: "Still true?" });
await app.exec("review.comment", { action: "reply", id: comments[0].id, text: "Checked." });
await app.exec("review.comment", { action: "resolve", id: comments[0].id });
return (await app.exec("review.comment")).comments;
```

Place a comment with `match`, `paragraph`, or `table`, `row` and `column`. `action: "delete"` removes a comment and its replies.
