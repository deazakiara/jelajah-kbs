// ============================================================
// FITUR SINEMATIK — "Apa saja yang ada di Jelajah KBS" di landing page
// ============================================================
// Enam pulau diorama (procedural, dari Kit/GEO/MODEL di scene.js) melayang di atas lautan awan.
// Panggungnya sticky; posisi scroll menerbangkan kamera dari pulau ke pulau, melewati awan,
// sementara kartu teks tiap fitur muncul di sampingnya. Tidak butuh file aset baru.
// - Render hanya saat bagian ini terlihat dan tab aktif; DPR dibatasi.
// - prefers-reduced-motion: kamera melompat per fitur, pulau diam.
// - Canvas dekoratif (aria-hidden); judul & teks fitur tetap teks biasa di DOM.

const VG = (() => {
  const C = {
    dirt: 0xb98a5a, grass: 0x8cc063, shrub: [0x6bab47, 0x5f9e43, 0x78b850], path: 0xe8d6a8, sand: 0xeadcae,
    water: 0x4fb7d0, wood: 0x8a5d34, woodDark: 0x6b4a2b, brand: 0x1e5b3e, mango: 0xffb627, mangoDeep: 0xf5a623,
    coral: 0xd9472d, white: 0xf6f4ee, route: 0xff6a2b, leaf: 0x2f7d46, leaf2: 0x3e9b4f, trunk: 0x7a5230, roof: 0xc9643a,
  };
  const SMOOTH = new THREE.SphereGeometry(1, 18, 12);

  function withSeed(seed, fn) { const saved = RAND; RAND = mulberry32(seed); try { return fn(); } finally { RAND = saved; } }

  // pulau rumput bundar, gaya sama dengan alas viewer satwa
  function island(k, r = 1.3) {
    k.cyl(C.dirt, 0, -0.22, 0, r, 0.44, 20);
    k.cyl(C.grass, 0, 0.02, 0, r - 0.03, 0.06, 20);
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + rr(0, 0.35); k.ball(pick(C.shrub), Math.cos(a) * (r - 0.12), 0.1, Math.sin(a) * (r - 0.12), rr(0.07, 0.12)); }
  }
  function tree(k, x, z, s = 1, kind = RAND() < 0.5 ? 'round' : 'pine') {
    k.cyl(C.trunk, x, 0.16 * s, z, 0.045 * s, 0.32 * s, 6);
    if (kind === 'pine') { k.cone(C.leaf, x, 0.5 * s, z, 0.24 * s, 0.46 * s, 6); k.cone(C.leaf2, x, 0.72 * s, z, 0.17 * s, 0.34 * s, 6); }
    else { k.ball(pick([C.leaf2, 0x4fa85a, 0x5cb85c]), x, 0.52 * s, z, 0.26 * s, 0.24 * s, 0.26 * s); k.ball(C.leaf2, x + 0.08 * s, 0.66 * s, z - 0.04 * s, 0.15 * s); }
  }
  function pathAlong(k, pts, w = 0.2, y = 0.055, color = C.path) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, z1] = pts[i], [x2, z2] = pts[i + 1], len = Math.hypot(x2 - x1, z2 - z1);
      k.box(color, (x1 + x2) / 2, y, (z1 + z2) / 2, len + w * 0.9, 0.02, w, -Math.atan2(z2 - z1, x2 - x1));
    }
  }
  // model satwa dari scene.js, dinormalkan ke panjang/tinggi tertentu dan berdiri di y = 0
  function animal(type, size) {
    const m = withSeed(42, () => (MODEL[type] || MODEL.komodo)());
    const b = new THREE.Box3().setFromObject(m), s = new THREE.Vector3(); b.getSize(s);
    m.scale.setScalar(size / Math.max(s.x, s.y, s.z));
    const b2 = new THREE.Box3().setFromObject(m);
    const g = new THREE.Group(); m.position.set(-(b2.min.x + b2.max.x) / 2, -b2.min.y, -(b2.min.z + b2.max.z) / 2); g.add(m);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  const texMat = tex => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, metalness: 0 });
  const chevronGeo = (() => { const s = new THREE.Shape(); s.moveTo(0.42, 0); s.lineTo(-0.08, 0.44); s.lineTo(-0.34, 0.44); s.lineTo(0.12, 0); s.lineTo(-0.34, -0.44); s.lineTo(-0.08, -0.44); s.closePath(); const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); return g; })();
  function mapPin(color = C.coral) {
    const k = new Kit();
    k.add(SMOOTH, color, 0, 0.36, 0, 0, 0, 0, 0.17, 0.17, 0.17);
    k.add(GEO.cone8, color, 0, 0.16, 0, Math.PI, 0, 0, 0.12, 0.26, 0.12);
    k.add(SMOOTH, 0xffffff, 0, 0.38, 0.1, 0, 0, 0, 0.07, 0.07, 0.05);
    const m = k.mesh(); const g = new THREE.Group(); g.add(m); return g;
  }

  // ---------- 1. Peta 3D diorama ----------
  function peta() {
    return withSeed(1916, () => {
      const g = new THREE.Group(), k = new Kit(); island(k);
      // kolam dengan tepi pasir
      k.add(GEO.cyl20, C.sand, -0.42, 0.05, 0.3, 0, 0, 0, 0.52, 0.03, 0.4);
      k.add(GEO.cyl20, C.water, -0.42, 0.07, 0.3, 0, 0, 0, 0.45, 0.03, 0.33);
      k.ball(0x9aa39a, -0.5, 0.1, 0.32, 0.09, 0.05, 0.08);
      pathAlong(k, [[-1.15, -0.25], [-0.4, -0.3], [0.15, -0.05], [0.55, 0.45], [0.8, 1.0]]);
      // kandang komodo: pagar bundar
      const cx = 0.5, cz = -0.48, R = 0.36;
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; k.box(C.wood, cx + Math.cos(a) * R, 0.13, cz + Math.sin(a) * R, 0.035, 0.18, 0.035); }
      for (let i = 0; i < 14; i++) { const a = (i + 0.5) / 14 * TAU, L = 2 * R * Math.sin(Math.PI / 14); k.box(C.woodDark, cx + Math.cos(a) * R, 0.17, cz + Math.sin(a) * R, 0.02, 0.025, L + 0.02, -a); }
      k.add(GEO.cyl20, 0xd6c48e, cx, 0.055, cz, 0, 0, 0, R - 0.03, 0.02, R - 0.03);
      // gazebo kecil
      k.box(0xf1e6cf, -0.15, 0.2, 0.75, 0.3, 0.3, 0.26); k.add(GEO.cone4, C.roof, -0.15, 0.47, 0.75, 0, Math.PI / 4, 0, 0.29, 0.24, 0.29);
      tree(k, -0.9, -0.65, 1.05, 'pine'); tree(k, -0.75, 0.85, 0.9); tree(k, 0.95, 0.05, 0.85); tree(k, 0.2, 0.25, 0.7, 'pine'); tree(k, -0.45, -1.0, 0.75);
      g.add(k.mesh());
      const kom = animal('komodo', 0.6); kom.position.set(cx, 0.07, cz); kom.rotation.y = 2.2; g.add(kom);
      return { root: g, target: [0, 0.08, 0], dist: 5.7, pitch: 0.62, tick(t, still) { g.rotation.y = still ? -0.5 : -0.5 + t * 0.16; } };
    });
  }

  // ---------- 2. Scan QR, posisimu langsung ketemu ----------
  function qr() {
    return withSeed(7, () => {
      const g = new THREE.Group(), k = new Kit(); island(k);
      pathAlong(k, [[-1.2, 0.55], [-0.2, 0.5], [0.6, 0.75], [1.1, 0.7]], 0.24);
      k.cyl(C.woodDark, -0.36, 0.55, 0, 0.04, 1.1, 6); k.cyl(C.woodDark, 0.36, 0.55, 0, 0.04, 1.1, 6);
      k.box(C.brand, 0, 0.98, 0, 0.86, 0.74, 0.06);
      k.box(C.mangoDeep, 0, 1.39, 0, 0.9, 0.06, 0.08);
      tree(k, -0.95, -0.35, 1, 'pine'); tree(k, 0.95, -0.3, 0.9); tree(k, 0.75, -0.85, 0.75, 'pine');
      g.add(k.mesh());
      const qrPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.46), texMat(qrTexture(1916))); qrPlane.position.set(0, 0.92, 0.032); g.add(qrPlane);
      const lbl = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.12), texMat(textTexture('SCAN DI SINI', { w: 512, h: 80, bg: '#1e5b3e', fg: '#ffd25a', font: '800 46px "Peace Sans", system-ui, sans-serif' })));
      lbl.position.set(0, 1.25, 0.032); g.add(lbl);
      const pin = mapPin(); pin.position.set(0.66, 0.08, 0.55); g.add(pin);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.2, 32), new THREE.MeshBasicMaterial({ color: C.coral, transparent: true, opacity: 0.6, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(0.66, 0.065, 0.55); g.add(ring);
      g.traverse(o => { if (o.isMesh && o !== ring) { o.castShadow = true; o.receiveShadow = true; } });
      return {
        root: g, target: [0, 0.45, 0], dist: 5.6, pitch: 0.36, yaw: 0.35,
        tick(t, still) {
          g.rotation.y = still ? 0 : Math.sin(t * 0.5) * 0.28;
          pin.position.y = 0.1 + (still ? 0.06 : Math.abs(Math.sin(t * 2.2)) * 0.16); pin.rotation.y = still ? 0.4 : t * 1.4;
          const p = still ? 0.5 : (t * 0.8) % 1; ring.scale.setScalar(1 + p * 1.6); ring.material.opacity = 0.65 * (1 - p);
        },
      };
    });
  }

  // ---------- 3. Kobi, pemandu AI ----------
  function kobi() {
    return withSeed(11, () => {
      const g = new THREE.Group(), k = new Kit(); island(k);
      tree(k, -0.85, -0.55, 1.1, 'pine'); tree(k, 0.9, -0.6, 0.85); tree(k, -1.0, 0.35, 0.7);
      g.add(k.mesh());
      // Kobi: bunglon hijau bertopi safari, menghadap +x seperti satwa lain
      const head = new THREE.Group(), h = new Kit(), GREEN = 0x5dae5b, LIGHT = 0xa6d99a, SPOT = 0x4c9a4a;
      h.add(SMOOTH, GREEN, -0.18, 0.42, 0, 0, 0, 0, 0.42, 0.34, 0.34);            // badan
      h.add(SMOOTH, GREEN, 0.05, 0.78, 0, 0, 0, 0, 0.5, 0.4, 0.4);              // kepala
      h.add(SMOOTH, GREEN, 0.46, 0.72, 0, 0, 0, 0, 0.34, 0.26, 0.3);            // moncong
      h.add(SMOOTH, LIGHT, 0.28, 0.58, 0, 0, 0, 0, 0.44, 0.13, 0.3);            // dagu
      for (const sz of [1, -1]) {
        h.add(SMOOTH, 0xffffff, 0.12, 0.86, 0.3 * sz, 0, 0, 0, 0.17, 0.17, 0.13);
        h.add(SMOOTH, 0x13231a, 0.17, 0.86, 0.39 * sz, 0, 0, 0, 0.09, 0.09, 0.06);
        h.add(SMOOTH, 0xffffff, 0.2, 0.9, 0.44 * sz, 0, 0, 0, 0.03, 0.03, 0.02);
        h.add(SMOOTH, GREEN, -0.05, 0.12, 0.2 * sz, 0, 0, 0, 0.12, 0.12, 0.1);   // kaki
      }
      for (const [x, y, z] of [[-0.25, 0.96, 0.14], [-0.32, 0.8, 0.3], [-0.1, 1.06, -0.1], [-0.45, 0.55, 0.22], [-0.4, 0.6, -0.24]]) h.add(SMOOTH, SPOT, x, y, z, 0, 0, 0, 0.06, 0.06, 0.06);
      h.add(SMOOTH, 0x2e6b33, 0.78, 0.76, 0.08, 0, 0, 0, 0.025, 0.025, 0.025);
      h.add(new THREE.TorusGeometry(0.16, 0.05, 6, 16), GREEN, -0.62, 0.3, 0, Math.PI / 2, 0, 0, 1, 1, 1); // ekor melingkar
      // topi safari
      h.add(GEO.cyl20, C.mangoDeep, 0.0, 1.13, 0, 0, 0, 0.12, 0.56, 0.04, 0.56);
      h.add(new THREE.CylinderGeometry(0.32, 0.36, 1, 16), C.mango, 0.0, 1.28, 0, 0, 0, 0.12, 1, 0.28, 1);
      h.add(GEO.cyl20, C.brand, -0.005, 1.19, 0, 0, 0, 0.12, 0.365, 0.07, 0.365);
      const km = h.mesh(); head.add(km); head.traverse(o => { if (o.isMesh) o.castShadow = true; });
      head.rotation.y = -0.55; g.add(head);
      // gelembung chat dengan titik "sedang mengetik"
      const bubble = new THREE.Group(), b = new Kit();
      b.add(new THREE.CapsuleGeometry(0.16, 0.36, 4, 12), 0xffffff, 0, 0, 0, 0, 0, Math.PI / 2, 1, 1, 0.55);
      b.add(GEO.cone4, 0xffffff, -0.16, -0.17, 0, 0, 0, 0.5, 0.07, 0.14, 0.05);
      bubble.add(b.mesh()); const dots = [];
      for (let i = 0; i < 3; i++) { const d = new THREE.Mesh(SMOOTH, new THREE.MeshStandardMaterial({ color: C.brand, roughness: 0.6 })); d.scale.setScalar(0.045); d.position.set(-0.12 + i * 0.12, 0, 0.09); bubble.add(d); dots.push(d); }
      bubble.position.set(0.55, 1.62, 0.35); g.add(bubble);
      return {
        root: g, target: [0.1, 0.8, 0], dist: 5.0, pitch: 0.3, yaw: 0.25,
        tick(t, still, cam) {
          head.position.y = still ? 0 : Math.sin(t * 1.6) * 0.03; head.rotation.z = still ? 0 : Math.sin(t * 0.9) * 0.05; head.rotation.y = -0.55 + (still ? 0 : Math.sin(t * 0.6) * 0.18);
          dots.forEach((d, i) => { d.position.y = still ? 0 : Math.max(0, Math.sin(t * 6 - i * 0.9)) * 0.05; });
          bubble.quaternion.copy(cam.quaternion);
        },
      };
    });
  }

  // ---------- 4. Rute & rencana kunjungan ----------
  function rute() {
    return withSeed(23, () => {
      const g = new THREE.Group(), k = new Kit(); island(k);
      const P = [[-1.0, 0.55], [-0.55, 0.15], [-0.05, 0.42], [0.3, -0.05], [0.72, -0.42], [0.95, -0.7]];
      const curve = new THREE.CatmullRomCurve3(P.map(([x, z]) => new THREE.Vector3(x, 0.09, z)));
      const pts = curve.getSpacedPoints(24).map(v => [v.x, v.z]); pathAlong(k, pts, 0.24);
      tree(k, -0.6, -0.55, 1, 'pine'); tree(k, 0.25, 0.85, 0.9); tree(k, -0.15, -0.3, 0.75); tree(k, 0.85, 0.35, 0.85, 'pine');
      // titik mulai (hijau) dan bendera tujuan
      k.cyl(C.brand, -1.0, 0.09, 0.55, 0.12, 0.06, 20); k.cyl(0xffffff, -1.0, 0.125, 0.55, 0.06, 0.02, 20);
      k.cyl(0x555555, 0.95, 0.35, -0.7, 0.02, 0.6, 6); k.add(GEO.box, C.mango, 1.07, 0.56, -0.7, 0, 0, 0, 0.22, 0.14, 0.015);
      g.add(k.mesh());
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.035, 6), new THREE.MeshStandardMaterial({ color: C.route, emissive: C.route, emissiveIntensity: 0.25, roughness: 0.5 })); tube.position.y = 0.0; g.add(tube);
      const N = 8, arrows = new THREE.InstancedMesh(chevronGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), N); arrows.frustumCulled = false; g.add(arrows);
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(0.16, 0.16, 0.16), up = new THREE.Vector3(0, 1, 0);
      g.traverse(o => { if (o.isMesh) { o.castShadow = o !== arrows; o.receiveShadow = true; } });
      return {
        root: g, target: [0, 0.2, 0], dist: 5.0, pitch: 0.7, yaw: 0.1,
        tick(t, still) {
          g.rotation.y = still ? 0 : Math.sin(t * 0.35) * 0.18;
          for (let i = 0; i < N; i++) {
            const u = ((still ? 0 : t * 0.08) + i / N) % 1, p = curve.getPointAt(u), tg = curve.getTangentAt(u);
            Q.setFromAxisAngle(up, Math.atan2(-tg.z, tg.x)); M.compose(p.setY(0.135), Q, S); arrows.setMatrixAt(i, M);
          }
          arrows.instanceMatrix.needsUpdate = true;
        },
      };
    });
  }

  // ---------- 5. Info langsung dari pengelola ----------
  function info() {
    return withSeed(31, () => {
      const g = new THREE.Group(), k = new Kit(); island(k);
      k.box(C.sand, 0, 0.045, 0, 2.48, 0.02, 0.66); k.box(C.water, 0, 0.06, 0, 2.44, 0.02, 0.5);
      // jembatan melengkung di atas kanal
      for (let i = 0; i < 9; i++) { const z = -0.48 + i * 0.12, y = 0.16 + Math.cos((z / 0.5) * Math.PI / 2) * 0.12; k.box(C.wood, 0, y, z, 0.42, 0.04, 0.11); }
      for (const x of [-0.2, 0.2]) for (let i = 0; i < 5; i++) { const z = -0.44 + i * 0.22, y = 0.16 + Math.cos((z / 0.5) * Math.PI / 2) * 0.12; k.box(C.woodDark, x, y + 0.11, z, 0.03, 0.2, 0.03); }
      for (const x of [-0.2, 0.2]) k.box(C.woodDark, x, 0.36, 0, 0.03, 0.03, 0.95);
      // palang tutup bergaris merah-putih
      const bz = 0.62; k.cyl(0x444444, -0.42, 0.22, bz, 0.03, 0.4, 6); k.cyl(0x444444, 0.42, 0.22, bz, 0.03, 0.4, 6);
      for (let i = 0; i < 6; i++) k.box(i % 2 ? 0xffffff : C.coral, -0.35 + i * 0.14, 0.34, bz, 0.14, 0.08, 0.05);
      // papan "DITUTUP"
      k.cyl(0x444444, 0.75, 0.32, 0.56, 0.025, 0.6, 6); k.box(C.coral, 0.75, 0.62, 0.6, 0.46, 0.18, 0.04);
      tree(k, -0.85, -0.7, 1, 'pine'); tree(k, 0.7, -0.75, 0.85); tree(k, -0.95, 0.65, 0.8);
      g.add(k.mesh());
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.14), texMat(textTexture('DITUTUP', { w: 384, h: 128, bg: '#d9472d', fg: '#ffffff', font: '800 76px "Peace Sans", system-ui, sans-serif' })));
      sign.position.set(0.75, 0.62, 0.624); g.add(sign);
      const lamp = new THREE.Mesh(SMOOTH, new THREE.MeshStandardMaterial({ color: 0xffc04a, emissive: 0xffa400, emissiveIntensity: 1 })); lamp.scale.setScalar(0.05); lamp.position.set(-0.42, 0.45, bz); g.add(lamp);
      const lamp2 = lamp.clone(); lamp2.material = lamp.material; lamp2.position.x = 0.42; g.add(lamp2);
      g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      return {
        root: g, target: [0, 0.25, 0.05], dist: 5.0, pitch: 0.5, yaw: 0.45,
        tick(t, still) { g.rotation.y = still ? 0 : Math.sin(t * 0.4) * 0.22; lamp.material.emissiveIntensity = still ? 1 : (Math.sin(t * 6) > 0 ? 1.4 : 0.05); },
      };
    });
  }

  // ---------- 6. Paspor satwa ----------
  function paspor() {
    return withSeed(47, () => {
      const g = new THREE.Group(), k = new Kit(); island(k);
      // buku paspor terbuka
      k.box(C.brand, 0, 0.08, 0.05, 1.5, 0.04, 1.0);
      k.add(GEO.box, 0xf7f1e1, -0.37, 0.13, 0.05, 0, 0, 0.05, 0.7, 0.06, 0.92);
      k.add(GEO.box, 0xf7f1e1, 0.37, 0.13, 0.05, 0, 0, -0.05, 0.7, 0.06, 0.92);
      for (let i = 0; i < 4; i++) k.box(0xd9cfb6, 0.37, 0.165 + i * 0.0, -0.25 + i * 0.12, 0.5, 0.004, 0.015);
      k.cyl(C.coral, 0.47, 0.175, 0.33, 0.13, 0.01, 20); k.cyl(0xf7f1e1, 0.47, 0.18, 0.33, 0.1, 0.01, 20); k.cyl(C.coral, 0.47, 0.185, 0.33, 0.07, 0.01, 20);
      tree(k, -0.9, -0.75, 0.9, 'pine'); tree(k, 0.95, -0.65, 0.8);
      g.add(k.mesh());
      const kom = animal('komodo', 0.66); kom.position.set(-0.37, 0.165, 0.05); kom.rotation.y = 0.5; g.add(kom);
      const bird = animal('jalakbali', 0.42); bird.position.set(0.28, 0.165, -0.12); bird.rotation.y = 0.9; g.add(bird);
      // stempel kayu yang naik-turun
      const st = new THREE.Group(), s = new Kit();
      s.cyl(C.coral, 0, 0.02, 0, 0.12, 0.04, 20); s.cyl(C.wood, 0, 0.1, 0, 0.1, 0.12, 12); s.cyl(C.wood, 0, 0.25, 0, 0.035, 0.2, 8); s.add(SMOOTH, C.woodDark, 0, 0.38, 0, 0, 0, 0, 0.07, 0.07, 0.07);
      st.add(s.mesh()); st.position.set(0.47, 0.2, 0.33); g.add(st);
      g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      return {
        root: g, target: [0, 0.3, 0.05], dist: 4.6, pitch: 0.62, yaw: 0.2,
        tick(t, still) {
          g.rotation.y = still ? 0 : Math.sin(t * 0.3) * 0.16;
          const c = (t * 0.6) % 1; st.position.y = still ? 0.45 : 0.2 + (c < 0.15 ? 0 : Math.min(1, (c - 0.15) / 0.35)) * 0.32;
          bird.position.y = 0.165 + (still ? 0 : Math.abs(Math.sin(t * 3.1)) * 0.03);
        },
      };
    });
  }

  return { peta, qr, kobi, rute, info, paspor };
})();

