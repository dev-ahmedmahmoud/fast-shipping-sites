// What counts as "text". Everything not listed here is design/config and can NOT be changed by the bot.
// This is the single place Ahmed reviews. Patterns: "*" matches exactly one path segment.

/** Only these files, only these string values. Paths are relative to CLIENT_DIR. */
export const EDITABLE = {
  // elections.json: EVERY string is text, except design/config keys and values that look like code.
  // (The site builder keeps adding sections; a fixed list went stale and refused real text edits.)
  'elections.json': {
    type: 'json',
    mode: 'deny',
    denyKeys: [
      'id', 'slug', 'href', 'url', 'icon', 'image', 'card', 'logo', 'logoMono', 'cardLogo', 'crest', 'crestSmall',
      'footerLogo', 'shareImage', 'gallery', 'color', 'group', 'leader', 'leads', 'at', 'timezone',
      'postalCode', 'filename', 'types', 'site', 'video', 'poster', 'src', 'mp4', 'webm', 'youtube', 'embed',
      'lang', 'dir', 'type', 'variant', 'layout', 'theme', 'style', 'class', 'mode', 'key', 'ref', 'candidate', 'file',
    ],
    denyPaths: ['/complaints/fields/*/options/*', '/election/location/country'],     // form values sent to the server; country code
  },
  // Only text-like values of client.json. Domains, api, samples, logo, colours etc. stay out.
  'client.json': {
    type: 'json',
    rules: [
      { pattern: '/name/ar', kind: 'text' }, { pattern: '/shortName/ar', kind: 'text' }, { pattern: '/motto/ar', kind: 'text' },
      { pattern: '/contact/address', kind: 'text' }, { pattern: '/contact/hours', kind: 'text' },
      { pattern: '/contact/phones/*', kind: 'phone' }, { pattern: '/contact/whatsapp/*', kind: 'phone' },
      { pattern: '/contact/emails/*', kind: 'email' }, { pattern: '/contact/mapUrl', kind: 'url' },
      { pattern: '/social/*/label', kind: 'text' }, { pattern: '/social/*/href', kind: 'url' },
      { pattern: '/copyright/ar', kind: 'text' }, { pattern: '/footerCredit/text/ar', kind: 'text' },
    ],
  },
};

/** Markdown pages: content/**.md. Front-matter keys and HTML text nodes of the body. */
export const MD_FRONT_MATTER_KEYS = ['title', 'description', 'titleTag', 'navLabel'];
export const MD_GLOB_PREFIX = 'content/';

/** Friendly page names + routes for messages and preview links (best effort; Ahmed can adjust). */
export const JSON_SECTIONS = {
  election: { ar: 'موعد ومكان الانتخابات', en: 'Election date and place', route: '/' },
  list: { ar: 'اسم القائمة وشعارها', en: 'List name and slogan', route: '/' },
  groups: { ar: 'مجموعات المرشحين', en: 'Candidate groups', route: '/team/' },
  candidates: { ar: 'مرشح', en: 'Candidate', route: '/team/' },
  files: { ar: 'الملفات', en: 'Files', route: '/files/' },
  vote: { ar: 'انتخب القائمة', en: 'Vote block', route: '/' },
  ui: { ar: 'نصوص الواجهة', en: 'Interface words', route: '/' },
  home: { ar: 'الصفحة الرئيسية', en: 'Home page', route: '/' },
  teamPage: { ar: 'صفحة المرشحين', en: 'Team page', route: '/team/' },
  filesPage: { ar: 'صفحة الملفات', en: 'Files page', route: '/files/' },
  support: { ar: 'صفحة فريق الدعم', en: 'Support team page', route: '/support/' },
  complaints: { ar: 'صفحة الشكاوى', en: 'Complaints page', route: '/complaints/' },
  chrome: { ar: 'القائمة العلوية والفوتر', en: 'Menu and footer', route: '/' },
};

// Limits
export const LIMITS = {
  maxEditsPerChange: 12,
  maxTextLength: 1500,          // hard cap for any value
  growthFactor: 3,              // new value may be at most max(200, old*3) characters
  inProgressPerPerson: 2,
  requestsPerHour: 10,          // per person
  firesPerHour: 25,             // all people together (the routine allows 30/hour)
  checkEverySec: 10,            // how often GitHub is asked about one request
  agentTimeoutSec: 30 * 60,
  maxIncomingChars: 1500,
};

export function pathAllowed(clientDir, path) {
  if (typeof path !== 'string' || path.includes('..') || path.includes('\\') || path.startsWith('/')) return false;
  if (!path.startsWith(clientDir + '/')) return false;
  const rel = path.slice(clientDir.length + 1);
  if (rel === 'elections.json' || rel === 'client.json') return true;
  return rel.startsWith(MD_GLOB_PREFIX) && rel.endsWith('.md');
}
