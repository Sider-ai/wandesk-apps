import { stripTags } from './lib/screen';
import { saveScreen } from './db';

async function act({ loading, choose }, text) {
  if (loading) throw new Error('Phone is busy');
  if (typeof text !== 'string' || !text.trim()) throw new Error('Expected a nonempty action');
  const screen = await choose(text);
  if (!screen) throw new Error('Could not generate the next screen');
  return { screen };
}

export function register(add, change) {
  add('project.overview', 'Check phone readiness and available choices', {}, ({ loading, busy, clock, screen }) =>
    ({ loading, busy, clock, options: screen?.options ?? [] }));
  change('project.save', 'Save the displayed screen to Wandesk KV', {}, async ({ appId, loading, screen }) => {
    if (loading || !screen) throw new Error('Screen is not ready');
    if (!window.wandesk?.kv?.set) throw new Error('Storage unavailable');
    await saveScreen(appId, screen);
    return { saved: true };
  });
  add('query.screen', 'Read the current screen and plain text', {}, ({ screen }) =>
    ({ screen, text: stripTags(screen?.content ?? '') }));
  add('query.options', 'List available follow-up actions', {}, ({ screen }) => ({ options: screen?.options ?? [] }));
  change('view.choose', 'Select a visible option', { index: 'zero-based integer' }, (state, { index }) => {
    if (!Number.isInteger(index) || !state.screen?.options[index]) throw new Error('Invalid option index');
    return act(state, state.screen.options[index].text);
  });
  change('view.action', 'Enter a custom phone action', { text: 'string' }, (state, { text }) => act(state, text));
  change('view.home', 'Open the simulated main menu', {}, state => act(state, 'Return to the main menu'));
  change('call.dial', 'Simulate calling a contact or number', { target: 'string' }, (state, { target }) => {
    if (typeof target !== 'string' || !target.trim()) throw new Error('Expected a call target');
    return act(state, 'Call ' + target.trim());
  });
  change('call.end', 'Simulate hanging up', {}, state => act(state, 'End the call'));
}
