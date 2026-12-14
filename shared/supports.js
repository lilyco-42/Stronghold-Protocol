// shared/supports.js — 自选外援 (GitHub #1): the id-remapping contract shared by the client, the server and the
// (future) battle integration. An external support is NOT a new chess implementation: it is mapped onto the ordinary
// chess id `chess_support_<tier>_<charId>_<golden ? 'b' : 'a'>`, so shop / merge / bond / battle rules keep working.
//
// Four slots, fixed tiers: [5, 5, 6, 6]. `picks` is an array of length 4; each entry is a charId (string) or null
// (not carried). The checks here are deliberately pure and strict: a pick must be an operator in the catalog with
// `ready === true`, an operator may occupy only one slot, and the four slots are always sent together (a partial
// array is a bad frame, never a partial loadout).

/** The tier of each slot, in the order the UI shows them. */
export const SUPPORT_TIERS = Object.freeze([5, 5, 6, 6]);

/** Slot count (derived, so it cannot drift from the tier table). */
export const SUPPORT_SLOTS = SUPPORT_TIERS.length;

/** localStorage / wire key of a player's picked supports. */
export const SUPPORTS_PREF = 'supports.v1';

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const UNSAFE = new Set(['__proto__', 'constructor', 'prototype']);
const isId = (v) => typeof v === 'string' && ID.test(v) && !UNSAFE.has(v);

/**
 * The chess id of a support's normal (`a`) or elite (`b`) form.
 * @param {number} tier 5 or 6
 * @param {string} charId catalog charId
 * @param {boolean} [golden]
 */
export function supportChessId(tier, charId, golden = false) {
  if (!SUPPORT_TIERS.includes(tier) || !isId(charId)) return null;
  return `chess_support_${tier}_${charId}_${golden ? 'b' : 'a'}`;
}

/** The catalog's operators as an array of records (unknown catalog shapes → []). @param {any} catalog */
export function supportCatalog(catalog) {
  if (!catalog || typeof catalog !== 'object') return [];
  const raw = Array.isArray(catalog) ? catalog : (Array.isArray(catalog.operators) ? catalog.operators : Object.values(catalog.operators || {}));
  return raw.filter((r) => r && typeof r === 'object' && isId(r.charId));
}

/**
 * Validate a `picks` array against a catalog.
 * @param {any} picks
 * @param {any} catalog data/supports.json (or its operators array)
 * @returns {{ok: true, picks: Array<string|null>} | {error: string, detail: string}}
 */
export function checkSupports(picks, catalog) {
  if (!Array.isArray(picks) || picks.length !== SUPPORT_SLOTS) return { error: 'BAD_MSG', detail: '请选择四个外援槽位' };
  const records = supportCatalog(catalog);
  const byId = new Map(records.map((r) => [r.charId, r]));
  const seen = new Set();
  const out = [];
  for (const p of picks) {
    if (p === null) { out.push(null); continue; }
    if (!isId(p)) return { error: 'BAD_MSG', detail: 'bad support id' };
    const rec = byId.get(p);
    if (!rec) return { error: 'BAD_MSG', detail: '未知外援' };
    if (rec.ready !== true) return { error: 'BAD_MSG', detail: '这个外援尚未开放' };
    if (seen.has(p)) return { error: 'BAD_MSG', detail: '同一位干员只能选择一次' };
    seen.add(p);
    out.push(p);
  }
  return { ok: true, picks: out };
}

/**
 * The chess ids a loadout brings into a match: one normal id per filled slot (the elite form is made by the ordinary
 * merge rule, so it is not pre-granted). Same operator at two tiers stays two distinct ids, as in the community
 * server; the bond de-duplication rule is applied by the bond counter, not here.
 * @param {Array<string|null>} picks
 */
export function supportIds(picks) {
  if (!Array.isArray(picks)) return [];
  const out = [];
  SUPPORT_TIERS.forEach((tier, i) => {
    const id = supportChessId(tier, picks[i]);
    if (id) out.push(id);
  });
  return out;
}

/** Clean a stored/wire value into a 4-slot array; junk entries become null. @param {any} raw */
export function parseSupports(raw) {
  if (!Array.isArray(raw)) return [null, null, null, null];
  return SUPPORT_TIERS.map((_, i) => (isId(raw[i]) ? raw[i] : null));
}
