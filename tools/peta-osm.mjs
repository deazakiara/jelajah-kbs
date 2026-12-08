// ============================================================
// PETA SKALA NYATA — menyusun geometri peta dari OpenStreetMap
// ------------------------------------------------------------
// Membaca tools/osm-kbs.json (cuplikan Overpass API; © kontributor OpenStreetMap, ODbL)
// lalu menulis ulang bagian geometri di src/data.js: batas lahan, danau, jalan raya,
// graf jalur pejalan kaki, dan posisi zona / fasilitas / titik QR.
//
// Koordinat dunia = proyeksi lurus dari lintang-bujur:
//   x = (lon - lon0) * mLon / unit      (timur +)
//   z = -(lat - lat0) * mLat / unit     (selatan +)       1 unit = 5 m
//
// Jalankan: node tools/peta-osm.mjs            (menulis src/data.js + tools/peta-osm.svg)
//           node tools/peta-osm.mjs --dry      (hanya laporan + svg)
// ============================================================
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DRY = process.argv.includes('--dry');
const osm = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/osm-kbs.json'), 'utf8'));

const GEO = { lon0: 112.7364, lat0: -7.2958, mLon: 110420, mLat: 110570, unit: 5 };
const P = ([lon, lat]) => [(lon - GEO.lon0) * GEO.mLon / GEO.unit, -(lat - GEO.lat0) * GEO.mLat / GEO.unit];
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100, R1 = p => [r1(p[0]), r1(p[1])];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const inPoly = (p, pl) => { let c = false; for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) { const [xi, zi] = pl[i], [xj, zj] = pl[j]; if ((zi > p[1]) !== (zj > p[1]) && p[0] < (xj - xi) * (p[1] - zi) / (zj - zi) + xi) c = !c; } return c; };
const segD = (p, a, b) => { const vx = b[0] - a[0], vz = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vz) / (vx * vx + vz * vz || 1))); return Math.hypot(p[0] - (a[0] + t * vx), p[1] - (a[1] + t * vz)); };
const segT = (p, a, b) => { const vx = b[0] - a[0], vz = b[1] - a[1]; return Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vz) / (vx * vx + vz * vz || 1))); };
const polyD = (p, pl, closed = true) => { let m = 1e9; for (let i = 0; i < pl.length - (closed ? 0 : 1); i++) m = Math.min(m, segD(p, pl[i], pl[(i + 1) % pl.length])); return m; };
function dp(pts, tol) { if (pts.length < 3) return pts.slice(); let mi = 0, md = 0; for (let i = 1; i < pts.length - 1; i++) { const d = segD(pts[i], pts[0], pts[pts.length - 1]); if (d > md) { md = d; mi = i; } } if (md <= tol) return [pts[0], pts[pts.length - 1]]; return dp(pts.slice(0, mi + 1), tol).slice(0, -1).concat(dp(pts.slice(mi), tol)); }
const centroid = pl => [pl.reduce((s, p) => s + p[0], 0) / pl.length, pl.reduce((s, p) => s + p[1], 0) / pl.length];
const pt = name => { const o = osm.points.find(p => p.name === name); if (!o) throw new Error('titik OSM tidak ada: ' + name); return P(o.p); };
const pts = name => osm.points.filter(p => p.name === name).map(o => P(o.p));
const bld = name => { const o = osm.buildings.find(b => b.name === name); if (!o) throw new Error('bangunan OSM tidak ada: ' + name); return centroid(o.g.slice(0, -1).map(P)); };

// ---------------- LAHAN ----------------
const landFull = osm.land.slice(0, -1).map(P);
const land = dp([...landFull, landFull[0]], 0.25).slice(0, -1).map(R1);
const landD = p => polyD(p, landFull);
const bbox = { x0: Math.min(...land.map(p => p[0])), x1: Math.max(...land.map(p => p[0])), z0: Math.min(...land.map(p => p[1])), z1: Math.max(...land.map(p => p[1])) };

// ---------------- GRAF JALUR (footway + jalan servis di dalam kawasan) ----------------
let V = {}; let E = new Map(); const ek = (a, b) => a < b ? a + '|' + b : b + '|' + a;
const addE = (a, b, f) => { if (a !== b && !E.has(ek(a, b))) E.set(ek(a, b), { a, b, ...(f || {}) }); };
for (const w of osm.paths) { if (w.bridge) continue; for (let i = 0; i < w.nodes.length; i++) { const id = 'o' + w.nodes[i]; V[id] = P(w.g[i]); if (i) addE('o' + w.nodes[i - 1], id); } }
const keep = id => inPoly(V[id], landFull) && landD(V[id]) > 0.35;
for (const [k, e] of [...E]) if (!keep(e.a) || !keep(e.b)) E.delete(k);
const adj = () => { const g = {}; for (const e of E.values()) { (g[e.a] = g[e.a] || []).push(e.b); (g[e.b] = g[e.b] || []).push(e.a); } return g; };
// ujung buntu yang hampir menyentuh jalur lain disambungkan (di OSM kadang tidak berbagi simpul)
{ const g = adj(); let n = 0; for (const id of Object.keys(g)) { if (g[id].length !== 1) continue; let best = null; for (const [k, e] of E) { if (e.a === id || e.b === id) continue; const d = segD(V[id], V[e.a], V[e.b]); if (d < 2.2 && (!best || d < best.d)) best = { d, k, e, t: segT(V[id], V[e.a], V[e.b]) }; } if (!best) continue; const { e, t, k } = best; if (t < 0.1) addE(id, e.a); else if (t > 0.9) addE(id, e.b); else { const nid = 's' + (n++); V[nid] = [V[e.a][0] + (V[e.b][0] - V[e.a][0]) * t, V[e.a][1] + (V[e.b][1] - V[e.a][1]) * t]; E.delete(k); addE(e.a, nid); addE(nid, e.b); addE(id, nid); } } }
// sederhanakan rantai simpul berderajat 2
{ const g = adj(); const key = new Set(Object.keys(g).filter(i => g[i].length !== 2)); const seen = new Set(); const nE = new Map(); const put = (a, b) => { if (a !== b) nE.set(ek(a, b), { a, b }); };
  const walkChain = (s, n) => { const ch = [s]; let prev = s, cur = n; while (true) { ch.push(cur); seen.add(ek(prev, cur)); if (key.has(cur)) break; const nx = g[cur].find(x => x !== prev); if (nx === undefined || seen.has(ek(cur, nx))) break; prev = cur; cur = nx; } return ch; };
  for (const s of key) for (const n of g[s]) { if (seen.has(ek(s, n))) continue; const ch = walkChain(s, n); const simp = dp(ch.map(i => V[i]), 0.5); const ids = simp.map(p => ch.find(i => V[i] === p)); for (let i = 1; i < ids.length; i++) put(ids[i - 1], ids[i]); }
  for (const e of E.values()) if (!seen.has(ek(e.a, e.b))) put(e.a, e.b); // lingkaran tanpa simpang
  E = nE; }
