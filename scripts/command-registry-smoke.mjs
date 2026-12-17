import assert from 'node:assert/strict';
const load = path => import('../apps/' + path + '.js');
async function registry(name, ...args) {
  const a = (await load(name + '/src/commands')).createCommands(...args);
  const { groups, total } = a.commands();
  const all = a.commands('*').commands;
  assert.equal(all.length, total);
  assert(all.every(c => c.summary && c.args && c.group && c.id));
  assert.deepEqual(all, a.commands('all').commands);
  assert.deepEqual(Object.values(groups).flat().sort(), all.map(c => c.id).sort());
  const keys = Object.keys(groups).slice(0, 2);
  assert.equal(a.commands(keys.join(', ')).commands.length, keys.flatMap(k => groups[k]).length);
  for (const c of all) {
    assert(a.commands(c.group).commands.some(d => d.id === c.id));
    for (const q of [c.id, c.summary, ...Object.keys(c.args)])
      if (!groups[q.toLowerCase()] && !q.includes(','))
        assert(
          a.commands(q).commands.some(d => d.id === c.id),
          q,
        );
  }
  await assert.rejects(a.exec('project.overviw'), /project.overview/);
  console.log(name, total);
  return a;
}
// Exercise real stores and models without accessing a user account.
const { createDraftStore } = await load('email/src/lib/drafts');
const m = new Map();
const email = await registry('email', {
  ui: { draftsChanged() {}, discardOpenDraft() {} },
  drafts: createDraftStore('test', { getItem: k => m.get(k), setItem: (k, v) => m.set(k, v) }),
});
const { draftId } = await email.exec('draft.create', { subject: 'test' });
await email.exec('draft.update', { draftId, body: 'hello' });
assert.equal((await email.exec('draft.get', { draftId })).draft.body, 'hello');
await email.exec('draft.delete', { draftId });
assert.equal(email.drafts.count, 0);
let joined;
const meetings = await registry('meetings', { openPrejoin: opts => (joined = opts) }, () => null);
const { url, code } = await meetings.exec('link.create');
await meetings.exec('meeting.prejoin', { code: url });
assert.equal(joined.code, code);
const { Store } = await load('records/src/data/store');
const { memoryBackend, memoryKv } = await load('records/src/data/backend');
const store = new Store({ backend: memoryBackend(), kv: memoryKv() });
await store.init();
const records = await registry('records', {
  store,
  ui: {
    async navigate(id) {
      this.page = await store.openBase(id);
    },
  },
});
const { tables, baseId } = await records.exec('base.create', { name: 'Test' });
const tableId = tables[0].id;
const { fieldId } = await records.exec('field.create', { tableId, name: 'Amount', type: 'number' });
const { ids } = await records.exec('record.create', { tableId, cellsList: [{ [fieldId]: 100 }] });
await records.exec('record.setCell', { tableId, fieldId, recordId: ids[0], value: 200 });
await records.exec('history.undo');
assert.match((await records.exec('export.csv', { tableId })).csv, /100/);
await records.exec('history.redo');
assert.match((await records.exec('export.csv', { tableId })).csv, /200/);
await records.exec('project.save');
assert.equal(records.base.id, baseId);
const { createSession } = await load('survey/src/data/session');
const { normalizeSurvey } = await load('survey/src/model/survey');
const sessions = new Map();
const repo = {
  async createSurvey(doc) {
    const survey = normalizeSurvey(doc);
    sessions.set(survey.id, createSession({ survey, repo }));
    return survey;
  },
  async saveSurvey() {},
  async loadCollectors() {
    return {};
  },
};
const survey = await registry('survey', {
  ui: { repo, sessions, session: id => sessions.get(id), responses: { sync: async () => [] } },
  route: () => ({}),
});
const { surveyId, pageId } = await survey.exec('survey.create', {
  questions: [{ title: 'When?', choices: ['Now', 'Later'] }],
});
await survey.exec('question.add', { surveyId, pageId, type: 'text', title: 'Name' });
await survey.exec('history.undo', { surveyId });
assert.equal(sessions.get(surveyId).survey.pages[0].questions.length, 1);
await survey.exec('history.redo', { surveyId });
assert.match((await survey.exec('export.csv', { surveyId })).csv, /Name/);
await survey.exec('project.save');
console.log('smoke passed');
