// 3D の表示。状態を読むだけで、書き換えない。
(function () {
  const T = THREE, D = DATA, E = ENGINE, PI = Math.PI;
  let ren, scene, cam, models = [], pillars = [], shots = new Map(), zones = new Map(), marks = {}, parts, P = [], rings = [], shake = 0, motes, flames = [];
  const mat = (c, o) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.8, flatShading: true }, o));
  const mesh = (g, m, x, y, z, par) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; if (par) par.add(o); return o; };
  const lerp = (a, b, t) => a + (b - a) * t, ang = (a, b, t) => a + E.wrap(b - a) * t;

  function init(canvas) {
    ren = new T.WebGLRenderer({ canvas, antialias: true }); ren.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    ren.shadowMap.enabled = true;
    scene = new T.Scene(); scene.background = new T.Color(0x2a1d2e); scene.fog = new T.Fog(0x2a1d2e, 35, 85);
    cam = new T.PerspectiveCamera(60, 1, 0.1, 200);
    scene.add(new T.HemisphereLight(0xc9b8ff, 0x5a3a2a, 1.5));
    const sun = new T.DirectionalLight(0xffd9a0, 2.4); sun.position.set(14, 26, 8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, far: 70 }); sun.shadow.bias = -0.0008; scene.add(sun);
    // 闘技場
    const floor = mesh(new T.CylinderGeometry(D.ARENA + 0.6, D.ARENA + 1.6, 1.4, 48), mat(0x75675f), 0, -0.7, 0, scene); floor.castShadow = false;
    for (const [r, c] of [[20.6, 0x54453f], [12, 0x5e4f49], [4, 0x8a4a38]]) { const q = new T.Mesh(new T.RingGeometry(r - 0.35, r, 64).rotateX(-PI / 2), mat(c)); q.position.y = 0.015; q.receiveShadow = true; scene.add(q); }
    const sg = new T.BoxGeometry(2.6, 0.12, 1.5), sm = mat(0x84756b);
    for (let i = 0; i < 60; i++) { const a = i * 2.4, r = 2.5 * Math.sqrt(i) + 1; const o = mesh(sg, sm, Math.sin(a) * r, -0.035, Math.cos(a) * r, scene); o.rotation.y = a + i; o.castShadow = false; }
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * PI * 2, h = 1.6 + (i * 7 % 5) * 0.5;
      const w = mesh(new T.BoxGeometry(4.4, h, 1.6), mat(0x57494f), Math.sin(a) * (D.ARENA + 1.6), h / 2 - 0.4, Math.cos(a) * (D.ARENA + 1.6), scene); w.rotation.y = a;
      if (i % 4 === 0) { const f = mesh(new T.ConeGeometry(0.45, 1.5, 6), new T.MeshBasicMaterial({ color: 0xffa040 }), Math.sin(a) * (D.ARENA + 1.6), h + 0.5, Math.cos(a) * (D.ARENA + 1.6), scene); f.castShadow = false; flames.push(f); }
    }
    for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2 + 0.3, h = 14 + i * 5 % 13; mesh(new T.ConeGeometry(4 + i % 3, h, 5), mat(0x3a2b40), Math.sin(a) * 46, h / 2 - 6, Math.cos(a) * 46, scene).castShadow = false; }
    D.PILLARS.forEach(([x, z]) => {
      const g = new T.Group(); g.position.set(x, 0, z); scene.add(g);
      const up = new T.Group(); g.add(up); const m = mat(0xa89683);
      mesh(new T.CylinderGeometry(1.15, 1.25, 5.4, 9), m, 0, 2.7, 0, up); mesh(new T.BoxGeometry(2.8, 0.5, 2.8), m, 0, 0.25, 0, up); mesh(new T.BoxGeometry(2.8, 0.6, 2.8), m, 0, 5.6, 0, up);
      const rub = new T.Group(); g.add(rub); rub.visible = false;
      for (let i = 0; i < 7; i++) { const r = mesh(new T.DodecahedronGeometry(0.35 + i % 3 * 0.1), m, Math.sin(i * 2) * 1.1, 0.15, Math.cos(i * 2) * 1.1, rub); r.rotation.set(i, i * 2, 0); }
      pillars.push({ up, rub });
    });
    models = D.SEATS.map(k => (k === 'boss' ? bossModel() : heroModel(k)));
    // 攻撃範囲の予告
    const K = D.KINDS.boss.moves;
    const flat = (geo, c) => { const g = new T.Group(), mk = o => { const q = new T.Mesh(geo, new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: T.DoubleSide })); g.add(q); return q; }; g.base = mk(0.22); g.fill = mk(0.38); g.base.position.y = 0.06; g.fill.position.y = 0.08; g.visible = false; scene.add(g); return g; };
    const sector = (r, a) => new T.CircleGeometry(r, 40, -PI / 2 - a, a * 2).rotateX(-PI / 2), circle = r => new T.CircleGeometry(r, 56).rotateX(-PI / 2);
    const len = K.s2.speed * K.s2.act;
    marks = { atk: flat(sector(K.atk.range + 0.6, K.atk.arc), 0xff5a3c), s1: flat(circle(K.s1.radius), 0xff3a22), s2: flat(new T.PlaneGeometry(K.s2.radius * 2, len).rotateX(-PI / 2).translate(0, 0, len / 2), 0xff3a22), dodge: flat(sector(K.dodge.range + 0.6, K.dodge.arc), 0xc45cff), ult: flat(circle(K.ult.radius), 0xff2a4a) };
    // 粒
    parts = new T.InstancedMesh(new T.TetrahedronGeometry(0.17), new T.MeshBasicMaterial(), 360); parts.frustumCulled = false; scene.add(parts);
    const z0 = new T.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < 360; i++) { parts.setMatrixAt(i, z0); parts.setColorAt(i, new T.Color(1, 1, 1)); P.push({ life: 0 }); }
    const n = 150, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = (Math.random() - 0.5) * 50; a[i * 3 + 1] = Math.random() * 14; a[i * 3 + 2] = (Math.random() - 0.5) * 50; }
    motes = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(a, 3)), new T.PointsMaterial({ color: 0xffb765, size: 0.13, transparent: true, opacity: 0.8 })); scene.add(motes);
    size(); addEventListener('resize', size);
  }
  function size() { ren.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / Math.max(1, innerHeight); cam.updateProjectionMatrix(); }

  function finish(g) { g.mats = []; g.traverse(o => { if (o.isMesh && o.material.emissive) g.mats.push(o.material); }); scene.add(g); return g; }
  function bossModel() {
    const g = new T.Group(), b = new T.Group(); g.add(b); g.body = b;
    const skin = mat(0x8e2b30), dark = mat(0x33202c), horn = mat(0xe2cfa4), gold = mat(0xc9973f, { metalness: 0.5, roughness: 0.4 });
    mesh(new T.DodecahedronGeometry(1.5), skin, 0, 2.7, 0, b).scale.set(1.15, 1, 0.85); mesh(new T.CylinderGeometry(0.9, 1.3, 1.3, 7), dark, 0, 1.5, 0, b);
    mesh(new T.TorusGeometry(1.08, 0.14, 5, 10).rotateX(PI / 2), gold, 0, 1.9, 0, b);
    const h = new T.Group(); h.position.set(0, 4.1, 0.35); b.add(h); mesh(new T.IcosahedronGeometry(0.75), skin, 0, 0, 0, h); mesh(new T.BoxGeometry(0.8, 0.35, 0.6), dark, 0, -0.4, 0.35, h);
    for (const s of [-1, 1]) {
      const a = mesh(new T.ConeGeometry(0.24, 1.5, 6), horn, s * 0.75, 0.75, 0, h); a.rotation.z = -s * 0.6;
      mesh(new T.SphereGeometry(0.12, 6, 5), new T.MeshBasicMaterial({ color: 0xffe36a }), s * 0.28, 0.1, 0.65, h);
      mesh(new T.ConeGeometry(0.3, 0.9, 5), gold, s * 1.65, 4, 0, b).rotation.z = -s * 0.5;
      const leg = mesh(new T.CylinderGeometry(0.42, 0.55, 1.3, 6), dark, s * 0.7, 0.65, 0, g); g[s < 0 ? 'l1' : 'l2'] = leg;
      const arm = new T.Group(); arm.position.set(s * 1.75, 3.3, 0); b.add(arm); mesh(new T.CylinderGeometry(0.38, 0.5, 1.9, 6), skin, 0, -0.9, 0, arm); mesh(new T.DodecahedronGeometry(0.72), dark, 0, -2, 0, arm);
      for (let i = -1; i < 2; i++) mesh(new T.ConeGeometry(0.12, 0.6, 4), horn, i * 0.35, -2.7, 0.2, arm).rotation.x = PI;
      g[s < 0 ? 'a1' : 'a2'] = arm;
    }
    const cape = mesh(new T.ConeGeometry(1.9, 3.2, 7, 1, true, PI * 0.6, PI * 0.8), mat(0x4b1830, { side: T.DoubleSide }), 0, 2.2, -0.35, b); g.cape = cape;
    const ice = new T.Mesh(new T.IcosahedronGeometry(2.7), new T.MeshStandardMaterial({ color: 0x9fe4ff, transparent: true, opacity: 0.45, flatShading: true })); ice.position.y = 2.4; ice.visible = false; g.add(ice); g.ice = ice;
    return finish(g);
  }
  function heroModel(k) {
    const g = new T.Group(), b = new T.Group(); g.add(b); g.body = b;
    const c = D.KINDS[k].color, cloth = mat(c), skin = mat(0xf0c39a), dark = mat(0x4a3830), steel = mat(0xd3dbe2, { metalness: 0.5, roughness: 0.35 });
    if (k === 'mage') mesh(new T.ConeGeometry(0.62, 1.35, 8), cloth, 0, 0.75, 0, b); else mesh(new T.CylinderGeometry(0.36, 0.42, 0.85, 8), cloth, 0, 0.95, 0, b);
    mesh(new T.SphereGeometry(0.36, 10, 8), skin, 0, 1.68, 0, b);
    for (const s of [-1, 1]) { mesh(new T.SphereGeometry(0.05, 6, 5), new T.MeshBasicMaterial({ color: 0x221511 }), s * 0.13, 1.72, 0.33, b); if (k !== 'mage') g[s < 0 ? 'l1' : 'l2'] = mesh(new T.CylinderGeometry(0.15, 0.17, 0.55, 6), dark, s * 0.2, 0.27, 0, g); }
    const arm = (s) => { const a = new T.Group(); a.position.set(s * 0.52, 1.25, 0); b.add(a); mesh(new T.CylinderGeometry(0.11, 0.12, 0.6, 6), cloth, 0, -0.25, 0, a); return a; };
    g.a1 = arm(-1); g.a2 = arm(1);
    if (k === 'guard') {
      mesh(new T.SphereGeometry(0.41, 8, 5, 0, PI * 2, 0, PI / 2), steel, 0, 1.74, 0, b); mesh(new T.CylinderGeometry(0.62, 0.62, 0.12, 8).rotateX(PI / 2), steel, 0, -0.45, 0.25, g.a2); mesh(new T.SphereGeometry(0.2, 6, 5), mat(0xe0b04a), 0, -0.45, 0.33, g.a2);
      const w = new T.Mesh(new T.CylinderGeometry(2, 2, 2.4, 20, 1, true, -0.8, 1.6), new T.MeshBasicMaterial({ color: 0x8fd0ff, transparent: true, opacity: 0.4, side: T.DoubleSide, depthWrite: false })); w.position.y = 1.2; w.visible = false; g.add(w); g.wall = w;
    } else if (k === 'sword') {
      mesh(new T.ConeGeometry(0.4, 0.4, 7), mat(0x7a3a20), 0, 2, 0, b); mesh(new T.BoxGeometry(0.16, 0.06, 1.7), steel, 0, -0.55, 0.95, g.a1); mesh(new T.BoxGeometry(0.5, 0.1, 0.1), mat(0xe0b04a), 0, -0.55, 0.12, g.a1);
    } else {
      mesh(new T.ConeGeometry(0.5, 0.85, 8), mat(0x5d3595), 0, 2.2, 0, b); mesh(new T.CylinderGeometry(0.72, 0.72, 0.06, 12), mat(0x5d3595), 0, 1.86, 0, b);
      mesh(new T.CylinderGeometry(0.05, 0.05, 1.9, 5), dark, 0, -0.35, 0.3, g.a1); mesh(new T.OctahedronGeometry(0.22), new T.MeshBasicMaterial({ color: 0xc9f2ff }), 0, 0.7, 0.3, g.a1);
    }
    const shield = new T.Mesh(new T.SphereGeometry(1.3, 14, 10), new T.MeshBasicMaterial({ color: 0xffe28a, transparent: true, opacity: 0.25, depthWrite: false })); shield.position.y = 1.1; shield.visible = false; g.add(shield); g.bubble = shield;
    const me = new T.Mesh(new T.RingGeometry(0.75, 0.92, 28).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, depthWrite: false })); me.position.y = 0.05; g.add(me); g.foot = me;
    return finish(g);
  }

  function burst(x, y, z, n, color, sp) { for (const p of P) { if (n <= 0) break; if (p.life > 0) continue; const a = Math.random() * PI * 2, v = sp * (0.4 + Math.random()); Object.assign(p, { life: 0.4 + Math.random() * 0.5, x, y, z, vx: Math.sin(a) * v, vz: Math.cos(a) * v, vy: Math.random() * sp * 0.9 + 1, c: new T.Color(color) }); n--; } }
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
    const glow = p.hurt > 0.2 ? 0x992211 : i === 0 && ph === 'wind' ? 0x551100 : i === 0 && p.slow > 0 ? 0x114466 : 0; for (const k of g.mats) k.emissive.setHex(glow);
    if (g.ice) g.ice.visible = p.frz > 0; if (g.bubble) g.bubble.visible = p.inv > 0.35 && !p.down; if (g.wall) g.wall.visible = act === 's1' && ph === 'act';
  }

  // c: {me, yaw, pitch, orbit}
  function render(a, b, al, off, c, dt, t) {
    const pos = b.players.map((p, i) => { const q = a.players[i], o = off[i]; return { x: lerp(q.x, p.x, al) + o.x, z: lerp(q.z, p.z, al) + o.z, y: Math.max(0, lerp(q.y, p.y, al)), yaw: ang(q.yaw, p.yaw, al), mv: Math.hypot(p.x - q.x, p.z - q.z) > 0.05 }; });
    b.players.forEach((p, i) => { const q = pos[i]; pose(models[i], p, i, q.x, q.z, q.y, q.yaw, q.mv && !p.held && !p.down && !p.stun, t); if (models[i].foot) models[i].foot.scale.setScalar(i === c.me ? 1.25 : 1); });
    pillars.forEach((o, k) => { o.up.visible = b.pillars[k].ok; o.rub.visible = !b.pillars[k].ok; });
    const bs = b.players[0], ph = E.phase(bs);
    for (const k in marks) {
      const g = marks[k], on = bs.act === k && ph === 'wind'; g.visible = on; if (!on) continue;
      const m = D.KINDS.boss.moves[k], y = pos[0].yaw, d = k === 's1' ? m.ahead : 0; g.position.set(pos[0].x + Math.sin(y) * d, 0, pos[0].z + Math.cos(y) * d); g.rotation.y = y;
      const f = Math.min(1, (bs.at - 1 + al) * E.DT / m.wind); g.fill.scale.set(k === 's2' ? 1 : Math.max(0.01, f), 1, Math.max(0.01, f));
    }
    sync(shots, b.shots, o => { const m = new T.Mesh(o.t === 'ice' ? new T.OctahedronGeometry(0.5) : new T.IcosahedronGeometry(0.27), new T.MeshBasicMaterial({ color: o.t === 'ice' ? 0xa6ecff : 0xe0b0ff })); m.position.y = 1.4; return m; },
      (m, o) => { const sp = D.KINDS.mage.moves[o.t === 'ice' ? 's1' : 'atk'].speed * E.DT * (al - 1); m.position.x = o.x + Math.sin(o.yaw) * sp; m.position.z = o.z + Math.cos(o.yaw) * sp; m.rotation.y = t * 8; });
    sync(zones, b.zones, o => {
      const g = new T.Group(), col = o.t === 'heal' ? 0x7df09a : 0xffa040; const d = new T.Mesh(new T.CircleGeometry(o.r, 40).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.25, depthWrite: false })); d.position.y = 0.05; g.add(d);
      if (o.t === 'meteor') { g.rock = new T.Mesh(new T.DodecahedronGeometry(1.7), mat(0x7a3a20, { emissive: 0xff5a10, emissiveIntensity: 0.8 })); g.add(g.rock); } return g;
    }, (g, o) => { g.position.set(o.x, 0, o.z); if (g.rock) { g.rock.position.y = Math.max(0, o.left) * 30; g.rock.rotation.x = t * 5; } });
    // 粒と輪
    const mx = new T.Matrix4(), qn = new T.Quaternion(), v = new T.Vector3(), sc = new T.Vector3();
    P.forEach((p, i) => { if (p.life <= 0 && p.dead) return; p.life -= dt; p.dead = p.life <= 0; if (!p.dead) { p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; p.vy -= 16 * dt; if (p.y < 0.1) { p.y = 0.1; p.vy *= -0.3; } parts.setColorAt(i, p.c); } sc.setScalar(Math.max(0, p.life * 1.8)); parts.setMatrixAt(i, mx.compose(v.set(p.x || 0, p.y || 0, p.z || 0), qn, sc)); });
    parts.instanceMatrix.needsUpdate = true; parts.instanceColor.needsUpdate = true;
    rings = rings.filter(o => { o.t += dt / o.len; const k = Math.min(1, o.t); o.m.scale.setScalar(o.r * (1 - (1 - k) * (1 - k)) + 0.01); o.m.material.opacity = 1 - k; if (k >= 1) { scene.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); return false; } return true; });
    motes.rotation.y = t * 0.03; motes.position.y = Math.sin(t * 0.5) * 0.5; flames.forEach((f, i) => f.scale.set(1, 1 + Math.sin(t * 11 + i * 2) * 0.22, 1));
    // カメラ
    shake = Math.max(0, shake - dt * 2.2);
    if (c.orbit) { const y = t * 0.12; cam.position.set(Math.sin(y) * 21, 10, Math.cos(y) * 21); cam.lookAt(0, 1.5, 0); }
    else {
      const p = pos[c.me], big = c.me === 0, dist = big ? 12 : 8.5, h = big ? 4.6 : 2.2, cp = Math.cos(c.pitch);
      cam.position.set(p.x - Math.sin(c.yaw) * dist * cp, Math.max(0.6, h + Math.sin(c.pitch) * dist), p.z - Math.cos(c.yaw) * dist * cp);
      cam.lookAt(p.x + Math.sin(c.yaw) * 3, big ? 2.6 : 1.7, p.z + Math.cos(c.yaw) * 3);
    }
    if (shake > 0) { cam.position.x += (Math.random() - 0.5) * shake * 0.5; cam.position.y += (Math.random() - 0.5) * shake * 0.5; }
    ren.render(scene, cam);
  }
  function sync(map, list, make, upd) {
    const seen = new Set(); for (const o of list) { seen.add(o.id); let m = map.get(o.id); if (!m) { m = make(o); map.set(o.id, m); scene.add(m); } upd(m, o); }
    for (const [id, m] of map) if (!seen.has(id)) { scene.remove(m); m.traverse(k => { if (k.geometry) { k.geometry.dispose(); k.material.dispose(); } }); map.delete(id); }
  }
  function project(x, y, z) { const v = new T.Vector3(x, y, z).project(cam); return v.z > 1 ? null : { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }
  window.VIEW = { init, render, event, project };
})();
