// Sharing to WhatsApp from an iPhone or iPad. The site's share links are WhatsApp's web links
// with no number (https://wa.me/?text=…), which on Android open the "send to" list. On iOS the
// same link opens WhatsApp but not the list, so nobody can be picked (reported 27 Nov). There,
// a press on any such link opens WhatsApp's own address instead, whatsapp://send?text=…, which
// does show the list. Links to a set number (wa.me/<number>, the complaints form) are left
// alone: they open that chat on every phone. Delegated, so links made or changed later (the
// share kit's chosen message, the supporters' own link) are covered too.
//
// Inside another app's browser on iOS (the site opened from a Facebook post, Instagram,
// Messenger, TikTok…) the app blocks whatsapp:// and WhatsApp's web link too (reported 4 Dec).
// There the press opens the iPhone's own share sheet with the message (WhatsApp is on it).
// Where an app offers no share sheet, the message is copied and a short note says how to send
// it: open WhatsApp and paste, or open the page in Safari from the app's menu.

export interface ShareWords {
  /** The note's title, e.g. «أرسل الرسالة عبر واتساب». */
  title: string;
  /** The message was copied: open WhatsApp, pick the chat, paste. */
  copied: string;
  /** Copying failed: the message is shown below, copy it by hand. */
  copy: string;
  /** Or open the page in Safari from the app's menu (⋯) and share from there. */
  safari: string;
  /** The button that tries WhatsApp directly. */
  open: string;
  close: string;
}

/** WhatsApp's mark, for the dialogs (this note, the complaints QR code). */
export const WA_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 0 0-7.7 13.6L3 21l4.5-1.2A9 9 0 1 0 12 3Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 8.5c0 3.5 2.5 6.5 6.5 6.5l1-1.6-2-1-1 1c-1.2-.4-2.6-1.8-3-3l1-1-1-2Z" fill="currentColor"/></svg>';

const UA = navigator.userAgent;

const ios = (): boolean =>
  /iP(hone|ad|od)/.test(UA)
  // iPadOS asks for the desktop site and calls itself a Mac; a Mac has no touch screen.
  || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 0);

/** Another app's browser (on iOS): the apps' own marks, or no "Safari/" (Safari, Chrome,
 *  Firefox, Edge and the Google app all carry it; an app's bare web view does not). */
const inApp = (): boolean =>
  /FBAN|FBAV|FBIOS|FB_IAB|FBSS|Instagram|Messenger|LinkedInApp|Twitter|Snapchat|musical_ly|Bytedance|TikTok|Line\/|MicroMessenger|Pinterest/i.test(UA)
  || !/Safari\//.test(UA);

/** The text of a WhatsApp share link with no number, or null for any other link. */
function shareText(href: string): string | null {
  let u: URL;
  try { u = new URL(href); } catch { return null; }
  const host = u.hostname.replace(/^www\./, '');
  const path = u.pathname.replace(/\/+$/, '');
  const noNumber = (host === 'wa.me' && path === '') || (host === 'api.whatsapp.com' && path === '/send' && !u.searchParams.get('phone'));
  return noNumber ? (u.searchParams.get('text') ?? '') : null;
}

const app = (text: string) => `whatsapp://send?text=${encodeURIComponent(text)}`;

/** Copies in the same tap (the old way works in every web view; the new one as a backup). */
function copy(text: string): boolean {
  const t = document.createElement('textarea');
  t.value = text;
  t.setAttribute('readonly', '');
  t.style.cssText = 'position:fixed;inset-block-start:0;opacity:0;font-size:16px';
  document.body.append(t);
  t.select();
  t.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* not allowed here */ }
  t.remove();
  if (!ok) navigator.clipboard?.writeText(text).catch(() => {});
  return ok;
}

/** The note when the app has no share sheet (same look as the complaints QR dialog). */
function note(text: string, copied: boolean, w: ShareWords): void {
  if (typeof HTMLDialogElement !== 'function') {
    window.alert(`${copied ? w.copied : w.copy}\n\n${w.safari}`);
    return;
  }
  const dlg = document.createElement('dialog');
  dlg.className = 'el-qr el-wa-note';
  dlg.setAttribute('aria-labelledby', 'el-wa-title');
  const badge = document.createElement('span'); badge.className = 'el-qr__badge'; badge.innerHTML = WA_ICON;
  const h = document.createElement('h2'); h.id = 'el-wa-title'; h.className = 'el-qr__title'; h.textContent = w.title;
  const p = document.createElement('p'); p.className = 'el-qr__text'; p.textContent = copied ? w.copied : w.copy;
  const parts: Node[] = [badge, h, p];
  if (!copied) {
    const box = document.createElement('textarea');
    box.className = 'el-wa-note__msg'; box.readOnly = true; box.value = text; box.rows = 4;
    box.addEventListener('focus', () => box.select());
    parts.push(box);
  }
  const a = document.createElement('a'); a.className = 'el-qr__web'; a.href = app(text); a.innerHTML = WA_ICON; a.append(w.open);
  const s = document.createElement('p'); s.className = 'el-qr__text el-wa-note__safari'; s.textContent = w.safari;
  const close = document.createElement('button'); close.type = 'button'; close.className = 'el-qr__close'; close.textContent = w.close;
  // Opened with the focus on Close, not in the message box (which would jump to its end).
  close.autofocus = true;
  close.addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.append(...parts, a, s, close);
  document.body.append(dlg);
  dlg.showModal();
}

function shareInApp(text: string, w: ShareWords): void {
  const fallback = () => note(text, copy(text), w);
  if (typeof navigator.share !== 'function') { fallback(); return; }
  // Called in the tap itself (the share sheet needs it). Closing the sheet is not a failure.
  navigator.share({ text }).catch((err: unknown) => {
    if ((err as { name?: string } | null)?.name !== 'AbortError') fallback();
  });
}

export function initWhatsAppShare(words: ShareWords | null | undefined): void {
  if (!ios()) return;
  const embedded = inApp() && !!words;
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!a) return;
    const text = shareText(a.href);
    if (text === null) return;
    e.preventDefault();
    if (embedded) shareInApp(text, words!);
    else location.href = app(text);
  });
}
