// 3D の表示。状態を読むだけで、書き換えない。
(function () {
  const T = THREE, D = DATA, E = ENGINE, PI = Math.PI;
  let ren, scene, cam, models = [], pillars = [], shots = new Map(), zones = new Map(), marks = {}, parts, P = [], rings = [], shake = 0, motes, flames = [], fires = [], post = null, blobs = [], quality = 3, slowT = 0, ratio = 1, odd = false, avg = 1 / 60;
  const L = LOOK, hot = (c, k) => new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), fog: false });
  const mat = (c, o) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.8, flatShading: true }, o));
  const mesh = (g, m, x, y, z, par) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; if (par) par.add(o); return o; };
  const lerp = (a, b, t) => a + (b - a) * t, ang = (a, b, t) => a + E.wrap(b - a) * t;

  function init(canvas) {
    const low = new URLSearchParams(location.search).has('low'); ren = new T.WebGLRenderer({ canvas, antialias: low, powerPreference: 'high-performance' }); ratio = Math.min(devicePixelRatio, 1.5); ren.setPixelRatio(low ? Math.min(ratio, 0.85) : ratio);
    ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; ren.shadowMap.autoUpdate = false;
    if (low) quality = 0; else post = L.finisher(ren);
    scene = new T.Scene(); scene.background = new T.Color(0x0b0d16); scene.fog = new T.FogExp2(0x141826, 0.015);
    cam = new T.PerspectiveCamera(58, 1, 0.1, 260);
    // 空(まわりの景色)と、金属に映り込む環境
    const sky = new T.Mesh(new T.CylinderGeometry(120, 120, 130, 48, 1, true), new T.MeshBasicMaterial({ map: L.tex('sky', 'c', 4, 1), side: T.BackSide, fog: false, color: 0xb4bcd8 })); sky.position.y = 40; scene.add(sky);
    const es = new T.Scene(); es.background = new T.Color(0x10131f); const eb = (c, k, x, y, z, w) => { const o = new T.Mesh(new T.SphereGeometry(w, 12, 8), hot(c, k)); o.position.set(x, y, z); es.add(o); }; eb(0x9fb8ff, 9, -12, 16, 9, 5); for (let i = 0; i < 6; i++) eb(0xff8a3a, 7, Math.sin(i * 1.05) * 18, 2, Math.cos(i * 1.05) * 18, 1.8); eb(0x3a2c28, 1, 0, -22, 0, 17);
    scene.environment = new T.PMREMGenerator(ren).fromScene(es, 0.04).texture;
    scene.add(new T.HemisphereLight(0x8fa2d4, 0x5a4030, 1.0));
    const moon = new T.DirectionalLight(0xc3d2ff, 2.7); moon.position.set(-15, 25, 11); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048);
    Object.assign(moon.shadow.camera, { left: -25, right: 25, top: 25, bottom: -25, far: 70 }); moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.05; moon.shadow.radius = 4; scene.add(moon);
    // 闘技場
    const stone = L.mat('wall', 0xa9a3a0, { rx: 1, ry: 0.6, bump: 1.2 }), block = L.mat('pillar', 0xb5aca4, { rx: 1.5, ry: 1.5, bump: 1.2 }), iron = L.mat('iron', 0x8a8a92, { metal: 0.85, rough: 0.75 });
    mesh(new T.CylinderGeometry(D.ARENA + 0.8, D.ARENA + 3, 5, 64), L.mat('wall', 0x6f6a6a, { rx: 14, ry: 1 }), 0, -2.53, 0, scene).castShadow = false;
    const fl = mesh(new T.CircleGeometry(D.ARENA + 0.8, 64).rotateX(-PI / 2), L.mat('floor', 0xb9b0aa, { rx: 4.5, ry: 4.5, bump: 1.5, rough: 0.95 }), 0, 0, 0, scene); fl.castShadow = false;
    for (const [r, w, c] of [[21.4, 0.5, 0x3a3432], [12, 0.22, 0x3a3432], [4, 0.2, 0x5a2a1c]]) { const q = mesh(new T.RingGeometry(r - w, r, 80).rotateX(-PI / 2), L.mat('iron', c, { rough: 0.8, metal: 0.4 }), 0, 0.012, 0, scene); q.castShadow = false; }
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * PI * 2, h = 2 + (i * 7 % 5) * 0.55, R = D.ARENA + 1.7, x = Math.sin(a) * R, z = Math.cos(a) * R;
      const w = mesh(L.rough(new T.BoxGeometry(5.2, h, 1.7, 8, 5, 3), 0.035), stone, x, h / 2 - 0.3, z, scene); w.rotation.y = a;
      if (i % 2) { const t = mesh(L.rough(new T.BoxGeometry(1.7, 0.9, 1.9, 4, 3, 4), 0.06), block, x, h + 0.05, z, scene); t.rotation.y = a + 0.1; }
    }
    for (let i = 0; i < 6; i++) { // たいまつ
      const a = i / 6 * PI * 2 + 0.26, R = D.ARENA - 0.4, x = Math.sin(a) * R, z = Math.cos(a) * R;
      mesh(new T.CylinderGeometry(0.11, 0.17, 3.2, 10), iron, x, 1.6, z, scene); mesh(L.lathe([[0.1, 0], [0.5, 0.2], [0.62, 0.6], [0.55, 0.62]], 16), iron, x, 3.05, z, scene);
      const f = new T.Group(); f.position.set(x, 3.5, z); scene.add(f); for (let k = 0; k < 3; k++) { const m = new T.Mesh(new T.SphereGeometry(0.34 - k * 0.09, 12, 10).scale(1, 2.1 - k * 0.2, 1).translate(0, 0.4 - k * 0.05, 0), new T.MeshBasicMaterial({ color: new T.Color([0xff4a10, 0xff8a20, 0xffd890][k]).multiplyScalar([1.6, 2.6, 4][k]), transparent: true, opacity: [0.4, 0.6, 0.95][k], blending: T.AdditiveBlending, depthWrite: false })); f.add(m); }
      flames.push(f); if (i % 2 === 0) { const l = new T.PointLight(0xff8138, 260, 36, 1.8); l.position.set(x * 0.9, 4.6, z * 0.9); scene.add(l); fires.push(l); }
    }
    for (let i = 0; i < 11; i++) { const a = i / 11 * PI * 2 + 0.3, h = 16 + i * 5 % 13; mesh(L.rough(new T.ConeGeometry(4 + i % 3, h, 12, 9), 0.22, 0.9), L.mat('wall', 0x3c4050, { rx: 3, ry: 3 }), Math.sin(a) * 48, h / 2 - 8, Math.cos(a) * 48, scene).castShadow = false; }
    D.PILLARS.forEach(([x, z], n) => {
      const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = n * 0.8; scene.add(g); const up = new T.Group(); g.add(up);
      const col = new T.CylinderGeometry(1.02, 1.16, 4.7, 48, 14), p = col.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 - 0.055 * Math.pow(Math.abs(Math.sin(a * 8)), 0.6); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } col.computeVertexNormals();
      mesh(L.rough(col, 0.02), L.mat('pillar', 0xc4bab0, { rx: 3, ry: 2, bump: 1 }), 0, 2.8, 0, up);
      mesh(L.rough(new T.BoxGeometry(2.8, 0.42, 2.8, 6, 2, 6), 0.02), block, 0, 0.21, 0, up); mesh(L.lathe([[1.35, 0], [1.42, 0.12], [1.2, 0.28], [1.1, 0.36]], 32), block, 0, 0.42, 0, up);
      mesh(L.lathe([[1.0, 0], [1.1, 0.12], [1.35, 0.4], [1.4, 0.5]], 32), block, 0, 5, 0, up); mesh(L.rough(new T.BoxGeometry(2.9, 0.5, 2.9, 6, 2, 6), 0.03), block, 0, 5.72, 0, up);
      const rub = new T.Group(); g.add(rub); rub.visible = false; for (let i = 0; i < 13; i++) { const s = 0.22 + i % 4 * 0.13, r = mesh(L.rough(new T.IcosahedronGeometry(s, 1), 0.3, 6), block, Math.sin(i * 2.4) * (0.3 + i * 0.1), s * 0.5, Math.cos(i * 2.4) * (0.3 + i * 0.1), rub); r.rotation.set(i, i * 2, 0); }
      pillars.push({ up, rub });
    });
    // 足元の接地の影
    const bc = document.createElement('canvas'); bc.width = bc.height = 64; const bg = bc.getContext('2d'), gr = bg.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); bg.fillStyle = gr; bg.fillRect(0, 0, 64, 64); const bt = new T.CanvasTexture(bc);
    blobs = D.SEATS.map(k => { const r = k === 'boss' ? 5.2 : 2; const m = new T.Mesh(new T.PlaneGeometry(r, r).rotateX(-PI / 2), new T.MeshBasicMaterial({ map: bt, transparent: true, depthWrite: false })); m.position.y = 0.03; scene.add(m); return m; });
    const torch = L.mat('wall', 0x3c4050, { rx: 3, ry: 3 }); // 遠くの岩は同じ材質にそろえてまとめる
    scene.children.forEach(o => { if (o.isMesh && o.geometry.type === 'ConeGeometry') o.material = torch; });
    pillars.forEach(o => { L.merge(o.up); o.rub.visible = true; L.merge(o.rub); o.rub.visible = false; }); mergeTop();
    models = D.SEATS.map(k => (k === 'boss' ? bossModel() : heroModel(k)));
    // 攻撃範囲の予告
    const K = D.KINDS.boss.moves;
    const flat = (geo, c) => { const g = new T.Group(), mk = o => { const q = new T.Mesh(geo, new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: T.DoubleSide })); g.add(q); return q; }; g.base = mk(0.22); g.fill = mk(0.38); g.base.position.y = 0.06; g.fill.position.y = 0.08; g.visible = false; scene.add(g); return g; };
    const sector = (r, a) => new T.CircleGeometry(r, 40, -PI / 2 - a, a * 2).rotateX(-PI / 2), circle = r => new T.CircleGeometry(r, 56).rotateX(-PI / 2);
    const len = K.s2.speed * K.s2.act;
    marks = { atk: flat(sector(K.atk.range + 0.6, K.atk.arc), 0xff5a3c), s1: flat(circle(K.s1.radius), 0xff3a22), s2: flat(new T.PlaneGeometry(K.s2.radius * 2, len).rotateX(-PI / 2).translate(0, 0, len / 2), 0xff3a22), dodge: flat(sector(K.dodge.range + 0.6, K.dodge.arc), 0xc45cff), ult: flat(circle(K.ult.radius), 0xff2a4a) };
    // 粒
    parts = new T.InstancedMesh(new T.TetrahedronGeometry(0.1), new T.MeshBasicMaterial(), 360); parts.frustumCulled = false; scene.add(parts);
    const z0 = new T.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < 360; i++) { parts.setMatrixAt(i, z0); parts.setColorAt(i, new T.Color(1, 1, 1)); P.push({ life: 0 }); }
    const n = 150, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = (Math.random() - 0.5) * 50; a[i * 3 + 1] = Math.random() * 14; a[i * 3 + 2] = (Math.random() - 0.5) * 50; }
    motes = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(a, 3)), new T.PointsMaterial({ color: 0xff9a45, size: 0.07, transparent: true, opacity: 0.8 })); scene.add(motes);
    size(); addEventListener('resize', size);
  }
  function size() { ren.setSize(innerWidth, innerHeight, false); if (post) { const v = ren.getDrawingBufferSize(new T.Vector2()); post.size(v.x, v.y); } cam.aspect = innerWidth / Math.max(1, innerHeight); cam.updateProjectionMatrix(); }
  // 重いパソコンでは、自動で画質を下げる
  function adapt(dt) { if (quality <= 0 || document.hidden) return; avg += (dt - avg) * 0.05; slowT = avg > 1 / 50 ? slowT + dt : 0; if (slowT < 1.5) return; slowT = 0; avg = 1 / 60; quality--; ren.setPixelRatio(Math.min(ratio, [0.7, 0.72, 0.85][quality])); size(); }

  // 舞台の部品だけをまとめる
  function mergeTop() { const g = new T.Group(); scene.children.filter(o => o.isMesh && o.material.isMeshStandardMaterial).forEach(o => g.add(o)); scene.add(g); L.merge(g); }
  function finish(g) { if (g.cape) g.cape.userData.keep = true; if (g.core) g.core.userData.keep = true; L.merge(g); g.mats = []; g.traverse(o => { if (o.isMesh && o.material.emissive && !o.userData.keep && !g.mats.includes(o.material)) g.mats.push(o.material); }); scene.add(g); return g; }
  function bossModel() {
    const g = new T.Group(), b = new T.Group(); g.add(b); g.body = b;
    const skin = L.mat('skin', 0xa88c84, { rx: 2.5, ry: 1.6, bump: 1.2, rough: 0.85 }), iron = L.mat('iron', 0x9a9aa4, { metal: 0.9, rough: 0.7, bump: 1.1 }), bone = L.mat('bone', 0xd8c8a8, { rx: 1, ry: 3, rough: 0.7 }), gold = L.mat('iron', 0xd09a48, { metal: 1, rough: 0.55 }), cloth = L.mat('cloth', 0x6a1820, { rx: 2, ry: 2, side: T.DoubleSide }), lea = L.mat('leather', 0x8a7466);
    // 胴
    const torso = mesh(L.rough(L.lathe([[0.75, 0], [0.86, 0.45], [1.0, 0.95], [1.38, 1.6], [1.3, 2.05], [0.72, 2.42], [0.42, 2.55]], 36), 0.03), skin, 0, 1.5, 0, b); torso.scale.z = 0.76;
    for (const s of [-1, 1]) { const c = mesh(new T.SphereGeometry(0.72, 24, 16, 0, PI * 2, 0, PI * 0.55).rotateX(PI / 2), iron, s * 0.5, 3.05, 0.5, b); c.scale.set(1, 0.85, 0.72); c.rotation.y = s * 0.28; for (let i = 0; i < 3; i++) { const r = mesh(L.cap(0.13, 0.36).rotateZ(PI / 2), skin, s * 0.26, 2.42 - i * 0.27, 0.68 - i * 0.03, b); r.rotation.y = s * 0.25; } }
    const core = mesh(new T.OctahedronGeometry(0.21, 1), hot(0xff3a12, 5), 0, 3.02, 1.08, b); core.castShadow = false; mesh(new T.TorusGeometry(0.29, 0.07, 10, 24), gold, 0, 3.02, 1.05, b); g.core = core;
    const belt = mesh(new T.TorusGeometry(0.85, 0.15, 12, 32).rotateX(PI / 2), lea, 0, 1.66, 0, b); belt.scale.z = 0.82; mesh(new T.CylinderGeometry(0.3, 0.3, 0.14, 8).rotateX(PI / 2), gold, 0, 1.66, 0.74, b);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2 + PI / 9 * 0, p = mesh(L.rough(new T.BoxGeometry(0.58, 0.95, 0.1, 4, 5, 1), 0.05), i % 2 ? iron : lea, Math.sin(a) * 0.93, 1.18, Math.cos(a) * 0.78, b); p.rotation.set(-0.2 * Math.cos(a), a, 0); p.rotation.order = 'YXZ'; p.rotation.x = -0.2; }
    // 頭
    const h = new T.Group(); h.position.set(0, 4.2, 0.28); b.add(h); mesh(L.cap(0.42, 0.4), skin, 0, -0.42, -0.12, h);
    const sk = mesh(L.rough(new T.SphereGeometry(0.62, 28, 22), 0.05, 4), skin, 0, 0.06, 0, h); sk.scale.set(0.88, 1.08, 0.98); const jaw = mesh(L.rough(new T.SphereGeometry(0.42, 22, 16), 0.06, 5), skin, 0, -0.36, 0.26, h); jaw.scale.set(0.95, 0.72, 0.92);
    const brow = mesh(L.cap(0.12, 0.62).rotateZ(PI / 2), skin, 0, 0.2, 0.5, h); brow.scale.y = 0.9; mesh(new T.ConeGeometry(0.11, 0.3, 10), skin, 0, -0.03, 0.62, h).rotation.x = -0.25; mesh(new T.TorusGeometry(0.57, 0.08, 10, 30).rotateX(PI / 2 - 0.12), gold, 0, 0.36, 0, h);
    for (let i = -2; i < 3; i++) mesh(new T.ConeGeometry(0.075, 0.42 - Math.abs(i) * 0.07, 6), gold, Math.sin(i * 0.42) * 0.57, 0.62, Math.cos(i * 0.42) * 0.55, h);
    for (const s of [-1, 1]) {
      mesh(L.horn([[s * 0.42, 0.3, 0], [s * 1.0, 0.5, -0.12], [s * 1.35, 1.0, 0], [s * 1.15, 1.7, 0.4]], 0.21), bone, 0, 0, 0, h);
      const e = mesh(new T.SphereGeometry(0.085, 12, 8), hot(0xffa020, 7), s * 0.23, 0.07, 0.56, h); e.scale.set(1.4, 0.6, 0.6); e.rotation.z = s * 0.3; e.castShadow = false; mesh(L.horn([[s * 0.17, -0.42, 0.58], [s * 0.2, -0.25, 0.68], [s * 0.2, -0.08, 0.66]], 0.05, 8), bone, 0, 0, 0, h);
      // 脚
      const leg = new T.Group(); leg.position.set(s * 0.56, 1.35, 0); g.add(leg); g[s < 0 ? 'l1' : 'l2'] = leg; mesh(L.cap(0.4, 0.42), lea, 0, -0.32, 0, leg); mesh(L.lathe([[0.32, 0], [0.42, 0.25], [0.46, 0.62], [0.38, 0.72]], 20), iron, 0, -1.28, 0, leg); const ft = mesh(L.rough(new T.SphereGeometry(0.42, 18, 12), 0.05), iron, 0, -1.16, 0.2, leg); ft.scale.set(0.9, 0.5, 1.4); mesh(new T.SphereGeometry(0.28, 16, 10), gold, 0, -0.62, 0.28, leg).scale.z = 0.6;
      // 腕と肩当て
      const arm = new T.Group(); arm.position.set(s * 1.5, 3.3, 0); b.add(arm); g[s < 0 ? 'a1' : 'a2'] = arm; mesh(L.rough(L.cap(0.4, 0.62), 0.05, 4), skin, s * 0.05, -0.5, 0, arm);
      mesh(L.lathe([[0.3, 0], [0.45, 0.2], [0.52, 0.7], [0.43, 1.0]], 22), iron, s * 0.05, -2.0, 0.05, arm); for (let i = 0; i < 3; i++) mesh(new T.TorusGeometry(0.47, 0.045, 8, 24).rotateX(PI / 2), gold, s * 0.05, -1.86 + i * 0.35, 0.05, arm);
      mesh(L.rough(new T.SphereGeometry(0.44, 20, 14), 0.08, 5), iron, s * 0.05, -2.2, 0.08, arm); for (let i = -1; i < 3; i++) mesh(L.horn([[i * 0.2 - 0.1, -2.4, 0.18], [i * 0.23 - 0.1, -2.75, 0.34], [i * 0.2 - 0.1, -3.05, 0.2]], 0.1, 10), bone, 0, 0, 0, arm);
      for (let i = 0; i < 3; i++) { const p = mesh(new T.SphereGeometry(0.74 - i * 0.07, 24, 12, 0, PI * 2, 0, PI * 0.46), iron, s * (0.02 + i * 0.13), 0.02 - i * 0.27, 0, arm); p.rotation.z = -s * (0.3 + i * 0.2); mesh(new T.TorusGeometry(0.73 - i * 0.07, 0.035, 8, 28).rotateX(PI / 2), gold, 0, 0.08, 0, p); }
      mesh(L.horn([[s * 0.1, 0.55, 0], [s * 0.45, 0.95, 0], [s * 0.6, 1.5, -0.1]], 0.17, 14), bone, 0, 0, 0, arm); mesh(L.horn([[s * 0.4, 0.35, 0], [s * 0.85, 0.55, 0], [s * 1.1, 0.95, -0.05]], 0.13, 12), bone, 0, 0, 0, arm);
    }
    g.cape = mesh(cape(2.5, 3.3, 0.85), cloth, 0, 3.55, -0.75, b);
    const ice = new T.Mesh(L.rough(new T.IcosahedronGeometry(2.8, 2), 0.16, 2), new T.MeshStandardMaterial({ color: 0x9fe0ff, transparent: true, opacity: 0.5, roughness: 0.08, metalness: 0.1, flatShading: true, emissive: 0x1c5a80 })); ice.position.y = 2.4; ice.visible = false; g.add(ice); g.ice = ice; ice.userData.keep = true;
    return finish(g);
  }
  // すその破れたマント
  function cape(w, h, bow) { const nx = 18, ny = 12, g = new T.PlaneGeometry(w, h, nx, ny).translate(0, -h / 2, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / w * 2, y = -p.getY(i) / h; p.setXYZ(i, p.getX(i) * (0.72 + y * 0.45), p.getY(i) * (y > 0.95 ? 0.86 + 0.14 * Math.abs(Math.sin(x * 9 + 1)) : 1), -y * bow + x * x * 0.45 * (1 - y * 0.3) + Math.sin(x * 11) * 0.09 * y); } g.computeVertexNormals(); return g; }
  function heroModel(k) {
    const g = new T.Group(), b = new T.Group(); g.add(b); g.body = b; const c = D.KINDS[k].color, tint = new T.Color(c).lerp(new T.Color(0xffffff), 0.12);
    const cloth = L.mat('cloth', tint, { rx: 1.5, ry: 1.5, side: T.DoubleSide }), skin = new T.MeshStandardMaterial({ color: 0xd9a07c, roughness: 0.62 }), lea = L.mat('leather', 0xb89a80), steel = L.mat('iron', 0xe2e6ee, { metal: 0.95, rough: 0.55 }), gold = L.mat('iron', 0xe0aa50, { metal: 1, rough: 0.5 }), wood = L.mat('leather', 0x8a6242, { ry: 3 }), hair = new T.MeshStandardMaterial({ color: k === 'sword' ? 0x4a2413 : 0x8d8592, roughness: 0.75 });
    // 服と胴
    const robe = k === 'mage', body = mesh(L.lathe(robe ? [[0.6, 0.06], [0.5, 0.4], [0.31, 0.92], [0.34, 1.2], [0.15, 1.46]] : [[0.4, 0.5], [0.33, 0.78], [0.28, 0.96], [0.36, 1.22], [0.14, 1.46]], 28), cloth, 0, 0, 0, b); body.scale.z = 0.8;
    if (!robe) { const ch = mesh(L.lathe([[0.3, 0.94], [0.36, 1.08], [0.39, 1.24], [0.22, 1.43]], 28), k === 'guard' ? steel : lea, 0, 0, 0, b); ch.scale.set(1.04, 1, 0.88); }
    const belt = mesh(new T.TorusGeometry(robe ? 0.32 : 0.3, 0.045, 10, 26).rotateX(PI / 2), lea, 0, 0.94, 0, b); belt.scale.z = 0.86; mesh(new T.BoxGeometry(0.12, 0.1, 0.04), gold, 0, 0.94, 0.28, b);
    // 頭
    mesh(new T.CylinderGeometry(0.09, 0.11, 0.16, 14), skin, 0, 1.5, 0, b); const hd = mesh(new T.SphereGeometry(0.21, 26, 20), skin, 0, 1.72, 0, b); hd.scale.set(0.9, 1.14, 1); mesh(new T.ConeGeometry(0.032, 0.09, 8), skin, 0, 1.7, 0.21, b).rotation.x = 0.35;
    for (const s of [-1, 1]) { const e = mesh(new T.SphereGeometry(0.026, 10, 8), new T.MeshStandardMaterial({ color: 0x15100e, roughness: 0.2 }), s * 0.075, 1.75, 0.186, b); e.scale.set(1.2, 0.9, 0.5); const w = mesh(L.cap(0.012, 0.05).rotateZ(PI / 2), hair, s * 0.075, 1.805, 0.195, b); w.rotation.z = s * 0.12; }
    for (const s of [-1, 1]) {
      const leg = new T.Group(); leg.position.set(s * 0.15, 0.72, 0); g.add(leg); if (robe) leg.visible = false; g[s < 0 ? 'l1' : 'l2'] = leg; mesh(L.cap(0.115, 0.26), lea, 0, -0.16, 0, leg); mesh(L.lathe([[0.09, 0], [0.12, 0.12], [0.14, 0.32], [0.12, 0.36]], 16), k === 'guard' ? steel : lea, 0, -0.68, 0, leg); const f = mesh(new T.SphereGeometry(0.13, 14, 10), lea, 0, -0.65, 0.07, leg); f.scale.set(0.85, 0.55, 1.45);
      const arm = new T.Group(); arm.position.set(s * 0.4, 1.32, 0); b.add(arm); g[s < 0 ? 'a1' : 'a2'] = arm; mesh(L.cap(0.09, 0.2), cloth, 0, -0.14, 0, arm); mesh(L.lathe(robe ? [[0.15, 0], [0.12, 0.18], [0.09, 0.32]] : [[0.075, 0], [0.1, 0.12], [0.1, 0.28]], 16), robe ? cloth : k === 'guard' ? steel : lea, 0, -0.52, 0, arm); mesh(new T.SphereGeometry(0.08, 12, 10), robe ? skin : lea, 0, -0.56, 0.01, arm);
      if (!robe) { const p = mesh(new T.SphereGeometry(k === 'guard' ? 0.23 : 0.17, 20, 12, 0, PI * 2, 0, PI * 0.5), k === 'guard' ? steel : lea, 0, -0.02, 0, arm); p.rotation.z = -s * 0.35; if (k === 'guard') mesh(new T.TorusGeometry(0.225, 0.02, 8, 24).rotateX(PI / 2), gold, 0, 0.01, 0, p); }
    }
    const cp = mesh(cape(0.8, robe ? 0.85 : 1.05, 0.28), cloth, 0, 1.42, -0.27, b); g.cape = cp;
    if (k === 'guard') {
      mesh(new T.SphereGeometry(0.25, 26, 16, 0, PI * 2, 0, PI * 0.56).scale(0.95, 1.12, 1.05), steel, 0, 1.76, -0.02, b); mesh(new T.BoxGeometry(0.035, 0.2, 0.05), steel, 0, 1.74, 0.25, b); mesh(L.horn([[0, 1.98, 0.14], [0, 2.14, 0], [0, 2.08, -0.26], [0, 1.85, -0.36]], 0.07, 14), L.mat('cloth', 0xc03a30), 0, 0, 0, b);
      const sh = new T.Group(); sh.position.set(0.04, -0.5, 0.2); g.a2.add(sh); const so = new T.Shape(); so.moveTo(-0.46, 0.5); so.quadraticCurveTo(0, 0.66, 0.46, 0.5); so.quadraticCurveTo(0.5, -0.25, 0, -0.75); so.quadraticCurveTo(-0.5, -0.25, -0.46, 0.5);
      const sg = (q, d) => { const e = new T.ExtrudeGeometry(so, { depth: d, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, curveSegments: 14 }), u = e.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) + 0.5, u.getY(i) + 0.5); return e.scale(q, q, 1); }; mesh(sg(1, 0.05), gold, 0, 0, 0, sh); mesh(sg(0.88, 0.05), steel, 0, 0, 0.035, sh); mesh(sg(0.42, 0.05), cloth, 0, 0.02, 0.07, sh); mesh(new T.SphereGeometry(0.1, 16, 10), gold, 0, 0.02, 0.15, sh);
      const w = new T.Mesh(new T.CylinderGeometry(2, 2, 2.4, 28, 1, true, -0.8, 1.6), new T.MeshBasicMaterial({ color: new T.Color(0x5fb0ff).multiplyScalar(1.5), transparent: true, opacity: 0.32, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending })); w.position.y = 1.2; w.visible = false; g.add(w); g.wall = w;
    } else if (k === 'sword') {
      for (let i = 0; i < 15; i++) { const a = i / 15 * PI * 2, r = 0.13 + (i % 3) * 0.02; const q = Math.cos(a) > 0.55 ? 0.05 : -0.12; mesh(L.horn([[Math.sin(a) * 0.05, 1.95, Math.cos(a) * 0.05], [Math.sin(a) * r * 1.5, 1.93, Math.cos(a) * r * 1.5], [Math.sin(a) * r * 2, 1.76 + q + 0.06, Math.cos(a) * r * 1.9]], 0.085, 8), hair, 0, 0, 0, b); }
      const bl = new T.Shape(); bl.moveTo(-0.075, 0); bl.lineTo(-0.065, 1.35); bl.lineTo(0, 1.6); bl.lineTo(0.065, 1.35); bl.lineTo(0.075, 0); const sw = new T.Group(); sw.position.set(0, -0.56, 0.06); sw.rotation.x = PI / 2; g.a1.add(sw); mesh(new T.ExtrudeGeometry(bl, { depth: 0.012, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02 }), steel, 0, 0.1, 0, sw); mesh(L.cap(0.035, 0.36).rotateZ(PI / 2), gold, 0, 0.08, 0, sw); mesh(L.cap(0.03, 0.2), lea, 0, -0.08, 0, sw); mesh(new T.SphereGeometry(0.05, 12, 8), gold, 0, -0.24, 0, sw);
    } else {
      const ht = L.mat('cloth', new T.Color(c).multiplyScalar(0.6), { side: T.DoubleSide }); mesh(L.lathe([[0.52, -0.05], [0.4, 0.0], [0.24, 0.05], [0.17, 0.3], [0.07, 0.62], [0.01, 0.8]], 28), ht, 0, 1.86, -0.02, b).rotation.x = -0.12; mesh(new T.TorusGeometry(0.235, 0.025, 8, 24).rotateX(PI / 2), gold, 0, 1.93, -0.02, b);
      for (let i = -3; i < 4; i++) mesh(L.horn([[i * 0.055, 1.84, -0.16], [i * 0.07, 1.6, -0.24], [i * 0.065, 1.3, -0.2]], 0.06, 10), hair, 0, 0, 0, b);
      mesh(L.rough(new T.CylinderGeometry(0.032, 0.026, 1.9, 10, 12), 0.25, 5), wood, 0, -0.35, 0.09, g.a1); for (let i = 0; i < 3; i++) { const a = i * 2.1; mesh(L.horn([[0, 0.5, 0.09], [Math.sin(a) * 0.17, 0.66, 0.09 + Math.cos(a) * 0.17], [Math.sin(a) * 0.05, 0.95, 0.09 + Math.cos(a) * 0.05]], 0.035, 10), wood, 0, 0, 0, g.a1); } mesh(new T.IcosahedronGeometry(0.1, 1), hot(0x8fd8ff, 4), 0, 0.73, 0.09, g.a1).castShadow = false;
    }
    b.scale.setScalar(1.12);
    const shield = new T.Mesh(new T.SphereGeometry(1.3, 24, 18), new T.MeshBasicMaterial({ color: 0xffd070, transparent: true, opacity: 0.16, depthWrite: false, blending: T.AdditiveBlending })); shield.position.y = 1.1; shield.visible = false; g.add(shield); g.bubble = shield;
    const me = new T.Mesh(new T.RingGeometry(0.78, 0.86, 40).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(1.3), transparent: true, opacity: 0.8, depthWrite: false })); me.position.y = 0.05; g.add(me); g.foot = me;
    return finish(g);
  }

  function burst(x, y, z, n, color, sp) { for (const p of P) { if (n <= 0) break; if (p.life > 0) continue; const a = Math.random() * PI * 2, v = sp * (0.4 + Math.random()); Object.assign(p, { life: 0.4 + Math.random() * 0.5, x, y, z, vx: Math.sin(a) * v, vz: Math.cos(a) * v, vy: Math.random() * sp * 0.9 + 1, c: new T.Color(color).multiplyScalar(2.2) }); n--; } }
  function ring(x, z, r, color, len) { const m = new T.Mesh(new T.RingGeometry(0.86, 1, 48).rotateX(-PI / 2), new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: T.DoubleSide })); m.position.set(x, 0.18, z); scene.add(m); rings.push({ m, r, t: 0, len: len || 0.5 }); }

  function event(e, s) {
    const p = e.i !== undefined ? s.players[e.i] : null, b = s.players[0];
    if (e.e === 'hit') { burst(p.x, 1.2, p.z, e.heavy ? 22 : 10, 0xff8a5c, 7); shake = Math.max(shake, e.heavy ? 0.6 : 0.25); }
    if (e.e === 'bhit') { const h = s.players[e.i], a = Math.atan2(h.x - b.x, h.z - b.z); burst(b.x + Math.sin(a) * 1.5, 2, b.z + Math.cos(a) * 1.5, e.big ? 24 : 6, D.KINDS[h.kind].color, e.big ? 10 : 6); if (e.big) shake = Math.max(shake, 0.3); }
    if (e.e === 'slam') { ring(e.x, e.z, e.r, 0xffb070); burst(e.x, 0.3, e.z, 40, 0xa08874, 12); shake = 0.9; }
    if (e.e === 'blast') { ring(e.x, e.z, e.r, 0xff3a5a, 0.7); ring(e.x, e.z, e.r * 0.7, 0xffc060, 0.6); burst(e.x, 1, e.z, 90, 0xff5a4a, 20); shake = 1.5; }
    if (e.e === 'meteor') { ring(e.x, e.z, e.r, 0xffa040); burst(e.x, 1, e.z, 60, 0xffa040, 13); shake = 0.9; }
    if (e.e === 'bigblock') { ring(p.x, p.z, 4, 0x9fdcff); burst(p.x, 1.3, p.z, 30, 0xbfe8ff, 10); shake = 0.7; }
    if (e.e === 'block') burst(p.x, 1.2, p.z, 8, 0xbfe8ff, 6);
    if (e.e === 'just') ring(p.x, p.z, 2.4, 0xffffff, 0.35);
    if (e.e === 'freeze') { burst(b.x, 2.5, b.z, 40, 0xaeeaff, 8); ring(b.x, b.z, 5, 0xaeeaff); }
    if (e.e === 'shatter') { burst(b.x, 2.5, b.z, 70, 0xd8f6ff, 15); shake = 0.8; }
    if (e.e === 'break' || e.e === 'crash') { ring(b.x, b.z, 6, 0xffe08a); burst(b.x, 3, b.z, 40, 0xffe08a, 9); shake = 0.8; }
    if (e.e === 'pillar') { const [x, z] = D.PILLARS[e.k]; burst(x, 2.5, z, 34, 0xb09c88, 9); }
    if (e.e === 'revive') { ring(p.x, p.z, 3, 0x86f09a); burst(p.x, 1, p.z, 24, 0x9cf5ac, 5); }
    if (e.e === 'barrier') ring(e.x, e.z, e.r, 0xffe28a, 0.7);
    if (e.e === 'land') burst(e.x, 0.3, e.z, 14, 0xa08874, 5);
  }

  function pose(g, p, i, x, z, y, yaw, moving, t) {
    g.position.set(x, y, z); g.rotation.set(0, yaw, 0); const b = g.body; b.rotation.set(0, 0, 0); b.position.set(0, 0, 0);
    const w = moving ? Math.sin(t * (i ? 13 : 8)) : 0; if (g.l1) { g.l1.rotation.x = w * 0.7; g.l2.rotation.x = -w * 0.7; }
    b.position.y = moving ? Math.abs(w) * 0.09 : Math.sin(t * 2 + i) * 0.03;
    let r1 = -w * 0.5, r2 = w * 0.5, z1 = i ? -0.15 : -0.3, z2 = i ? 0.15 : 0.3;
    const m = D.KINDS[p.kind].moves[p.act === 'hold' ? 'dodge' : p.act], ph = E.phase(p), q = m && ph === 'wind' ? Math.min(1, p.at * E.DT / m.wind) : 1, act = p.act;
    if (act === 'hold') { r1 = r2 = -1.9; }
    else if (i === 0 && act) {
      if (act === 'atk') { r1 = ph === 'wind' ? -1.5 * q : -1.2; b.rotation.y = ph === 'wind' ? -0.9 * q : ph === 'act' ? 0.9 : 0.6; z1 = -0.9; }
      if (act === 's1' || act === 'ult') { r1 = r2 = ph === 'wind' ? -3 * q : -0.7; b.rotation.x = ph === 'wind' ? -0.3 * q : 0.5; if (act === 'ult' && ph === 'wind') { b.position.y = q * 1.2; z1 = -0.8; z2 = 0.8; } }
      if (act === 's2') { b.rotation.x = ph === 'rec' ? 0.1 : 0.65 * q; r1 = r2 = 0.9 * q; }
      if (act === 'dodge') { r1 = r2 = ph === 'wind' ? -1.1 * q : -1.6; z1 = ph === 'wind' ? -1.1 : 0.2; z2 = -z1; }
    } else if (act) {
      if (act === 'dodge') b.rotation.x = 0.7;
      else if (p.kind === 'guard') { r2 = act === 'ult' ? -2.8 * q : -1.5; if (act !== 's1') b.rotation.x = ph === 'act' ? 0.35 : 0; }
      else if (p.kind === 'sword') { if (act === 's1') { r1 = -1.3; b.rotation.x = 0.4; } else if (act === 'atk') { r1 = -1.3; b.rotation.y = ph === 'wind' ? -0.9 * q : ph === 'act' ? 1 : 0.6; } else { r1 = ph === 'wind' ? -3 * q : -0.6; b.rotation.x = ph === 'wind' ? -0.2 : 0.4; } }
      else r1 = act === 'atk' ? -1.3 : -2.6 * q;
    }
    if (p.held) { b.rotation.x = Math.sin(t * 30) * 0.2; r1 = r2 = -2.8; }
    if (p.down) { b.rotation.x = -PI / 2; b.position.y = 0.35; } else if (p.y > 0.3 && !p.held) b.rotation.x = -0.9;
    if (i === 0 && p.stun > 0) { b.rotation.x = 0.55; b.rotation.z = Math.sin(t * 5) * 0.12; b.position.y = -0.5; r1 = r2 = 0.2; }
    g.a1.rotation.set(r1, 0, z1); g.a2.rotation.set(r2, 0, z2);
    const glow = p.hurt > 0.2 ? 0x992211 : i === 0 && ph === 'wind' ? 0x260600 : i === 0 && p.slow > 0 ? 0x114466 : 0; for (const k of g.mats) k.emissive.setHex(glow);
    if (g.cape) g.cape.rotation.x = (moving ? 0.32 : 0.05) + Math.sin(t * 2.6 + i) * 0.05;
    if (g.core) g.core.scale.setScalar(1 + Math.sin(t * 4) * 0.12 + (ph === 'wind' ? q * 0.9 : 0));
    if (g.ice) g.ice.visible = p.frz > 0; if (g.bubble) g.bubble.visible = p.inv > 0.35 && !p.down; if (g.wall) g.wall.visible = act === 's1' && ph === 'act';
  }

  // c: {me, yaw, pitch, orbit}
  function render(a, b, al, off, c, dt, t) {
    const pos = b.players.map((p, i) => { const q = a.players[i], o = off[i]; return { x: lerp(q.x, p.x, al) + o.x, z: lerp(q.z, p.z, al) + o.z, y: Math.max(0, lerp(q.y, p.y, al)), yaw: ang(q.yaw, p.yaw, al), mv: Math.hypot(p.x - q.x, p.z - q.z) > 0.05 }; });
    b.players.forEach((p, i) => { const q = pos[i]; pose(models[i], p, i, q.x, q.z, q.y, q.yaw, q.mv && !p.held && !p.down && !p.stun, t); if (models[i].foot) models[i].foot.scale.setScalar(i === c.me ? 1.25 : 1); blobs[i].position.set(q.x, 0.03, q.z); blobs[i].material.opacity = 1 / (1 + q.y); });
    pillars.forEach((o, k) => { o.up.visible = b.pillars[k].ok; o.rub.visible = !b.pillars[k].ok; });
    const bs = b.players[0], ph = E.phase(bs);
    for (const k in marks) {
      const g = marks[k], on = bs.act === k && ph === 'wind'; g.visible = on; if (!on) continue;
      const m = D.KINDS.boss.moves[k], y = pos[0].yaw, d = k === 's1' ? m.ahead : 0; g.position.set(pos[0].x + Math.sin(y) * d, 0, pos[0].z + Math.cos(y) * d); g.rotation.y = y;
      const f = Math.min(1, (bs.at - 1 + al) * E.DT / m.wind); g.fill.scale.set(k === 's2' ? 1 : Math.max(0.01, f), 1, Math.max(0.01, f));
    }
    sync(shots, b.shots, o => { const m = new T.Mesh(o.t === 'ice' ? new T.OctahedronGeometry(0.5) : new T.IcosahedronGeometry(0.27), hot(o.t === 'ice' ? 0x7fdcff : 0xb070ff, 4)); m.position.y = 1.4; return m; },
      (m, o) => { const sp = D.KINDS.mage.moves[o.t === 'ice' ? 's1' : 'atk'].speed * E.DT * (al - 1); m.position.x = o.x + Math.sin(o.yaw) * sp; m.position.z = o.z + Math.cos(o.yaw) * sp; m.rotation.y = t * 8; });
    sync(zones, b.zones, o => {
      const g = new T.Group(), col = o.t === 'heal' ? 0x7df09a : 0xffa040; const d = new T.Mesh(new T.CircleGeometry(o.r, 40).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.25, depthWrite: false })); d.position.y = 0.05; g.add(d);
      if (o.t === 'meteor') { g.rock = new T.Mesh(L.rough(new T.IcosahedronGeometry(1.7, 3), 0.2, 3), mat(0x40241a, { emissive: 0xff4a08, emissiveIntensity: 2.2, flatShading: false })); g.add(g.rock); } return g;
    }, (g, o) => { g.position.set(o.x, 0, o.z); if (g.rock) { g.rock.position.y = Math.max(0, o.left) * 30; g.rock.rotation.x = t * 5; } });
    // 粒と輪
    const mx = new T.Matrix4(), qn = new T.Quaternion(), v = new T.Vector3(), sc = new T.Vector3();
    P.forEach((p, i) => { if (p.life <= 0 && p.dead) return; p.life -= dt; p.dead = p.life <= 0; if (!p.dead) { p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; p.vy -= 16 * dt; if (p.y < 0.1) { p.y = 0.1; p.vy *= -0.3; } parts.setColorAt(i, p.c); } sc.setScalar(Math.max(0, p.life * 1.8)); parts.setMatrixAt(i, mx.compose(v.set(p.x || 0, p.y || 0, p.z || 0), qn, sc)); });
    parts.instanceMatrix.needsUpdate = true; parts.instanceColor.needsUpdate = true;
    rings = rings.filter(o => { o.t += dt / o.len; const k = Math.min(1, o.t); o.m.scale.setScalar(o.r * (1 - (1 - k) * (1 - k)) + 0.01); o.m.material.opacity = 1 - k; if (k >= 1) { scene.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); return false; } return true; });
    motes.rotation.y = t * 0.03; motes.position.y = Math.sin(t * 0.5) * 0.5; flames.forEach((f, i) => { const k = Math.sin(t * 11 + i * 2) * 0.5 + Math.sin(t * 17.3 + i * 5) * 0.5; f.scale.set(1 - k * 0.07, 1 + k * 0.2, 1 - k * 0.07); f.rotation.y = t * 2; if (i % 2 === 0) fires[i / 2].intensity = 260 * (1 + k * 0.14); });
    // カメラ
    shake = Math.max(0, shake - dt * 2.2);
    if (c.orbit) { const y = t * 0.12; cam.position.set(Math.sin(y) * 21, 10, Math.cos(y) * 21); cam.lookAt(0, 1.5, 0); }
    else {
      const p = pos[c.me], big = c.me === 0, dist = big ? 12 : 8.5, h = big ? 4.6 : 2.2, cp = Math.cos(c.pitch);
      cam.position.set(p.x - Math.sin(c.yaw) * dist * cp, Math.max(0.6, h + Math.sin(c.pitch) * dist), p.z - Math.cos(c.yaw) * dist * cp);
      cam.lookAt(p.x + Math.sin(c.yaw) * 3, big ? 2.6 : 1.7, p.z + Math.cos(c.yaw) * 3);
    }
    if (shake > 0) { cam.position.x += (Math.random() - 0.5) * shake * 0.5; cam.position.y += (Math.random() - 0.5) * shake * 0.5; }
    adapt(dt); odd = !odd; if (odd) ren.shadowMap.needsUpdate = true; if (post && quality > 0) post.render(scene, cam, t); else { ren.toneMapping = T.ACESFilmicToneMapping; ren.setRenderTarget(null); ren.render(scene, cam); }
  }
  function sync(map, list, make, upd) {
    const seen = new Set(); for (const o of list) { seen.add(o.id); let m = map.get(o.id); if (!m) { m = make(o); map.set(o.id, m); scene.add(m); } upd(m, o); }
    for (const [id, m] of map) if (!seen.has(id)) { scene.remove(m); m.traverse(k => { if (k.geometry) { k.geometry.dispose(); k.material.dispose(); } }); map.delete(id); }
  }
  function project(x, y, z) { const v = new T.Vector3(x, y, z).project(cam); return v.z > 1 ? null : { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }
  window.VIEW = { quality: () => quality, init, render, event, project };
})();
