import { createCommandRegistry } from '../../../shared/command-registry.js';
import { buildMeetingURL, extractCode } from './lib/codes.js';
import { mintRoomCode, normalizeRoomCode } from './lib/rooms.js';
import { getPref, prefsReady, setPref } from './lib/prefs.js';

function parse(input) {
  const raw = extractCode(input);
  if (!raw) throw new Error('Expected a meeting code or link');
  const code = normalizeRoomCode(raw) ?? raw;
  return { code, url: buildMeetingURL(code) };
}

export function createCommands(ctx, current) {
  const idle = () => {
    if (current()) throw new Error('Leave the current call first');
  };
  const active = () => {
    const call = current();
    if (!call) throw new Error('No active call');
    return call;
  };
  const overview = () => {
    const call = current();
    if (!call) return { active: false };
    const { session, media } = call;
    return {
      active: true,
      ...parse(call.meetingCode ?? session.code),
      host: session.isHost,
      peers: session.peerCount,
      micOn: media.micOn,
      camOn: media.camOn,
      presenting: media.presenting,
    };
  };
  const startInstantMeeting = () => {
    idle();
    return ctx.startInstantMeeting({ reportFailure: true });
  };
  const openPrejoin = ({ mode = 'join', code }) => {
    idle();
    if (!['create', 'join'].includes(mode)) throw new Error('Invalid prejoin mode');
    ctx.openPrejoin(mode === 'join' ? { mode, code: parse(code).code } : { mode });
  };
  const goHome = () => {
    idle();
    ctx.goHome();
  };
  const preferences = () => ({
    joinMuted: getPref('joinMuted', false),
    joinCamOff: getPref('joinCamOff', false),
    noiseSuppression: getPref('noiseSuppression', true),
  });
  return {
    overview,
    startInstantMeeting,
    openPrejoin,
    goHome,
    ...createCommandRegistry(add => {
      add('project.overview', 'Inspect active call, link and devices', {}, overview);
      add('meeting.start', 'Start an instant meeting or enter prejoin', {}, async () => {
        await startInstantMeeting();
        return overview();
      });
      add(
        'meeting.prejoin',
        'Open the device check before joining',
        { mode: 'join|create', code: 'code or link for join' },
        openPrejoin,
      );
      add('meeting.leave', 'Leave the current call and stop local media', {}, () => {
        active();
        ctx.endCall();
      });
      add('view.home', 'Return to the home screen', {}, goHome);
      add('link.create', 'Generate a meeting link for later', {}, () => parse(mintRoomCode()));
      add('link.parse', 'Normalize a code or meeting URL', { code: 'string' }, ({ code }) => parse(code));
      add(
        'calendar.list',
        'List scheduled meetings in an epoch millisecond range',
        { from: 'number', to: 'number' },
        ({ from, to }) => {
          if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) throw new Error('Invalid time range');
          return ctx.calendar.listMeetings({ from, to });
        },
      );
      add('settings.get', 'Read join preferences', {}, async () => {
        await prefsReady();
        return preferences();
      });
      add(
        'settings.update',
        'Change defaults for future calls',
        { joinMuted: 'boolean?', joinCamOff: 'boolean?', noiseSuppression: 'boolean?' },
        async patch => {
          await prefsReady();
          const entries = Object.entries(patch);
          if (entries.some(([k, v]) => !Object.hasOwn(preferences(), k) || typeof v !== 'boolean'))
            throw new Error('Invalid preference');
          for (const [key, value] of entries) setPref(key, value);
          return preferences();
        },
      );
      for (const [device, method] of [
        ['microphone', 'setMicOn'],
        ['camera', 'setCamOn'],
      ]) {
        add('media.' + device, 'Switch the live ' + device, { on: 'boolean' }, async ({ on }) => {
          if (typeof on !== 'boolean') throw new Error('Expected boolean on');
          await active().media[method](on);
          return overview();
        });
      }
      add('media.stopShare', 'Stop sharing the screen', {}, () => {
        active().media.stopScreenShare();
      });
    }),
  };
}