// gabungkan simpul yang berimpit, buang ruas buntu sangat pendek
for (let pass = 0; pass < 6; pass++) { let ch = false; for (const [k, e] of [...E]) { if (!E.has(k)) continue; if (dist(V[e.a], V[e.b]) < 1.3) { const g = adj(); const [kp, rm] = g[e.a].length >= g[e.b].length ? [e.a, e.b] : [e.b, e.a]; if (g[kp].length > 1 && g[rm].length > 1) V[kp] = [(V[kp][0] + V[rm][0]) / 2, (V[kp][1] + V[rm][1]) / 2]; E.delete(k); for (const [k2, e2] of [...E]) if (e2.a === rm || e2.b === rm) { E.delete(k2); addE(e2.a === rm ? kp : e2.a, e2.b === rm ? kp : e2.b); } ch = true; } } if (!ch) break; }
{ const g = adj(); for (const [k, e] of [...E]) { const da = g[e.a].length, db = g[e.b].length; if ((da === 1 || db === 1) && dist(V[e.a], V[e.b]) < 1.6) E.delete(k); } }
const nearestV = (p, skip = []) => { let b = null, bd = 1e9; for (const id of Object.keys(adj())) { if (skip.includes(id)) continue; const d = dist(p, V[id]); if (d < bd) { bd = d; b = id; } } return b; };
const rename = (from, to) => { V[to] = V[from]; delete V[from]; for (const [k, e] of [...E]) if (e.a === from || e.b === from) { E.delete(k); const { a, b, ...f } = e; addE(a === from ? to : a, b === from ? to : b, f); } };

// gerbang utama: simpul jalur terdekat di sisi dalam + plaza Sura-Baya di luar tembok
const STATUE = pt('Patung Suro dan Boyo');
rename(nearestV([50, 8.6]), 'A');
V.PL = [STATUE[0] - 0.9, STATUE[1] + 1.3]; addE('PL', 'A');
const wallHit = (a, b) => { for (let i = 0; i < landFull.length; i++) { const c = landFull[i], d = landFull[(i + 1) % landFull.length]; const den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]); if (!den) continue; const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den, u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den; if (t >= 0 && t <= 1 && u >= 0 && u <= 1) { const L = dist(c, d); return { pos: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], dir: [(d[0] - c[0]) / L, (d[1] - c[1]) / L] }; } } return null; };
const GATE = wallHit(V.A, V.PL); if (!GATE) throw new Error('gerbang utama tidak memotong tembok');
// pintu selatan (terowongan ke Terminal Intermoda Joyoboyo) dan pintu parkir Jl. Setail
const SOUTH_TIP = landFull.reduce((b, p) => p[1] > b[1] ? p : b, landFull[0]);
const PARK_GATE = P(osm.points.filter(p => p.kind === 'gate').map(p => p.p).sort((a, b) => dist(P(a), [14.3, -30.2]) - dist(P(b), [14.3, -30.2]))[0]);
const tunnel = osm.paths.find(w => w.tunnel).g.map(P); const TIJ_END = tunnel[tunnel.length - 1];

// Jembatan Cinta: TIDAK ada di OSM. Ditaruh di jalur tepi selatan danau dekat dermaga perahu (perkiraan).
{ const T = [-11.5, 1]; let best = null; for (const [k, e] of E) { const L = dist(V[e.a], V[e.b]); if (L < 5.2) continue; const m = [(V[e.a][0] + V[e.b][0]) / 2, (V[e.a][1] + V[e.b][1]) / 2]; const d = dist(m, T); if (!best || d < best.d) best = { d, k, e, m }; }
  if (!best || best.d > 9) throw new Error('tidak ada ruas untuk jembatan'); const { e, k, m } = best; E.delete(k); const [w, ea] = V[e.a][0] < V[e.b][0] ? [e.a, e.b] : [e.b, e.a]; rename(w, 'J'); rename(ea, 'I2'); V.I = m; addE('J', 'I', { s: true, id: 'jembatan' }); addE('I', 'I2', { s: true, id: 'jembatan' }); }
