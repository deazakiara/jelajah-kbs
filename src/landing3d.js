// ============================================================
// VIGNETTE 3D — kartu "Apa saja yang ada di Jelajah KBS" di landing page
// ============================================================
// Satu WebGLRenderer bersama (canvas di luar DOM) menggambar diorama kecil untuk tiap kartu,
// lalu hasilnya disalin ke <canvas> 2D milik kartu. Jadi hanya ada satu konteks WebGL tambahan.
// Semua model dibuat procedural dari Kit/GEO/MODEL di scene.js, tidak butuh file aset baru.
// - Hanya kartu yang terlihat di layar yang dianimasikan (IntersectionObserver), ±30 fps.
// - Berhenti saat tab disembunyikan.
// - prefers-reduced-motion: tiap diorama digambar sekali dalam pose diam.
// - Canvas bersifat dekoratif (aria-hidden); arti fitur tetap disampaikan oleh judul & teks kartu.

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

function initFeatureVignettes(root = document) {
  const cards = [...root.querySelectorAll('[data-vignette]')].filter(el => VG[el.dataset.vignette]);
  if (!cards.length) return null;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: document.createElement('canvas'), antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  } catch { cards.forEach(c => c.classList.add('no3d')); return null; }
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x000000, 0); renderer.setPixelRatio(1);
  const REDUCE = matchMedia('(prefers-reduced-motion: reduce)');
  const items = cards.map(el => {
    const v = VG[el.dataset.vignette]();
    const scene = new THREE.Scene(); scene.add(v.root);
    scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x8a7a55, 1.35));
    const key = new THREE.DirectionalLight(0xffefd2, 2.3); key.position.set(2.5, 5, 3); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0005;
    Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.5, far: 14 }); scene.add(key);
    const cam = new THREE.PerspectiveCamera(28, 4 / 3, 0.1, 40);
    const canvas = el.querySelector('canvas'), ctx = canvas.getContext('2d');
    const it = { el, v, scene, cam, canvas, ctx, visible: false, w: 0, h: 0, drawn: false };
    place(it); return it;
  });
  function place(it) {
    const { v, cam } = it, [tx, ty, tz] = v.target, yaw = v.yaw || 0.6, pitch = v.pitch || 0.5;
    // jarak minimum supaya pulau (r ≈ 1.3 + semak) tetap utuh walau kartunya sempit
    const tanH = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.aspect;
    const d = Math.max(v.dist, 1.5 / tanH);
    cam.position.set(tx + Math.sin(yaw) * Math.cos(pitch) * d, ty + Math.sin(pitch) * d, tz + Math.cos(yaw) * Math.cos(pitch) * d);
    cam.lookAt(tx, ty, tz);
  }
  const DPR = () => Math.min(window.devicePixelRatio || 1, 2);
  function size(it) {
    const r = it.canvas.getBoundingClientRect(), w = Math.max(1, Math.round(r.width * DPR())), h = Math.max(1, Math.round(r.height * DPR()));
    if (w !== it.w || h !== it.h) { it.w = it.canvas.width = w; it.h = it.canvas.height = h; it.cam.aspect = w / h; it.cam.updateProjectionMatrix(); place(it); it.drawn = false; }
  }
  const t0 = performance.now();
  function draw(it, t, still) {
    size(it); it.v.tick(t, still, it.cam);
    const rs = renderer.getSize(new THREE.Vector2()); if (rs.x !== it.w || rs.y !== it.h) renderer.setSize(it.w, it.h, false);
    renderer.render(it.scene, it.cam);
    it.ctx.clearRect(0, 0, it.w, it.h); it.ctx.drawImage(renderer.domElement, 0, 0, it.w, it.h); it.drawn = true;
  }
  let raf = 0, last = 0;
  function loop(now) {
    raf = 0; if (document.hidden) return;
    const vis = items.filter(i => i.visible); if (!vis.length) return;
    if (REDUCE.matches) { vis.forEach(i => { if (!i.drawn) draw(i, 0, true); }); return; }
    raf = requestAnimationFrame(loop);
    if (now - last < 1000 / 31) return; last = now;
    const t = (now - t0) / 1000; vis.forEach(i => draw(i, t, false));
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
  const io = new IntersectionObserver(es => { es.forEach(e => { const it = items.find(i => i.el === e.target); if (it) it.visible = e.isIntersecting; }); kick(); }, { rootMargin: '120px 0px' });
  items.forEach(i => io.observe(i.el));
  new ResizeObserver(() => { items.forEach(i => { i.drawn = false; }); kick(); }).observe(cards[0].closest('section') || document.body);
  document.addEventListener('visibilitychange', kick);
  REDUCE.addEventListener?.('change', () => { items.forEach(i => { i.drawn = false; }); kick(); });
  cards.forEach(c => c.classList.add('has3d'));
  return { renderer, items };
}