function initFeatureCinema(section) {
  if (!section) return null;
  const canvas = section.querySelector('.fc-canvas'), stage = section.querySelector('.fc-stage'), mist = section.querySelector('.fc-mist');
  const steps = [...section.querySelectorAll('.fc-step')], cards = steps.map(s => s.querySelector('.fc-card')), dots = [...section.querySelectorAll('.fc-dots li')];
  const keys = steps.slice(1).map(s => s.dataset.vg);
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
  catch { section.classList.add('no3d'); return null; }
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const REDUCE = matchMedia('(prefers-reduced-motion: reduce)');
  const scene = new THREE.Scene();
  // langit gradasi + kabut supaya pulau jauh memudar
  const skyC = document.createElement('canvas'); skyC.width = 4; skyC.height = 256; const skyTex = new THREE.CanvasTexture(skyC); skyTex.colorSpace = THREE.SRGBColorSpace; scene.background = skyTex;
  scene.fog = new THREE.Fog(0xf6e6c4, 14, 46);
  const SKY_TOP = new THREE.Color('#7ec8ec'), SKY_HOR = new THREE.Color('#f6e6c4');
  const TINT = ['#7ec8ec', '#3e9b4f', '#1b8fa6', '#c27a00', '#ff6a2b', '#d9472d', '#8a58c2'].map(c => new THREE.Color(c));
  const _top = new THREE.Color(), _hor = new THREE.Color(), _a = new THREE.Color(), _b = new THREE.Color();
  let skyKey = '';
  function paintSky(top, hor) {
    const k = top.getHexString() + hor.getHexString(); if (k === skyKey) return; skyKey = k;
    const g = skyC.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#' + top.getHexString()); gr.addColorStop(0.75, '#' + hor.getHexString()); gr.addColorStop(1, '#' + hor.getHexString());
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256); skyTex.needsUpdate = true; scene.fog.color.copy(hor);
  }
  scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x8a7a55, 1.35));
  const sun = new THREE.DirectionalLight(0xffefd2, 2.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -3.2, right: 3.2, top: 3.2, bottom: -3.2, near: 0.5, far: 20 }); scene.add(sun, sun.target);

  // pulau-pulau, berjejer di sepanjang sumbu x dengan ketinggian & kedalaman berselang
  const POS = [[0, 0, 0], [7.5, 0.7, -2.4], [15, -0.2, 0.2], [22.5, 0.6, -2.2], [30, 0, 0.3], [37.5, 0.5, -1.8]];
  const isl = keys.map((k, i) => { const v = (VG[k] || VG.peta)(); v.root.position.set(...POS[i % POS.length]); scene.add(v.root); return v; });

  // lautan awan di bawah + gumpalan awan di antara pulau yang dilewati kamera
  const cloudMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0.32, fog: true });
  const puff = (k, x, y, z, s) => { const n = 3 + Math.floor(RAND() * 3); for (let j = 0; j < n; j++) k.add(GEO.ico1, RAND() < 0.7 ? 0xffffff : 0xeef3f8, x + rr(-0.9, 0.9) * s, y + rr(-0.15, 0.35) * s, z + rr(-0.5, 0.5) * s, rr(0, 3), rr(0, 3), 0, rr(0.55, 0.95) * s, rr(0.42, 0.7) * s, rr(0.5, 0.85) * s); };
  const sea = withSeedC(77, () => { const k = new Kit(); for (let x = -16; x <= 54; x += 2.8) for (let z = -16; z <= 9; z += 3.1) if (RAND() < 0.8) puff(k, x + rr(-1, 1), -2.5 + rr(-0.35, 0.25), z + rr(-1, 1), rr(0.8, 1.3)); return k.mesh(cloudMat, false); });
  sea.receiveShadow = false; scene.add(sea);
  const mids = withSeedC(91, () => { const g = new THREE.Group(); for (let i = 0; i < POS.length - 1; i++) { const k = new Kit(); const mx = (POS[i][0] + POS[i + 1][0]) / 2; for (let j = 0; j < 3; j++) puff(k, mx + rr(-1.1, 1.1), rr(0.5, 1.5), rr(3.5, 6.5), rr(0.7, 1.0)); puff(k, mx + rr(-1, 1), rr(6.6, 7.4), rr(3, 5), rr(0.8, 1.1)); const m = k.mesh(cloudMat, false); m.receiveShadow = false; m.userData.ph = i * 1.7; g.add(m); } return g; });
  scene.add(mids);
  function withSeedC(seed, fn) { const saved = RAND; RAND = mulberry32(seed); try { return fn(); } finally { RAND = saved; } }

  const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 120);
  // titik kamera per langkah: 0 = pembuka (semua pulau dari jauh), 1..6 = tiap fitur
  const center = new THREE.Vector3(18.75, 0.3, -1);
  function key(i, out) {
    if (i === 0) { if (W / H < 0.9) { out.t.set(9.5, -0.6, -2.5); out.p.set(-2.5, 8.2, 13.5); } else { out.t.set(1.2, -0.3, -1.6); out.p.set(-10.5, 7.6, 11); } return out; }  // pembuka: deretan pulau menjauh ke kanan
    const v = isl[i - 1], P = POS[(i - 1) % POS.length], yaw = v.yaw ?? 0.6, pitch = v.pitch ?? 0.5;
    out.t.set(P[0] + v.target[0], P[1] + v.target[1], P[2] + v.target[2]);
    const d = v.dist * distK; out.p.set(out.t.x + Math.sin(yaw) * Math.cos(pitch) * d, out.t.y + Math.sin(pitch) * d, out.t.z + Math.cos(yaw) * Math.cos(pitch) * d); return out;
  }
  let distK = 1, W = 1, H = 1;
  function resize() {
    const r = stage.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height);
    const dpr = Math.min(window.devicePixelRatio || 1, W < 700 ? 1.5 : 1.6);
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    const asp = W / H, portrait = asp < 0.9;
    cam.aspect = asp; cam.fov = portrait ? 44 : 30;
    // pulau digeser: ke kanan di layar lebar (kartu di kiri), ke atas di HP (kartu di bawah)
    if (portrait) cam.setViewOffset(W, H, 0, H * 0.17, W, H); else cam.setViewOffset(W, H, -W * 0.19, 0, W, H);
    const tanH = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * asp;
    distK = portrait ? Math.max(1.05, 1.5 / tanH / 5) : Math.max(1.32, 1.9 / tanH / 5.2);
    cam.updateProjectionMatrix(); dirty = true;
  }
  const A = { t: new THREE.Vector3(), p: new THREE.Vector3() }, B = { t: new THREE.Vector3(), p: new THREE.Vector3() };
  const smooth = t => t * t * (3 - 2 * t), clamp01 = v => Math.max(0, Math.min(1, v));
  let progress = 0, dirty = true, visible = false, raf = 0;
  function readProgress() {
    const r = section.getBoundingClientRect(), stepH = steps[0].offsetHeight || innerHeight;
    progress = Math.min(steps.length - 1, Math.max(0, -r.top / stepH));
    const still = REDUCE.matches;
    cards.forEach((c, i) => { c.style.opacity = still ? '' : (1 - smooth(clamp01((Math.abs(progress - i) - 0.18) / 0.3))).toFixed(3); c.style.transform = still ? '' : `translateY(${((i - progress) * 26).toFixed(1)}px)`; });
    const cur = Math.round(progress); dots.forEach((d, i) => d.classList.toggle('on', i === cur));
  }
  function place() {
    const N = steps.length; let i = Math.floor(progress), u = progress - i; if (i >= N - 1) { i = N - 2; u = 1; }
    u = REDUCE.matches ? (u < 0.5 ? 0 : 1) : smooth(clamp01((u - 0.1) / 0.8));
    key(i, A); key(i + 1, B);
    const t = A.t.clone().lerp(B.t, u), p = A.p.clone().lerp(B.p, u);
    const arc = Math.sin(Math.PI * u) * (i === 0 ? 0 : 1); p.y += arc * 1.5; p.z += arc * 1.2;   // terbang melengkung lewat awan
    cam.position.copy(p); cam.lookAt(t);
    if (mist) mist.style.opacity = REDUCE.matches || i === 0 ? 0 : (Math.pow(Math.sin(Math.PI * u), 2) * 0.7).toFixed(3);
    sun.position.set(t.x + 3, t.y + 7, t.z + 4.5); sun.target.position.copy(t);
    _top.copy(SKY_TOP).lerp(_a.copy(TINT[Math.min(TINT.length - 1, Math.round(progress))]), 0.1);
    _hor.copy(SKY_HOR).lerp(_b.copy(TINT[Math.min(TINT.length - 1, Math.round(progress))]), 0.08);
    paintSky(_top, _hor);
  }
  const t0 = performance.now();
  function frame(now) {
    raf = 0; if (!visible || document.hidden) return;
    raf = requestAnimationFrame(frame);
    const still = REDUCE.matches; if (still && !dirty) return;
    const t = (now - t0) / 1000; readProgress(); place();
    isl.forEach(v => v.tick(t, still, cam));
    mids.children.forEach(m => { m.position.y = still ? 0 : Math.sin(t * 0.4 + m.userData.ph) * 0.15; m.position.x = still ? 0 : Math.sin(t * 0.15 + m.userData.ph) * 0.4; });
    renderer.render(scene, cam); dirty = false;
  }
  const kick = () => { dirty = true; if (!raf && visible) raf = requestAnimationFrame(frame); };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; kick(); }, { rootMargin: '100px 0px' }).observe(section);
  addEventListener('scroll', () => { readProgress(); kick(); }, { passive: true });
  new ResizeObserver(resize).observe(stage); resize();
  document.addEventListener('visibilitychange', kick); REDUCE.addEventListener?.('change', kick);
  readProgress(); section.classList.add('has3d');
  return { renderer, scene, cam };
}
