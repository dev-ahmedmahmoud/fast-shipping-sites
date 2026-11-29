// Emits Cloudflare Pages' `_redirects` file: the site root to the default
// language's home, plus any page that lists `oldSlugs` (URLs it used to have).
// Also `_headers`: Astro's built files (/_astro/, their names change with their content)
// are kept by browsers for a year instead of four hours.
// The root also gets a static meta-refresh page from astro.config.mjs, for hosts
// that ignore `_redirects`.
import type { APIRoute } from 'astro';
import client from '@client/client.json';
import { pages, homeOf, type Entry } from '@engine/content';
import { url } from '@engine/links';
import type { Locale } from '@engine/i18n';

function lines(): string[] {
  const out: string[] = [];
  if (!pages.some((e: Entry) => e.slug === '')) out.push(`${url('')} ${homeOf(client.defaultLocale as Locale).href} 301`);
  for (const e of pages) {
    const old = Array.isArray(e.fm.oldSlugs) ? (e.fm.oldSlugs as string[]) : [];
    for (const o of old) {
      const from = url(o);
      out.push(`${from} ${e.href} 301`);
      if (from.length > 1 && from.endsWith('/')) out.push(`${from.slice(0, -1)} ${e.href} 301`);
    }
  }
  return out;
}

const HEADERS = '/_astro/*\n  Cache-Control: public, max-age=31536000, immutable\n';

export function getStaticPaths() {
  if (import.meta.env.FSS_MODE !== 'site') return [];
  return [...(lines().length ? [{ params: { redirects: '_redirects' } }] : []), { params: { redirects: '_headers' } }];
}

export const GET: APIRoute = ({ params }) => new Response(
  params.redirects === '_headers' ? HEADERS : lines().join('\n') + '\n',
  { headers: { 'Content-Type': 'text/plain' } },
);
