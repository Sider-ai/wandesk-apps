/** Jobs: the list of postings and each job's page with its own pipeline. */
import { el } from '../../lib/dom.js';
import { icon } from '../../lib/icons.js';
import { avatar, badge, copyText, emptyState, segmented, stageBadge, stageDots } from '../components.js';
import { confirmDialog, openModal } from '../modal.js';
import { toast } from '../toast.js';
import { openJobEditor } from '../editors/job.js';
import { openCandidateEditor } from '../editors/candidate.js';
import { openBulkArchive } from '../bulk.js';
import { openCompareDialog } from './compare.js';
import { daysInStage, funnelCounts, isActive } from '../../core/pipeline.js';
import { formatSalaryRange, plural } from '../../lib/format.js';
import { formatDate, relativeDays, todayISO } from '../../lib/dates.js';

const JOB_BADGES = {
  open: ['Open', 'success'],
  draft: ['Draft', ''],
  closed: ['Closed', 'danger'],
};

function jobStatusBadge(status) {
  const [label, variant] = JOB_BADGES[status] ?? [status, ''];
  return badge(label, variant);
}

export function renderJobs(ctx, param) {
  if (param) return renderJobDetail(ctx, param);
  return renderJobList(ctx);
}

function renderJobList(ctx) {
  const { store, ui } = ctx;
  const { jobs, candidates } = store.state;
  const filter = ui.jobFilter ?? 'all';
  const shown = jobs
    .filter((j) => filter === 'all' || j.status === filter)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const header = el(
    'div',
    { class: 'view-header' },
    el(
      'div',
      {},
      el('h1', {}, 'Jobs'),
      el('p', { class: 'subtitle' }, plural(jobs.filter((j) => j.status === 'open').length, 'open role'))
    ),
    el(
      'div',
      { class: 'view-actions' },
      segmented(
        [
          { value: 'all', label: 'All' },
          { value: 'open', label: 'Open' },
          { value: 'draft', label: 'Drafts' },
          { value: 'closed', label: 'Closed' },
        ],
        filter,
        (v) => {
          ui.jobFilter = v;
          ctx.refresh();
        },
        'Job status'
      ),
      el('button', { class: 'btn btn-primary', onClick: () => openJobEditor(ctx) }, icon('plus', 15), 'New job')
    )
  );

  if (shown.length === 0) {
    // Filtered-out is not first-run: with jobs on other segments, the
    // from-scratch pitch (and a CTA that creates an open job under a
    // Closed filter) reads as the wrong screen.
    return [
      header,
      jobs.length === 0
        ? emptyState({
            iconName: 'briefcase',
            title: 'No jobs yet',
            message: 'A job posting is the starting point: candidates, interviews, and offers all hang off it.',
            actions: [el('button', { class: 'btn btn-primary', onClick: () => openJobEditor(ctx) }, icon('plus', 15), 'Create a job')],
          })
        : emptyState({
            iconName: 'briefcase',
            title: `No ${filter} jobs`,
            message: 'No job is in this state right now. Switch the filter to see the rest.',
          }),
    ];
  }

  // Group once: a per-card filter plus funnelCounts scan is jobs ×
  // candidates on a list that re-renders with every store change (the
  // pipeline board indexes scorecards for the same reason).
  const candidatesByJob = new Map();
  for (const c of candidates) {
    const list = candidatesByJob.get(c.jobId);
    if (list) list.push(c);
    else candidatesByJob.set(c.jobId, [c]);
  }

  const cards = shown.map((job) => {
    const jobCandidates = candidatesByJob.get(job.id) ?? [];
    const activeCount = jobCandidates.filter(isActive).length;
    const salary = formatSalaryRange(job.salaryMin, job.salaryMax, job.currency);
    const meta = [job.department, job.location, job.workMode, job.type].filter(Boolean).join(' · ');
    return el(
      'div',
      {
        class: 'card job-card is-clickable',
        role: 'link',
        tabindex: 0,
        onClick: () => ctx.navigate(`jobs/${job.id}`),
        onKeydown: (e) => e.key === 'Enter' && ctx.navigate(`jobs/${job.id}`),
      },
      el(
        'div',
        { class: 'job-card-top' },
        el('h3', { class: 'job-card-title' }, job.title),
        jobStatusBadge(job.status)
      ),
      meta ? el('p', { class: 'job-card-meta' }, meta) : null,
      salary ? el('p', { class: 'job-card-salary tnum' }, salary) : null,
      el(
        'div',
        { class: 'job-card-foot' },
        el('span', { class: 'job-card-count' }, icon('users', 14), plural(activeCount, 'active candidate')),
        stageDots(funnelCounts(jobCandidates, null, store.state.settings), store.state.settings)
      )
    );
  });

  return [header, el('div', { class: 'job-grid' }, cards)];
}

/**
 * Description text -> paragraphs and lists. Consecutive "- " (or "* ")
 * lines become a real list even when the same block opens with a heading
 * line, so "What you will do:\n- Ship\n- Review" keeps its bullets.
 */
