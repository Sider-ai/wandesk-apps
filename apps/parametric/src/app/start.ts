// Start screen and account menu (or wandesk.js's <wandesk-user-menu>, see user-menu.ts).

import { UNIT_SYSTEMS } from '../model/units';
import type { UnitSystem } from '../model/types';
import { locationLabel, recentParts, sameLocation } from '../platform/files';
import { cloudAvailable, getProfilePicture, getUser } from '../platform/sdk';
import { getThemeChoice, setThemeChoice } from '../platform/theme';
import { h, nextDomId } from '../ui/dom';
import { icon } from '../ui/icons';
import { dropdown, type MenuItem } from '../ui/menu';
import type { App } from './app';
import { closeAppsPanel, syncAppsLauncher } from './apps-panel';
import { syncUserMenu } from './user-menu';
import { EXAMPLES } from './examples';
import type { FileOps } from './fileops';
import { REPO_URL } from './shell';

export class StartScreen {
  el: HTMLElement | null = null;
  private unsubscribe: (() => void) | null = null;

  constructor(private app: App, private files: FileOps) {}

  show() {
    this.hide();
    const app = this.app;
    const units = app.settings.defaultUnits;
    // Named by its visible label, so speech input can use what it sees.
    const unitSel = h('select', { class: 'input', id: nextDomId('start-units'), style: { width: 'auto' } }) as HTMLSelectElement;
    for (const u of Object.values(UNIT_SYSTEMS)) {
      const o = h('option', { value: u.id }, u.label) as HTMLOptionElement;
      if (u.id === units) o.selected = true;
      unitSel.append(o);
    }
    unitSel.addEventListener('change', () => { app.changeSettings({ defaultUnits: unitSel.value as UnitSystem }); app.saveSettings(); });
    const action = (ic: string, t: string, d: string, run: () => void) => {
      const b = h('button', { class: 'start-action', type: 'button' }, h('span', { style: { color: 'var(--accent)' } }, icon(ic, 24)), h('span', { class: 't' }, t), h('span', { class: 'd' }, d));
      b.addEventListener('click', run);
      return b;
    };
    const recents = recentParts().slice(0, 6);
    // The part can have changed behind the start screen (Wandesk action, ribbon): ask before replacing it.
    const examples = h('div', { class: 'start-actions' }, EXAMPLES.map((ex) => action('part', ex.name, ex.description, async () => {
      if (!(await this.files.confirmDiscard('open an example'))) return;
      this.hide();
      app.loadDocument(ex.make(), null);
    })));
    const card = h('div', { class: 'start-card', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'start-title' },
      h('h1', { id: 'start-title' }, h('img', { src: './icon-128.png', alt: '' }), 'Parametric'),
      h('div', { class: 'sub' }, 'Feature-based 3D part modeling in your browser.'),
      h('div', { class: 'start-actions' },
        action('new', 'New part', 'Start from a blank part', async () => {
          if (!(await this.files.confirmDiscard('start a new part'))) return;
          this.hide();
          app.newDocument('Part1');
        }),
        action('open', 'Open', cloudAvailable() ? 'Open a part from your Wandesk cloud or this browser' : 'Open a part saved in this browser', () => { this.hide(); void this.files.open(); }),
        action('upload', 'Open from device', 'Open a part file, or a STEP, IGES or SolidWorks file', () => { this.hide(); void this.files.openFromDevice(); }),
      ),
      h('div', { class: 'row' }, h('label', { class: 'field-label', for: unitSel.id }, 'Units for new parts'), unitSel),
      recents.length ? h('div', { class: 'start-section' }, h('h2', {}, 'Recent'), h('div', { class: 'file-list' }, recents.map((r) => {
        const b = h('button', { class: 'file-item', type: 'button' }, icon(r.location.type === 'cloud' ? 'cloud' : 'device', 16),
          h('span', { class: 'txt' }, h('span', { class: 'n' }, r.name), h('span', { class: 'meta' }, locationLabel(r.location))));
        // The start screen goes once the part opens; one that cannot be opened leaves it here.
        b.addEventListener('click', async () => {
          await this.files.openLocation(r.location, r.name);
          if (!b.isConnected || recentParts().some((x) => sameLocation(x.location, r.location))) return;
          // Gone: it has left the recent parts.
          const section = b.closest('.start-section');
          b.remove();
          if (section && !section.querySelector('.file-item')) section.remove();
          card.querySelector<HTMLElement>('.start-action')?.focus();
        });
        return b;
      }))) : null,
      h('div', { class: 'start-section' }, h('h2', {}, 'Examples'), examples),
      h('div', { class: 'start-foot' },
        h('span', {}, 'You can use Parametric without an account; parts are then saved in this browser.'),
        h('a', { href: REPO_URL, target: '_blank', rel: 'noopener noreferrer' }, 'Open source on GitHub')),
    );
    this.el = h('div', { class: 'start' }, card);
    // Work started elsewhere (the assistant, the ribbon) needs the graphics area.
    const offStore = app.store.on((reason) => { if (reason !== 'load') this.hide(); });
    const offSettings = app.commands.onChange(() => { unitSel.value = app.settings.defaultUnits; });
    this.unsubscribe = () => { offStore(); offSettings(); };
    app.shell.viewport.append(this.el);
    requestAnimationFrame(() => card.querySelector<HTMLElement>('.start-action')?.focus());
    this.el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { this.hide(); } });
  }

  hide() {
    // Chosen with the keyboard: focus goes to the graphics area, not back to the page start.
    const hadFocus = !!this.el?.contains(document.activeElement);
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.el?.remove();
    this.el = null;
    if (hadFocus) this.app.viewport.canvas.focus({ preventScroll: true });
  }

  get visible() {
    return !!this.el;
  }
}

