// ルールだけを扱う。画面・通信には触らない。
// 次の状態 = step(今の状態, 4人の入力)。状態は JSON で表せる形だけで作る。
(function (root) {
  const D = typeof module !== 'undefined' ? require('./data.js') : root.DATA;
  const DT = 1 / D.TICK;
  const B = { atk: 1, s1: 2, s2: 4, ult: 8, dodge: 16 };
  const CD = { s1: 0, s2: 1, dodge: 2 };
  const NOIN = { mx: 0, mz: 0, yaw: 0, b: 0 };
  const hyp = Math.hypot;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const kindOf = p => D.KINDS[p.kind];

  function create() {
    const start = [[0, -8, 0], [-4, 9, Math.PI], [0, 10, Math.PI], [4, 11, Math.PI]];
    return {
      tick: 0, over: false, winner: '', reason: '',
      players: D.SEATS.map((kind, i) => ({
        kind, x: start[i][0], z: start[i][1], y: 0, yaw: start[i][2], kx: 0, kz: 0, vy: 0,
        hp: D.KINDS[kind].hp, act: '', at: 0, hit: 0, cd: [0, 0, 0], gauge: 0, inv: 0,
        hurt: 0, down: false, rev: 0, downs: 0, held: false, thrown: false,
        slow: 0, frz: 0, stun: 0, poise: 0, grab: 0, buf: '', bufT: 0, dx: 0, dz: 0,
        dealt: 0, saves: 0,
      })),
      pillars: D.PILLARS.map(([x, z]) => ({ x, z, ok: true })),
      shots: [], zones: [], sid: 1, chain: [-99, -99, -99], chainN: 0,
    };
  }

  // 今どの段階か: wind(構え) / act(当たる) / rec(隙)
  function phase(p) {
    const m = kindOf(p).moves[p.act];
    if (!m) return '';
    const t = p.at * DT + 1e-6;
    return t < m.wind ? 'wind' : t < m.wind + m.act ? 'act' : 'rec';
  }
  // 大技のあとの隙
  const isOpen = b => b.stun > 0 || b.frz > 0 || (b.act && b.act !== 'atk' && b.act !== 'hold' && phase(b) === 'rec');

  function pillarBetween(s, x0, z0, x1, z1) {
    const dx = x1 - x0, dz = z1 - z0, L = dx * dx + dz * dz || 1;
    return s.pillars.some(q => {
      if (!q.ok) return false;
      const u = Math.max(0, Math.min(1, ((q.x - x0) * dx + (q.z - z0) * dz) / L));
      return hyp(x0 + dx * u - q.x, z0 + dz * u - q.z) < D.PILLAR_R;
    });
  }

  function hurtHero(s, i, dmg, m, sx, sz, ev, opt) {
    const p = s.players[i], boss = s.players[0], o = opt || {};
    if (p.down || p.held) return false;
    if (p.inv > 0) {
      if (p.act === 'dodge' && p.at * DT <= D.DODGE.just + 1e-6 && !p.hit) {
        p.hit = 1; p.gauge = Math.min(100, p.gauge + D.DODGE.gauge);
        ev.push({ e: 'just', i });
      }
      return false;
    }
    // 盾: 自分、または自分の後ろにいる仲間を守る
    for (let g = 1; g < 4 && !o.noGuard; g++) {
      const q = s.players[g], gm = D.KINDS[q.kind].moves.s1;
      if (q.kind !== 'guard' || q.act !== 's1' || phase(q) !== 'act' || q.down) continue;
      const toSrc = Math.atan2(sx - q.x, sz - q.z);
      if (Math.abs(wrap(toSrc - q.yaw)) > 1.25) continue;
      const dG = hyp(q.x - sx, q.z - sz), dP = hyp(p.x - sx, p.z - sz);
      const behind = g !== i && dP > dG - 0.3 && hyp(p.x - q.x, p.z - q.z) < gm.cover &&
        Math.abs(wrap(Math.atan2(p.x - sx, p.z - sz) - Math.atan2(q.x - sx, q.z - sz))) < 0.75;
      if (g !== i && !behind) continue;
      if (g === i) {
        q.hp = Math.max(1, q.hp - dmg * gm.cut);
        q.gauge = Math.min(100, q.gauge + dmg * D.GAUGE.heroTake);
        if (m.heavy && !(q.hit & 1)) { q.hit |= 1; addPoise(s, gm.blockPoise, ev); ev.push({ e: 'bigblock', i: g }); }
        else ev.push({ e: 'block', i: g });
      } else { q.saves++; ev.push({ e: 'cover', i, g }); }
      return false;
    }
    dmg = Math.min(p.hp, dmg);
    p.hp -= dmg; boss.dealt += dmg;
    p.gauge = Math.min(100, p.gauge + dmg * D.GAUGE.heroTake);
    boss.gauge = Math.min(100, boss.gauge + dmg * D.GAUGE.bossDeal);
    const a = o.dir !== undefined ? o.dir : Math.atan2(p.x - sx, p.z - sz);
    p.kx = Math.sin(a) * (m.kb || 8); p.kz = Math.cos(a) * (m.kb || 8); p.vy = m.up || 3;
    p.y = Math.max(p.y, 0.01); p.act = ''; p.at = 0; p.hurt = 0.35; p.buf = '';
    ev.push({ e: 'hit', i, dmg: Math.round(dmg), heavy: !!m.heavy, x: p.x, z: p.z });
    if (p.hp <= 0) { p.hp = 0; p.down = true; p.rev = 0; p.downs++; ev.push({ e: 'down', i }); }
    return true;
  }

  function addPoise(s, v, ev) {
    const b = s.players[0];
    if (b.stun > 0) return;
    b.poise += v;
    if (b.poise >= D.POISE.max) {
      b.poise = 0; b.stun = D.POISE.stun; release(s); b.act = ''; b.at = 0;
      ev.push({ e: 'break' });
    }
  }
  function release(s) {
    const b = s.players[0];
    if (b.grab) { const h = s.players[b.grab]; h.held = false; h.y = 1; h.inv = Math.max(h.inv, 0.5); b.grab = 0; }
  }

  function hurtBoss(s, i, dmg, poise, ev, frozenMult) {
    const b = s.players[0], p = s.players[i], now = s.tick * DT;
    s.chain[i - 1] = now;
    const n = s.chain.filter(t => now - t < D.CHAIN.window).length;
    if (n > s.chainN && n > 1) ev.push({ e: 'chain', n });
    s.chainN = n;
    let mul = D.CHAIN.mult[n];
    const shatter = b.frz > 0 && frozenMult;
    if (shatter) { mul *= frozenMult; b.frz = 0; ev.push({ e: 'shatter', i }); }
    if (b.stun > 0) mul *= D.POISE.mult; else if (isOpen(b)) mul *= D.OPENING_MULT;
    dmg = Math.min(b.hp, dmg * mul);
    b.hp -= dmg; p.dealt += dmg;
    p.gauge = Math.min(100, p.gauge + dmg * D.GAUGE.heroDeal);
    b.gauge = Math.min(100, b.gauge + dmg * D.GAUGE.bossTake);
    ev.push({ e: 'bhit', i, dmg: Math.round(dmg), big: dmg >= 60, x: b.x, z: b.z });
    addPoise(s, poise * (b.grab ? 2 : 1), ev);
  }

  function inArc(p, t, range, arc) {
    const dx = t.x - p.x, dz = t.z - p.z, d = hyp(dx, dz);
    const r = kindOf(t).r;
    return d < range + r && (d < r + 0.8 || Math.abs(wrap(Math.atan2(dx, dz) - p.yaw)) < arc);
  }
  function breakPillars(s, x, z, r, ev) {
    let n = 0;
    s.pillars.forEach((q, k) => { if (q.ok && hyp(q.x - x, q.z - z) < r + D.PILLAR_R) { q.ok = false; n++; ev.push({ e: 'pillar', k }); } });
    return n;
  }

  function start(p, name, inp, ev, i) {
    p.act = name; p.at = 0; p.hit = 0; p.buf = ''; p.yaw = inp.yaw;
    if (name === 'dodge' && p.kind !== 'boss') {
      const l = hyp(inp.mx, inp.mz);
      p.dx = l > 0.1 ? inp.mx / l : -Math.sin(p.yaw); p.dz = l > 0.1 ? inp.mz / l : -Math.cos(p.yaw);
      p.inv = Math.max(p.inv, D.DODGE.inv); p.cd[2] = D.DODGE.cd;
    } else {
      const m = kindOf(p).moves[name];
      if (m.cd) p.cd[CD[name]] = m.cd;
      if (name === 'ult') p.gauge = 0;
    }
    ev.push({ e: 'act', i, a: name });
  }

  function bossAct(s, p, inp, ev) {
    const m = kindOf(p).moves[p.act === 'hold' ? 'dodge' : p.act], ph = phase(p);
    if (p.act === 'hold') {
      p.yaw = inp.yaw;
      const h = s.players[p.grab];
      if (!h || !h.held) { p.act = ''; p.grab = 0; return; }
      if (p.at * DT >= m.hold) {
        h.held = false; p.grab = 0; h.inv = 0;
        h.x = p.x + Math.sin(p.yaw) * 2.4; h.z = p.z + Math.cos(p.yaw) * 2.4;
        hurtHero(s, s.players.indexOf(h), m.dmg, { kb: m.throwSpeed, up: 8 }, p.x, p.z, ev, { noGuard: true, dir: p.yaw });
        h.thrown = !h.down;
        ev.push({ e: 'throw', i: s.players.indexOf(h) });
        p.act = 'dodge'; p.at = Math.ceil((m.wind + m.act) * D.TICK);
      }
      return;
    }
    if (ph !== 'act') return;
    const each = f => { for (let i = 1; i < 4; i++) if (!(p.hit & (1 << i)) && !s.players[i].down) f(s.players[i], i); };
    if (p.act === 'atk') each((h, i) => { if (inArc(p, h, m.range, m.arc)) { p.hit |= 1 << i; hurtHero(s, i, m.dmg, m, p.x, p.z, ev); } });
    if (p.act === 's1') {
      const cx = p.x + Math.sin(p.yaw) * m.ahead, cz = p.z + Math.cos(p.yaw) * m.ahead;
      if (!(p.hit & 1)) { p.hit |= 1; ev.push({ e: 'slam', x: cx, z: cz, r: m.radius }); breakPillars(s, cx, cz, m.radius - 1.4, ev); }
      each((h, i) => { if (hyp(h.x - cx, h.z - cz) < m.radius) { p.hit |= 1 << i; hurtHero(s, i, m.dmg, m, p.x, p.z, ev); } });
    }
    if (p.act === 's2') {
      p.x += Math.sin(p.yaw) * m.speed * DT; p.z += Math.cos(p.yaw) * m.speed * DT;
      each((h, i) => { if (hyp(h.x - p.x, h.z - p.z) < m.radius) { p.hit |= 1 << i; hurtHero(s, i, m.dmg, m, p.x - Math.sin(p.yaw) * 2, p.z - Math.cos(p.yaw) * 2, ev); } });
      if (breakPillars(s, p.x, p.z, 1.3, ev)) { p.act = ''; p.stun = kindOf(p).crashStun; ev.push({ e: 'crash' }); }
    }
    if (p.act === 'dodge') {
      let best = 0, bd = 99;
      each((h, i) => { const d = hyp(h.x - p.x, h.z - p.z); if (h.inv <= 0 && inArc(p, h, m.range, m.arc) && d < bd) { best = i; bd = d; } });
      if (best) {
        const h = s.players[best]; h.held = true; h.act = ''; h.kx = h.kz = h.vy = 0; h.thrown = false;
        p.grab = best; p.act = 'hold'; p.at = 0; ev.push({ e: 'grab', i: best });
      }
    }
    if (p.act === 'ult' && !(p.hit & 1)) {
      p.hit |= 1; ev.push({ e: 'blast', x: p.x, z: p.z, r: m.radius });
      each((h, i) => {
        if (hyp(h.x - p.x, h.z - p.z) >= m.radius) return;
        if (pillarBetween(s, p.x, p.z, h.x, h.z)) ev.push({ e: 'cover', i, g: 0 });
        else hurtHero(s, i, m.dmg, m, p.x, p.z, ev);
      });
      breakPillars(s, p.x, p.z, m.radius, ev);
    }
  }

  function heroAct(s, p, i, ev) {
    const boss = s.players[0], m = kindOf(p).moves[p.act];
    if (p.act === 'dodge') { p.x += p.dx * D.DODGE.speed * DT; p.z += p.dz * D.DODGE.speed * DT; return; }
    if (phase(p) !== 'act') return;
    if (m.speed && !m.shot) {
      if (hyp(boss.x - p.x, boss.z - p.z) > kindOf(boss).r + 0.9) { p.x += Math.sin(p.yaw) * m.speed * DT; p.z += Math.cos(p.yaw) * m.speed * DT; }
      if (!p.hit && hyp(boss.x - p.x, boss.z - p.z) < m.range + 0.6) { p.hit = 1; hurtBoss(s, i, m.dmg, m.poise, ev); }
      return;
    }
    if (p.hit) return;
    if (p.kind === 'guard' && p.act === 's1') return; // 受け止めは hurtHero の中
    if (m.arc) { if (inArc(p, boss, m.range, m.arc)) { p.hit = 1; hurtBoss(s, i, m.dmg, m.poise, ev, m.frozenMult); } return; }
    p.hit = 1;
    if (m.shot) s.shots.push({ id: s.sid++, t: m.shot, i, x: p.x + Math.sin(p.yaw), z: p.z + Math.cos(p.yaw), yaw: p.yaw, life: 1.4 });
    else if (p.kind === 'mage' && p.act === 's2') s.zones.push({ id: s.sid++, t: 'heal', i, x: p.x, z: p.z, r: m.radius, left: m.time });
    else if (p.kind === 'mage') s.zones.push({ id: s.sid++, t: 'meteor', i, x: boss.x, z: boss.z, r: m.radius, left: m.delay });
    else if (p.kind === 'guard') {
      ev.push({ e: 'barrier', x: p.x, z: p.z, r: m.radius });
      for (let k = 1; k < 4; k++) {
        const q = s.players[k];
        if (hyp(q.x - p.x, q.z - p.z) > m.radius || q.held) continue;
        if (q.down) { q.down = false; ev.push({ e: 'revive', i: k, g: i }); }
        q.hp = Math.min(kindOf(q).hp, q.hp + m.heal); q.inv = Math.max(q.inv, m.inv);
      }
    }
  }

  // s を直接書き換えて進め、起きたことの一覧を返す
  function advance(s, inputs) {
    const ev = [];
    if (s.over) return ev;
    s.tick++;
    const boss = s.players[0];
    s.players.forEach((p, i) => {
      const K = kindOf(p), inp = inputs[i] || NOIN;
      for (let k = 0; k < 3; k++) p.cd[k] = Math.max(0, p.cd[k] - DT);
      for (const k of ['inv', 'hurt', 'slow', 'frz', 'stun', 'bufT']) p[k] = Math.max(0, p[k] - DT);
      if (i === 0) p.poise = Math.max(0, p.poise - D.POISE.decay * DT);
      if (p.held) return;
      const stuck = p.down || p.hurt > 0 || p.stun > 0 || p.frz > 0;
      if (p.down) { p.act = ''; }
      // 入力(少し早めに押しても受け付ける)
      for (const n of ['ult', 'dodge', 's2', 's1', 'atk']) if (inp.b & B[n]) { p.buf = n; p.bufT = 0.2; break; }
      if (p.bufT <= 0) p.buf = '';
      if (!stuck) {
        const n = p.buf;
        const ready = n && (n === 'ult' ? p.gauge >= 100 : n === 'atk' ? true : p.cd[CD[n]] <= 0);
        const ph = phase(p);
        const cancel = i > 0 && n === 'dodge' && p.act !== 'dodge' && (ph === 'rec' || (p.act === 's1' && p.kind === 'guard'));
        if (ready && (!p.act || cancel)) start(p, n, inp, ev, i);
      }
      // 移動
      let sp = K.speed * (p.slow > 0 ? 0.5 : 1);
      if (p.act) sp *= p.act === 'dodge' && i > 0 ? 0 : p.act === 'hold' ? 0.5 : K.moves[p.act].move;
      if (stuck || p.y > 0.3) sp = 0;
      let l = hyp(inp.mx, inp.mz);
      if (l > 0.1 && sp > 0) {
        l = Math.max(1, l);
        p.x += inp.mx / l * sp * DT; p.z += inp.mz / l * sp * DT;
        if (!p.act) p.yaw = Math.atan2(inp.mx, inp.mz);
      }
      // 構えている間だけ、ゆっくり向きを変えられる
      if (p.act && !stuck && phase(p) === 'wind' || (p.act === 's1' && p.kind === 'guard' && !stuck)) {
        const turn = (i === 0 ? 1.6 : 8) * DT;
        p.yaw += Math.max(-turn, Math.min(turn, wrap(inp.yaw - p.yaw)));
      }
      if (p.act && !stuck) {
        if (i === 0) bossAct(s, p, inp, ev); else heroAct(s, p, i, ev);
        if (p.act) {
          p.at++;
          const m = K.moves[p.act];
          const len = p.act === 'dodge' && i > 0 ? D.DODGE.time : m ? m.wind + m.act + m.rec : 99;
          if (p.at * DT >= len - 1e-6) { p.act = ''; p.at = 0; }
        }
      }
      // 吹き飛び
      p.x += p.kx * DT; p.z += p.kz * DT;
      const f = p.y > 0 ? 0.97 : 0.8; p.kx *= f; p.kz *= f;
      if (p.y > 0 || p.vy > 0) { p.y += p.vy * DT; p.vy -= 26 * DT; if (p.y <= 0) { p.y = 0; p.vy = 0; if (p.thrown) ev.push({ e: 'land', i, x: p.x, z: p.z }); p.thrown = false; } }
      if (p.thrown) for (let k = 1; k < 4; k++) {
        const q = s.players[k];
        if (k !== i && !q.down && q.hurt <= 0 && hyp(q.x - p.x, q.z - p.z) < 1.6) hurtHero(s, k, 12, { kb: 9, up: 5 }, p.x, p.z, ev);
      }
    });
    if (boss.grab) { const h = s.players[boss.grab]; h.x = boss.x + Math.sin(boss.yaw) * 2.2; h.z = boss.z + Math.cos(boss.yaw) * 2.2; h.y = 1.8; }
    // 弾
    s.shots = s.shots.filter(o => {
      const m = D.KINDS.mage.moves[o.t === 'ice' ? 's1' : 'atk'];
      o.x += Math.sin(o.yaw) * m.speed * DT; o.z += Math.cos(o.yaw) * m.speed * DT; o.life -= DT;
      if (hyp(o.x - boss.x, o.z - boss.z) < kindOf(boss).r + 0.5) {
        if (o.t === 'ice') {
          if (isOpen(boss) && boss.stun <= 0 && boss.frz <= 0) { boss.frz = m.freeze; ev.push({ e: 'freeze' }); } else boss.slow = m.slow;
        }
        hurtBoss(s, o.i, m.dmg, m.poise, ev);
        return false;
      }
      return o.life > 0 && !s.pillars.some(q => q.ok && hyp(o.x - q.x, o.z - q.z) < D.PILLAR_R);
    });
    // 場に残る効果
    s.zones = s.zones.filter(z => {
      z.left -= DT;
      if (z.t === 'heal') for (let k = 1; k < 4; k++) {
        const q = s.players[k];
        if (!q.down && hyp(q.x - z.x, q.z - z.z) < z.r) q.hp = Math.min(kindOf(q).hp, q.hp + D.KINDS.mage.moves.s2.heal * DT);
      }
      if (z.t === 'meteor' && z.left <= 0) {
        const m = D.KINDS.mage.moves.ult;
        ev.push({ e: 'meteor', x: z.x, z: z.z, r: z.r });
        if (hyp(boss.x - z.x, boss.z - z.z) < z.r + 1) hurtBoss(s, z.i, m.dmg, m.poise, ev);
      }
      return z.left > 0;
    });
    // 復活: 倒れた仲間のそばにいるとたまる
    for (let i = 1; i < 4; i++) {
      const p = s.players[i]; if (!p.down) continue;
      let g = 0;
      for (let k = 1; k < 4; k++) { const q = s.players[k]; if (k !== i && !q.down && !q.held && q.hurt <= 0 && hyp(q.x - p.x, q.z - p.z) < D.REVIVE.range) g = k; }
      if (g) p.rev += DT / (D.REVIVE.base + D.REVIVE.perDown * (p.downs - 1)); else p.rev = Math.max(0, p.rev - DT * 0.15);
      if (p.rev >= 1) { p.down = false; p.rev = 0; p.hp = Math.round(kindOf(p).hp * D.REVIVE.hp); p.inv = 1.5; s.players[g].saves++; ev.push({ e: 'revive', i, g }); }
    }
    // ぶつかり・場外
    s.players.forEach((p, i) => {
      const r = kindOf(p).r;
      for (const q of s.pillars) if (q.ok) { const d = hyp(p.x - q.x, p.z - q.z) || 0.01, need = r + D.PILLAR_R; if (d < need) { p.x = q.x + (p.x - q.x) / d * need; p.z = q.z + (p.z - q.z) / d * need; } }
      if (i > 0 && !p.held && !p.down && p.act !== 'dodge' && boss.act !== 's2') { const d = hyp(p.x - boss.x, p.z - boss.z) || 0.01, need = r + kindOf(boss).r; if (d < need) { p.x = boss.x + (p.x - boss.x) / d * need; p.z = boss.z + (p.z - boss.z) / d * need; } }
      const d = hyp(p.x, p.z), max = D.ARENA - r; if (d > max) { p.x *= max / d; p.z *= max / d; }
    });
    // 決着。同時なら討伐を優先する
    const end = (w, why) => { s.over = true; s.winner = w; s.reason = why; ev.push({ e: 'over', w, why }); };
    if (boss.hp <= 0) { boss.hp = 0; end('heroes', '魔王を討伐した'); }
    else if (s.players.slice(1).every(p => p.down)) end('boss', '3人を全滅させた');
    else if (s.tick * DT >= D.TIME) end('boss', '魔王が時間まで耐えきった');
    return ev;
  }

  function step(state, inputs) {
    const next = JSON.parse(JSON.stringify(state));
    const events = advance(next, inputs);
    return { state: next, events };
  }

  const ENGINE = { create, step, advance, phase, isOpen, pillarBetween, B, DT, NOIN, wrap };
  if (typeof module !== 'undefined') module.exports = ENGINE; else root.ENGINE = ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
