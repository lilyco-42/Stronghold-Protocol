// public/js/ui/supportPicker.js — 自选外援 (GitHub #1): four fixed slots [5,5,6,6], each choosing a ready operator
// from data/supports.json or left empty. The choice is kept in localStorage (`sp.pref.supports` = { v:1, picks }) and
// mirrored to the server with `room.supports`; the server revalidates every pick, so a stale or forged selection can
// never field an unready operator. A running match takes what its seat had at its start — a change now is stored for
// the next game ("已保存，下一局生效").
//
// Skill selection per support reuses the ordinary loadout store (`setChoice` on the support chess id): the picker
// shows the three skills of the chosen operator and writes the choice there, exactly like the 干员调配 tab does for
// every other chess. Shop / battle integration consumes `supportIds()` (shared/supports.js).

import { useMemo, useState } from '../../vendor/hooks.module.js';
import { html, Button, Modal, MicroLabel, Fragment } from './components.js';
import { data, useData } from '../data.js';
import { createStore, loadPref, savePref, useStore } from '../store.js';
import { net } from '../net.js';
import { checkSupports, parseSupports, SUPPORT_TIERS } from '../../../shared/supports.js';
import { installPrefSync } from './loadoutSync.js';
import { t, N_ } from '../../../shared/i18n.js';
import { toast } from './toasts.js';

/** Parse a stored support loadout: `{ v: 1, picks: [...] }`; any junk becomes four empty slots. */
export function parseStoredSupports(raw) {
  const picks = raw && typeof raw === 'object' && raw.v === 1 ? parseSupports(raw.picks) : parseSupports(null);
  return picks;
}
export const toStoredSupports = (picks) => ({ v: 1, picks: parseSupports(picks) });

/** Browser store of the picked supports (the sync engine keeps `supportsSync` beside it). */
export const supportStore = createStore({
  supports: parseStoredSupports(loadPref('supports', null)),
  supportsSync: 'idle',
});
supportStore.subscribe((s) => savePref('supports', toStoredSupports(s.supports)));

/** Replace one slot; a duplicate pick is refused with a toast (the same guard as the server's). */
export function setSupport(slot, charId) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= SUPPORT_TIERS.length) return false;
  const picks = [...supportStore.get().supports];
  if (charId !== null && picks.includes(charId)) {
    toast(t('同一位干员只能选择一次'), 'warn');
    return false;
  }
  picks[slot] = charId;
  const res = checkSupports(picks, data.get('supports'));
  if (!res || !('ok' in res)) {
    toast(t(res?.detail || '这个外援尚未开放'), 'warn');
    return false;
  }
  supportStore.set({ supports: res.picks });
  return true;
}

let supportsSync = null;

/** Flush any debounced support edit before create / join / queue / start (GitHub #1's stale-4th-member rule). */
export function flushSupports() {
  return supportsSync ? supportsSync.flush() : Promise.resolve();
}

/** Keep the server's copy current. Call once at boot. Returns { flush, dispose }. */
export function installSupportsSync() {
  supportsSync = installPrefSync({
    net, target: supportStore, stateKey: 'supportsSync', key: 'supports',
    msgType: 'room.supports', field: 'picks', tag: 'supports',
    lockedText: N_('自选外援是局外设置，修改将在下一局生效'),
    prepare: async () => parseSupports(supportStore.get().supports),
  });
}

/** The dialog, opened from the 更新公告 / lobby button. Mount once in main.js. */
export function SupportPickerHost({ open, onClose }) {
  useData('supports', 'chess');
  const picks = useStore((s) => s.supports, undefined, supportStore);
  const [selected, setSelected] = useState(0);
  const catalog = data.get('supports');
  const operators = useMemo(() => {
    const raw = catalog?.operators || {};
    return Object.values(raw).filter((r) => r && r.ready === true);
  }, [catalog]);
  return html`<${Modal} open=${open} onClose=${onClose} title=${t('自选外援')} micro="SUPPORT · 4 SLOTS" class="support-picker"
    actions=${html`<${Button} onClick=${onClose}>${t('完成')}</${Button}>`}>
    <div class="support-picker__body">
      <p class="support-picker__lead">${t('五阶解锁前两位，六阶解锁后两位；同一位干员只能选择一次。')}</p>
      <div class="support-picker__slots">
        ${SUPPORT_TIERS.map((tier, i) => html`<button type="button" key=${i}
          class=${`support-picker__slot ${selected === i ? 'is-active' : ''}`} onClick=${() => setSelected(i)}>
          <${MicroLabel}>${t('{{tier}} 阶 · 外援 {{n}}', { tier, n: i + 1 })}</${MicroLabel}>
          <span>${picks[i] ? (catalog?.operators?.[picks[i]]?.name || picks[i]) : t('未携带')}</span>
        </button>`)}
      </div>
      <div class="support-picker__list">
        <button type="button" class="support-picker__option" onClick=${() => setSupport(selected, null)}>${t('不携带')}</button>
        ${operators.map((op) => html`<button type="button" key=${op.charId}
          class=${`support-picker__option ${picks.includes(op.charId) ? 'is-picked' : ''}`}
          onClick=${() => setSupport(selected, op.charId)}>
          <span class="support-picker__name">${op.name}</span>
          <span class="support-picker__bonds">${Array.isArray(op.bonds) ? op.bonds.join(' · ') : ''}</span>
        </button>`)}
      </div>
    </div>
  <//>`;
}

/** A small button that opens the picker; mount inside the app shell alongside other hosts. */
export function SupportButton() {
  const [open, setOpen] = useState(false);
  return html`<${Fragment}>
    <button type="button" class="support-picker__button" onClick=${() => setOpen(true)}>${t('自选外援')}</button>
    <${SupportPickerHost} open=${open} onClose=${() => setOpen(false)} />
  <//>`;
}
