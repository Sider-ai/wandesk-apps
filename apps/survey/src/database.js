import { openSpace } from '../../../shared/space.js';

export const model = {
  tables: {
    catalog: '',
    entries: 'entryKey title status folder #questions #pages #responses #collectors #createdAt #updatedAt #publishedAt',
    folderList: '',
    folders: 'entryKey name #at',
    channels: '',
    collectors: 'entryKey name status type #createdAt',
    surveys: 'title description #createdAt #updatedAt',
    pages: 'title description !randomize',
    questions: 'type title description !required #scale #min #max #step',
    choices: 'label #weight',
    responses: 'collectorId #startedAt #submittedAt status',
    answers: 'questionId value',
  },
  children: {
    'catalog.rows': 'entries',
    'folderList.rows': 'folders',
    'channels.rows': 'collectors',
    'surveys.pages': 'pages',
    'pages.questions': 'questions',
    'questions.choices': 'choices',
    'questions.rows': 'choices',
    'questions.columns': 'choices',
    'responses.answers': 'answers',
  },
  dictionaries: { catalog:'entryKey', folderList:'entryKey', channels:'entryKey' },
  ids: { entries:'entryKey', folders:'entryKey', answers:'questionId' },
  maps: { 'responses.answers': ['questionId','value'] },
  resolve: key => key.startsWith('surveys/') ? 'surveys' : key.startsWith('svw:r:') ? 'responses'
    : ({ index:'catalog', folders:'folderList', collectors:'channels' })[key.split(':')[1]],
  preference: key => key === 'sv:settings',
};

export const database = openSpace(model);