function renderDescription(text) {
  const lines = String(text ?? '').split('\n').map((l) => l.trim());
  if (!lines.some(Boolean)) return el('p', { class: 'muted' }, 'No description yet.');

  const out = [];
  let paragraph = [];
  let bullets = [];
  const flushParagraph = () => {
    if (paragraph.length) out.push(el('p', { class: 'job-desc-p' }, paragraph.join(' ')));
    paragraph = [];
  };
  const flushBullets = () => {
    if (bullets.length) out.push(el('ul', { class: 'job-desc-list' }, bullets.map((b) => el('li', {}, b))));
    bullets = [];
  };

  for (const line of lines) {
    if (!line) {
      flushParagraph();
      flushBullets();
    } else if (/^[-*]\s+/.test(line)) {
      flushParagraph();
      bullets.push(line.replace(/^[-*]\s+/, ''));
    } else {
      flushBullets();
      paragraph.push(line);
    }
  }
  flushParagraph();
  flushBullets();
  return out;
}

function renderJobDetail(ctx, jobId) {
  const { store } = ctx;
  const job = store.state.jobs.find((j) => j.id === jobId);
  if (!job) {
    return emptyState({
      iconName: 'briefcase',
      title: 'Job not found',
      message: 'It may have been deleted.',
      actions: [el('button', { class: 'btn', onClick: () => ctx.navigate('jobs') }, 'Back to jobs')],
    });
  }

  const jobCandidates = store.state.candidates
    .filter((c) => c.jobId === job.id)
    .sort((a, b) => b.stageChangedAt.localeCompare(a.stageChangedAt));
  const active = jobCandidates.filter(isActive);
  const salary = formatSalaryRange(job.salaryMin, job.salaryMax, job.currency);

  const back = el(
    'button',
    { class: 'btn btn-ghost back-link', onClick: () => ctx.navigate('jobs') },
    icon('arrow-left', 15),
    'Jobs'
  );

  const header = el(
    'div',
    { class: 'view-header' },
    el(
      'div',
      {},
      el('div', { class: 'title-row' }, el('h1', {}, job.title), jobStatusBadge(job.status)),
      el(
        'p',
        { class: 'subtitle' },
        [job.department, job.location, job.workMode, job.type].filter(Boolean).join(' · ') || 'No details yet'
      )
    ),
    el(
      'div',
      { class: 'view-actions' },
      el(
        'button',
        {
          class: 'btn',
          // Not "Copy link": the Public page card below carries a button
          // by that name for the live posting, and both are on screen at
          // once on a published job. This one is the private in-app
          // route — only someone signed in to this account can open it.
          title: 'Copy a link that opens this job inside the app',
          onClick: () => {
            const url = new URL(location.href);
            url.hash = `#/jobs/${job.id}`;
            copyText(url.href, 'Link to this job in the app copied');
          },
        },
        icon('link', 15),
        'Copy app link'
      ),
      el('button', { class: 'btn', onClick: () => openJobEditor(ctx, job) }, icon('pencil', 15), 'Edit'),
      el(
        'button',
        {
          class: 'btn btn-primary',
          onClick: () => openCandidateEditor(ctx, null, { jobId: job.id }),
        },
        icon('user-plus', 15),
        'Add candidate'
      )
    )
  );

  const closed = Boolean(job.closesOn) && job.closesOn < todayISO();
  const about = el(
    'div',
    { class: 'card card-pad' },
    el('h2', { class: 'card-title' }, 'Job page'),
    salary
      ? el('p', { class: 'job-detail-salary' }, icon('file-text', 15), el('span', { class: 'tnum' }, `${salary} per year`))
      : null,
    // The deadline the public page states and the posting's validThrough
    // carries; past it, aggregators stop serving the role and the public
    // page stops taking applications. Said in the present tense either
    // way, a date three weeks gone read as one still to come — the one
    // reading that matters here, since it means the posting is no longer
    // collecting anything.
    job.closesOn
      ? el(
          'p',
          { class: 'job-detail-salary' },
          icon(closed ? 'circle-alert' : 'hourglass', 15),
          el(
            'span',
            {},
            closed
              ? `Applications closed ${formatDate(job.closesOn)}`
              : `Applications close ${formatDate(job.closesOn)}`
          )
        )
      : null,
    el('div', { class: 'job-desc' }, renderDescription(job.description))
  );

  const pipelineCard = el(
    'div',
    { class: 'card' },
    el(
      'div',
      { class: 'card-title-row' },
      el('h2', { class: 'card-title' }, 'Candidates'),
      el('span', { class: 'muted small' }, `${active.length} active of ${jobCandidates.length}`),
      active.length >= 2
        ? el('button', { class: 'btn btn-sm', onClick: () => openCompareDialog(ctx, job.id) }, icon('users', 14), 'Compare')
        : null
    ),
    jobCandidates.length === 0
      ? emptyState({
          iconName: 'users',
          title: 'No candidates yet',
          message: 'Add the first applicant to start this job’s pipeline.',
          actions: [
            el(
              'button',
              { class: 'btn btn-primary', onClick: () => openCandidateEditor(ctx, null, { jobId: job.id }) },
              icon('user-plus', 15),
              'Add candidate'
            ),
          ],
        })
      : el(
          'div',
          { class: 'row-list' },
          jobCandidates.map((c) =>
            el(
              'div',
              {
                class: 'item-row is-clickable',
                role: 'link',
                tabindex: 0,
                onClick: () => ctx.navigate(`candidates/${c.id}`),
                onKeydown: (e) => e.key === 'Enter' && ctx.navigate(`candidates/${c.id}`),
              },
              avatar(c.name),
              el(
                'div',
                { class: 'item-main' },
                el('div', { class: 'item-title' }, c.name),
                el('div', { class: 'item-sub' }, isActive(c) ? `${plural(daysInStage(c), 'day')} in stage` : `Added ${relativeDays(c.createdAt)}`)
              ),
              isActive(c) ? stageBadge(c.stage, store.state.settings) : badge(c.status === 'rejected' ? 'Rejected' : 'Withdrawn', c.status === 'rejected' ? 'danger' : '')
            )
          )
        )
  );

  const statusActions = el(
    'div',
    { class: 'card card-pad job-admin' },
    el('h2', { class: 'card-title' }, 'Manage'),
    el(
      'div',
      { class: 'job-admin-actions' },
      job.status !== 'open'
        ? el(
            'button',
            {
              class: 'btn',
              // Every other mutation in this view reports its failure;
              // without a catch a failed save left the badge on "Closed"
              // and the click looking like it did nothing.
              onClick: async () => {
                try {
                  await store.updateJob(job.id, { status: 'open' });
                  toast('Job reopened');
                } catch (err) {
                  toast(err.message, 'error');
                }
              },
            },
            icon('check', 15),
            'Open for candidates'
          )
        : el('button', { class: 'btn', onClick: () => closeJob(ctx, job) }, icon('ban', 15), 'Close job'),
      el(
        'button',
        {
          class: 'btn btn-danger',
          onClick: async () => {
            // Talent-pool members on this job go with it. Everywhere else
            // they are the protected class — the retention purge always
            // keeps them, and the pool tab exists to bring them back —
            // so a count that hides them inside "its 12 candidates" is
            // the one thing this dialog has to say out loud.
            const pooled = jobCandidates.filter((c) => c.pool).length;
            // And their uploaded files, which are not in the app's storage
            // at all: they sit in the user's own Wandesk Drive, and the
            // directory goes with the candidate.
            const files = jobCandidates.reduce((n, c) => n + (c.attachments?.length ?? 0), 0);
            const ok = await confirmDialog({
              title: 'Delete this job?',
              message: [
                `“${job.title}” and its ${plural(jobCandidates.length, 'candidate')} will be permanently removed, including their interviews, scorecards, offers, and onboarding checklists.`,
                pooled > 0 ? `${plural(pooled, 'talent-pool member')} ${pooled === 1 ? 'is' : 'are'} among them.` : null,
                files > 0 ? `${plural(files, 'uploaded file')} ${files === 1 ? 'is' : 'are'} deleted from your Wandesk Drive too.` : null,
              ]
                .filter(Boolean)
                .join(' '),
              confirmLabel: 'Delete job',
              danger: true,
            });
            if (!ok) return;
            await store.deleteJob(job.id);
            ctx.navigate('jobs');
            toast('Job deleted');
          },
        },
        icon('trash', 15),
        'Delete job'
      )
    )
  );

  return [back, header, el('div', { class: 'detail-grid' }, el('div', { class: 'detail-col' }, about, statusActions), pipelineCard)];
}

