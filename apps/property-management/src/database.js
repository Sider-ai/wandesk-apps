import { openSpace } from '../../../shared/space.js';

export const model = {
  tables: {
    accounts: 'createdAt updatedAt number name type !active !system !bank role description',
    team: 'createdAt updatedAt name role email phone color',
    owners: 'createdAt updatedAt kind firstName lastName #managementFee agreementStart company',
    properties: 'createdAt updatedAt name type managerId bankAccountId #reserve !active #yearBuilt description !singleUnit',
    units: 'createdAt updatedAt propertyId name #beds #baths #sqft #marketRent',
    tenants: 'createdAt updatedAt firstName lastName company',
    leases: 'createdAt updatedAt #number propertyId unitId type start end #deposit signedOn lateFeesThrough',
    vendors: 'createdAt updatedAt company firstName lastName category accountId insuranceExpires !active',
    work_orders: 'createdAt updatedAt #number title description propertyId unitId vendorId assigneeId status priority dueDate entry requestedBy completedOn #cost',
    tasks: 'createdAt updatedAt #number title kind status priority dueDate assigneeId category propertyId unitId tenantId description ownerId leaseId',
    applicants: 'createdAt updatedAt firstName lastName email phone unitId propertyId status appliedOn moveIn #income employer source',
    events: 'createdAt updatedAt title date start end propertyId notes',
    inspections: 'createdAt updatedAt propertyId unitId type date inspectorId status',
    budgets: 'createdAt updatedAt propertyId #year',
    messages: 'createdAt updatedAt kind subject body propertyId at status',
    transactions: 'createdAt updatedAt kind date memo ref leaseId propertyId unitId method payer bankAccountId dueDate !auto vendorId payee ownerId',
    lines: 'accountId #amount #debit #credit memo',
    tenancies: '',
    allocations: 'transactionId #amount',
    meta: '',
    seq: '',
  },
  children: {
    'transactions.lines': 'lines',
    'leases.tenantIds': 'tenancies',
    'transactions.allocations': 'allocations',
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
