import assert from 'node:assert/strict';
// Run only with the platform's isolated Miniflare fixture. The fixture supplies
// an authenticated session and local D1, R2, Wandesk DO and Space DO bindings.
import { readFile } from 'node:fs/promises';
const app = (file) => import(new URL('../apps/' + file, import.meta.url));
export async function verify({ req, cookie, db, tools, r2 }) {
  const original = ['wandesk', 'window', 'BroadcastChannel'].map((key) => [
    key,
    Object.getOwnPropertyDescriptor(globalThis, key),
  ]);
  try {
    const checked = new Map();
    const post = async (path, data, grant) => {
      const resp = await req('/api/desktop/' + path, {
        method: 'POST',
        cookie,
        data,
        headers: { 'x-app-grant': grant || '' },
      });
      const r = await resp.json();
      if (!resp.ok)
        throw Object.assign(new Error(resp.status + ' ' + JSON.stringify(r)), { status: resp.status });
      return r;
    };
    async function connect(id) {
      // Unlisted development builds are registered only in this test database.
      await db
        .prepare(
          "INSERT OR IGNORE INTO apps(id,manifest,listing_status,created_at,updated_at) VALUES(?, '{}','listed',0,0)",
        )
        .bind(id)
        .run();
      await post('store/install', { app_id: id });
      const { grant, profile } = await post('app-auth', { app: id, action: 'approve', database: true });
      const send = (data) => post('apps/' + id + '/db', data, grant);
      const sdk = {
        send,
        db: { transaction: (operations) => send({ action: 'transaction', operations }) },
        auth: { getUser: async () => profile },
        kv: {
          get: async (k) => (await post('kv/get', { scope: id, keys: [k] })).values[0],
          set: async (key, value) => {
            const res = await req('/api/desktop/kv/set', {
              method: 'PUT',
              cookie,
              data: { scope: id, key, value },
            });
            assert.equal(res.status, 200);
          },
        },
      };
      const file = (op, path, opts = {}) =>
        req('/api/desktop/fs/' + op + '?path=' + encodeURIComponent('/Documents/' + id + '/' + path), {
          cookie,
          ...opts,
        });
      sdk.fs = {
        write: async (path, data) => {
          const resp = await file('write', path, {
            method: 'PUT',
            rawBody: typeof data === 'string' ? data : await new Blob([data]).arrayBuffer(),
          });
          assert.equal(resp.status, 200);
          return resp.json();
        },
        read: async (path) => {
          const resp = await file('read', path);
          if (!resp.ok) throw Object.assign(Error('not found'), { status: resp.status });
          return resp.blob();
        },
        stat: async (path) => {
          const resp = await file('stat', path);
          if (!resp.ok) throw Object.assign(Error('not found'), { status: resp.status });
          return resp.json();
        },
        readdir: async (path) => (await (await file('list', path)).json()).items || [],
      };
      if (globalThis.window) window.wandesk = sdk;
      globalThis.wandesk = sdk;
      if (!checked.has(id)) {
        const dir = new URL('../apps/' + id + '/dist-wandesk/', import.meta.url);
        const { release } = JSON.parse(await readFile(new URL('.release.json', dir)));
        const base = 'desktop-apps/' + id + '/';
        for (const file of ['APP.md', 'help/database.md', 'help/index.json']) {
          await r2.put(base + 'releases/' + release + '/' + file, await readFile(new URL(file, dir)));
        }
        await r2.put(base + 'current', release);
        const result = await tools.execute(
          { name: 'app_help', call_id: crypto.randomUUID(), arguments: { app_id: id, topic: 'database' } },
          { signal: new AbortController().signal },
        );
        const manual = JSON.parse(result.output);
        checked.set(id, manual.doc?.match(/~~~sql\s+(.+)\n/)[1]);
        assert.ok(manual.doc?.includes(id + '__'), id + ' ' + JSON.stringify(manual.error));
      }
      return sdk;
    }
    const sql = async (sql, params = []) =>
      JSON.parse(
        (
          await tools.execute(
            { name: 'db_sql', call_id: crypto.randomUUID(), arguments: { sql, params } },
            { signal: new AbortController().signal },
          )
        ).output,
      ).results[0].rows;
    await connect('crm');
    const { Store } = await app('crm/src/lib/store.js');
    const first = new Store();
    await first.init();
    assert.equal(first.companies.length, 0);
    const co = await first.addCompany({ name: 'Test company' });
    const ct = await first.addContact({ name: 'Test contact', companyId: co.id, email: 'test@example.test' });
    const deal = await first.addDeal({ name: 'Offer', contactId: ct.id, companyId: co.id, value: 400 });
    assert.equal(first.offline.queued, 0);
    assert.deepEqual(
      await sql(
        'SELECT sum(d.value) FROM crm__deals d JOIN crm__deal_contacts c ON c.parentRecordId=d.recordId WHERE c.contactId=?',
        [ct.id],
      ),
      [[400]],
    );
    const second = new Store();
    await second.init();
    assert.deepEqual(second.deals, first.deals);
    const entry = await second.deleteCompany(co.id);
    await second.restoreTrash(entry.id);
    const third = new Store();
    await third.init();
    assert.equal(third.contacts[0].companyId, co.id);
    await third.updateDeal(deal.id, { value: 800 });
    await first.updateDeal(deal.id, { value: 300 });
    assert.equal(first.offline.queued, 1);
    assert.equal((await first.syncNow()).conflicts.length, 1);
    const dbApi = wandesk.db;
    wandesk.db = {
      transaction: async () => {
        throw Error('offline');
      },
    };
    await third.addTask({ title: 'offline task' });
    assert.equal(third.offline.queued, 1);
    wandesk.db = dbApi;
    await third.syncNow();
    const fourth = new Store();
    await fourth.init();
    assert.equal(fourth.tasks[0].title, 'offline task');
    assert.equal(fourth.deals[0].value, 800);
    console.log('CRM PASS');

    const store = async (id) => {
      await connect(id);
      const { store } = await app(id + '/src/lib/store.js');
      await store.init();
      return store;
    };
    const inv = await store('inventory');
    const product = await inv.addProduct({ name: 'Sample', sku: 'ITEM1', quantity: 12, cost: 1 });
    assert.deepEqual(await sql('SELECT qty FROM inventory__stock'), [[12]]);
    await inv.init();
    assert.equal(inv.products[0].quantity, 12);
    console.log('inventory PASS');
    const expense = await store('expense');
    const e = await expense.addExpense({ merchant: 'Test', date: '2026-12-01', amount: 12.34 });
    await expense.updateExpense(e.id, { date: '2027-01-01' });
    assert.deepEqual(await sql('SELECT date,amount FROM expense__expenses'), [['2027-01-01', 12.34]]);
    console.log('expense PASS');
    const invoice = await store('invoicing');
    const client = await invoice.addClient({ name: 'Company' });
    await invoice.saveDoc({
      id: 'doc1',
      kind: 'invoice',
      number: 'T1',
      issueDate: '2026-12-01',
      currency: 'USD',
      clientId: client.id,
      items: [{ name: 'Hour', qty: 1, rate: 20 }],
      payments: [],
    });
    await invoice.init();
    assert.equal(invoice.docs().length, 1);
    console.log('invoicing PASS');
    const time = await store('time-tracking');
    const c = await time.addClient({ name: 'Customer' });
    const pr = await time.addProject({ name: 'Test', clientId: c.id });
    await time.addEntry({ date: '2026-12-01', projectId: pr.id, seconds: 3660 });
    assert.deepEqual(await sql('SELECT seconds FROM "time-tracking__entries"'), [[3660]]);
    console.log('time PASS');
    const pos = await store('pos');
    const item = await pos.addProduct({ name: 'Item', price: 5, trackStock: true, stock: 6 });
    const sale = await pos.completeSale({
      lines: [{ name: 'Item', productId: item.id, qty: 2, unitPrice: 5 }],
      payment: { method: 'cash', tendered: 10 },
    });
    assert.deepEqual(await sql('SELECT total FROM pos__sales'), [[10]]);
    assert.deepEqual(await sql('SELECT stock FROM pos__products'), [[4]]);
    // Inject a stale revision at the end of the real Worker transaction.
    // Stock, receipt and settlement must roll back as a unit.
    const transport = wandesk.db.transaction;
    let tested = false;
    wandesk.db.transaction = (operations) => {
      if (operations.some((op) => op.table === 'sales' && op.action === 'update')) {
        assert.ok(operations.some((op) => op.table === 'products' && op.action === 'update'));
        tested = true;
        return transport([...operations, { action: 'check', table: 'products', id: 999999, revision: 1 }]);
      }
      return transport(operations);
    };
    await assert.rejects(pos.voidSale(sale.id, sale.date), { status: 409 });
    wandesk.db.transaction = transport;
    assert.ok(tested);
    assert.deepEqual(await sql('SELECT stock FROM pos__products'), [[4]]);
    assert.deepEqual(await sql('SELECT voidedAt FROM pos__sales'), [[null]]);
    await pos.voidSale(sale.id, sale.date);
    assert.deepEqual(await sql('SELECT stock FROM pos__products'), [[6]]);
    console.log('pos PASS');
    await new Promise((r) => setTimeout(r, 120));
    await connect('accounting');
    const { database: books } = await app('accounting/src/database.js');
    const { Sync } = await app('accounting/src/lib/sync.js');
    const { openCache } = await app('accounting/src/lib/idb.js');
    const sync = new Sync({
      kv: books,
      cache: await openCache('local-test'),
      prefixes: ['t', 'a'],
      singles: ['settings'],
    });
    await sync.start();
    const journal = {
      id: 'j1',
      type: 'journal',
      date: '2026-12-01',
      lines: [
        { accountId: 'a1', amount: 500 },
        { accountId: 'a2', amount: -500 },
      ],
    };
    sync.put('t:j1', journal);
    await sync.flush();
    assert.deepEqual(await books.get('t:j1'), journal);
    assert.deepEqual(await sql('SELECT SUM(amount),count(*) FROM accounting__lines'), [[0, 2]]);
    console.log('accounting PASS');
    globalThis.window = new EventTarget();
    globalThis.BroadcastChannel = undefined;
    const contacts = await storeContacts();
    async function storeContacts() {
      await connect('contacts');
      const { store } = await app('contacts/src/store.js');
      await store.load();
      await store.save({
        id: 'c1',
        firstName: 'Test',
        company: 'Company',
        emails: [{ label: 'Work', value: 'test@example.test' }],
      });
      await store.reload();
      assert.equal(store.get('c1').emails[0].value, 'test@example.test');
      return store;
    }
    // Only a confirmed, unambiguous address can identify one person across apps.
    const dealValueByBilling = (email) =>
      sql(
        `WITH matched AS (
          SELECT c.recordId
          FROM crm__contacts c
          WHERE c.email = ?1
            AND (SELECT COUNT(*) FROM crm__contacts WHERE email = ?1) = 1
            AND (SELECT COUNT(DISTINCT parentRecordId) FROM contacts__emails WHERE value = ?1) = 1
        )
        SELECT d.billing, SUM(d.value)
        FROM crm__deals d JOIN matched m ON m.recordId = d.contactId
        GROUP BY d.billing`,
        [email],
      );
    const confirmed = await dealValueByBilling('test@example.test');
    assert.equal(confirmed.length, 1);
    assert.equal(confirmed[0][1], 800);
    await contacts.save({
      id: 'c2',
      firstName: 'Another',
      emails: [{ label: 'Work', value: 'test@example.test' }],
    });
    assert.deepEqual(await dealValueByBilling('test@example.test'), []);
    const cal = await connect('calendar');
    const directory = await cal.send({ action: 'contactDirectory' });
    assert.equal(directory.contacts[0].emails[0].value, 'test@example.test');
    const calendar = (await app('calendar/src/js/store.js')).createStore(
      (await app('calendar/src/database.js')).database,
    );
    await calendar.load();
    await calendar.saveEvent({ title: 'Work', start: 1797228000000, end: 1797231600000 });
    await calendar.load();
    assert.equal(calendar.getAllEvents().length, 1);
    console.log('directory, join, calendar PASS');
    const contracts = await store('contracts');
    const person = await contracts.addContact({ name: 'Test' });
    const contract = await contracts.addContract({
      title: 'Test',
      contactId: person.id,
      value: 130,
      obligations: [{ text: 'Review' }],
    });
    await contracts.init();
    assert.equal(contracts.contracts[0].obligations[0].text, 'Review');
    const tasks = await store('tasks');
    const list = await tasks.addList({ name: 'Check' });
    await tasks.addTask({ title: 'Check', listId: list.id });
    assert.deepEqual(await sql('SELECT title FROM tasks__tasks'), [['Check']]);
    const projects = await store('projects');
    const board = await projects.createProject({ name: 'Board' });
    projects.addTask(board.id, board.columns[0].id, { title: 'Check' });
    await projects.flushAll();
    assert.deepEqual(await sql('SELECT title FROM projects__tasks'), [['Check']]);
    console.log('contracts tasks projects PASS');
    for (const id of [
      'hiring',
      'shifts',
      'property-management',
      'fleet',
      'legal',
      'field-service',
      'childcare',
    ]) {
      const sdk = await connect(id);
      const { createWandeskBackend } = await app(id + '/src/core/backend.js');
      const backend = createWandeskBackend(sdk);
      if (['hiring', 'shifts'].includes(id)) {
        const instance = (await app(id + '/src/core/store.js')).createStore(backend);
        await instance.init();
        if (id === 'hiring') {
          const job = await instance.addJob({ title: 'Tester' });
          await instance.addCandidate({ name: 'Example', jobId: job.id });
          assert.equal((await backend.load('candidates'))[0].jobId, job.id);
        } else {
          const emp = await instance.addEmployee({ name: 'Example' });
          await instance.addShift({
            date: '2026-12-14',
            start: '09:00',
            end: '12:00',
            assigneeId: emp.id,
            role: 'Test',
          });
          assert.equal((await backend.load('shifts'))[0].assigneeId, emp.id);
        }
      } else {
        const { collections } = (await app(id + '/src/core/sample.js')).buildSampleData('2026-12-14');
        const name = {
          fleet: 'fuel_202612',
          'property-management': 'tx.2026-12',
          childcare: 'students',
          legal: 'matters',
          'field-service': 'jobs',
        }[id];
        const rows = collections[{ fleet: 'fuel', 'property-management': 'transactions' }[id] || name].slice(
          0,
          3,
        );
        assert(rows.length);
        const read = async () =>
          backend.loadBucket
            ? backend.loadBucket(name)
            : backend.loadCollection
              ? backend.loadCollection(name)
              : (await backend.loadCollections([name]))[name];
        assert.deepEqual(await read(), []);
        await backend.putRecords(name, rows);
        assert.equal((await read()).length, rows.length);
        assert.equal((await backend.bumpVersions([name]))[name], 1);
        assert.equal(await backend.nextNumber('test', 5), 5);
        await backend.deleteRecords(name, [rows[0].id]);
        assert.equal((await read()).length, rows.length - 1);
      }
      console.log(id, 'PASS');
    }
    {
      const sdk = await connect('records');
      const { wandeskBackend, memoryKv } = await app('records/src/data/backend.js');
      const { Store } = await app('records/src/data/store.js');
      const { makeBaseDoc } = await app('records/src/data/base.js');
      const open = async () => {
        const s = new Store({ backend: wandeskBackend(sdk), kv: memoryKv() });
        await s.init();
        return s;
      };
      const s = await open();
      const doc = makeBaseDoc('Test');
      const t = doc.tables[0],
        field = t.primaryFieldId;
      const row = { id: 'recA', c: { [field]: 'entry' }, ct: 1, mt: 2, o: 1 };
      const id = await s.createBase({ name: 'Test', doc, records: { [t.id]: [row] } });
      const b = await open();
      assert.equal(b.entry(id).name, 'Test');
      assert.deepEqual(
        (await b.backend.read('bases/' + id + '/t/' + t.id + '/0.json')).text,
        JSON.stringify({ v: 1, records: [row] }),
      );
      assert.deepEqual(await sql('SELECT value FROM records__cells WHERE fieldId=?', [field]), [['entry']]);
      console.log('records PASS');
    }
    {
      const sdk = await connect('survey');
      const { wandeskBackend } = await app('survey/src/data/backend.js');
      const { makeSurvey, makePage, makeQuestion } = await app('survey/src/model/survey.js');
      const { createRepo } = await app('survey/src/data/repo.js');
      const repo = createRepo(wandeskBackend(sdk));
      const doc = await repo.createSurvey(
        makeSurvey({
          title: 'Test',
          pages: [makePage({ questions: [makeQuestion('single', { title: 'Choose' })] })],
        }),
      );
      assert.equal(
        (await createRepo(wandeskBackend(sdk)).loadSurvey(doc.id)).pages[0].questions[0].title,
        'Choose',
      );
      assert.deepEqual(await sql('SELECT count(*) FROM survey__choices'), [[3]]);
      await repo.deleteSurvey(doc.id);
      assert.deepEqual(await sql('SELECT count(*) FROM survey__questions'), [[0]]);
      console.log('survey PASS');
    }
    {
      const sdk = await connect('notes');
      const { wandeskBackend } = await app('notes/src/data/backend.js');
      const { Store } = await app('notes/src/data/store.js');
      const notes = new Store(wandeskBackend(sdk));
      await notes.load();
      assert.equal(notes.notebooks.length, 0);
      const book = notes.createNotebook('Demo');
      const section = notes.createSection(book.id, { name: 'First' });
      notes.createPage(section.id, { title: 'Screen' });
      await notes.flush();
      const again = new Store(wandeskBackend(sdk));
      await again.load();
      assert.equal(again.notebook(book.id).sections[0].pages[0].title, 'Screen');
      assert.deepEqual(await sql('SELECT title FROM notes__pages WHERE parentRecordId=?', [section.id]), [
        ['Screen'],
      ]);
      console.log('notes PASS');
    }
    {
      const sdk = await connect('wiki');
      const { wandeskBackend } = await app('wiki/src/data/backend.js');
      const { PersonalSpace } = await app('wiki/src/data/personal.js');
      const { addPage, allPages } = await app('wiki/src/data/tree.js');
      const open = async () => {
        const w = new PersonalSpace({ backend: wandeskBackend(sdk) });
        await w.open();
        return w;
      };
      const wiki = await open();
      addPage(wiki.tree, { title: 'Hello' });
      await wiki.save(wiki.entries.get('tree'));
      const again = await open();
      assert.equal(allPages(again.tree)[0].title, 'Hello');
      assert.deepEqual(await sql('SELECT title FROM wiki__pages'), [['Hello']]);
      console.log('wiki PASS');
    }
    {
      await connect('help-desk');
      const { DeskApi, serverApi } = await app('help-desk/src/client/api.js');
      const { desk } = await serverApi.createDesk({ name: 'Desk' });
      const api = new DeskApi('local', desk);
      const { ticket } = await api.post('/tickets', {
        subject: 'Test',
        requester: { name: 'Requester', email: 'requester@example.test' },
      });
      assert.equal((await api.get('/tickets/' + ticket.id)).ticket.subject, 'Test');
      assert.deepEqual(await sql('SELECT subject FROM "help-desk__tickets"'), [['Test']]);
      const { database } = await app('help-desk/src/database.js');
      const key = 'hd:' + desk + ':rl:expire';
      await database.set(key, 1, Math.floor(Date.now() / 1000) - 1);
      assert.equal(await database.get(key), null);
      assert.deepEqual(await database.list(key), []);
      console.log('help-desk PASS');
    }
    {
      await connect('cap-table');
      const { Store } = await app('cap-table/src/lib/store.js');
      const cap = new Store();
      await cap.init();
      const holder = await cap.addStakeholder({ name: 'Holder' });
      const cls = await cap.addClass({ name: 'Common', kind: 'common', authorized: 5000, pricePerShare: 1 });
      await cap.addSecurity({
        kind: 'shares',
        quantity: 120,
        stakeholderId: holder.id,
        classId: cls.id,
        date: '2026-12-10',
        pricePerShare: 1,
      });
      const other = new Store();
      await other.init();
      assert.equal(other.securities[0].stakeholderId, holder.id);
      assert.deepEqual(await sql('SELECT SUM(quantity) FROM "cap-table__securities"'), [[120]]);
      const { AuditJournal } = await app('cap-table/src/lib/audit.js');
      assert.equal((await new AuditJournal(cap.activeCompanyId).head()).value.pending.length, 0);
      console.log('cap-table PASS');
    }
    {
      await connect('teamchat');
      const { Store } = await app('teamchat/src/lib/store.js');
      const s = new Store();
      await s.loadMe();
      await s.send(s.channel.id, { text: 'hello' });
      const b = new Store();
      await b.loadMe();
      assert.equal(b.messages[0].text, 'hello');
      console.log('teamchat PASS');
    }
    {
      const s = await store('signatures');
      const doc = await s.createDoc({
        title: 'Agreement',
        pdfBytes: new TextEncoder().encode('%PDF-1.5'),
        pageCount: 1,
        signers: [{ id: 's1', name: 'Signer' }],
      });
      await s.init();
      assert.equal(s.getDoc(doc.id).signers[0].name, 'Signer');
      console.log('signatures PASS');
    }
    {
      await connect('ledger');
      const { database } = await app('ledger/src/database.js');
      const rows = Array.from({ length: 512 }, (_, i) => ({
        id: i + 1,
        type: 'income',
        date: '2026-12-02T12:00:00',
        note: 'Example',
        amount: 1.25,
      }));
      await database.set('transactions', rows);
      assert.deepEqual(await database.get('transactions'), rows);
      assert.deepEqual(await sql('SELECT SUM(amount) FROM ledger__transactions'), [[640]]);
      const { openSpace } = await import('../shared/space.js');
      const { model } = await app('ledger/src/database.js');
      const revisions = database.versions();
      const resumed = openSpace(model);
      resumed.restoreVersions(revisions);
      rows[0].amount = 11;
      await resumed.set('transactions', rows);
      assert.equal((await database.get('transactions'))[0].amount, 11);
      const stale = openSpace(model);
      stale.restoreVersions(revisions);
      rows[0].amount = 12;
      await assert.rejects(stale.set('transactions', rows), { status: 409 });
      await assert.rejects(stale.set('transactions', rows), { status: 409 });
      assert.equal((await database.get('transactions'))[0].amount, 11);
      console.log('ledger paging and stale offline replay PASS');
    }
    {
      await connect('email');
      const { database } = await app('email/src/database.js');
      const { createReadState } = await app('email/src/lib/readstate.js');
      const reader = () =>
        createReadState('test', { getItem: () => null, setItem: () => {} }, { remote: database });
      const flags = reader();
      flags.markRead('abc--subject');
      await flags.pull();
      const next = reader();
      await next.pull();
      assert(next.isRead('abc--subject'));
      await database.set('snooze:abc', {
        until: Date.now() + 60000,
        from: { box: 'inbox' },
        name: 'abc--subject',
      });
      assert.equal((await database.get('snooze:abc')).from.box, 'inbox');
      console.log('email PASS');
    }
    assert.equal(checked.size, 29);
    for (const [id, statement] of checked) {
      assert.ok(statement, id);
      const result = await tools.execute(
        {
          name: 'db_sql',
          call_id: crypto.randomUUID(),
          arguments: { sql: statement, params: statement.includes('?') ? ['test'] : [] },
        },
        { signal: new AbortController().signal },
      );
      assert.ok(JSON.parse(result.output).results?.[0], id + ' ' + result.output);
    }
  } finally {
    for (const [key, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}
