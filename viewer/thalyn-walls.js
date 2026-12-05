// ★ WALKABLE PHONE COPY · G1, THE VIEWER HALF (2026-12-05, Mike's go via the interior lead: "my nephew can share what he built and I walked it
// on my phone"). Before this the web walk stopped at trunks, door leaves and the card fence outdoors, and at walls only inside a resident interior:
// from outside you walked straight through every building.
//
// The export (Unity GltfWallSidecar, gate Thalyn_GltfWallSidecar) writes World_walls.json beside World_web_lite.glb: what the GAME walk collides with,
// as plan segments in horizontal BANDS of bandM (absolute height). A door, gate, pend or merge arch is a hole in the walk's own colliders, so it is
// a GAP in the segments: nothing here knows about doors. A lintel lives in the bands above the chest, so the door stays open.
//   Format v1: { version:1, frame:"gltf", bandM, verticalNy, sources:{…}, segments:N, bands:[ { k, y0, seg:[x0,z0,x1,z1, …] }, … ] }
//   (glTF frame, metres: the viewer's own world frame, the frame living.trunks already come in.)
//
// The walker tests ONE band, the one at its chest: k = floor((feetY + 1.2) / bandM), and slides out to its radius (0.25 m: the game walker's) off
// every segment within reach - the trunk field's way (makeTrunkField), bucketed per band on an 8 m grid. A step that CROSSED a segment (a low frame
// rate, a fast run) is put back on the side it came from: no tunnelling. No file (an older export, a share without it, a 404) ⇒ count 0, block()
// always null: the walk is exactly as before.
// Pure (no three.js): node viewer/thalyn-walls.test.mjs.

export const CHEST_M = 1.2, RADIUS_M = 0.25, CELL_M = 8;
// ★ a SHARED world's sidecar is player-supplied: never trust its numbers to size the work. A coordinate past MAX_ABS_M, a segment touching more than
// MAX_CELLS_PER_SEG grid cells (a 360 m piece across a diagonal), or segments past MAX_SEGMENTS are skipped and counted (the measured 3-building
// set was 51.6 k segments; a city is a few hundred k at most).
export const MAX_ABS_M = 1e5, MAX_CELLS_PER_SEG = 4096, MAX_SEGMENTS = 400000, MAX_CELL_ENTRIES = 4000000;   // the last bounds the WHOLE index (400 k × 4096 would not be)

export function makeWallField(radius = RADIUS_M) {
  let bandM = 0.5, bands = new Map(), count = 0, stamp = 0, seen = new Uint32Array(0), segs = new Float64Array(0);
  const key = (cx, cz) => cx + ',' + cz;

  /** A parsed World_walls.json (or null / anything unreadable ⇒ no walls). Returns a one-line description. */
  function set(j) {
    bands = new Map(); count = 0;
    if (!j || typeof j !== 'object' || +j.version !== 1 || !Array.isArray(j.bands)) return 'no wall sidecar';
    if (j.frame && j.frame !== 'gltf') return `wall sidecar frame '${j.frame}' not understood - walls stay walk-through`;
    bandM = +j.bandM > 0 ? +j.bandM : 0.5;
    let n = 0; for (const b of j.bands) if (b && Array.isArray(b.seg)) n += b.seg.length >> 2;
    n = Math.min(n, MAX_SEGMENTS);
    segs = new Float64Array(n * 4); seen = new Uint32Array(n); stamp = 0;
    let i = 0, skipped = 0, entries = 0;
    for (const b of j.bands) {
      if (!b || !Array.isArray(b.seg) || !Number.isFinite(+b.k)) continue;
      let cells = bands.get(+b.k); if (!cells) { cells = new Map(); bands.set(+b.k, cells); }
      for (let q = 0; q + 3 < b.seg.length; q += 4) {
        const x0 = +b.seg[q], z0 = +b.seg[q + 1], x1 = +b.seg[q + 2], z1 = +b.seg[q + 3];
        if (![x0, z0, x1, z1].every(Number.isFinite) || Math.max(Math.abs(x0), Math.abs(z0), Math.abs(x1), Math.abs(z1)) > MAX_ABS_M) { skipped++; continue; }
        if (i >= n) { skipped++; continue; }
        segs[4 * i] = x0; segs[4 * i + 1] = z0; segs[4 * i + 2] = x1; segs[4 * i + 3] = z1;
        // every cell the segment's box (grown by the radius) touches
        const ax = Math.floor((Math.min(x0, x1) - radius) / CELL_M), bx = Math.floor((Math.max(x0, x1) + radius) / CELL_M);
        const az = Math.floor((Math.min(z0, z1) - radius) / CELL_M), bz = Math.floor((Math.max(z0, z1) + radius) / CELL_M);
        const span = (bx - ax + 1) * (bz - az + 1);
        if (span > MAX_CELLS_PER_SEG || entries + span > MAX_CELL_ENTRIES) { skipped++; continue; }
        entries += span;
        for (let cx = ax; cx <= bx; cx++) for (let cz = az; cz <= bz; cz++) {
          const k = key(cx, cz); let c = cells.get(k); if (!c) { c = []; cells.set(k, c); } c.push(i);
        }
        i++; count++;
      }
    }
    const sk = skipped ? ` (${skipped} skipped: out of range, too long, or past the caps)` : '';
    return count ? `${count} wall segment(s) in ${bands.size} band(s) of ${bandM} m block the walk${sk}` : 'the wall sidecar holds no segment' + sk;
  }

  /** The band a walker with its feet at feetY tests (its chest). */
  const bandOf = feetY => Math.floor((feetY + CHEST_M) / bandM);

  /** The walk's step (ox,oz) → (x,z) with its feet at feetY: null = free, else the corrected { x, z } (slid out to the radius). */
  function block(ox, oz, x, z, feetY) {
    if (!count || !Number.isFinite(feetY)) return null;
    const cells = bands.get(bandOf(feetY)); if (!cells) return null;
    let px = x, pz = z, moved = false;
    for (let pass = 0; pass < 3; pass++) {   // a corner pushes twice: settle it
      const c = cells.get(key(Math.floor(px / CELL_M), Math.floor(pz / CELL_M))); if (!c) break;
      if (++stamp === 0xffffffff) { seen.fill(0); stamp = 1; }
      let any = false;
      for (const i of c) {
        if (seen[i] === stamp) continue; seen[i] = stamp;
        const r = pushOut(segs[4 * i], segs[4 * i + 1], segs[4 * i + 2], segs[4 * i + 3], ox, oz, px, pz, radius);
        if (r) { px = r.x; pz = r.z; moved = any = true; }
      }
      if (!any) break;
    }
    return moved ? { x: px, z: pz } : null;
  }

  return { set, block, bandOf, get count() { return count; }, get bandM() { return bandM; }, get bands() { return bands.size; } };
}

