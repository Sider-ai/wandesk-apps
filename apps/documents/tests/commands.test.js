import { beforeAll, beforeEach, expect, test } from 'vitest';
import { app } from './editor.js';

const PATH = '/Documents/plan.docx';
const SPEC = {
  path: PATH, header: 'Orchard plan', footer: { left: 'Draft', right: 'Page {page} of {pages}' },
  blocks: [
    { type: 'title', text: 'Orchard plan' }, { type: 'heading', level: 1, text: 'Pruning' }, 'Pruning starts in **January** and ends in March.',
    { type: 'table', rows: [['Task', 'Weeks', 'Cost'], ['Pruning', '6', '1,200'], ['Grafting', '3', '800'], ['Total', '9', '2,000']], align: ['left', 'center', 'right'], totalRow: true },
    { type: 'list', ordered: true, items: ['Order grafts', { text: 'Prepare tools', items: ['Saw', 'Shears'] }] }, { type: 'pageBreak' }, { type: 'heading', level: 1, text: 'Notes' }, 'Last line.',
  ],
};
let a, built;
beforeAll(async () => { const first = app(); await first.exec('doc.build', SPEC); built = first.files.get(PATH); });
beforeEach(async () => { a = app(); await a.show(PATH, built); });
const texts = async () => (await a.exec('doc.read')).blocks.map(b => b.text ?? b.cells);

test('doc.build writes the whole document, and doc.read gives it back after reopening', async () => {
  await a.reopen();
  const read = await a.exec('doc.read'), styles = read.blocks.map(b => b.style);
  expect(read).toMatchObject({ pages: 2, header: 'Orchard plan', footer: 'Draft\t\tPage {page} of {pages}', tables: 1 });
  expect(styles.slice(0, 3)).toEqual(['Title', 'Heading1', 'Normal']);
  expect(read.blocks[2].mixed[1]).toMatchObject({ text: 'January', bold: true });
  expect(read.blocks[3]).toMatchObject({ table: 1, headerRows: 1, cells: [['Task', 'Weeks', 'Cost'], ['Pruning', '6', '1,200'], ['Grafting', '3', '800'], ['Total', '9', '2,000']] });
  expect(read.blocks.filter(b => b.marker).map(b => b.marker)).toEqual(['1.', '2.', '2.1.', '2.2.']);
  expect(read.pageStarts[1]).toMatchObject({ page: 2, startsWith: 'Notes' });
  const { cells } = await a.exec('doc.read', { table: 1 });
  expect(cells[0]).toMatchObject({ bold: true, align: 'center', shading: '#EDEFF2' });
  expect(cells[5]).toMatchObject({ row: 2, column: 3, text: '1,200', align: 'right' });
});

test('a mistake anywhere in doc.build names its place and writes nothing', async () => {
  const build = blocks => a.exec('doc.build', { path: '/Documents/bad.docx', blocks });
  await expect(build(['ok', { type: 'table', rows: [['a', { txt: 'b' }]] }])).rejects.toThrow(/blocks\[1\]\.rows\[0\]\[1\] has no field "txt".*Nothing was written/);
  await expect(build(['ok', { type: 'image', path: '/none.png' }])).rejects.toThrow(/blocks\[1\]: the picture \/none\.png/);
  await expect(build([{ type: 'heading', level: 9, text: 'x' }])).rejects.toThrow('blocks[0].level');
  await expect(a.exec('doc.build', { ...SPEC, footer: { centre: 'x' }, path: '/Documents/bad.docx' })).rejects.toThrow('footer has no field "centre"');
  expect([...a.files.keys()]).toEqual([PATH]);
  await expect(a.exec('doc.build', SPEC)).rejects.toThrow('already exists');
});

