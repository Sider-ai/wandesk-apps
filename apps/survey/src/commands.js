import { createCommandRegistry } from '../../../shared/command-registry.js';
import {
  makeSurvey,
  makePage,
  makeQuestion,
  makeChoice,
  normalizeQuestion,
  TYPE_BY_ID,
  findQuestion,
} from './model/survey.js';
import * as edit from './model/edit.js';
import { toCsv, toJson } from './analysis/export.js';

function page(doc, id) {
  const target = doc.pages.find(p => p.id === id);
  if (!target) throw new Error('Unknown page');
  return target;
}

function question(doc, id) {
  const target = findQuestion(doc, id);
  if (!target) throw new Error('Unknown question');
  return target.question;
}

function buildQuestion({ type = 'single', choices, ...patch }) {
  if (!Object.hasOwn(TYPE_BY_ID, type)) throw new Error('Unknown question type');
  const q = makeQuestion(type);
  if (choices) {
    if (!q.choices || !Array.isArray(choices)) throw new Error('Expected a choice question and an array of labels');
    q.choices = choices.map(label => makeChoice(label));
  }
  return normalizeQuestion({ ...q, ...patch, id: q.id, type });
}

export function createCommands({ ui, backend, route }) {
  const { repo } = ui;
  const refreshHome = () => {
    if (route().name === 'home') ui.refreshRoute();
  };
  const overview = () => {
    const { sid, step } = route();
    const s = ui.sessions.get(sid);
    return { surveyId: sid ?? null, view: step ?? 'home', dirty: !!s?.dirty, canUndo: !!s?.canUndo, canRedo: !!s?.canRedo };
  };
  const session = (surveyId = route().sid) => {
    if (!/^[a-z0-9]{6,32}$/i.test(surveyId ?? '')) throw new Error('Specify a surveyId or open a survey');
    return ui.session(surveyId);
  };
  const saveToCloud = async () => {
    await Promise.all([...ui.sessions.values()].map(s => s.flush()));
    return true;
  };
  const undo = async ({ surveyId } = {}) => ({ changed: (await session(surveyId)).undo() });
  const redo = async ({ surveyId } = {}) => ({ changed: (await session(surveyId)).redo() });
  const target = { surveyId: 'string? defaults to current' };
  const text = { title: 'string?', description: 'string?' };
  const pageId = { pageId: 'string' };
  const questionId = { questionId: 'string' };
  const definition = { type: Object.keys(TYPE_BY_ID).join('|'), ...text, required: 'boolean?', choices: 'string[]?' };
  const details = args =>
    Object.fromEntries(
      Object.keys(text)
        .filter(k => typeof args[k] === 'string')
        .map(k => [k, args[k]]),
    );
  return {
    ui,
    backend,
    overview,
    saveToCloud,
    undo,
    redo,
    ...createCommandRegistry(add => {
      const onSurvey = (id, summary, args, run) =>
        add(id, summary, { ...target, ...args }, async args => run(await session(args.surveyId), args));
      add('project.overview', 'Inspect active survey and edit history', {}, overview);
      add('project.save', 'Flush all open survey sessions', {}, async () => ({ saved: await saveToCloud() }));
      add('history.undo', 'Undo a survey edit', target, undo);
      add('history.redo', 'Redo a survey edit', target, redo);
      add('survey.list', 'List survey metadata keyed by ID', {}, async () => ({ surveys: await repo.loadIndex() }));
      add(
        'survey.create',
        'Create a draft with one page and optional questions',
        { ...text, folder: 'string?', questions: 'question.add definitions[]?' },
        async args => {
          const doc = makeSurvey({
            ...details(args),
            pages: [makePage({ questions: (args.questions ?? []).map(buildQuestion) })],
          });
          const survey = await repo.createSurvey(doc, { folder: args.folder });
          refreshHome();
          return { surveyId: survey.id, pageId: survey.pages[0].id, questionIds: survey.pages[0].questions.map(q => q.id) };
        },
      );
      onSurvey('survey.get', 'Read the latest editable survey', {}, s => ({ survey: structuredClone(s.survey) }));
      onSurvey('survey.update', 'Change title or description', text, (s, args) => {
        s.apply(doc => edit.setSurvey(doc, details(args)));
      });
      onSurvey('survey.duplicate', 'Copy a survey without responses', {}, async s => {
        await s.flush();
        const copy = await repo.duplicateSurvey(s.survey.id);
        refreshHome();
        return { surveyId: copy.id };
      });
      add('survey.delete', 'Delete a survey and its collectors', { surveyId: 'string' }, async ({ surveyId }) => {
        if (!surveyId || !Object.hasOwn(await repo.loadIndex(), surveyId)) throw new Error('Unknown survey');
        await ui.sessions.get(surveyId)?.flush();
        await ui.responses.forget(surveyId);
        await repo.deleteSurvey(surveyId);
        ui.sessions.delete(surveyId);
        ui.surveyDeleted(surveyId);
        if (route().sid === surveyId) ui.go('/');
        else refreshHome();
      });
      onSurvey('page.add', 'Insert a page or append by default', { ...text, index: 'number?' }, (s, args) => {
        const p = makePage(details(args));
        s.apply(doc => edit.addPage(doc, args.index, p).survey);
        return { pageId: p.id };
      });
      onSurvey('page.update', 'Change page title or description', { ...pageId, ...text }, (s, args) => {
        page(s.survey, args.pageId);
        s.apply(doc => edit.updatePage(doc, args.pageId, details(args)));
      });
      onSurvey('page.delete', 'Remove a page or clear the sole page', pageId, (s, { pageId }) => {
        page(s.survey, pageId);
        s.apply(doc => edit.removePage(doc, pageId));
      });
      onSurvey(
        'question.add',
        'Insert a question on a page',
        { ...pageId, ...definition, index: 'number?' },
        (s, { pageId, index, surveyId, ...args }) => {
          page(s.survey, pageId);
          const q = buildQuestion(args);
          s.apply(doc => edit.addQuestion(doc, pageId, index, q));
          return { questionId: q.id };
        },
      );
      onSurvey(
        'question.update',
        'Change settings while retaining type and ID',
        { ...questionId, patch: 'question properties' },
        (s, { questionId, patch }) => {
          const q = question(s.survey, questionId);
          const next = normalizeQuestion({ ...q, ...patch, id: q.id, type: q.type });
          s.apply(doc => edit.updateQuestion(doc, questionId, () => next));
        },
      );
      onSurvey(
        'question.move',
        'Move to a zero-based page position',
        { ...questionId, ...pageId, index: 'number' },
        (s, { questionId, pageId, index }) => {
          question(s.survey, questionId);
          page(s.survey, pageId);
          s.apply(doc => edit.moveQuestion(doc, questionId, pageId, index));
        },
      );
      onSurvey('question.delete', 'Remove a question', questionId, (s, { questionId }) => {
        question(s.survey, questionId);
        s.apply(doc => edit.removeQuestion(doc, questionId));
      });
      add('view.home', 'Return to surveys', {}, () => ui.go('/'));
      onSurvey(
        'view.open',
        'Open the editor or analysis',
        { view: 'design|analyze|analyze/responses' },
        (s, { view = 'design' }) => {
          if (!['design', 'analyze', 'analyze/responses'].includes(view)) throw new Error('Invalid view');
          ui.go('/s/' + s.survey.id + '/' + view);
        },
      );
      onSurvey(
        'view.preview',
        'Preview the live draft',
        { startPage: 'zero-based number?' },
        async (s, { startPage = 0 }) => {
          if (!s.survey.pages[startPage]) throw new Error('Invalid page index');
          const { openPreview } = await import('./views/preview.js');
          openPreview(s.survey, { startPage });
        },
      );
      onSurvey('response.list', 'Sync and list responses', {}, async s => ({
        responses: await ui.responses.sync(s.survey.id, { full: true }),
      }));
      for (const [format, convert] of [
        ['csv', toCsv],
        ['json', toJson],
      ]) {
        onSurvey('export.' + format, 'Export responses as ' + format.toUpperCase() + ' text', {}, async s => {
          const id = s.survey.id;
          const rows = await ui.responses.sync(id, { full: true });
          return { [format]: convert(s.survey, rows, await repo.loadCollectors(id)) };
        });
      }
    }),
  };
}