rename(nearestV(bld('Wisata Perahu'), ['I', 'J', 'I2', 'A', 'PL']), 'H');
// nama simpul lain: n1..nN, urut utara→selatan
{ const ids = Object.keys(adj()).filter(i => !['A', 'PL', 'H', 'I', 'J', 'I2'].includes(i)).sort((a, b) => V[a][1] - V[b][1] || V[a][0] - V[b][0]); ids.forEach((id, i) => rename(id, 'n' + (i + 1))); }
for (const id of Object.keys(V)) if (!adj()[id]) delete V[id];
const vSouth = nearestV(SOUTH_TIP);
const EDGES = [...E.values()]; const pathD = p => Math.min(...EDGES.filter(e => e.a !== 'PL' && e.b !== 'PL').map(e => segD(p, V[e.a], V[e.b])));
{ const g = adj(); const seen = new Set(['A']); const st = ['A']; while (st.length) for (const y of g[st.pop()]) if (!seen.has(y)) { seen.add(y); st.push(y); } if (seen.size !== Object.keys(g).length) throw new Error('graf jalur terputus: ' + seen.size + '/' + Object.keys(g).length); }

// ---------------- AIR ----------------
// Kolam timur (Pulau Siamang): tiga poligon air OSM → satu elips; dua pulau = celah di antara poligon.
const eastW = osm.water.map(w => w.g.map(P)).filter(g => centroid(g)[0] > 30); const ea = eastW.flat();
const fitLake = l => { const hit = () => EDGES.some(e => { const a = V[e.a], b = V[e.b], n = Math.ceil(dist(a, b) / 0.5) + 1; for (let i = 0; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n; if (((x - l.c[0]) / (l.rx + 1.3)) ** 2 + ((z - l.c[1]) / (l.rz + 1.3)) ** 2 < 1) return true; } return false; }); let n = 0; while (hit() && n++ < 40) { l.rx -= 0.2; l.rz -= 0.2; } l.rx = r1(l.rx); l.rz = r1(l.rz); return l; };
const lakeE = fitLake({ id: 'danau-timur', c: R1([(Math.min(...ea.map(p => p[0])) + Math.max(...ea.map(p => p[0]))) / 2, (Math.min(...ea.map(p => p[1])) + Math.max(...ea.map(p => p[1]))) / 2]), rx: (Math.max(...ea.map(p => p[0])) - Math.min(...ea.map(p => p[0]))) / 2, rz: (Math.max(...ea.map(p => p[1])) - Math.min(...ea.map(p => p[1]))) / 2 });
lakeE.islands = [{ c: [r1(lakeE.c[0] + 0.4), r1(lakeE.c[1] - 2.3)], r: 1.7, kind: 'aoudad' }, { c: [r1(lakeE.c[0] - 1.2), r1(lakeE.c[1] + 3)], r: 1.5, kind: 'siamang' }];
// Danau perahu di tengah: TIDAK digambar di OSM. Diperkirakan dari jalur melingkar yang mengelilinginya dan titik
// "Bekantan" / "Rusa Bawean" (pulau-pulaunya) serta bangunan "Wisata Perahu" (dermaga) di tepi selatan.
const lakeN = fitLake({ id: 'danau-utara', est: true, c: [-10, -13.5], rx: 13, rz: 7.5 });
{ const cand = [...pts('Bekantan'), ...pts('Rusa Bawean')].filter(p => ((p[0] - lakeN.c[0]) / (lakeN.rx - 2.6)) ** 2 + ((p[1] - lakeN.c[1]) / (lakeN.rz - 2.6)) ** 2 < 1); const isl = []; for (const p of cand) if (isl.every(q => dist(p, q) > 6)) isl.push(p); lakeN.islands = isl.slice(0, 3).map((p, i) => ({ c: R1(p), r: i ? 2 : 2.4, kind: 'bekantan' })); }
const LAKES = [lakeN, lakeE];
const inLake = (p, pad) => LAKES.some(l => ((p[0] - l.c[0]) / (l.rx + pad)) ** 2 + ((p[1] - l.c[1]) / (l.rz + pad)) ** 2 < 1);
// kolam berbentuk L di barat laut (poligon OSM apa adanya)
const PONDS = osm.water.map(w => w.g.slice(0, -1).map(P)).filter(g => centroid(g)[0] < -10).map((g, i) => ({ id: 'kolam-barat' + (i || ''), poly: dp([...g, g[0]], 0.3).slice(0, -1).map(R1) }));
const pondD = p => Math.min(1e9, ...PONDS.map(o => inPoly(p, o.poly) ? 0 : polyD(p, o.poly)));
// aliran kecil di bawah Jembatan Cinta (perkiraan): dari tepi danau, melintas jalur, sedikit ke selatan
const CH = (() => { const a = V.J, b = V.I2, L = dist(a, b); let n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; if (n[1] > 0) n = [-n[0], -n[1]]; let k = 2; while (k < 14 && !inLake([V.I[0] + n[0] * k, V.I[1] + n[1] * k], -0.4)) k += 0.25; return [R1([V.I[0] + n[0] * k, V.I[1] + n[1] * k]), R1([V.I[0] - n[0] * 3.2, V.I[1] - n[1] * 3.2])]; })();

