// One Astro build = one client rendered with one design-system combination.
// The combination is chosen by environment variables and wired in through
// Vite aliases, so only the chosen parts enter the bundle.
import { defineConfig } from 'astro/config';
import { copyFileSync, createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { satteri } from '@astrojs/markdown-satteri';
import { siteLinks } from './src/lib/site-links.mjs';
import { collectTokens, colorMixFallback } from './src/lib/color-mix-fallback.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const env = process.env;

const CLIENT = env.CLIENT || 'lfis';
const SYSTEM = env.SYSTEM || 'baseline';
const mode = env.FSS_MODE || 'site';

const clientDir = path.join(root, 'clients', CLIENT);
if (!existsSync(path.join(clientDir, 'client.json'))) {
  throw new Error(`Unknown client "${CLIENT}": clients/${CLIENT}/client.json not found`);
}
const client = JSON.parse(readFileSync(path.join(clientDir, 'client.json'), 'utf8'));

// The design the client chose for its live site: client.json "live" names one of its samples.
// It fills every part (and the hero clip) that the environment leaves unset, so the live
// build needs only CLIENT, and a design change in the repository reaches the live site
// without touching the hosting's build command. Order: DS_* > the live sample > SYSTEM.
const live = mode === 'site' && client.live ? client.samples?.find((s) => s.id === client.live) : null;
if (mode === 'site' && client.live && !live) throw new Error(`client.json "live": no sample with id "${client.live}"`);
const parts = {
  palette: env.DS_PALETTE || live?.palette || SYSTEM,
  type: env.DS_TYPE || live?.type || SYSTEM,
  layout: env.DS_LAYOUT || live?.layout || SYSTEM,
  motion: env.DS_MOTION || live?.motion || SYSTEM,
};
const heroVideo = env.HERO_VIDEO ?? live?.heroVideo ?? '';
for (const [part, system] of Object.entries(parts)) {
  if (!existsSync(path.join(root, 'design-systems', system))) {
    throw new Error(`Unknown design system "${system}" for ${part} (design-systems/${system} not found)`);
  }
}

const used = [...new Set(Object.values(parts))];
const sampleId = env.SAMPLE_ID || live?.id || (used.length === 1 ? used[0] : `mix-${parts.palette}-${parts.type}-${parts.layout}-${parts.motion}`);
const ds = (system, file) => path.join(root, 'design-systems', system, file);

// Ready-made colours for browsers without color-mix() (src/lib/color-mix-fallback.mjs): the
// palette's colours plus the custom properties the used design systems define. A palette with
// both a light and a dark scheme has no single answer, so it gets none; so does anything that
// can't be read (the step is then simply off).
function colorTokens() {
  if (mode !== 'site') return null;
  try {
    const source = readFileSync(ds(parts.palette, 'palette.ts'), 'utf8')
      .replace(/^\s*import\s+type\b[^;]*;/gm, '')
      .replace(/export\s+const\s+palette\s*(?::\s*\w+)?\s*=/, 'return');
    const palette = new Function(source)();
    if (!palette || palette.scheme === 'both') return null;
    const c = palette.scheme === 'dark' ? palette.dark : palette.light;
    const table = new Map(Object.entries({ ...c, highlight: c.highlight ?? c.accent })
      .map(([k, v]) => [`--c-${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}`, v]));
    const dirs = [...new Set([...Object.values(parts), 'baseline'])].map((s) => path.join(root, 'design-systems', s))
      .concat(path.join(root, 'apps/site/src'));
    for (const dir of dirs) {
      for (const f of readdirSync(dir, { recursive: true })) {
        if (/\.(css|astro|ts)$/.test(String(f))) collectTokens(readFileSync(path.join(dir, String(f)), 'utf8'), table);
      }
    }
    return table;
  } catch (e) {
    console.warn(`[fss] color-mix fallbacks off: ${e.message}`);
    return null;
  }
}
const mixTokens = colorTokens();
const base = env.BASE || '/';
const stockClips = path.join(root, 'stock', 'clips');
// Files the hero clips use from the shared library ("/media/stock/<file>" in client.json):
// only the sample's own clip when one is chosen (HERO_VIDEO), else every clip the client lists.
const heroVideos = client.heroVideos ?? {};
const heroClipFiles = [...new Set((heroVideo && heroVideos[heroVideo] ? [heroVideos[heroVideo]] : Object.values(heroVideos))
  .flatMap((v) => [v.src, v.webm])
  .filter((src) => typeof src === 'string' && src.startsWith('/media/stock/'))
  .map((src) => src.slice('/media/stock/'.length)))];
// A client whose default-language home lives at the site root (Genesis: English at "/")
// declares `slug: ""` on that page. Otherwise the root sends visitors to the default
// language's home (Arabic first for LFIS).
const homeAtRoot = readdirSync(path.join(clientDir, 'content'), { recursive: true })
  .filter((f) => String(f).endsWith('.md'))
  .some((f) => /^slug:\s*(""|''|"\/"|'\/'|\/)?\s*$/m.test(readFileSync(path.join(clientDir, 'content', String(f)), 'utf8').split(/^---\s*$/m)[1] ?? ''));
const rootRedirect = mode === 'site' && !homeAtRoot ? { '/': `${base.replace(/\/+$/, '')}/${client.defaultLocale}/` } : {};

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  // Until a client has a production domain, canonical URLs point at its preview.
  site: env.SITE_URL || `https://${client.domains.production || client.domains.preview.split('/')[0]}`,
  base,
  // Client files (video, PDFs) belong to each sample; the comparison page gets none.
  publicDir: mode === 'site' ? path.join(clientDir, 'public') : path.join(root, 'apps/site/.no-public'),
  redirects: rootRedirect,
  markdown: {
    // Imported text stays exactly as written (no smart quotes); raw HTML in content
    // becomes real elements so siteLinks can fix their links too.
    processor: satteri({
      features: { smartPunctuation: false, rawHtml: true },
      hastPlugins: [siteLinks({ base, edusync: client.edusync })],
    }),
  },
  outDir: env.OUT_DIR ? path.resolve(root, env.OUT_DIR) : path.join(root, 'dist', CLIENT, sampleId),
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  integrations: [
    {
      // Hero clips live once in the shared stock library (stock/clips). A site build gets
      // only the clips its client.json "heroVideos" names, at /media/stock/<file>; the dev
      // server serves them from the library.
      name: 'fss-stock-clips',
      hooks: {
        'astro:server:setup': ({ server }) => {
          server.middlewares.use((req, res, next) => {
            const m = /\/media\/stock\/([\w.-]+\.(?:mp4|webm))$/.exec((req.url || '').split('?')[0]);
            const file = m && path.join(stockClips, m[1]);
            if (!file || !existsSync(file)) return next();
            res.setHeader('Content-Type', file.endsWith('.webm') ? 'video/webm' : 'video/mp4');
            createReadStream(file).pipe(res);
          });
        },
        'astro:build:done': ({ dir }) => {
          if (mode !== 'site') return;
          const target = path.join(fileURLToPath(dir), 'media', 'stock');
          for (const name of heroClipFiles) {
            const from = path.join(stockClips, name);
            if (!existsSync(from)) throw new Error(`Hero clip "${name}" not found in stock/clips`);
            mkdirSync(target, { recursive: true });
            copyFileSync(from, path.join(target, name));
          }
        },
      },
    },
    {
      // An election client's live build carries the small server (server/elections-worker.js)
      // as a Cloudflare Pages _worker.js, with a _routes.json that sends only /api/* to it.
      // Previews (NOINDEX) and other clients get nothing.
      name: 'fss-elections-worker',
      hooks: {
        'astro:build:done': ({ dir }) => {
          if (mode !== 'site' || client.kind !== 'elections' || env.NOINDEX === '1' || base !== '/') return;
          const out = fileURLToPath(dir);
          copyFileSync(fileURLToPath(new URL('./server/elections-worker.js', import.meta.url)), path.join(out, '_worker.js'));
          writeFileSync(path.join(out, '_routes.json'), JSON.stringify({ version: 1, include: ['/api/*'], exclude: [] }) + '\n');
        },
      },
    },
    {
      name: 'fss-gallery-index',
      hooks: {
        'astro:config:setup': ({ injectRoute }) => {
          if (env.FSS_MODE === 'gallery-index') {
            injectRoute({ pattern: '/', entrypoint: fileURLToPath(new URL('./src/gallery/Index.astro', import.meta.url)) });
          }
        },
      },
    },
  ],
  vite: {
    define: {
      'import.meta.env.FSS_CLIENT': JSON.stringify(CLIENT),
      'import.meta.env.FSS_SAMPLE': JSON.stringify(sampleId),
      // The commit a hosted build came from (Cloudflare Pages sets CF_PAGES_COMMIT_SHA), shown
      // in the generator meta so anyone can tell from outside which version is live.
      'import.meta.env.FSS_COMMIT': JSON.stringify((env.CF_PAGES_COMMIT_SHA || env.COMMIT_SHA || '').slice(0, 7)),
      'import.meta.env.FSS_PARTS': JSON.stringify(parts),
      'import.meta.env.FSS_MODE': JSON.stringify(mode),
      'import.meta.env.FSS_SHOW_DRAFTS': JSON.stringify(env.SHOW_DRAFTS === '1'),
      'import.meta.env.FSS_SHOW_TODO': JSON.stringify(env.SHOW_TODO !== '0'),
      'import.meta.env.FSS_NOINDEX': JSON.stringify(env.NOINDEX === '1'),
      'import.meta.env.FSS_HERO_VIDEO': JSON.stringify(heroVideo),
      'import.meta.env.FSS_PUBLIC_DIR': JSON.stringify(path.join(clientDir, 'public')),
    },
    resolve: {
      alias: {
        '@engine': fileURLToPath(new URL('./src/lib', import.meta.url)),
        // Election clients: data shapes, widgets (Video, SupportApp, ComplaintForm) and runtime.
        '@elections': fileURLToPath(new URL('./src/elections', import.meta.url)),
        // The election page renderer enters the bundle only for election clients; others get a stub.
        '@elections-page': fileURLToPath(new URL(client.kind === 'elections' ? './src/elections/Page.astro' : './src/elections/Off.astro', import.meta.url)),
        // The layout system's election sections (layout/elections/index.ts), or baseline's when it has none.
        // Kept out of layout/index.ts so school builds never bundle them.
        '@layout-elections': existsSync(ds(parts.layout, 'layout/elections/index.ts')) ? ds(parts.layout, 'layout/elections/index.ts') : ds('baseline', 'layout/elections/index.ts'),
        '@client': clientDir,
        '@stock': path.join(root, 'stock'),
        '@systems': path.join(root, 'design-systems'),
        '@palette': ds(parts.palette, 'palette.ts'),
        '@type': ds(parts.type, 'type.ts'),
        '@layout': ds(parts.layout, 'layout'),
        '@motion': ds(parts.motion, 'motion'),
      },
    },
    server: { fs: { allow: [root] } },
    ...(mixTokens ? { css: { postcss: { plugins: [colorMixFallback(mixTokens)] } } } : {}),
  },
});