test('maxPages tightens the layout, and says so when the text cannot fit', async () => {
  const blocks = Array.from({ length: 16 }, (_, i) => `Line ${i}.`), page = { size: 'A5', orientation: 'landscape' };
  const loose = await a.exec('doc.build', { path: '/Documents/loose.docx', page, blocks });
  expect(loose.pages).toBe(2);
  expect(await a.exec('doc.build', { path: '/Documents/fit.docx', page, blocks, maxPages: 1 })).toMatchObject({ pages: 1, fitted: expect.any(String) });
  const long = await a.exec('doc.build', { path: '/Documents/long.docx', page, blocks: [...blocks, ...blocks], maxPages: 1 });
  expect(long.problems[0]).toContain('maxPages is 1');
});

test('format.text refuses a text found several times, lists the places and changes nothing', async () => {
  await expect(a.exec('format.text', { match: 'Pruning', size: 9 })).rejects.toThrow(/occurs 3 times, so nothing was changed: \(1\) paragraph 1 "Pruning"; \(2\) paragraph 2 .*\(3\) table 1 row 2 column 1/);
  expect((await a.exec('doc.read')).blocks[1].size).toBe(15.5);
  expect(await a.exec('format.text', { match: 'Pruning', table: 1, size: 9 })).toMatchObject({ total: 1, changed: 1, places: [{ table: 1, row: 2, column: 1 }] });
  expect(await a.exec('format.text', { match: 'Pruning', occurrence: 1, italic: true })).toMatchObject({ total: 3, changed: 1, places: [{ paragraph: 1 }] });
  expect(await a.exec('format.text', { match: 'Pruning', all: true, color: '#112233' })).toMatchObject({ total: 3, changed: 3 });
  const read = await a.exec('doc.read');
  expect(read.blocks[1]).toMatchObject({ size: 15.5, italic: true, color: '#112233' });
  await expect(a.exec('format.text', { match: 'Weeks', table: 1, row: 3, bold: true })).rejects.toThrow('not in the place given, but occurs 1 time(s) elsewhere');
});

test('edit.replace changes one occurrence, one place or everything, headers included', async () => {
  await expect(a.exec('edit.replace', { query: 'Pruning', text: 'Trimming', all: false })).rejects.toThrow('occurs 3 times');
  expect(await a.exec('edit.replace', { query: 'Pruning', text: 'Trimming', occurrence: 2 })).toMatchObject({ replaced: 1, total: 3, places: [{ paragraph: 2, now: expect.stringContaining('Trimming starts') }] });
  expect(await a.exec('edit.replace', { query: 'Grafting', text: 'Planting', all: false })).toMatchObject({ replaced: 1 });
  expect(await a.exec('edit.replace', { query: 'Orchard', text: 'Vineyard' })).toMatchObject({ replaced: 2, headersAndFooters: 1 });
  await expect(a.exec('edit.replace', { query: 'absent', text: 'x' })).rejects.toThrow('"absent" is not in the document');
  await a.reopen();
  expect((await a.exec('doc.read')).header).toBe('Vineyard plan');
  expect((await a.exec('doc.read')).blocks[3].cells[2][0]).toBe('Planting');
});

test('table.format reaches the whole table, the header, a row or a column without a cursor', async () => {
  await a.exec('table.format', { table: 1, font: 'Arial', size: 8 });
  await a.exec('table.format', { table: 1, row: 'header', shading: '#1F3A5F', color: 'white' });
  await a.exec('table.format', { table: 1, column: 2, align: 'right', color: '#B91C1C' });
  await a.reopen();
  const { cells } = await a.exec('doc.read', { table: 1 });
  expect(cells.every(c => c.size === 8 && c.font === 'Arial')).toBe(true);
  expect(cells.filter(c => c.row === 1).map(c => c.shading)).toEqual(['#1F3A5F', '#1F3A5F', '#1F3A5F']);
  expect(cells.filter(c => c.column === 2).every(c => c.align === 'right' && c.color === '#B91C1C')).toBe(true);
  expect(cells.find(c => c.row === 2 && c.column === 3)).not.toHaveProperty('color');
  expect((await a.exec('doc.read')).blocks[1].size).toBe(15.5);
});