// ---------------- JALAN RAYA ----------------
const BOARD = { x0: -70, x1: 76, z0: -64, z1: 72 };
function roadChain(re) {
  let segs = osm.roads.filter(r => re.test(r.name)).map(r => r.g.map(P)); let m = true;
  while (m) { m = false; outer: for (let i = 0; i < segs.length; i++) for (let j = 0; j < segs.length; j++) { if (i === j) continue; const a = segs[i], b = segs[j]; if (dist(a[a.length - 1], b[0]) < 0.3) { segs[i] = a.concat(b.slice(1)); segs.splice(j, 1); m = true; break outer; } } }
  const inB = p => p[0] > BOARD.x0 + 1.5 && p[0] < BOARD.x1 - 1.5 && p[1] > BOARD.z0 + 1.5 && p[1] < BOARD.z1 - 1.5; const runs = [];
  for (const s of segs) { let cur = []; for (const p of s) { if (inB(p)) cur.push(p); else { if (cur.length > 1) runs.push(cur); cur = []; } } if (cur.length > 1) runs.push(cur); }
  const len = r => r.reduce((s, p, i) => s + (i ? dist(p, r[i - 1]) : 0), 0); runs.sort((a, b) => len(b) - len(a)); return runs.length ? dp(runs[0], 0.7).map(R1) : null;
}
const ROADS = [['Jl. Setail', /Setail/, 3.2], ['Jl. Diponegoro', /Diponegoro/, 4.4], ['Jl. Raya Darmo', /Darmo$|Wonokromo/, 5.2], ['Jl. Joyoboyo', /Joyoboyo/, 4], ['Jl. Ciliwung', /Ciliwung/, 3.2]].map(([name, re, w]) => ({ name, w, pts: roadChain(re) })).filter(r => r.pts && r.pts.length > 1);
// jalan yang menempel tembok (Jl. Setail) digeser sedikit keluar supaya badan jalannya tidak menimpa lahan
for (const r of ROADS) r.pts = r.pts.map(p => { const need = r.w / 2 + 1.5; const ins = inPoly(p, landFull); if (!ins && landD(p) >= need) return p; let q = null, qd = 1e9; for (let i = 0; i < landFull.length; i++) { const a = landFull[i], b = landFull[(i + 1) % landFull.length], t = segT(p, a, b), c = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], d = dist(p, c); if (d < qd) { qd = d; q = { c, n: [(b[1] - a[1]) / dist(a, b), -(b[0] - a[0]) / dist(a, b)] }; } } let n = q.n; if (inPoly([q.c[0] + n[0] * 0.5, q.c[1] + n[1] * 0.5], landFull)) n = [-n[0], -n[1]]; return R1([q.c[0] + n[0] * need, q.c[1] + n[1] * need]); });

