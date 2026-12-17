import { createCommandRegistry } from '../../../shared/command-registry.js';
import * as data from './db';
import { FONT_SIZES } from './lib/story';

export function readerCommands(appId, rd) {
  const overview = () => ({
    view: rd.view, busy: rd.busy, books: rd.books.length, theme: rd.theme, fontStep: rd.fontStep,
    book: rd.view === 'reader' ? rd.book : null, error: rd.error,
  });
  function idle() {
    if (rd.busy) throw new Error('Story generation in progress');
  }
  function current() {
    idle();
    if (rd.view !== 'reader' || !rd.book || !rd.pages.length) throw new Error('Open a book first');
    return { book: rd.book, pages: rd.pages, choices: rd.choices };
  }
  async function find(bookId) {
    const book = (await data.loadBooks(appId)).find(b => b.id === bookId);
    if (!book) throw new Error('Book not found');
    return book;
  }
  async function generated(result) {
    const turn = await result;
    if (!turn) throw new Error('Could not generate story turn');
    return turn;
  }
  return { overview, ...createCommandRegistry(add => {
    add('reader.overview', 'Inspect the current reading session', {}, overview);
    add('book.list', 'List saved stories', {}, async () => ({ books: await data.loadBooks(appId) }));
    add('book.start', 'Generate and save an opening page with AI', { premise: 'string', title: 'string?' }, ({ premise, title }) => {
      idle();
      if (!premise?.trim()) throw new Error('Premise required');
      return generated(rd.startBook(premise, title?.trim()));
    });
    add('book.open', 'Resume a saved story with its pages', { bookId: 'number' }, async ({ bookId }) => {
      idle();
      return rd.openBook(await find(bookId));
    });
    add('book.delete', 'Permanently delete a story and its pages', { bookId: 'number' }, async ({ bookId }) => {
      idle();
      await find(bookId);
      await data.deleteBook(appId, bookId);
      if (rd.book?.id === bookId) rd.setView('shelf');
      await rd.loadShelf();
      return { bookId };
    });
    add('reading.current', 'Read all pages and pending choices', {}, current);
    add('reading.advance', 'Continue with a choice or custom action using AI', { action: 'string' }, ({ action }) => {
      current();
      if (rd.ended || !action?.trim()) throw new Error('Expected an ongoing story and an action');
      return generated(rd.advance(action));
    });
    add('reading.resume', 'Recover missing choices using AI', {}, () => {
      current();
      if (!rd.awaitingResume) throw new Error('No missing choices');
      return generated(rd.resumeChoices());
    });
    add('view.shelf', 'Return to the bookshelf', {}, () => {
      idle();
      rd.setComposing(false);
      rd.setView('shelf');
      return { view: 'shelf' };
    });
    add('view.style', 'Set paper theme and font size', { theme: 'day|night?', fontStep: '0|1|2?' },
      ({ theme = rd.theme, fontStep = rd.fontStep }) => {
        current();
        if (!['day', 'night'].includes(theme) || !Number.isInteger(fontStep) || !FONT_SIZES[fontStep])
          throw new Error('Invalid reader style');
        rd.setTheme(theme);
        rd.setFontStep(fontStep);
        return { theme, fontStep, pixels: FONT_SIZES[fontStep] };
      });
  }) };
}
