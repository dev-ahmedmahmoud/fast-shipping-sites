// Election pages' behaviour, started once per page from Runtime.astro. Each part only
// acts when its markup is on the page. Settings arrive as JSON in #el-config.
import { createApi } from './api';
import { initBallotCards, type BallotData } from './ballot';
import { initCountdowns } from './countdown';
import { initVideos } from './video';
import { initWhatsAppShare, type ShareWords } from './whatsapp';

interface Config {
  api: { mode: 'demo' | 'live'; base: string; turnstileSiteKey: string; key: string };
  numerals: string;
  home: string;
  ballot: BallotData;
  supporters: { words: Record<string, string>; goal: number };
  complaints: { whatsapp?: { number: string; done: string; title: string; labels: Record<string, string>; qr?: { title: string; text: string; web: string; long: string; close: string }; logo?: string | null } | null; fields: Record<string, any>; sending: string; failed: string; success: string; demoNote: string };
  share?: ShareWords;
}

const config = JSON.parse(document.getElementById('el-config')?.textContent || '{}') as Config;

// Numbers shown to visitors use the client's numerals (Arabic-Indic for "arab").
const nf = new Intl.NumberFormat(`ar-EG-u-nu-${config.numerals || 'arab'}`, { useGrouping: false });

/** "%d", "%s" and "%1$s" placeholders, as the source's strings use them. Numbers (not
 *  strings such as a code to type) come out in the client's numerals. */
function fmt(s: string, ...a: (string | number)[]): string {
  let i = 0;
  return (s || '').replace(/%(\d\$)?[ds]/g, (_m, n) => {
    const v = a[n ? parseInt(n, 10) - 1 : i++];
    return typeof v === 'number' ? nf.format(v) : String(v ?? '');
  });
}

const api = createApi({
  mode: config.api?.mode === 'live' ? 'live' : 'demo',
  base: config.api?.base || '/api/',
  key: config.api?.key || 'el-demo',
  home: new URL(config.home || '/', location.href).href,
  goal: config.supporters?.goal || 5,
  words: config.supporters?.words || {},
  fmt,
});

// A visit through a supporter's personal link (?r=xxxxxxxx): counted once per browser
// session, and the code is taken out of the address bar so it is not passed on.
(function referral() {
  const m = /(?:^|[?&#])r=([a-z0-9]{8})(?:&|$)/.exec(location.search.slice(1)) || /(?:^|[#&])r=([a-z0-9]{8})(?:&|$)/.exec(location.hash.slice(1));
  if (!m) return;
  const code = m[1];
  try {
    const u = new URL(location.href);
    u.searchParams.delete('r');
    u.hash = u.hash.replace(/(^#|&)r=[a-z0-9]{8}/, '').replace(/^#&/, '#');
    history.replaceState(null, '', u.toString());
  } catch { /* old browsers: leave the address as is */ }
  const flag = `el-ref-${code}`;
  try { if (sessionStorage.getItem(flag)) return; sessionStorage.setItem(flag, '1'); } catch { /* blocked storage: count anyway */ }
  api.hit(code);
})();

initCountdowns(config.numerals || 'arab');
initVideos();
initWhatsAppShare(config.share);
if (config.ballot) initBallotCards(config.ballot);

// The bot check only guards the live backend; a demo never loads it.
const siteKey = api.mode === 'live' ? config.api?.turnstileSiteKey || '' : '';

// The supporters' app and the complaints form are loaded only on the page that has them
// (with their phone checks and bot check), so the other pages download and parse much less.
const sup = document.querySelector<HTMLElement>('[data-el-sup]');
if (sup && config.supporters) {
  const words = config.supporters.words;
  import('./supporters').then(({ mountSupporters }) => mountSupporters(sup, api, words, fmt, siteKey))
    .catch((e) => console.error('supporters: could not load', e));
}

// «اعرف لجنتك»: only its own page loads it.
const committee = document.querySelector<HTMLElement>('[data-el-committee]');
if (committee) {
  import('./committee').then(({ mountCommittee }) => mountCommittee(committee, fmt))
    .catch((e) => console.error('committee: could not load', e));
}

const form = document.querySelector<HTMLFormElement>('[data-el-complaints]');
if (form && config.complaints) {
  const settings = config.complaints;
  import('./complaints').then(({ mountComplaints }) => mountComplaints(form, api, settings, siteKey))
    .catch((e) => console.error('complaints: could not load', e));
}
