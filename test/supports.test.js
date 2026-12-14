// test/supports.test.js — 自选外援 (GitHub #1) shared contract: fixed tiers, strict catalog validation, id remapping.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { SUPPORT_TIERS, SUPPORT_SLOTS, supportChessId, checkSupports, supportIds, parseSupports } from '../shared/supports.js';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG = JSON.parse(readFileSync(path.join(ROOT, 'data/supports.json'), 'utf8'));

test('four fixed slots, tiers 5/5/6/6', () => {
  assert.deepEqual(SUPPORT_TIERS, [5, 5, 6, 6]);
  assert.equal(SUPPORT_SLOTS, 4);
});

test('ids remap onto ordinary chess ids, with the elite suffix', () => {
  assert.equal(supportChessId(5, 'char_112_siege'), 'chess_support_5_char_112_siege_a');
  assert.equal(supportChessId(6, 'char_112_siege', true), 'chess_support_6_char_112_siege_b');
  assert.equal(supportChessId(4, 'char_112_siege'), null);
  assert.equal(supportChessId(5, '__proto__'), null);
});

describe('checkSupports', () => {
  test('accepts four ready, distinct operators and empty slots', () => {
    const ids = Object.keys(CATALOG.operators);
    assert.equal(ids.length >= SUPPORT_SLOTS, true);
    const picks = [ids[0], null, ids[1], ids[2]];
    const r = checkSupports(picks, CATALOG);
    assert.equal(r.ok, true);
    assert.deepEqual(r.picks, picks);
  });
  test('rejects a partial roster, a duplicate, an unknown id, and a not-ready operator', () => {
    const ids = Object.keys(CATALOG.operators);
    assert.equal(checkSupports([ids[0], null, ids[1]], CATALOG).error, 'BAD_MSG');
    assert.equal(checkSupports([ids[0], null, ids[1], ids[0]], CATALOG).detail, '同一位干员只能选择一次');
    assert.equal(checkSupports([ids[0], null, ids[1], 'char_unknown'], CATALOG).detail, '未知外援');
    assert.equal(checkSupports([ids[0], null, ids[1], 42], CATALOG).error, 'BAD_MSG');
    const locked = { ...CATALOG, operators: { ...CATALOG.operators, [ids[3]]: { charId: ids[3], ready: false } } };
    assert.equal(checkSupports([ids[0], null, ids[1], ids[3]], locked).detail, '这个外援尚未开放');
  });
});

test('supportIds keeps tier-distinct ids, in slot order', () => {
  const ids = Object.keys(CATALOG.operators);
  const picks = [ids[0], null, ids[1], ids[2]];
  assert.deepEqual(supportIds(picks), [
    `chess_support_5_${ids[0]}_a`,
    `chess_support_6_${ids[1]}_a`,
    `chess_support_6_${ids[2]}_a`,
  ]);
  assert.deepEqual(supportIds(null), []);
});

test('parseSupports always yields four safe slots', () => {
  assert.deepEqual(parseSupports(null), [null, null, null, null]);
  assert.deepEqual(parseSupports(['char_a', 'bad id', null, '__proto__']), ['char_a', null, null, null]);
  assert.deepEqual(parseSupports(['char_a', 'char_b', 'char_c', 'char_d', 'extra']), ['char_a', 'char_b', 'char_c', 'char_d']);
});
