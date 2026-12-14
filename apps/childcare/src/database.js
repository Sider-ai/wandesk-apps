import { openSpace } from '../../../shared/space.js';

export const model = {
  tables: {
    rooms: 'name ageRange #ratio #capacity color #order',
    staff: 'firstName lastName title email phone hireDate !active',
    students: 'firstName lastName preferredName birthday gender status roomId startDate allergies medications dietary conditions address staffNotes',
    guardians: 'firstName lastName relation email phone !canPickup !emergency !primary !billing',
    plans: 'name #amountCents frequency description',
    events: 'title date !allDay kind description start end',
    menus: 'weekStart notes',
    invoices: '#number studentId issueDate dueDate period status createdAt updatedAt',
    payments: 'studentId #amountCents date method reference kind createdAt updatedAt',
    announcements: 'title body author at !pinned',
    threads: 'lastAt lastText lastFrom lastAuthor staffReadAt',
    attendance: 'kind staffId roomId createdAt updatedAt studentId',
    activities: 'type studentId roomId day at by byId createdAt updatedAt note !staffOnly groupId',
    messages: 'studentId at from author text createdAt updatedAt',
    items: 'name description #amountCents #qty #rateCents',
    family: '',
    checkins: 'kind at by note',
    meta: '',
    seq: '',
  },
  children: {
    'invoices.items': 'items',
    'guardians.studentIds': 'family',
    'attendance.events': 'checkins',
  },
  resolve: key => {
    const [, kind, bucket] = key.split(':');
    if (kind !== 'r') return kind;
    const name = bucket.split('_')[0];
    return name.startsWith('tx.') ? 'transactions' : name.replace(/[A-Z]/g, c => '_' + c.toLowerCase());
  },
  preference: key => key.endsWith(':settings'),
};

export const database = openSpace(model);
