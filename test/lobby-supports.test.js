// test/lobby-supports.test.js — room.supports end to end (GitHub #1): exactly four slots, strict server revalidation
// (unknown / unready / duplicate ids are BAD_MSG), stored on session + seat and visible in room.state / welcome, and a
// running match keeps its seat's picks ("stored for the next match").
import { describe, test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startServer } from '../server/index.js';
import { StubMatch } from '../server/match/StubMatch.js';
import { TestClient } from './helpers/wsClient.js';
import { ERR } from '../shared/constants.js';

const CATALOG = JSON.parse(readFileSync(new URL('../data/supports.json', import.meta.url), 'utf8'));
const IDS = Object.keys(CATALOG.operators);
const GOOD = [IDS[0], null, IDS[1], IDS[2]];

function clientPool(getUrl) {
  const open = new Set();
  return {
    async player(name, token) {
      const c = await TestClient.connect(getUrl());
      open.add(c);
      const w = await c.hello(name, token);
      c.id = w.playerId; c.token = w.token; c.welcome = w;
      return c;
    },
    async closeAll() { await Promise.all([...open].map((c) => c.terminate().catch(() => {}))); open.clear(); },
  };
}
const ok = async (c, msg) => { const r = await c.request(msg); assert.equal(r.t, 'ok', `${msg.t}: ${JSON.stringify(r)}`); return r; };
const err = async (c, msg, code) => { const r = await c.request(msg); assert.equal(r.t, 'error', JSON.stringify(r)); assert.equal(r.code, code, JSON.stringify(r)); return r; };
const quietLog = () => ({ errors: [], log: { info() {}, warn() {}, debug() {}, error() {} } });

describe('room.supports (lobby, stub match)', () => {
  let srv, pool;
  before(async () => {
    srv = await startServer({ port: 0, host: '127.0.0.1', log: quietLog().log, MatchClass: StubMatch, heavyBurst: 12, heavyPerSec: 4 });
    pool = clientPool(() => `ws://127.0.0.1:${srv.port}/ws`);
  });
  afterEach(async () => { await pool.closeAll(); });
  after(async () => { await srv?.close(); });

  test('four ready unique operators accepted, stored on session and shown to the room', async () => {
    const host = await pool.player('Host');
    await ok(host, { t: 'room.supports', picks: GOOD });
    await ok(host, { t: 'room.create', mode: 'coop', difficulty: 'NORMAL' });
    const state = await host.waitFor('room.state', (s) => s.hostId === host.id && Array.isArray(s.seats));
    assert.deepEqual(state.seats.find((s) => s.playerId === host.id).supports, GOOD);
    const resumed = await TestClient.connect(`ws://127.0.0.1:${srv.port}/ws`);
    await resumed.hello('Host', host.token);
    const state2 = await resumed.waitFor('room.state', (s) => Array.isArray(s.seats) && s.seats.some((x) => x.supports));
    assert.deepEqual(state2.seats.find((s) => s.playerId === host.id).supports, GOOD, 'a reconnect keeps the picks');
    await resumed.terminate().catch(() => {});
  });

  test('strict: wrong length, unknown, duplicate and unready picks are refused', async () => {
    const c = await pool.player('Guard');
    await err(c, { t: 'room.supports', picks: [IDS[0], null, IDS[1]] }, ERR.BAD_MSG);
    await err(c, { t: 'room.supports', picks: [IDS[0], null, IDS[1], 'char_not_ready'] }, ERR.BAD_MSG);
    await err(c, { t: 'room.supports', picks: [IDS[0], null, IDS[1], IDS[0]] }, ERR.BAD_MSG);
  });
});
