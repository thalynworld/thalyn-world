// ★ PHONE COPY G1 bench: node viewer/thalyn-walls.test.mjs → ALL PASS. Pure: thalyn-walls.js only.
// The sidecar here is written in the exporter's exact v1 shape (GltfWallSidecar: { version:1, frame:"gltf", bandM, verticalNy, sources, segments,
// bands:[{ k, y0, seg }] }): a 10 × 6 m house on flat ground at y 0, 0.5 m bands, with a 1.0 m door gap in its south wall whose lintel starts at 2.1 m.
import { makeWallField, pushOut, wallsUrlFor, CHEST_M, RADIUS_M, MAX_SEGMENTS, MAX_CELL_ENTRIES } from './thalyn-walls.js';

let fails = 0, passes = 0;
const check = (name, ok, detail = '') => { ok ? passes++ : fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

function house() {
  const bands = [];
  for (let k = 0; k < 8; k++) {   // 0..4 m
    const y0 = k * 0.5, seg = [];
    seg.push(0, 6, 10, 6, 10, 0, 10, 6, 0, 0, 0, 6);         // north, east, west walls
    if (y0 + 0.5 <= 2.1) seg.push(0, 0, 4.5, 0, 5.5, 0, 10, 0);   // south wall with the door gap 4.5..5.5 (below the lintel)
    else seg.push(0, 0, 10, 0);                             // over the lintel: whole
    bands.push({ k, y0, seg });
  }
  return { version: 1, frame: 'gltf', bandM: 0.5, verticalNy: 0.35, sources: { shells: 1 }, segments: bands.reduce((n, b) => n + b.seg.length / 4, 0), bands };
}

// ── no file / an older export: nothing changes ──
{
  const w = makeWallField();
  check('absent: describe', w.set(null) === 'no wall sidecar');
  check('absent: block is null', w.block(0, -1, 0, 0.1, 0) === null);
  check('bad version', w.set({ version: 2, bands: [] }) === 'no wall sidecar' && w.count === 0);
  check('foreign frame refused', w.set({ version: 1, frame: 'unity', bands: [{ k: 2, seg: [0, 0, 1, 0] }] }).includes("not understood") && w.count === 0);
  check('garbage segment skipped', (w.set({ version: 1, frame: 'gltf', bandM: 0.5, bands: [{ k: 2, seg: [0, 0, 'x', 0, 1, 1, 2, 2] }] }), w.count === 1));
}

const w = makeWallField(); const said = w.set(house());
check('house: loaded', w.count === 8 * 3 + 4 * 2 + 4 && w.bands === 8, said);
check('chest band: feet 0 → k 2', w.bandOf(0) === 2 && CHEST_M === 1.2);
check('radius is the game walker\'s 0.25 m', RADIUS_M === 0.25);

// walking into the south wall from outside (z -1 → -0.1) stops 0.25 m off it
{ const r = w.block(2, -1, 2, -0.1, 0); check('face: slid out to the radius', r && near(r.x, 2) && near(r.z, -0.25), JSON.stringify(r)); }
// along the wall (grazing) keeps the along-motion
{ const r = w.block(1, -0.3, 3, -0.2, 0); check('graze: along kept, pushed off', r && near(r.x, 3) && near(r.z, -0.25), JSON.stringify(r)); }
// tunnelling: a big step straight through the wall is put back outside
{ const r = w.block(2, -0.5, 2, 1.5, 0); check('tunnel: back on its own side', r && r.z < 0 && near(r.z, -0.25), JSON.stringify(r)); }
// through the door gap (x 5, 1.0 m gap, radius 0.25 → 0.5 m clear): free all the way in
{ let ok = true; for (let z = -1; z < 2; z += 0.1) if (w.block(5, z - 0.1, 5, z, 0) !== null) ok = false; check('door gap: walk straight in', ok); }
// inside, the walls hold too (the north wall from inside)
{ const r = w.block(5, 5.5, 5, 5.9, 0); check('inside: the north wall stops you', r && near(r.z, 5.75), JSON.stringify(r)); }
// the door's jamb end: a walker brushing the jamb is pushed round its end, not through
{ const r = w.block(4.4, -0.4, 4.6, 0.05, 0); check('jamb end: pushed off the end', r && Math.hypot(r.x - 4.5, r.z - 0) >= 0.25 - 1e-9, JSON.stringify(r)); }
// a corner (inside, NE): both walls push
{ const r = w.block(9.5, 5.5, 9.9, 5.9, 0); check('corner: both walls', r && near(r.x, 9.75) && near(r.z, 5.75), JSON.stringify(r)); }
// up on a 3 m roof walk, chest band k 8 is past the house's bands: free (the sidecar has no band there)
check('a band with no segment: free', w.block(2, -1, 2, -0.1, 3) === null);
// feet at 1.0 m (on a stair inside): chest 2.2 → band 4 (over the lintel): the door is SHUT at that height, the walls the same
{ const r = w.block(5, -0.5, 5, -0.1, 1.0); check('over the lintel: the doorway blocks at that height', r && near(r.z, -0.25), JSON.stringify(r)); }
check('no feetY: free (never guess)', w.block(2, -1, 2, -0.1, undefined) === null);

// a point segment (zero length) acts as a post
{ const r = pushOut(0, 0, 0, 0, -1, 0, -0.1, 0, 0.25); check('post: pushed out', r && near(r.x, -0.25) && near(r.z, 0), JSON.stringify(r)); }

// cells: one 40 m segment crossing five 8 m cells blocks in each of them
{
  const f = makeWallField(); f.set({ version: 1, frame: 'gltf', bandM: 0.5, bands: [{ k: 2, y0: 1, seg: [-20, 3, 20, 3] }] });
  let ok = true; for (let x = -19; x <= 19; x += 2) { const r = f.block(x, 2, x, 2.9, 0); if (!r || !near(r.z, 2.75)) ok = false; }
  check('a long segment blocks in every cell it crosses', ok);
}

// a hostile shared sidecar: huge coordinates, a segment across the planet, more segments than the cap - refused in bounded time, the rest kept
{
  const f = makeWallField(); const seg = [1e12, 0, 1e12 + 1, 0, -50000, -50000, 50000, 50000, 0, 0, 1, 0];
  const t0 = performance.now(); const said = f.set({ version: 1, frame: 'gltf', bandM: 0.5, bands: [{ k: 2, y0: 1, seg }] }); const t = performance.now() - t0;
  check('hostile: out-of-range and planet-long skipped, the sane one kept, fast', f.count === 1 && said.includes('2 skipped') && t < 50, `${said} in ${t.toFixed(1)} ms`);
  const many = new Array((MAX_SEGMENTS + 10) * 4); for (let i = 0; i < MAX_SEGMENTS + 10; i++) { many[4 * i] = i % 100; many[4 * i + 1] = 0; many[4 * i + 2] = i % 100 + 1; many[4 * i + 3] = 0; }
  const g = makeWallField(); const s2 = g.set({ version: 1, frame: 'gltf', bandM: 0.5, bands: [{ k: 2, y0: 1, seg: many }] });
  check('hostile: segment count capped', g.count === MAX_SEGMENTS && s2.includes('10 skipped'), s2.slice(0, 90));
}

// the WHOLE index is bounded: many long-but-legal segments (each ~4000 cells) stop at the entry budget, in bounded time
{
  const n = 2000, seg = []; for (let i = 0; i < n; i++) seg.push(-250, i, 250, i + 250);   // ~63 × 32 cells each
  const f = makeWallField(); const t0 = performance.now(); const said = f.set({ version: 1, frame: 'gltf', bandM: 0.5, bands: [{ k: 2, y0: 1, seg }] }); const t = performance.now() - t0;
  check('hostile: total cell entries capped', f.count > 0 && f.count < n && said.includes('skipped') && t < 2000, `${said.slice(0, 70)} in ${t.toFixed(0)} ms (cap ${MAX_CELL_ENTRIES})`);
}

// urls: beside the world, both copies; anything else ⇒ null
check('url: lite', wallsUrlFor('https://x/a/World_web_lite.glb?v=3') === 'https://x/a/World_walls.json');
check('url: web', wallsUrlFor('/w/World_web.glb') === '/w/World_walls.json');
check('url: not a world', wallsUrlFor('/w/Table.glb') === null && wallsUrlFor(null) === null);

// cost: a big city's sidecar (60 k segments, the measured Doune+market+rotunda set was 51.6 k) - set + 10 k steps
{
  const bands = []; let s = 1;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 40; k++) { const seg = []; for (let i = 0; i < 1500; i++) { const x = rnd() * 400 - 200, z = rnd() * 400 - 200, a = rnd() * 6.283, l = 0.5 + rnd() * 6; seg.push(x, z, x + Math.cos(a) * l, z + Math.sin(a) * l); } bands.push({ k, y0: k * 0.5, seg }); }
  const f = makeWallField(); let t0 = performance.now(); f.set({ version: 1, frame: 'gltf', bandM: 0.5, bands }); const tSet = performance.now() - t0;
  t0 = performance.now(); for (let i = 0; i < 10000; i++) { const x = rnd() * 400 - 200, z = rnd() * 400 - 200; f.block(x, z, x + 0.05, z, rnd() * 15); } const tStep = (performance.now() - t0) / 10000;
  check('cost: 60 k segments load < 300 ms, a step < 0.05 ms', tSet < 300 && tStep < 0.05, `load ${tSet.toFixed(0)} ms, ${(tStep * 1000).toFixed(1)} µs a step`);
}

console.log(fails === 0 ? `ALL PASS (${passes})` : `${fails} FAIL, ${passes} pass`);
process.exit(fails === 0 ? 0 : 1);