/** Updates the account button (profile picture or initial). */
export async function refreshAccount(app: App) {
  const btn = app.shell.account;
  // The SDK has loaded, or the account changed. Where wandesk.js's user menu
  // renders, it has the Apps button and the account, and keeps them current.
  const sdkMenu = syncUserMenu(app.shell.userMenu);
  syncAppsLauncher(app.shell.apps, sdkMenu);
  btn.hidden = sdkMenu;
  if (sdkMenu) return;
  btn.textContent = '';
  const [user, pic] = await Promise.all([getUser(), getProfilePicture()]);
  if (pic) btn.append(h('img', { src: pic, alt: '' }));
  else btn.append((user?.username?.[0] ?? '?').toUpperCase());
  btn.setAttribute('aria-label', `Account: ${user?.username ?? 'Wandesk'}`);
  btn.title = user?.username ?? '';
}

export function bindAccountMenu(app: App) {
  const btn = app.shell.account;
  btn.addEventListener('click', async () => {
    // The Apps panel hangs from the same corner: never both at once.
    closeAppsPanel();
    const user = await getUser();
    const theme = getThemeChoice();
    const items: MenuItem[] = [];
    items.push({ group: user?.username || 'Wandesk' });
    items.push(
      { separator: true },
      { group: 'Theme' },
      { label: 'System', icon: 'system', checked: theme === 'system', radio: true, run: () => setThemeChoice('system') },
      { label: 'Light', icon: 'light', checked: theme === 'light', radio: true, run: () => setThemeChoice('light') },
      { label: 'Dark', icon: 'dark', checked: theme === 'dark', radio: true, run: () => setThemeChoice('dark') },
      { separator: true },
      { label: 'Options...', icon: 'settings', run: () => app.commands.run('options') },
      { label: 'Keyboard Shortcuts', icon: 'keyboard', run: () => app.commands.run('shortcuts') },
      { label: 'Source code on GitHub', icon: 'github', run: () => window.open(REPO_URL, '_blank', 'noopener') },
    );
    dropdown(btn, items, { label: 'Account' });
  });
}
