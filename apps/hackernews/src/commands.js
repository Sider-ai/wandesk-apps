import { createCommandRegistry } from '../../../shared/command-registry.js';
import * as data from './db';

export function newsCommands(ui) {
  const source = ui.sources[ui.src][0];
  const overview = () => ({ view: ui.view, source, loading: ui.loading, error: ui.err, count: ui.hits.length });
  const key = { storyId: 'string (objectID)' };
  async function story(storyId) {
    const hit = ui.hits.find(h => h.objectID === storyId) ||
      (await data.listFavs()).find(h => h.objectID === storyId);
    if (!hit) throw new Error('Story not found in feed or favorites');
    return hit;
  }
  async function load({ source: name = source }) {
    const index = ui.sources.findIndex(([label]) => label.toLowerCase() === name.toLowerCase());
    if (index < 0) throw new Error('Expected Top, New or Ask');
    const hits = await ui.loadFeed(index);
    if (!hits) throw new Error('Feed request failed or superseded');
    return { source: ui.sources[index][0], hits };
  }
  async function favorites() {
    const hits = await data.listFavs();
    ui.setFavHits(hits);
    ui.setFavs(new Set(hits.map(h => h.objectID)));
    return { hits };
  }
  return { overview, ...createCommandRegistry(add => {
    add('news.overview', 'Inspect the feed and view', {}, overview);
    add('feed.list', 'Read the current headlines and loading state', {}, () => ({ ...overview(), hits: ui.hits }));
    add('feed.load', 'Switch source or refresh headlines', { source: 'Top|New|Ask?' }, load);
    add('story.get', 'Read a headline and discussion link', key, async ({ storyId }) =>
      ({ story: await story(storyId), comments: ui.itemUrl(storyId) }));
    add('story.open', 'Open the original article or HN comments', { ...key, comments: 'boolean?' }, async ({ storyId, comments }) => {
      const hit = await story(storyId);
      const url = (!comments && hit.url) || ui.itemUrl(storyId);
      if (!/^https?:\/\//i.test(url)) throw new Error('Invalid story URL');
      ui.open(url);
      return { url };
    });
    add('story.analyze', 'Read cached analysis or generate it with AI', key, async ({ storyId }) => {
      const saved = (await data.listHistory()).find(h => h.story_id === storyId);
      const analysis = saved?.analysis || await ui.analyzeStory(await story(storyId));
      if (!analysis) throw new Error('Analysis unavailable or in progress');
      ui.setHistory(await data.listHistory());
      return { analysis };
    });
    add('favorite.list', 'List saved headlines', {}, favorites);
    add('favorite.add', 'Save a headline', key, async ({ storyId }) => {
      await data.addFav(await story(storyId));
      return favorites();
    });
    add('favorite.remove', 'Remove a saved headline', key, async ({ storyId }) => {
      if (!storyId) throw new Error('Expected storyId');
      await data.removeFav(storyId);
      return favorites();
    });
    add('history.list', 'List saved analyses', {}, async () => ({ history: await data.listHistory() }));
    add('history.open', 'Expand an analysis in history', key, async ({ storyId }) => {
      const history = await data.listHistory();
      const row = history.find(h => h.story_id === storyId);
      if (!row) throw new Error('Analysis not found');
      ui.setHistory(history);
      ui.showView('history');
      ui.setOpenHist(storyId);
      return { row };
    });
    add('view.show', 'Show headlines, favorites or analysis history', { view: 'list|fav|history' }, ({ view }) => {
      if (view === 'list') return load({});
      if (!['fav', 'history'].includes(view)) throw new Error('Invalid view');
      ui.showView(view);
      return { view };
    });
  }) };
}
