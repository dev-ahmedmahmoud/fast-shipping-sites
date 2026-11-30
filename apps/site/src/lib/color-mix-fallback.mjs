// Old browsers and color-mix(). Safari before 16.2 (iPhones left on iOS 15) and Chrome
// before 111 don't know color-mix(): a rule that mixes a palette colour loses that colour
// there (a band's navy background turns transparent, a gold edge disappears). This PostCSS
// step gives them the same colours, worked out at build time:
//
//   .band { color: red; background: color-mix(in oklab, var(--c-accent) 55%, var(--c-ink)); padding: 1rem }
// becomes
//   .band { color: red; background: #112c52; padding: 1rem }
//   @supports (color: color-mix(in oklab, red, red)) { .band { background: color-mix(in oklab, var(--c-accent) 55%, var(--c-ink)) } }
//
// A browser that knows color-mix() reads the original right after the ready-made colour, from
// the same selector at the same place in the cascade, so it draws exactly what it drew
// before. The copy also repeats every later declaration of the rule that could touch the same
// property (a shorthand or longhand of it, e.g. border-color then border-top), so their order
// is unchanged. @keyframes can't hold @supports: a keyframes set with a mixed colour is
// written twice, ready-made first and the original after it inside @supports (the last set
// of a name wins).
//
// The colours come from the build's palette (--c-*) and from custom properties the design
// system defines with one single value (--st-night, ...). A mix that needs anything else
// (currentColor, a property set per element or by script, one defined with different values
// in different places) is left exactly as it is: old browsers lose that one colour, as before.

const SUPPORTS = '(color: color-mix(in oklab, red, red))';
const DYNAMIC = Symbol('dynamic');

// ---- custom properties: name -> raw value, or DYNAMIC when it can't be known at build time ----