// ---------------- ZONA ----------------
// [x, z, r, sumber]  sumber: nama titik/bangunan OSM, atau 'perkiraan' bila OSM tidak punya datanya.
const mid = (...ps) => [ps.reduce((s, p) => s + p[0], 0) / ps.length, ps.reduce((s, p) => s + p[1], 0) / ps.length];
const ZP = {
  gerbang: { p: [V.A[0] + (GATE.pos[0] - V.A[0]) * 0.35, V.A[1] + (GATE.pos[1] - V.A[1]) * 0.35], r: 3, fix: true, src: 'Loket Masuk (timur) + Patung Suro dan Boyo' },
  selatan: { p: V[vSouth] ? V[vSouth] : SOUTH_TIP, r: 2.5, fix: true, src: 'Loket Masuk (selatan) + terowongan TIJ' },
  pos12: { p: mid(P(osm.points.find(p => p.kind === 'sliding_gate' && P(p.p)[1] < 0).p), [24, -8]), r: 3.2, fix: true, src: 'parkir sepanjang Jl. Setail + gerbang geser' },
  aviary: { p: bld('Aviary'), r: 5, src: 'Aviary' },
  aves: { p: mid(pt('Burung Paruh Bengkok'), pt('Jalak Bali')), r: 3.6, src: 'Burung Paruh Bengkok, Jalak Bali' },
  menara: { p: bld('Menara Pantau'), r: 2, src: 'Menara Pantau' },
  perahu: { p: lakeN.c, r: Math.min(lakeN.rx, lakeN.rz), fix: true, src: 'Wisata Perahu (dermaga); danau diperkirakan' },
  aoudad: { p: lakeE.c, r: Math.min(lakeE.rx, lakeE.rz), fix: true, src: 'Siamang + poligon air' },
  panggung: { p: bld('Panggung Terbuka'), r: 3, src: 'Panggung Terbuka' },
  unta: { p: pt('Area Tunggang Onta'), r: 3, src: 'Area Tunggang Onta' },
  komodo: { p: pt('Komodo'), r: 3.4, src: 'Komodo' },
  reptil: { p: bld('Reptil'), r: 3, src: 'Reptil' },
  kucing: { p: pt('Harimau Benggala'), r: 4, src: 'Harimau Benggala (dekat Harimau Putih & Singa)' },
  primata: { p: pt('Primata'), r: 4.2, src: 'Primata' },
  gajah: { p: pt('Tunggang Gajah'), r: 3.6, src: 'Tunggang Gajah' },
  sabana: { p: mid(pt('Jerapah'), pt('Zebra'), pt('Burung Onta')), r: 6, rect: [12, 9], src: 'Jerapah, Zebra, Burung Onta' },
  kudanil: { p: pt('Kuda Nil'), r: 4, src: 'Kuda Nil' },
  herbivora: { p: mid(pt('Rusa'), pt('Anoa')), r: 3, src: 'Rusa, Anoa' },
  beruang: { p: pt('Beruang Madu'), r: 3, src: 'Beruang Madu' },
  konservasi: { p: bld('Kantor Observasi'), r: 2.5, src: 'Kantor Observasi' },
  nursery: { p: bld('Perawatan Bayi Satwa'), r: 2, src: 'Perawatan Bayi Satwa' },
  karantina: { p: bld('Karantina Hewan'), r: 2, src: 'Karantina Hewan' },
  masjid: { p: bld('Masjid'), r: 2.4, src: 'Masjid' },
  aquanoctudio: { p: mid(bld('Gedung Akuarium'), pt('Pisces')), r: 4, src: 'Gedung Akuarium, Pisces' },
  direksi: { p: bld('Kantor Direktur'), r: 2.5, src: 'Kantor Direktur' },
  sekretariat: { p: bld('Kantor Sekretariat'), r: 2.4, src: 'Kantor Sekretariat' },
  kidszoo: { p: [pt('Kids Zoo')[0] + 2.2, pt('Kids Zoo')[1] - 0.6], r: 2.8, src: 'Kids Zoo' },
  jamur: { p: bld('Taman Bermain'), r: 2.5, src: 'Taman Bermain' },
  plaza: { p: bld('Pujasera'), r: 3.2, fix: true, src: 'Pujasera (tengah)' },
  // tidak ada di OSM → perkiraan, perlu survei lapangan
  kolam: { p: [56, 18.5], r: 2.6, est: true }, rainbow: { p: [50.6, 34.4], r: 2.6, est: true }, giz: { p: [42, 8.7], r: 2.4, est: true }, gokart: { p: [-45, -5.5], r: 3.6, est: true },
};
const placed = []; const report = [];
function freeZone(p, r, self) {
  if (!inPoly(p, landFull) || landD(p) < r * 0.75 + 0.7) return false; if (pathD(p) < r + 0.45) return false;
  if (inLake(p, r * 0.8 + 0.9) || pondD(p) < r * 0.8 + 0.6) return false; if (segD(p, CH[0], CH[1]) < r + 1.2) return false;
  for (const q of placed) if (q.id !== self && !q.lake && dist(p, q.p) < r + q.r + 0.35) return false; return true;
}
function settle(p0, r, id, minR, test = freeZone, maxD = 9) {
  for (let rr = r; rr >= minR - 1e-6; rr -= 0.3) { if (test(p0, rr, id)) return { p: p0, r: rr, d: 0 }; for (let d = 0.4; d <= maxD; d += 0.4) { let best = null; for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2, p = [p0[0] + Math.cos(a) * d, p0[1] + Math.sin(a) * d]; if (test(p, rr, id)) { best = p; break; } } if (best) return { p: best, r: rr, d }; } }
  return null;
}
const order = Object.keys(ZP).sort((a, b) => (ZP[b].fix ? 2 : ZP[b].est ? 0 : 1) - (ZP[a].fix ? 2 : ZP[a].est ? 0 : 1) || ZP[b].r - ZP[a].r);
for (const id of order) { const z = ZP[id]; const re = z.rect ? Math.max(...z.rect) * 0.55 : z.r;
  if (z.fix) { placed.push({ id, p: z.p, r: z.r, lake: id === 'perahu' || id === 'aoudad' }); z.out = { p: R1(z.p), r: r1(z.r) }; continue; }
  const s = settle(z.p, re, id, Math.max(1.8, re * 0.62)); if (!s) { report.push(`! ${id}: tidak ada tempat kosong, dipakai titik OSM apa adanya`); placed.push({ id, p: z.p, r: re }); z.out = { p: R1(z.p), r: r1(z.r) }; continue; }
  placed.push({ id, p: s.p, r: s.r }); z.out = { p: R1(s.p), r: r1(z.rect ? z.r : s.r) }; if (z.rect && s.r < re) z.out.rect = z.rect.map(v => r1(v * s.r / re));
  if (s.d > 0 || s.r < re) report.push(`  ${id}: digeser ${(s.d * 5).toFixed(0)} m, r ${re.toFixed(1)}→${s.r.toFixed(1)}`);
}
const zoneNode = id => id === 'gerbang' ? 'A' : id === 'perahu' ? 'H' : nearestV(ZP[id].out.p, ['PL', 'I']);