test('doc.edit keeps the formatting of unchanged words between two changes', async () => {
  await a.exec('doc.edit', { edits: [{ paragraph: 2, text: '**第十五条** 从第 16 天起按第十四条标准的 80% 发放，逾期按第二十二条处理。' }] });
  await a.exec('doc.edit', { edits: [{ paragraph: 2, text: '第十六条 从第 16 天起按第十五条标准的 80% 发放，逾期按第二十三条处理。' }] });
  const block = (await a.exec('doc.read')).blocks[2];
  expect(block.text).toBe('第十六条 从第 16 天起按第十五条标准的 80% 发放，逾期按第二十三条处理。');
  expect(block.mixed.filter(r => r.bold).map(r => r.text)).toEqual(['第十六条']);
});

test('doc.edit changes only what it names, and all of it or nothing', async () => {
  const before = await texts();
  await expect(a.exec('doc.edit', { edits: [{ paragraph: 2, text: 'Broken' }, { table: 1, row: 99, column: 1, text: 'x' }] })).rejects.toThrow(/edits\[1\]: row 99 does not exist.*Nothing was changed/);
  expect(await texts()).toEqual(before);
  await a.exec('doc.edit', { edits: [{ paragraph: 2, text: 'Starts in **February**.', align: 'justify' }, { table: 1, row: 3, column: 3, text: '950', bold: true }] });
  await a.reopen();
  const read = await a.exec('doc.read'), after = read.blocks.map(b => b.text ?? b.cells);
  expect(read.blocks[2]).toMatchObject({ text: 'Starts in February.', align: 'justify' });
  expect(after[3][2]).toEqual(['Grafting', '3', '950']);
  before[2] = after[2]; before[3][2][2] = '950';
  expect(after).toEqual(before);
});

test('rows, columns, blocks and whole paragraphs go in and out in one undo step', async () => {
  const before = await texts();
  await a.exec('table.rows', { table: 1, insertAfter: 1, data: [['Survey', '1', '100']] });
  await a.exec('table.columns', { table: 1, insertAfter: 3, data: [['Owner', 'Lee']] });
  let table = (await texts())[3];
  expect(table.slice(0, 3)).toEqual([['Task', 'Weeks', 'Cost', 'Owner'], ['Survey', '1', '100', 'Lee'], ['Pruning', '6', '1,200', '']]);
  const { cells } = await a.exec('doc.read', { table: 1 });
  expect(cells.find(c => c.text === 'Survey')).not.toHaveProperty('bold');
  await a.exec('table.columns', { table: 1, delete: 'last' });
  await a.exec('table.rows', { table: 1, delete: 2 });
  expect(await texts()).toEqual(before);
  const added = await a.exec('doc.insert', { after: 'Last line.', blocks: [{ type: 'heading', level: 2, text: 'Budget' }, { type: 'table', rows: [['A', 'B'], ['1', '2']] }] });
  expect(added).toMatchObject({ tables: [2] });
  await a.exec('edit.undo');
  expect(await texts()).toEqual(before);
  await a.exec('doc.delete', { paragraph: 2 });
  expect(await texts()).toEqual(before.filter((_, i) => i !== 2));
  await a.exec('doc.delete', { table: 1 });
  expect((await a.exec('doc.read')).tables).toBe(0);
  await expect(a.exec('table.format', { table: 1, bold: true })).rejects.toThrow('no table');
});

test('headers, footers and numbering are written to the file', async () => {
  await a.exec('layout.header_footer', { header: null, footer: '- {page} -', skipFirstPage: true, pageNumberStart: 5 });
  await a.reopen();
  const read = await a.exec('doc.read');
  expect(read).toMatchObject({ footer: '- {page} -', firstPageDifferent: true });
  expect(read.header).toBeUndefined();
  expect(a.open.engine.pageStories.sections[0].pageNumbering).toMatchObject({ start: 5 });
  await expect(a.exec('layout.header_footer', { header: 'ok', footer: { middle: 'x' } })).rejects.toThrow('footer has no field "middle"');
  expect((await a.exec('doc.read')).header).toBeUndefined();
});

