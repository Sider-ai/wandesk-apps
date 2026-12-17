# Boards and objects

Create, append, update, and delete objects; check IDs and the actual number written.

## Boards

- `await app.tool(action, args = {})` returns different objects depending on the action.
- `list_boards` returns currentId and boards; `open_board` accepts id.
- `get_board` returns open. If no board is open, it also returns a list of available boards.
- `create_board` accepts title and items, creates and opens a board, and uses Untitled board if no title is given.
- `add_items` accepts items and creates a board if none is open.
- Both write actions process only the first 200 items per call; split larger batches.

## Object structure

- `app.sanitizeItem(raw, idx)` produces a normalized object; idx is the zero-based layout index.
- type supports note, rect, ellipse, text, and arrow. Unknown types that are not custom shapes become note.
- Rectangles can use shape to specify outlines such as diamond, terminator, cylinder, and parallelogram.
- A custom shape name can also be used directly as type; the engine converts it to rect and shape.
- color uses a six-digit hexadecimal color prefixed with #.
- fontSize is measured in canvas pixels, rounded to an integer, and limited to 10–72.
- Ordinary text is limited to 4000 string code units; arrow labels are limited to 200.
- Omit id to generate a unique identifier. When specifying one explicitly, avoid conflicts with existing objects.

## Update and delete

- `update_items` accepts an updates array; each entry must have the id of an existing object.
- You can change x, y, w, h, text, fontSize, and color; rectangles can also change shape.
- Unmatched IDs are skipped. Check updatedIds.
- `delete_items` accepts an ids array and returns boardId, removed, and totalItems.
- Delete only verified objects. Record the board ID first to avoid operating on a different board with the same name.
- `app.mutate(fn, options)` edits `app.current` through a callback with no arguments; read-only shared boards may reject it.

## Preview normalization without writing to the board

```js
const raw = {type:"diamond",text:"Approved?",color:"#FEF08A",fontSize:20};
const item = app.sanitizeItem(raw,0);
return {type:item.type,shape:item.shape,w:item.w,h:item.h};
```

## Add a note to the current board and change its color

```js
if (!app.current) throw Error("Please open a board first");
const r = await app.tool("add_items",{items:[{type:"note",x:80,y:80,text:"Delivery date"}]});
if (app.current.id !== r.boardId || !r.added.length) throw Error("Please check the board");
const id = r.added[0].id;
return await app.tool("update_items",{updates:[{id,color:"#DBEAFE"}]});
```

## Check the result

1. Check itemCount or totalItems to ensure nothing was truncated.
2. Read objects back by their returned IDs and check text and colors.
3. The get_board summary omits shape; read app.current.items to check outlines.
4. After writing succeeds, check cloud status.

## Source files

- `src/main.js`
- `src/shapes.js`
- `src/geometry.js`