// ---------------- FASILITAS & QR ----------------
// Denah lama (hanya untuk mempertahankan letak relatif fasilitas terhadap zona di sebelahnya).
const OLDZ = { gerbang: [23.5, -7.5], selatan: [46, 32], pos12: [45, 4], aviary: [-8, -30], aves: [20, 17], menara: [-6, -19], perahu: [-8.5, -10.5], aoudad: [-13, 3], panggung: [2, -27], unta: [7, -17], komodo: [8, -6], reptil: [6, 23], kucing: [-29, -1], primata: [-41, 13], gajah: [-29, 15], gokart: [-41, 27], sabana: [-10, 17], kudanil: [-26, 29], herbivora: [-1, -7], beruang: [-17, 30], konservasi: [-8, 33], nursery: [-35, 35], karantina: [-44, 33], masjid: [0, 33], aquanoctudio: [17, 30], direksi: [30, 31], sekretariat: [40, -6], kidszoo: [41, 22], jamur: [15, 10], rainbow: [25, 9], giz: [31, 0], plaza: [6, 4], kolam: [31, 17] };
const OLDP = { 'wc-gerbang': [18, -9], 'wc-panggung': [5, -21], 'wc-plaza': [10, 6.5], 'wc-gajah': [-19.5, 12], 'wc-aqua': [24, 27.5], 'wc-kids': [36, 29], 'wc-kucing': [-34, -8], 'wc-sabana': [-5, 24.5], 'mushola-gerbang': [27, -3], 'mushola-barat': [-37, 21], 'kafe-jamur': [18.5, 12.5], pujasera: [16, -1], 'kios-dermaga': [-6, -13.5], 'kantin-sabana': [-1, 14], 'kedai-kids': [34, 19.5], info: [20, -3], media: [36, -3], p3k: [2, 7.5], laktasi: [3.5, 9.5], suvenir: [25.5, -5], kursiroda: [20.5, -6], 'loket-utama': [24.5, -10], 'loket-selatan': [45, 34.5], 'foto-surabaya': [27, -14], 'foto-jembatan': [-14.5, -3.8], 'foto-selfie': [1, -1.5], 'foto-sarang': [-17, -23.5], 'foto-gorila': [-34.5, 1] };
const OLDQ = { 'qr-gerbang': [21, -5], 'qr-selatan': [43, 31], 'qr-plaza': [6.5, 2], 'qr-dermaga': [-8.5, -10], 'qr-aqua': [12, 29] };
const anchor = id => id === 'perahu' ? V.H : ZP[id].out.p;
// posisi dari OSM bila ada padanannya; `anchor` memaksa zona acuan
const toilets = osm.points.filter(p => p.kind === 'toilets').map(p => P(p.p)); const nearT = q => toilets.slice().sort((a, b) => dist(a, q) - dist(b, q))[0];
const PP = {
  'wc-kids': { p: nearT([39, 28.7]), src: 'toilets' }, 'wc-panggung': { p: nearT([11.7, -3.6]), src: 'toilets' }, 'wc-plaza': { p: nearT([-5.6, -4]), src: 'toilets' }, 'wc-gerbang': { anchor: 'gerbang' },
  info: { p: P(osm.points.find(p => p.kind === 'information').p), src: 'information' }, 'loket-utama': { p: P(osm.buildings.filter(b => b.name === 'Loket Masuk').map(b => centroid(b.g))[0]), src: 'Loket Masuk' }, 'loket-selatan': { p: P(osm.buildings.filter(b => b.name === 'Loket Masuk').map(b => centroid(b.g))[1]), src: 'Loket Masuk' },
  'foto-surabaya': { p: STATUE, fix: true, src: 'Patung Suro dan Boyo' }, 'foto-selfie': { p: pt('Taman Selfie'), src: 'Taman Selfie' }, 'foto-jembatan': { p: V.I, fix: true },
  pujasera: { p: pts('Pujasera').sort((a, b) => dist(a, ZP.plaza.out.p) - dist(b, ZP.plaza.out.p))[0], src: 'Pujasera' }, 'kios-dermaga': { anchor: 'perahu' }, 'kantin-sabana': { anchor: 'sabana' }, 'foto-gorila': { anchor: 'primata' }, 'mushola-barat': { anchor: 'gajah' }, 'wc-kucing': { anchor: 'kucing' },
};
{ const lm = PP['loket-utama'].p, ls = PP['loket-selatan'].p; if (lm[1] > ls[1]) { PP['loket-utama'].p = ls; PP['loket-selatan'].p = lm; } }
const pOut = {}; const pPlaced = [];
const freeP = (p, r) => { if (!inPoly(p, landFull) || landD(p) < 1.3) return false; if (pathD(p) < 1.5 || pathD(p) > 7) return false; if (inLake(p, 1.4) || pondD(p) < 1.2 || segD(p, CH[0], CH[1]) < 1.6) return false; for (const q of placed) if (!q.lake && q.id !== 'plaza' && dist(p, q.p) < q.r + 1) return false; for (const q of pPlaced) if (dist(p, q) < 2.3) return false; return true; };
const nearOldZone = q => Object.keys(OLDZ).sort((a, b) => dist(OLDZ[a], q) - dist(OLDZ[b], q))[0];
for (const id of Object.keys(OLDP).sort((a, b) => (PP[b] && PP[b].p ? 1 : 0) - (PP[a] && PP[a].p ? 1 : 0))) {
  const o = PP[id] || {}; if (o.fix) { pOut[id] = R1(o.p); continue; }
  let want = o.p; let how = o.src ? 'OSM: ' + o.src : '';
  if (!want) { const zid = o.anchor || nearOldZone(OLDP[id]); const d = [OLDP[id][0] - OLDZ[zid][0], OLDP[id][1] - OLDZ[zid][1]]; const L = Math.hypot(d[0], d[1]) || 1; const reach = Math.min(L, (ZP[zid].out.r || 3) + 2.5); const a = anchor(zid); want = [a[0] + d[0] / L * reach, a[1] + d[1] / L * reach]; how = 'perkiraan, di samping ' + zid; }
  const s = settle(want, 1, id, 1, freeP, 18); if (!s) { report.push(`! fasilitas ${id}: tidak ada tempat kosong`); pOut[id] = R1(want); continue; } pOut[id] = R1(s.p); pPlaced.push(s.p); report.push(`  fasilitas ${id}: ${how}${s.d ? `, digeser ${(s.d * 5).toFixed(0)} m` : ''}`);
}
const qOut = {}; const QA = { 'qr-gerbang': 'A', 'qr-selatan': vSouth, 'qr-plaza': nearestV(ZP.plaza.out.p, ['PL', 'I']), 'qr-dermaga': 'H', 'qr-aqua': zoneNode('aquanoctudio') };
const freeQ = p => inPoly(p, landFull) && landD(p) > 0.9 && pathD(p) > 1.2 && pathD(p) < 2.4 && !inLake(p, 1) && segD(p, CH[0], CH[1]) > 1.4 && placed.every(q => q.lake || q.fix || dist(p, q.p) > q.r + 0.8) && pPlaced.every(q => dist(p, q) > 1.8);
for (const [id, n] of Object.entries(QA)) { const s = settle(V[n], 1, id, 1, freeQ, 8); qOut[id] = R1(s ? s.p : V[n]); if (s) pPlaced.push(s.p); else report.push(`! ${id}: tidak ada tempat kosong`); }

