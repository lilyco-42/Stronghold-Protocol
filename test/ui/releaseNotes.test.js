// test/ui/releaseNotes.test.js — the 更新公告 dialog (GitHub #5): dynamic sections come from the data layer, the
// one-auto-open-per-tab-session marker is honest (and never throws), and the dialog/button are actually wired into
// the app shell. Rendering itself is checked through the shared Modal (focus trap + Esc) whose own tests cover those.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const mod = () => import(pathToFileURL(path.join(ROOT, 'public/js/ui/releaseNotes.js')).href);

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

describe('buildNotes', () => {
  test('dynamic skin counts and support names come from data, not from a hard-coded list', async () => {
    const { buildNotes } = await mod();
    const store = { get: (name) => ({
      skins: { counts: { chars: 115, skins: 174 } },
      supports: {
        a: { name: '能天使', ready: true },
        b: { name: '塞雷娅', ready: false },
        c: { name: '银灰', ready: true },
      },
    })[name] ?? null };
    const notes = buildNotes(store);
    assert.deepEqual(notes.skins, { chars: '115', skins: '174' });
    assert.deepEqual(notes.supports, ['能天使', '银灰'], 'not-ready operators are not advertised');
  });

  test('a missing or malformed data file degrades to placeholders, never a crash', async () => {
    const { buildNotes } = await mod();
    assert.deepEqual(buildNotes({ get: () => null }), { skins: { chars: '—', skins: '—' }, supports: [] });
    assert.deepEqual(buildNotes(null), { skins: { chars: '—', skins: '—' }, supports: [] });
    assert.deepEqual(buildNotes({ get: () => ({ counts: 'x', list: [null, 3, { name: 7 }] }) }).supports, []);
    // a prepared array shape works too
    assert.deepEqual(buildNotes({ get: (n) => (n === 'supports' ? [{ name: '斯卡蒂', ready: true }] : null) }).supports, ['斯卡蒂']);
  });
});

describe('claimAutoOpen', () => {
  test('the first call in a tab session claims the auto-open, later calls do not', async () => {
    const { claimAutoOpen } = await mod();
    const storage = fakeStorage();
    assert.equal(claimAutoOpen(storage), true);
    assert.equal(claimAutoOpen(storage), false);
    assert.equal(storage.map.get('sp.release-notes.v1'), '1');
    assert.equal(claimAutoOpen(fakeStorage()), true, 'a new tab session opens again');
  });

  test('storage disabled / throwing never crashes the app shell', async () => {
    const { claimAutoOpen } = await mod();
    const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
    assert.equal(claimAutoOpen(broken), false);
  });
});

describe('app wiring', () => {
  const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
  test('the host is mounted once in main.js and its stylesheet ships with the client', () => {
    const main = read('public/js/main.js');
    assert.equal((main.match(/<\$\{ReleaseNotesHost\}/g) || []).length, 1);
    assert.ok(/import \{ ReleaseNotesHost \} from '\.\/ui\/releaseNotes\.js'/.test(main));
    assert.ok(/href="\/css\/release-notes\.css"/.test(read('public/index.html')));
    assert.ok(/Modal/.test(read('public/js/ui/releaseNotes.js')), 'uses the shared focus-trapping Modal');
  });
});
