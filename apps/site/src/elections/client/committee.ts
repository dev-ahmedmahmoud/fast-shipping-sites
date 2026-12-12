// «اعرف لجنتك» ([data-el-committee]): the member types the number on their card, year then
// number as the club writes it (1981/95), and their committee shows. The club's list comes
// with the page (data-ranges); the answer is worked out here and nothing is sent anywhere.
//
// Hooks (design systems keep them): the form [data-el-committee-form] with its input
// [name=num]; the answer [data-el-committee-out] (role=status); the committee numbers
// [data-el-committee-n] (a second one only for a number on two committees: family members who
// share one membership number can vote in different committees); the part to bring
// into view [data-el-committee-result]; the list's rows [data-el-committee-row="<n>"] (.is-hit).
// The box gets .is-found, .is-either (a number the club's list puts at the end of one committee
// and the start of the next) or .is-missing, and an "el:committee" event, for designs that
// animate the answer.

type Fmt = (s: string, ...a: (string | number)[]) => string;

/** Arabic-Indic and Persian digits as Latin ones (their code points end in the digit). */
const latin = (s: string) => s.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 15));
const YEAR = /^(19|20)\d\d$/;
// Direction marks a phone keyboard or a copied number may carry.
const MARKS = /[​-‏‪-‮⁦-⁩؜ـ﻿]/g;

/** The membership number typed, as year and number. "1981/95", "95/1981", "1981 95", "198195"
 *  and Arabic digits all read the same. 'empty': nothing typed; 'half': only one part. */
export function readMember(input: string): { year: number; num: number } | 'empty' | 'half' | null {
  const v = latin(input).replace(MARKS, '').trim();
  if (!v) return 'empty';
  const parts = v.split(/\D+/).filter(Boolean);
  let y = '', n = '';
  if (parts.length === 1) {
    // Digits only (a phone's number pad has no slash): the year is the first four, or the last.
    const d = parts[0];
    if (d.length < 5) return 'half';
    if (YEAR.test(d.slice(0, 4))) { y = d.slice(0, 4); n = d.slice(4); }
    else if (YEAR.test(d.slice(-4))) { y = d.slice(-4); n = d.slice(0, -4); }
    else return null;
  } else if (parts.length === 2) {
    if (YEAR.test(parts[0])) [y, n] = parts;
    else if (YEAR.test(parts[1])) [n, y] = parts;
    else return null;
  } else return null;
  const num = parseInt(n, 10);
  return num > 0 && n.length <= 5 ? { year: Number(y), num } : null;
}

export function mountCommittee(box: HTMLElement, fmt: Fmt): void {
  let ranges: [number, number, number][] = [];
  let w: Record<string, string> = {};
  try {
    ranges = JSON.parse(box.dataset.ranges || '[]');
    w = JSON.parse(box.dataset.words || '{}');
  } catch { return; }
  const form = box.querySelector<HTMLFormElement>('[data-el-committee-form]');
  const input = form?.querySelector<HTMLInputElement>('[name=num]');
  const out = box.querySelector<HTMLElement>('[data-el-committee-out]');
  if (!form || !input || !out) return;
  const slots = [...box.querySelectorAll<HTMLElement>('[data-el-committee-n]')];
  const rows = [...box.querySelectorAll<HTMLElement>('[data-el-committee-row]')];
  const blank = slots.map((s) => s.textContent ?? '—');

  // A phone's number pad has no slash: once the year's four digits are in, it is added.
  input.addEventListener('input', () => {
    const v = input.value;
    if (v.length < 5 || /[^0-9٠-٩۰-۹]/.test(v) || !YEAR.test(latin(v.slice(0, 4)))) return;
    const atEnd = input.selectionStart === v.length;
    input.value = `${v.slice(0, 4)}/${v.slice(4)}`;
    if (atEnd) input.setSelectionRange(input.value.length, input.value.length);
  });

  const show = (state: 'found' | 'either' | 'missing', text: string, hits: number[]) => {
    box.classList.remove('is-found', 'is-either', 'is-missing');
    box.classList.add(`is-${state}`);
    // A blank line in the client's text starts a new paragraph (each a <span>; designs show them as blocks).
    out.replaceChildren(...text.split(/\n\s*\n/).map((t) => {
      const s = document.createElement('span');
      s.textContent = t.trim();
      return s;
    }));
    slots.forEach((s, i) => { s.textContent = hits[i] ? fmt('%d', hits[i]) : blank[i]; });
    rows.forEach((r) => r.classList.toggle('is-hit', hits.includes(Number(r.dataset.elCommitteeRow))));
    box.dispatchEvent(new CustomEvent('el:committee', { detail: { hits } }));
  };

  const ask = (value: string, interactive: boolean) => {
    const m = readMember(value);
    if (m === 'empty' || m === 'half') {
      show('missing', w[m] ?? '', []);
      if (interactive) input.focus();
      return;
    }
    if (!m) { show('missing', w.missing ?? '', []); return; }
    const key = m.year * 100000 + m.num;
    const hits = ranges.filter(([, lo, hi]) => key >= lo && key <= hi).map(([n]) => n).sort((a, b) => a - b);
    // The number as the club writes it, kept left to right inside the Arabic sentence.
    const member = `⁦${m.year}/${m.num}⁩`;
    if (hits.length === 1) show('found', fmt(w.found ?? '%1$s', hits[0], member), hits);
    else if (hits.length > 1) show('either', fmt(w.either ?? '%1$s / %2$s', hits[0], hits[1], member), hits.slice(0, 2));
    else show('missing', w.missing ?? '', []);
    if (!interactive) return;
    // Close a phone's keyboard and bring the answer into view.
    if (window.matchMedia('(pointer: coarse)').matches) input.blur();
    const target = box.querySelector<HTMLElement>('[data-el-committee-result]') ?? out;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'auto' });
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    ask(input.value, true);
  });

  // Sent before this script loaded (the form also works as a plain link: ?num=…): answer it,
  // and take the number out of the address so it isn't shared or recorded.
  const sent = new URLSearchParams(location.search).get('num');
  if (sent !== null) {
    input.value = sent;
    ask(sent, false);
    try {
      const u = new URL(location.href);
      u.searchParams.delete('num');
      history.replaceState(null, '', u.toString());
    } catch { /* leave the address */ }
  }
}
