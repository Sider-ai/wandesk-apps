import { openSpace } from '../../../shared/space.js';

export const model = {
  tables: {
    vehicles: 'createdAt updatedAt name vin plate registrationState type fuelType #year make model trim color status groupId ownership operatorId meterUnit #meter meterDate inServiceDate #inServiceMeter #estServiceLifeMonths #estServiceLifeMeter #estResaleValue notes !archived',
    contacts: 'createdAt updatedAt firstName lastName email phone groupId jobTitle employeeNumber startDate !archived #hourlyRate',
    vendors: 'createdAt updatedAt name address phone email website contactName !archived',
    assignments: 'createdAt updatedAt vehicleId contactId start notes end',
    meters: 'createdAt updatedAt vehicleId date #value note !void',
    fuel: 'createdAt updatedAt vehicleId kind date time #meter #volume #price #total fuelType vendorId !partial !reset reference notes by',
    expenses: 'createdAt updatedAt vehicleId date type #amount notes',
    issues: 'createdAt updatedAt #number vehicleId summary description priority status reportedDate reportedBy assigneeId dueDate resolvedAt',
    inspection_forms: 'createdAt updatedAt name description color !archived',
    inspections: 'createdAt updatedAt formId formName vehicleId date startedAt submittedAt by #meter #failed',
    service_tasks: 'createdAt updatedAt name category description !archived',
    service_programs: 'createdAt updatedAt name description !archived',
    reminders: 'createdAt updatedAt vehicleId taskId programId scheduleId #meterInterval lastDate #lastMeter startDate #startMeter',
    renewals: 'createdAt updatedAt kind vehicleId type dueDate notes contactId',
    service_entries: 'createdAt updatedAt vehicleId date startDate #meter vendorId repairClass reference #taxPercent notes',
    work_orders: 'createdAt updatedAt #number vehicleId status repairClass issueDate startDate dueDate assigneeId #meter #taxPercent notes vendorId',
    parts: 'createdAt updatedAt number description category manufacturer mpn unit #unitCost !archived',
    purchase_orders: 'createdAt updatedAt #number vendorId status date expectedDate location #taxPercent #shipping notes',
    comments: 'text body #at',
    items: 'partId taskId name #qty #unitCost',
    results: 'itemId label type value !pass note',
    meta: '',
    seq: '',
  },
  children: {
    'work_orders.lineItems': 'items',
    'service_entries.lineItems': 'items',
    'purchase_orders.items': 'items',
    'inspections.results': 'results',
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
