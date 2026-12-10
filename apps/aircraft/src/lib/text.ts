import simplified from '../../locales/zh-CN.json';
import traditional from '../../locales/zh-TW.json';

const english = {
  title: 'AIRCRAFT',
  subtitle: 'N E O N   S K I E S',
  start: 'START GAME',
  startHint: '[ ENTER ] START',
  howtoTitle: 'CONTROLS',
  howtoMove: 'ARROWS / WASD  MOVE',
  howtoFire: 'SPACE / MOUSE  FIRE',
  howtoAuto: 'AUTO-FIRE · COLLECT POWER-UPS',
  howtoPause: 'P / ESC  PAUSE',
  clickFocus: 'Click the window to enable keyboard',
  hiscore: 'HIGH SCORE',
  hudScore: 'SCORE',
  hudWave: 'WAVE',
  hudCombo: 'COMBO',
  ready: 'READY',
  go: 'GO!',
  waveLabel: 'WAVE',
  waveSuffix: '',
  warning: 'WARNING',
  bossIncoming: 'BOSS INCOMING',
  paused: 'PAUSED',
  resume: 'RESUME',
  resumeHint: '[ P ] RESUME',
  restart: 'RESTART',
  gameover: 'MISSION FAILED',
  victory: 'ALL CLEAR',
  finalScore: 'FINAL SCORE',
  maxCombo: 'MAX COMBO',
  reachedWave: 'WAVE REACHED',
  newRecord: '★ NEW RECORD ★',
  again: 'PLAY AGAIN',
  againHint: '[ ENTER ] PLAY AGAIN',
  puSpread: 'SPREAD SHOT!',
  puRapid: 'RAPID FIRE!',
  puShield: 'SHIELD UP!',
  puBomb: 'SCREEN BOMB!',
  puHeal: '+1 LIFE',
  tagSpread: 'SPREAD',
  tagRapid: 'RAPID',
  tagShield: 'SHIELD',
  perfect: 'PERFECT CLEAR!',
};

export const T = { ...english };

type LanguageSDK = {
  getLang(): string;
  onLangChange(callback: (language: string) => void): void;
};

function setLanguage(language: string) {
  const dictionary: Record<string, string> = language === 'zh-CN' ? simplified : language === 'zh-TW' ? traditional : {};
  for (const key of Object.keys(english) as (keyof typeof english)[]) {
    const source = english[key];
    T[key] = dictionary[source.replace(/\s+/g, ' ').trim()] ?? source;
  }
}

// Canvas labels are drawn directly and cannot be translated by the DOM walker.
const i18n = (window as Window & { wandesk?: { i18n: LanguageSDK } }).wandesk?.i18n;
setLanguage(i18n?.getLang() ?? document.documentElement.lang);
i18n?.onLangChange(setLanguage);
