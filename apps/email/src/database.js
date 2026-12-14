import { openSpace } from '../../../shared/space.js';

export const model = {
  tables: {
    flagSets: '',
    flags: 'messageId #changed',
    snoozes: '#until path name day !previews',
    origins: 'box path day',
    awakened: '#at path',
  },
  children: {
    'flagSets.entries': 'flags',
    'snoozes.from': 'origins',
  },
  maps: { 'flagSets.entries':['messageId','changed'] },
  ids: { flags:'messageId' },
  resolve: key => key.startsWith('snooze:') ? 'snoozes' : key.startsWith('woken:') ? 'awakened' : 'flagSets',
  preference: () => false,
};

export const database = openSpace(model);