/** One segment (ax,az)-(bx,bz) against a step (ox,oz) → (px,pz): null = clear, else where the walker stands (radius off the segment, on the side it
 *  came from when the step crossed the segment's line within its length). Exported for the bench. */
export function pushOut(ax, az, bx, bz, ox, oz, px, pz, radius) {
  const ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez;
  if (L2 < 1e-12) {   // a point: a trunk
    let dx = px - ax, dz = pz - az; const d = Math.hypot(dx, dz);
    if (d >= radius) return null; if (d < 1e-6) { dx = ox - ax; dz = oz - az; } const l = Math.hypot(dx, dz) || 1;
    return { x: ax + dx / l * radius, z: az + dz / l * radius };
  }
  const L = Math.sqrt(L2), nx = -ez / L, nz = ex / L;   // a unit normal
  const sOld = (ox - ax) * nx + (oz - az) * nz, sNew = (px - ax) * nx + (pz - az) * nz;
  // crossed the line? (opposite sides, the crossing inside the segment): back to the old side, at the radius
  if (sOld * sNew < 0) {
    const t = sOld / (sOld - sNew), cx = ox + (px - ox) * t, cz = oz + (pz - oz) * t;
    const u = ((cx - ax) * ex + (cz - az) * ez) / L2;
    if (u >= 0 && u <= 1) {
      const side = sOld >= 0 ? 1 : -1, along = ((px - ax) * ex + (pz - az) * ez) / L2, uc = Math.max(0, Math.min(1, along));
      return { x: ax + ex * uc + nx * side * radius, z: az + ez * uc + nz * side * radius };
    }
  }
  // within the radius of the segment: slide out along the closest-point direction (the wall face, or round its end)
  const u = Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / L2));
  const qx = ax + ex * u, qz = az + ez * u; let dx = px - qx, dz = pz - qz; const d = Math.hypot(dx, dz);
  if (d >= radius) return null;
  if (d < 1e-6) { const side = sOld >= 0 ? 1 : -1; dx = nx * side; dz = nz * side; } else { dx /= d; dz /= d; }
  return { x: qx + dx * radius, z: qz + dz * radius };
}

/** World_walls.json beside a world URL (World_web.glb / World_web_lite.glb), or null when the URL is not one. */
export function wallsUrlFor(worldUrl) {
  if (typeof worldUrl !== 'string' || !/World_web(_lite)?\.glb(\?.*)?$/i.test(worldUrl)) return null;
  return worldUrl.replace(/World_web(_lite)?\.glb(\?.*)?$/i, 'World_walls.json');
}
