import { createCommandRegistry } from '../../../shared/command-registry.js';

export function createAppApi(app, enterDesk, LOCAL) {
  function comment(id, body, isPublic) {
    const input = typeof body === 'string' ? { text: body } : body;
    if (!input?.text && !input?.body && !input?.html && !input?.attachments?.length) throw new Error('Empty comment');
    return app.updateTicket(id, { comment: { ...input, text: input.text ?? input.body, public: isPublic } });
  }
  const api = {
    app,
    overview: () => ({
      desk: app.replica?.meta?.name || '',
      me: app.me,
      tickets: app.replica ? [...app.replica.tickets.values()].slice(0, 60) : [],
      users: app.replica ? [...app.replica.users.values()].slice(0, 60) : [],
    }),
    listTickets: () => (app.replica ? [...app.replica.tickets.values()] : []),
    createTicket: async (body) => {
      const { body: text, ...input } = body;
      if (text && !input.comment) input.comment = { text };
      const res = await app.api.post('/tickets', input);
      if (res?.ticket) app.replica?.upsert('t', res.ticket);
      return res;
    },
    updateTicket: (id, body) => app.updateTicket(id,
      body.patch || body.comment ? body : { patch: body }),
    replyTicket: (id, body) => comment(id, body, true),
    ticketAction: (id, action, body) => {
      if (action === 'reply' || action === 'note') return comment(id, body, action === 'reply');
      return app.ticketAction(id, action, body);
    },
    createDesk: async ({ name, agentName } = {}) => {
      const desk = await app.createDesk({ name: name || 'Support', agentName: agentName || app.user?.username || 'Agent' });
      await enterDesk(LOCAL, desk);
      return { ok: true, desk };
    },
  };

  const registry = createCommandRegistry((add) => {
    add('project.overview', 'Inspect the current workspace', {}, api.overview);
    add('desk.list', 'List available desks', {},
      () => ({ desks: app.desks() }));
    add('desk.create', 'Create and open a help desk', { name: 'string?', agentName: 'string?' },
      api.createDesk);
    add('customer.list', 'List customers in the active desk', {},
      () => ({ customers: app.replica ? [...app.replica.users.values()] : [] }));
    add('ticket.list', 'List tickets in the active desk', {},
      () => ({ tickets: api.listTickets() }));
    add('ticket.get', 'Read ticket and conversation', { id: 'number' },
      ({ id }) => app.api.get('/tickets/' + id));
    add('ticket.create', 'Open a ticket', { subject: 'string', requester: 'customer ID or {name,email}', body: 'string?', priority: 'low|normal|high|urgent?', status: 'string?' },
      api.createTicket);
    add('ticket.update', 'Change ticket status, priority, assignee or tags', { id: 'number', patch: 'object' },
      ({ id, patch }) => api.updateTicket(id, { patch }));
    add('ticket.action', 'Run a ticket action', { id: 'number', action: 'reply|note|delete|restore|spam|merge', body: 'object?' },
      ({ id, action, body }) => {
        if (!['reply', 'note', 'delete', 'restore', 'spam', 'merge'].includes(action)) throw new Error('Unknown ticket action');
        return api.ticketAction(id, action, body);
      });
    add('ticket.reply', 'Post a public reply', { id: 'number', text: 'string' },
      ({ id, text }) => api.ticketAction(id, 'reply', text));
    add('ticket.note', 'Add an internal note', { id: 'number', text: 'string' },
      ({ id, text }) => api.ticketAction(id, 'note', text));
    add('ticket.delete', 'Delete ticket (trash)', { id: 'number' },
      ({ id }) => api.ticketAction(id, 'delete'));
    add('ticket.restore', 'Restore ticket (trash)', { id: 'number' },
      ({ id }) => api.ticketAction(id, 'restore'));
    add('view.ticket', 'Open ticket details', { id: 'number' },
      ({ id }) => { location.hash = '#/tickets/' + id; return { ticketId: id }; });

    const views = 'home tickets/new search reports'.split(' ');
    add('view.open', 'Navigate to a workspace view', { name: views },
      ({ name }) => {
        if (!views.includes(name)) throw new Error('Unknown view: ' + name);
        location.hash = '#/' + name;
        return { view: name };
      });
  });
  return { ...api, ...registry };
}
