import { lookupHexagram, trigramPair, shakeOnce, TRIGRAM_NAMES } from './lib/yijing';

export function register(add, change) {
  add('project.overview', 'Inspect the current phase and hexagram', {}, ({ phase, question, hexName, tone }) =>
    ({ phase, question, hexName, tone }));
  change('project.save', 'Back up the completed cast and question to Wandesk KV', {}, async ({ phase, cast }) => {
    if (phase !== 'done') throw new Error('Complete a cast first');
    await window.wandesk.kv.set('lastCast', cast);
    return { saved: true };
  });
  add('query.saved', 'Read the explicit cloud backup', {}, async () =>
    ({ cast: await window.wandesk.kv.get('lastCast') ?? null }));
  add('query.reading', 'Read the current question and interpretation', {}, ({ cast }) =>
    ({ question: cast.question, reading: cast.reading }));
  add('chart.current', 'Inspect the displayed chart from top to bottom', {}, ({ cast, coins, castIdx }) =>
    ({ ...cast, coins, castIdx }));
  add('chart.lookup', 'Identify a hexagram without casting', { lines: 'six bits, bottom first' }, (_, { lines }) => {
    if (!Array.isArray(lines) || lines.length !== 6 || !Array.from(lines).every(v => v === 0 || v === 1))
      throw new Error('Expected six binary lines');
    const pair = trigramPair(lines);
    return { hexName: lookupHexagram(lines), pair, upper: TRIGRAM_NAMES[pair.upper], lower: TRIGRAM_NAMES[pair.lower] };
  });
  add('chart.toss', 'Toss three coins for one independent line', {}, () => shakeOnce());
  change('chart.cast', 'Cast six lines and await the interpretation', { question: 'nonempty string' },
    async ({ busy, divine }, { question }) => {
      if (busy) throw new Error('Cast in progress');
      if (typeof question !== 'string' || !question.trim()) throw new Error('Expected a question');
      return divine(question);
    });
  change('view.reset', 'Clear the local cast and return to the question form', {}, ({ busy, restart }) => {
    if (busy) throw new Error('Cast in progress');
    restart();
    return { phase: 'idle' };
  });
}