/**
 * Close a job — and when candidates are still active on it, offer to
 * disposition them in the same step so the board never strands people
 * on a closed role. Hired candidates are left alone.
 */
async function closeJob(ctx, job) {
  const { store } = ctx;
  const finish = async () => {
    await store.updateJob(job.id, { status: 'closed' });
    toast('Job closed');
  };
  const active = store.state.candidates.filter((c) => c.jobId === job.id && isActive(c) && c.stage !== 'hired');
  if (active.length === 0) {
    try {
      await finish();
    } catch (err) {
      toast(err.message, 'error');
    }
    return;
  }

  const run = async (thenArchive) => {
    try {
      await finish();
    } catch (err) {
      toast(err.message, 'error');
      return;
    }
    modal.close();
    if (thenArchive) openBulkArchive(ctx, active.map((c) => c.id), { reason: `Role closed (${job.title})` });
  };

  const modal = openModal({
    title: `Close “${job.title}”?`,
    content: el(
      'p',
      { class: 'confirm-message' },
      `${plural(active.length, 'candidate')} ${active.length === 1 ? 'is' : 'are'} still active on this job. Closing takes the public page down; the candidates stay on the board unless you archive them too.`
    ),
    footer: [
      el('button', { class: 'btn', onClick: () => modal.close() }, 'Cancel'),
      el('span', { class: 'grow' }),
      el('button', { class: 'btn', onClick: () => run(false) }, 'Close job only'),
      el('button', { class: 'btn btn-primary', onClick: () => run(true) }, `Close & archive ${active.length}…`),
    ],
  });
}