/** Adds the custom property definitions found in a source file (CSS, Astro, TS) to `table`. */
export function collectTokens(text, table) {
  for (const m of text.matchAll(/(?<![\w-])(--[A-Za-z0-9_-]+)\s*:\s*([^;}]*)/g)) {
    const name = m[1];
    const value = m[2].replace(/!important\s*$/i, '').replace(/\s+/g, ' ').trim();
    if (!value || /[${`'"]/.test(value) || value.includes('{')) { table.set(name, DYNAMIC); continue; }
    const known = table.get(name);
    if (known === undefined) table.set(name, value);
    else if (known !== value) table.set(name, DYNAMIC);
  }
  // Written by a script, or from an object of styles ({'--x': value}): set per element.
  for (const m of text.matchAll(/setProperty\(\s*['"`](--[A-Za-z0-9_-]+)/g)) table.set(m[1], DYNAMIC);
  for (const m of text.matchAll(/['"`](--[A-Za-z0-9_-]+)['"`]\s*:/g)) table.set(m[1], DYNAMIC);
  return table;
}

// ---- colours: sRGB channels 0..1 plus alpha ----

const NAMED = { transparent: [0, 0, 0, 0], black: [0, 0, 0, 1], white: [1, 1, 1, 1] };

function parseHex(s) {
  const h = s.slice(1);
  if (!/^[0-9a-f]+$/i.test(h) || ![3, 4, 6, 8].includes(h.length)) return null;
  const full = h.length < 6 ? [...h].map((c) => c + c).join('') : h;
  const n = (i) => parseInt(full.slice(i, i + 2), 16) / 255;
  return [n(0), n(2), n(4), full.length === 8 ? n(6) : 1];
}

function parseRgb(s) {
  const m = /^rgba?\(([^()]*)\)$/i.exec(s);
  if (!m) return null;
  const parts = m[1].replace(/\s*\/\s*/, ' / ').split(/\s*,\s*|\s+/).filter((p) => p && p !== '/');
  if (parts.length < 3 || parts.length > 4) return null;
  const ch = parts.slice(0, 3).map((p) => (p.endsWith('%') ? parseFloat(p) / 100 : parseFloat(p) / 255));
  const a = parts[3] === undefined ? 1 : parts[3].endsWith('%') ? parseFloat(parts[3]) / 100 : parseFloat(parts[3]);
  if ([...ch, a].some((x) => !Number.isFinite(x))) return null;
  return [...ch.map((x) => Math.min(1, Math.max(0, x))), Math.min(1, Math.max(0, a))];
}

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function srgbToOklab([r, g, b]) {
  const [lr, lg, lb] = [r, g, b].map(toLinear);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToSrgb([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((c) => toGamma(Math.min(1, Math.max(0, c))));
}

const SPACES = {
  oklab: { to: srgbToOklab, from: oklabToSrgb },
  srgb: { to: (c) => c.slice(0, 3), from: (c) => c },
  'srgb-linear': { to: (c) => c.slice(0, 3).map(toLinear), from: (c) => c.map((x) => toGamma(Math.min(1, Math.max(0, x)))) },
};

// ---- reading values ----

/** Splits at top-level occurrences of `sep` (a comma, or whitespace when sep is ' '). */
function splitTop(s, sep) {
  const out = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    if (depth === 0 && (sep === ' ' ? /\s/.test(ch) : ch === sep)) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter((x, i, all) => x !== '' || (sep !== ' ' && all.length > 1));
}

/** The end index (exclusive) of the parenthesised group opening at s[open] === '('. */
function closing(s, open) {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === '(') depth++;
    else if (s[i] === ')' && --depth === 0) return i + 1;
  }
  return -1;
}

function evalColor(raw, tokens, depth = 0) {
  const s = raw.trim();
  if (depth > 20 || !s) return null;
  const lower = s.toLowerCase();
  if (lower in NAMED) return NAMED[lower];
  if (s.startsWith('#')) return parseHex(s);
  if (/^rgba?\(/i.test(s)) return parseRgb(s);
  if (/^var\(/i.test(s) && closing(s, 3) === s.length) {
    const [name, ...rest] = splitTop(s.slice(4, -1), ',');
    const value = tokens.get(name.trim());
    if (value === DYNAMIC) return null;
    if (value !== undefined) return evalColor(value, tokens, depth + 1);
    return rest.length ? evalColor(rest.join(','), tokens, depth + 1) : null;
  }
  if (/^color-mix\(/i.test(s) && closing(s, 9) === s.length) return evalMix(s.slice(10, -1), tokens, depth + 1);
  return null;
}

function evalMix(inner, tokens, depth) {
  const args = splitTop(inner, ',');
  if (args.length !== 3) return null;
  const how = /^in\s+([a-z-]+)$/i.exec(args[0]);
  const space = how && SPACES[how[1].toLowerCase()];
  if (!space) return null;
  const parsed = args.slice(1).map((arg) => {
    const parts = splitTop(arg, ' ');
    let pct = null;
    if (/^[\d.]+%$/.test(parts[0])) pct = parseFloat(parts.shift());
    else if (/^[\d.]+%$/.test(parts[parts.length - 1])) pct = parseFloat(parts.pop());
    return { color: evalColor(parts.join(' '), tokens, depth), pct };
  });
  if (parsed.some((p) => !p.color || (p.pct !== null && !(p.pct >= 0 && p.pct <= 100)))) return null;
  let [p1, p2] = parsed.map((p) => p.pct);
  if (p1 === null && p2 === null) [p1, p2] = [50, 50];
  else if (p1 === null) p1 = 100 - p2;
  else if (p2 === null) p2 = 100 - p1;
  const sum = p1 + p2;
  if (sum <= 0) return null;
  const mult = sum < 100 ? sum / 100 : 1;
  const [w1, w2] = [p1 / sum, p2 / sum];
  const [c1, c2] = parsed.map((p) => p.color);
  const alpha = c1[3] * w1 + c2[3] * w2;
  if (alpha === 0) return [0, 0, 0, 0];
  const [a1, a2] = [space.to(c1), space.to(c2)];
  const mixed = a1.map((v, i) => (v * c1[3] * w1 + a2[i] * c2[3] * w2) / alpha);
  return [...space.from(mixed), alpha * mult];
}

function format([r, g, b, a]) {
  const [R, G, B] = [r, g, b].map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255));
  if (a >= 0.9995) return '#' + [R, G, B].map((c) => c.toString(16).padStart(2, '0')).join('');
  return `rgba(${R},${G},${B},${+a.toFixed(3)})`;
}

/** The value with every color-mix() worked out, or null when any of them can't be. */
export function staticValue(value, tokens) {
  let out = '';
  let i = 0;
  const lower = value.toLowerCase();
  for (;;) {
    const at = lower.indexOf('color-mix(', i);
    if (at < 0) return out + value.slice(i);
    const end = closing(value, at + 9);
    if (end < 0) return null;
    const color = evalColor(value.slice(at, end), tokens);
    if (!color) return null;
    out += value.slice(i, at) + format(color);
    i = end;
  }
}

// ---- the PostCSS step ----

const family = (prop) => {
  const p = prop.toLowerCase();
  return p.startsWith('--') ? p : p.replace(/^-[a-z]+-/, '').split('-')[0];
};
const hasMix = (node) => node.type === 'decl' && /color-mix\(/i.test(node.value);
const inKeyframes = (node) => {
  for (let p = node.parent; p; p = p.parent) if (p.type === 'atrule' && /keyframes$/i.test(p.name)) return true;
  return false;
};

/** The PostCSS plugin; `tokens` comes from collectTokens plus the palette's --c-* colours. */
export function colorMixFallback(tokens) {
  return {
    postcssPlugin: 'fss-color-mix-fallback',
    OnceExit(root, { AtRule }) {
      const supports = () => new AtRule({ name: 'supports', params: SUPPORTS });

      const sets = [];
      root.walkAtRules(/keyframes$/i, (kf) => { sets.push(kf); });
      for (const kf of sets) {
        const ready = kf.clone();
        let changed = false;
        ready.walkDecls((d) => {
          if (!hasMix(d)) return;
          const v = staticValue(d.value, tokens);
          if (v !== null) { d.value = v; changed = true; }
        });
        if (!changed) continue;
        const wrap = supports();
        kf.before(ready);
        kf.replaceWith(wrap);
        wrap.append(kf);
      }

      const rules = [];
      root.walkRules((rule) => {
        if (inKeyframes(rule)) return;
        // Nested rules or at-rules inside a rule: their order against the copy would change.
        if (rule.nodes.some((n) => n.type !== 'decl' && n.type !== 'comment')) return;
        if (rule.nodes.some(hasMix)) rules.push(rule);
      });
      for (const rule of rules) {
        const ready = new Map();
        for (const d of rule.nodes) {
          if (!hasMix(d)) continue;
          const v = staticValue(d.value, tokens);
          if (v !== null) ready.set(d, v);
        }
        if (!ready.size) continue;
        const copy = rule.clone();
        copy.removeAll();
        const families = new Set();
        for (const d of rule.nodes) {
          if (d.type !== 'decl') continue;
          if (ready.has(d)) families.add(family(d.prop));
          if (families.has(family(d.prop))) copy.append(d.clone());
        }
        for (const [d, v] of ready) d.value = v;
        const wrap = supports();
        wrap.append(copy);
        rule.after(wrap);
      }
    },
  };
}
colorMixFallback.postcss = true;
