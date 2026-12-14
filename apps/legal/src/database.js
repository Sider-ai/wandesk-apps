import { openSpace } from '../../../shared/space.js';

export const model = {
  tables: {
    users: 'name role #rateCents color #targetHours email !active createdAt',
    contacts: 'type firstName lastName createdAt companyName website jobTitle companyId',
    matters: '#number clientId description practiceAreaId stageId status openDate closedDate pendingDate responsibleId originatingId staffId clientRef location solDate !solSatisfied #trustMinimumCents createdAt displayNumber',
    activities: 'kind date userId matterId categoryId description #minutes #rateCents !billable createdAt #amountCents billId #qty #priceCents',
    bills: '#number matterId clientId issueDate dueDate status #taxRate taxName !taxExpenses message periodFrom periodTo sentAt createdAt',
    payments: 'date billId matterId contactId #amountCents method reference accountId createdAt',
    transactions: 'accountId type date #amountCents matterId contactId description paymentId billId createdAt method reference payee',
    accounts: 'name type institution last4 #openingBalanceCents !isDefault createdAt',
    tasks: 'name description matterId assigneeId dueDate priority !done createdAt completedAt',
    events: 'title kind date !allDay start end matterId location description #reminder createdAt',
    notes: 'matterId subject body date authorId createdAt',
    communications: 'kind subject date time matterId toUserId fromUserId #minutes body createdAt contactId direction',
    documents: 'matterId name category folder description authorId createdAt',
    task_lists: 'name practiceAreaId createdAt',
    templates: 'name category body createdAt',
    lines: 'activityId description #qty #rateCents #amountCents',
    files: 'name path #size',
    meta: '',
    seq: '',
  },
  children: {
    'bills.lines': 'lines',
    'documents.file': 'files',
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
