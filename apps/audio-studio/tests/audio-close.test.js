import { expect, test, vi } from 'vitest';
import { App } from '../src/app.js';
import { fileStatus } from '../src/panels/files.js';
import { recordingName } from '../src/record/take.js';

const dictionaries = import.meta.glob('../locales/*.json', { eager: true, import: 'default' });

test('the files menu and save errors are translated, including selection counts', () => {
  const labels = [
    'Open in Editor', 'Insert into Multitrack Session', 'Insert {0} Files into Multitrack Session',
    'Send to Batch Process', 'Reveal in Media Browser', 'Close Others', 'Close {0} Files',
    'Close {0} Selected Files', 'Saving this file', 'Save failed',
    '"{0}" could not be saved to Wandesk ({1}).',
  ];
  const variables = (text) => (text.match(/\{\d+\}/g) || []).sort();
  for (const lang of ['zh-CN', 'zh-TW', 'de', 'es', 'fr', 'ja', 'ko', 'pt', 'ru']) {
    const dict = dictionaries[`../locales/${lang}.json`];
    for (const label of labels) {
      expect(dict[label], lang).toBeTruthy();
      expect(dict[label], lang).not.toBe(label);
      expect(variables(dict[label]), lang).toEqual(variables(label));
    }
  }
});

test('the recording name uses a localized prefix and contains seconds', () => {
  expect(recordingName(new Date(2026, 11, 17, 14, 50, 55), '录音')).toBe('录音 2026-12-17 14.50.55');
});

test('a close waits for the first upload even if Undo made the file look clean', async () => {
  const upload = Promise.withResolvers();
  const doc = { dirty: false, writing: upload.promise };
  const app = { syncDocument: vi.fn() };
  expect(fileStatus(doc).id).toBe('saving');
  const done = App.prototype.flushDocument.call(app, doc);
  upload.resolve(false);
  expect(await done).toBe(false);
  expect(app.syncDocument).not.toHaveBeenCalled();
});

test('edits made during upload get one follow-up write before close', async () => {
  const doc = { dirty: true, writing: Promise.resolve(true) };
  const app = { syncDocument: vi.fn(async () => { doc.dirty = false; return true; }) };
  expect(await App.prototype.flushDocument.call(app, doc)).toBe(true);
  expect(app.syncDocument).toHaveBeenCalledTimes(1);
});

test('an unresolved dirty state keeps the document open without an upload loop', async () => {
  const app = { syncDocument: vi.fn().mockResolvedValueOnce(true).mockResolvedValue(false) };
  expect(await App.prototype.flushDocument.call(app, { dirty: true })).toBe(false);
  expect(app.syncDocument).toHaveBeenCalledTimes(1);
});

test('a failed upload keeps the open recording available for retry', async () => {
  const doc = { dirty: true, writing: Promise.resolve(false) };
  const app = { documents: [doc], flushDocument: App.prototype.flushDocument };
  expect(await App.prototype.closeDocument.call(app, doc)).toBe(false);
  expect(app.documents).toEqual([doc]);
});