// ---------------- KELUARAN ----------------
const NODES = Object.fromEntries(['PL', 'A', 'H', 'I', 'J', 'I2', ...Object.keys(V).filter(k => /^n\d+$/.test(k)).sort((a, b) => +a.slice(1) - +b.slice(1))].map(k => [k, R1(V[k])]));
const world = {
  geo: GEO, bbox: { x0: r1(bbox.x0), x1: r1(bbox.x1), z0: r1(bbox.z0), z1: r1(bbox.z1) }, board: BOARD, land, lakes: LAKES, ponds: PONDS, channel: CH, roads: ROADS,
  gate: { pos: R1(GATE.pos), dir: [r2(GATE.dir[0]), r2(GATE.dir[1])] }, gates: [R1(GATE.pos), R1(SOUTH_TIP), R1(PARK_GATE)],
  statue: R1(STATUE), tunnel: tunnel.map(R1), tij: R1([TIJ_END[0] - 3, TIJ_END[1] + 3.2]),
};
const J = o => JSON.stringify(o).replace(/"([a-zA-Z_]\w*)":/g, '$1: ').replace(/,/g, ', ');
const worldSrc = `  world: {
    // proyeksi lintang-bujur → koordinat dunia (dipakai GPS): x = (lon - lon0) * mLon / unit, z = -(lat - lat0) * mLat / unit
    geo: ${J(world.geo)},
    bbox: ${J(world.bbox)},
    board: ${J(world.board)},
    // batas kawasan: OSM way 279576577
    land: ${J(world.land)},
    lakes: [
${world.lakes.map(l => '      ' + J(l) + ',').join('\n')}
    ],
    ponds: [
${world.ponds.map(l => '      ' + J(l) + ',').join('\n')}
    ],
    channel: ${J(world.channel)},
    roads: [
${world.roads.map(l => '      ' + J(l) + ',').join('\n')}
    ],
    gate: ${J(world.gate)},
    gates: ${J(world.gates)},
    statue: ${J(world.statue)},
    tunnel: ${J(world.tunnel)},
    tij: ${J(world.tij)},
  },`;
const wrap = (items, n) => { const out = []; for (let i = 0; i < items.length; i += n) out.push('    ' + items.slice(i, i + n).join(', ') + ','); return out.join('\n'); };
const nodesSrc = `  nodes: {\n${wrap(Object.entries(NODES).map(([k, p]) => `${k}: [${p[0]}, ${p[1]}]`), 8)}\n  },`;
const edgesSrc = `  edges: [\n${wrap(EDGES.map(e => e.s ? `["${e.a}", "${e.b}", { s: true, id: "${e.id}" }]` : `["${e.a}", "${e.b}"]`), 9)}\n  ],`;

console.log(`lahan ${land.length} titik, bbox x ${bbox.x0.toFixed(1)}..${bbox.x1.toFixed(1)} z ${bbox.z0.toFixed(1)}..${bbox.z1.toFixed(1)}  (${((bbox.x1 - bbox.x0) * 5).toFixed(0)} × ${((bbox.z1 - bbox.z0) * 5).toFixed(0)} m)`);
console.log(`jalur: ${Object.keys(NODES).length} simpul, ${EDGES.length} ruas, total ${(EDGES.reduce((s, e) => s + dist(V[e.a], V[e.b]), 0) * 5).toFixed(0)} m`);
console.log('danau', J(LAKES)); console.log('jalan', ROADS.map(r => r.name + ':' + r.pts.length).join(' ')); console.log('gerbang', J(world.gate), 'tij', world.tij);
console.log(report.join('\n'));