test('a header can be added to a document without one', async () => {
  await a.exec('doc.build', { path: '/Documents/plain.docx', blocks: ['Text.'] });
  await a.exec('layout.header_footer', { header: { left: 'Report', right: '{page}/{pages}' } });
  await a.reopen();
  expect((await a.exec('doc.read')).header).toBe('Report\t\t{page}/{pages}');
});

test('tracked changes and comments', async () => {
  await a.exec('review.track', { on: true });
  await a.exec('edit.replace', { query: 'March', text: 'April' });
  const { changes } = await a.exec('review.changes');
  expect(changes.map(c => [c.change, c.text])).toEqual(expect.arrayContaining([['deleted', 'March'], ['inserted', 'April']]));
  await a.exec('review.changes', { action: 'reject' });
  // Only the words that changed are recorded, and formatted text stays whole.
  await a.exec('doc.edit', { edits: [{ paragraph: 2, text: 'Pruning starts in January and ends in April.' }] });
  expect((await a.exec('review.changes')).changes.map(c => c.text)).toEqual(['March', 'April']);
  await a.exec('review.changes', { action: 'reject' });
  await a.exec('doc.edit', { edits: [{ paragraph: 2, text: 'Ends in **May**.' }] });
  await a.exec('review.changes', { action: 'accept' });
  expect((await a.exec('doc.read')).blocks[2]).toMatchObject({ text: 'Ends in May.', mixed: [{ text: 'Ends in ' }, { text: 'May', bold: true }, { text: '.' }] });
  await a.exec('edit.undo', { steps: 2 });
  expect((await texts())[2]).toContain('ends in March.');
  await a.exec('review.track', { on: false });
  const { comments: [comment] } = await a.exec('review.comment', { action: 'add', table: 1, row: 2, column: 3, text: 'Check this price.' });
  expect(comment).toMatchObject({ by: 'Ana', about: '1,200' });
  expect((await a.exec('review.comment', { action: 'reply', id: comment.id, text: 'Done.' })).comments).toHaveLength(2);
  expect((await a.exec('review.comment', { action: 'resolve', id: comment.id })).comments[0].resolved).toBe(true);
  expect((await a.exec('review.comment', { action: 'delete', id: comment.id })).comments).toHaveLength(0);
});

test('merged cells are written, read back, merged and split', async () => {
  await a.exec('doc.build', { path: '/Documents/form.docx', blocks: [{ type: 'table', headerRows: 0, rows: [['Name', { text: '', colSpan: 2 }], [{ text: 'Hours', rowSpan: 2 }, 'Mon', 'Tue'], ['Wed', 'Thu']] }] });
  await a.reopen();
  expect((await texts())[0]).toEqual([['Name', '', '←'], ['Hours', 'Mon', 'Tue'], ['↑', 'Wed', 'Thu']]);
  await a.exec('table.cells', { table: 1, row: 3, column: [2, 3], action: 'merge' });
  expect((await texts())[0][2][2]).toBe('←');
});

test('contents after a page break take one page, and are rebuilt after a heading is added', async () => {
  const { pages } = await a.exec('doc.build', { path: '/Documents/toc.docx', blocks: [{ type: 'title', text: 'Cover' }, { type: 'pageBreak' }, { type: 'toc' }, { type: 'pageBreak' }, { type: 'heading', text: 'One' }, 'Text.', { type: 'heading', text: 'Two' }] });
  expect(pages).toBe(3);
  await a.exec('doc.insert', { at: 'end', blocks: [{ type: 'pageBreak' }, { type: 'heading', text: 'Three' }] });
  expect(await a.exec('doc.update_contents')).toMatchObject({ pages: 4 });
  await a.reopen();
  expect((await texts()).filter(t => /\t\d$/.test(t))).toEqual(['One\t3', 'Two\t3', 'Three\t4']);
});

test('an unknown command names the groups', async () => {
  await expect(a.exec('table.style', {})).rejects.toThrow(/table\.format/);
  expect(a.commands('doc').commands.map(c => c.id)).toEqual(['doc.build', 'doc.read', 'doc.insert', 'doc.edit', 'doc.delete', 'doc.update_contents']);
});
