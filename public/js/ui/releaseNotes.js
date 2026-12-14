// public/js/ui/releaseNotes.js — the "更新公告" dialog (GitHub #5).
//
// The dialog opens once per page load (once per tab session: a reload in the same tab does not nag again), and a small
// always-on button in every screen reopens it on demand. The body is built from the game's own data files, so adding a
// skin or a support operator does not mean editing this file: `buildNotes()` reads `data` at render time and falls back
// to a short static section when a file has not loaded yet.
//
// The component is deliberately self-contained: it mounts as a sibling of the screens (main.js `App`), takes the shared
// `Modal` (focus trap, Esc, backdrop click) and never touches the match state. All text is rendered as text nodes by
// Preact's `html` template, never as innerHTML.

import { useEffect, useMemo, useState } from '../../vendor/hooks.module.js';
import { html, Button, Modal, MicroLabel, Fragment } from './components.js';
import { data } from '../data.js';
import { t } from '../../../shared/i18n.js';

/** sessionStorage key: one automatic open per tab session. A fresh tab / cleared storage opens it again. */
const SESSION_KEY = 'sp.release-notes.v1';

/** Counts in the skins data file, kept as text so a missing file degrades to "—". */
const num = (v) => (Number.isFinite(v) ? String(v) : '—');

/**
 * Build the notice's dynamic sections from the loaded game data.
 * Pure apart from reading `data.get` (which is synchronous and returns null until a file is ready), so a test can
 * drive it with a fake store. Unknown / malformed records are ignored: a bad data file must not break the dialog.
 * @param {{ get?: (name: string) => any }} store
 * @returns {{ skins: {chars: string, skins: string}, supports: string[] }}
 */
export function buildNotes(store = data) {
  const get = (name) => (typeof store?.get === 'function' ? store.get(name) : null);
  const skins = get('skins');
  const supports = get('supports');
  const chars = skins?.counts?.chars;
  const total = skins?.counts?.skins;
  const list = [];
  if (supports && typeof supports === 'object') {
    const entries = Array.isArray(supports) ? supports : (Array.isArray(supports.list) ? supports.list : Object.entries(supports).map(([id, rec]) => ({ id, ...(rec || {}) })));
    for (const rec of entries) {
      if (!rec || typeof rec !== 'object') continue;
      if (rec.ready === false) continue;
      const name = rec.name;
      if (typeof name === 'string' && name && !list.includes(name)) list.push(name);
    }
  }
  return { skins: { chars: num(chars), skins: num(total) }, supports: list.slice(0, 32) };
}

/** Read / write the one-auto-open-per-session marker. Never throws (private browsing, storage disabled). */
export function claimAutoOpen(storage = globalThis.sessionStorage) {
  try {
    if (storage.getItem(SESSION_KEY) === '1') return false;
    storage.setItem(SESSION_KEY, '1');
    return true;
  } catch { return false; }
}

/**
 * The dialog and its reopen button. Mount once near the root of the app (main.js).
 */
export function ReleaseNotesHost() {
  const [open, setOpen] = useState(false);
  const notes = useMemo(() => buildNotes(), []);
  useEffect(() => {
    // A page load is one automatic open; after that only the button can bring the dialog back.
    if (claimAutoOpen()) setOpen(true);
  }, []);
  return html`<${Fragment}>
    <button type="button" class="release-notes__button" aria-label=${t('更新公告')} onClick=${() => setOpen(true)}>
      <span class="release-notes__button-mark" aria-hidden="true">!</span>
      <span class="release-notes__button-text">${t('更新公告')}</span>
    </button>
    <${Modal} open=${open} onClose=${() => setOpen(false)} title=${t('更新公告')} micro="RELEASE NOTES" class="release-notes"
      actions=${html`<${Button} onClick=${() => setOpen(false)}>${t('知道了')}</${Button}>`}>
      <div class="release-notes__body">
        <p class="release-notes__lead">${t('卫戍协议：盟约 · 版本更新说明')}</p>
        <section>
          <${MicroLabel}>${t('本次更新')}</${MicroLabel}>
          <ul>
            <li>${t('新增房间内文字聊天与服务器跑马灯公告（房间内输入 /chat 可开关聊天）')}</li>
            <li>${t('新增快速匹配队列与难度选择；匹配中可随时取消')}</li>
            <li>${t('修复 Android 端可选 3D 素材加载阻塞战场挂载的问题')}</li>
          </ul>
        </section>
        <section>
          <${MicroLabel}>${t('皮肤图鉴')}</${MicroLabel}>
          <p>${t('已收录 {{chars}} 位干员的 {{skins}} 款皮肤', { chars: notes.skins.chars, skins: notes.skins.skins })}</p>
        </section>
        ${notes.supports.length ? html`<section>
          <${MicroLabel}>${t('外援 · 所属盟约')}</${MicroLabel}>
          <ul class="release-notes__supports">${notes.supports.map((name) => html`<li key=${name}>${name}</li>`)}</ul>
        </section>` : null}
      </div>
    <//>
  </>`;
}