// svg pemeriksaan
{ const sx = x => (x - BOARD.x0) * 9, sy = z => (z - BOARD.z0) * 9; const pl = g => g.map(q => sx(q[0]).toFixed(0) + ',' + sy(q[1]).toFixed(0)).join(' ');
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${(BOARD.x1 - BOARD.x0) * 9}" height="${(BOARD.z1 - BOARD.z0) * 9}" style="background:#efe9da;font:10px sans-serif">`;
  for (const r of ROADS) s += `<polyline points="${pl(r.pts)}" fill="none" stroke="#777" stroke-width="${r.w * 9}" stroke-linejoin="round"/><text x="${sx(r.pts[0][0])}" y="${sy(r.pts[0][1]) + 12}">${r.name}</text>`;
  s += `<polygon points="${pl(land)}" fill="#cfe6b8" stroke="#2a6" stroke-width="2"/>`;
  for (const b of osm.buildings) s += `<polygon points="${pl(b.g.map(P))}" fill="#0001" stroke="#0002"/>`;
  for (const l of LAKES) { s += `<ellipse cx="${sx(l.c[0])}" cy="${sy(l.c[1])}" rx="${l.rx * 9}" ry="${l.rz * 9}" fill="#8cd"/>`; for (const i of l.islands) s += `<circle cx="${sx(i.c[0])}" cy="${sy(i.c[1])}" r="${i.r * 9}" fill="#9c7"/>`; }
  for (const o of PONDS) s += `<polygon points="${pl(o.poly)}" fill="#8cd"/>`; s += `<polyline points="${pl(CH)}" stroke="#39c" stroke-width="12" fill="none"/>`;
  for (const e of EDGES) s += `<line x1="${sx(V[e.a][0])}" y1="${sy(V[e.a][1])}" x2="${sx(V[e.b][0])}" y2="${sy(V[e.b][1])}" stroke="${e.s ? '#e0a' : '#d9b56a'}" stroke-width="${1.4 * 9}" stroke-linecap="round"/>`;
  for (const [k, p] of Object.entries(NODES)) s += `<circle cx="${sx(p[0])}" cy="${sy(p[1])}" r="2" fill="#850"/>` + (/^n/.test(k) ? '' : `<text x="${sx(p[0]) + 3}" y="${sy(p[1]) - 3}" fill="#850" font-weight="700">${k}</text>`);
  for (const [id, z] of Object.entries(ZP)) { const o = z.out; s += o.rect || z.rect ? `<rect x="${sx(o.p[0] - (o.rect || z.rect)[0] / 2)}" y="${sy(o.p[1] - (o.rect || z.rect)[1] / 2)}" width="${(o.rect || z.rect)[0] * 9}" height="${(o.rect || z.rect)[1] * 9}" fill="#f806" stroke="#c50"/>` : `<circle cx="${sx(o.p[0])}" cy="${sy(o.p[1])}" r="${o.r * 9}" fill="${z.est ? '#f0f4' : z.fix ? '#08f2' : '#f806'}" stroke="${z.est ? '#a0a' : '#c50'}"/>`; s += `<text x="${sx(o.p[0])}" y="${sy(o.p[1])}" text-anchor="middle" font-weight="700" fill="#402">${id}</text><line x1="${sx(o.p[0])}" y1="${sy(o.p[1])}" x2="${sx(z.p[0])}" y2="${sy(z.p[1])}" stroke="#f00"/>`; }
  for (const [id, p] of Object.entries(pOut)) s += `<rect x="${sx(p[0]) - 4}" y="${sy(p[1]) - 4}" width="8" height="8" fill="#06c"/><text x="${sx(p[0]) + 6}" y="${sy(p[1]) + 3}" fill="#036">${id}</text>`;
  for (const [id, p] of Object.entries(qOut)) s += `<rect x="${sx(p[0]) - 4}" y="${sy(p[1]) - 4}" width="8" height="8" fill="#000"/><text x="${sx(p[0]) + 6}" y="${sy(p[1]) + 3}">${id}</text>`;
  s += `<polyline points="${pl(world.tunnel)}" stroke="#333" stroke-dasharray="5 4" fill="none"/><circle cx="${sx(world.tij[0])}" cy="${sy(world.tij[1])}" r="8" fill="#088"/><circle cx="${sx(world.statue[0])}" cy="${sy(world.statue[1])}" r="5" fill="#c00"/>`;
  fs.writeFileSync(path.join(ROOT, 'tools/peta-osm.svg'), s + '</svg>'); }

if (!DRY) {
  let src = fs.readFileSync(path.join(ROOT, 'src/data.js'), 'utf8'); const must = (re, to, what) => { if (!re.test(src)) throw new Error('pola tidak ketemu: ' + what); src = src.replace(re, to); };
  must(/  world: \{[\s\S]*?\n  \},/, () => worldSrc, 'world'); must(/  nodes: \{[\s\S]*?\n  \},/, () => nodesSrc, 'nodes'); must(/  edges: \[[\s\S]*?\n  \],/, () => edgesSrc, 'edges');
  for (const [id, z] of Object.entries(ZP)) { must(new RegExp(`(\\{ id: "${id}",[^\\n]*?pos: )\\[[^\\]]*\\], r: [\\d.]+, node: "\\w+"`), (m, a) => `${a}[${z.out.p[0]}, ${z.out.p[1]}], r: ${z.out.r}, node: "${zoneNode(id)}"`, 'zona ' + id); if (z.out.rect) must(new RegExp(`(\\{ id: "${id}",[\\s\\S]*?rect: )\\[[^\\]]*\\]`), (m, a) => `${a}[${z.out.rect[0]}, ${z.out.rect[1]}]`, 'rect ' + id); }
  for (const [id, p] of Object.entries({ ...pOut, ...qOut })) must(new RegExp(`(\\{ id: "${id}",[^\\n]*?pos: )\\[[^\\]]*\\]`), (m, a) => `${a}[${p[0]}, ${p[1]}]`, 'pos ' + id);
  fs.writeFileSync(path.join(ROOT, 'src/data.js'), src);
  const arr = p => `'{${p[0]},${p[1]}}'`; const sql = `-- Posisi zona, fasilitas, dan titik QR disesuaikan dengan peta skala nyata (OpenStreetMap).\n-- Dibuat oleh tools/peta-osm.mjs. Koordinat: x timur(+), z selatan(+), 1 unit = 5 m, titik asal lon ${GEO.lon0} lat ${GEO.lat0}.\n` +
    Object.entries(ZP).map(([id, z]) => `update public.zones set pos = ${arr(z.out.p)} where destination_id = 'kbs' and id = '${id}';`).join('\n') + '\n' +
    Object.entries(pOut).map(([id, p]) => `update public.pois set pos = ${arr(p)} where destination_id = 'kbs' and id = '${id}';`).join('\n') + '\n' +
    Object.entries(qOut).map(([id, p]) => `update public.qr_points set pos = ${arr(p)} where destination_id = 'kbs' and id = '${id}';`).join('\n') + '\n';
  fs.writeFileSync(path.join(ROOT, 'supabase/migrations/20261208010000_peta_skala_nyata.sql'), sql);
  console.log('src/data.js dan migrasi SQL ditulis.');
}
