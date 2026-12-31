// CPU。人と同じ入力(移動・向き・ボタン)だけを出す。反応の遅れとミスを入れてある。
(function (root) {
  const node = typeof module !== 'undefined';
  const D = node ? require('./data.js') : root.DATA, E = node ? require('./engine.js') : root.ENGINE;
  const { B, DT } = E, hyp = Math.hypot;

  function create(seat, seed) {
    let r = (seed * 7919 + seat * 104729 + 1) >>> 0;
    const rnd = () => { r = (r + 0x6D2B79F5) >>> 0; let t = r; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const m = { side: rnd() < 0.5 ? 1 : -1, think: 0, seen: '', plan: '', delay: 0, target: 1, want: 'atk' };
    return s => (seat === 0 ? boss : hero)(s, seat, m, rnd);
  }
  const to = (a, b) => ({ dx: b.x - a.x, dz: b.z - a.z, d: hyp(b.x - a.x, b.z - a.z) || 0.01, yaw: Math.atan2(b.x - a.x, b.z - a.z) });

  function boss(s, seat, m, rnd) {
    const p = s.players[0], out = { mx: 0, mz: 0, yaw: p.yaw, b: 0 };
    const alive = [1, 2, 3].filter(i => !s.players[i].down && !s.players[i].held);
    if (!alive.length) return out;
    m.think -= DT;
    if (m.think <= 0 || !alive.includes(m.target)) {
      m.think = 1.2 + rnd() * 1.5;
      const score = i => to(p, s.players[i]).d + s.players[i].hp * 0.04 + rnd() * 6;
      m.target = alive.sort((a, b) => score(a) - score(b))[0];
      const k = rnd(); m.want = k < 0.3 ? 's1' : k < 0.5 ? 'dodge' : k < 0.7 ? 's2' : 'atk';
    }
    const t = s.players[m.target], g = to(p, t);
    out.yaw = g.yaw;
    if (p.act === 'hold') { const o = alive[0]; if (o) out.yaw = to(p, s.players[o]).yaw; return out; }
    if (g.d > 3.2) { out.mx = g.dx / g.d; out.mz = g.dz / g.d; }
    if (p.act) return out;
    if (rnd() < 0.25) {
      const near = alive.filter(i => to(p, s.players[i]).d < 13).length;
      if (p.gauge >= 100 && near >= Math.min(2, alive.length)) out.b = B.ult;
      else if (m.want === 's1' && p.cd[0] <= 0 && g.d < 8) out.b = B.s1;
      else if (m.want === 'dodge' && p.cd[2] <= 0 && g.d < 4.5) out.b = B.dodge;
      else if (p.cd[1] <= 0 && g.d > 7 && g.d < 15 && (m.want === 's2' || rnd() < 0.15)) out.b = B.s2;
      else if (g.d < 5.5) out.b = B.atk;
    }
    return out;
  }

  function danger(s, p, b) {
    const K = D.KINDS.boss.moves, g = to(b, p), off = Math.abs(E.wrap(g.yaw - b.yaw));
    if (b.act === 'atk') return g.d < K.atk.range + 1 && off < 1.5;
    if (b.act === 's1') return hyp(p.x - b.x - Math.sin(b.yaw) * K.s1.ahead, p.z - b.z - Math.cos(b.yaw) * K.s1.ahead) < K.s1.radius + 0.5;
    if (b.act === 's2') return g.d < 18 && Math.sin(off) * g.d < 3.4 && off < 1.5;
    if (b.act === 'dodge') return g.d < K.dodge.range + 1.2 && off < 1.1;
    if (b.act === 'ult') return g.d < K.ult.radius + 1 && !E.pillarBetween(s, b.x, b.z, p.x, p.z);
    return false;
  }

  function hero(s, seat, m, rnd) {
    const p = s.players[seat], b = s.players[0], K = D.KINDS[p.kind].moves, g = to(p, b);
    const out = { mx: 0, mz: 0, yaw: g.yaw, b: 0 };
    if (p.down) return out;
    const go = (x, z) => { const l = hyp(x, z) || 1; out.mx = x / l; out.mz = z / l; };
    // 魔王の構えを見てから、少し遅れて反応する
    const key = b.act && E.phase(b) !== 'rec' ? b.act : '';
    if (key !== m.seen) { m.seen = key; m.delay = 0.2 + rnd() * 0.22; m.plan = !key ? '' : rnd() < (key === 'atk' ? 0.45 : 0.8) ? 'react' : 'miss'; }
    m.delay -= DT;
    if (key && m.plan === 'react' && m.delay <= 0 && danger(s, p, b)) {
      const mv = D.KINDS.boss.moves[key], left = mv ? mv.wind - b.at * DT : 0;
      if (p.kind === 'guard' && key !== 'dodge' && p.cd[0] <= 0) { if (left < 0.45) out.b = B.s1; return out; }
      if (p.act === 's1' && p.kind === 'guard') return out;
      if (key === 'ult') { // 柱か守り手の後ろへ
        const q = s.pillars.filter(o => o.ok).sort((x, y) => to(p, x).d - to(p, y).d)[0];
        const gd = s.players.find(o => o.kind === 'guard' && !o.down);
        const c = q || (gd !== p && gd);
        if (c) { const a = Math.atan2(c.x - b.x, c.z - b.z), k = q ? 2.4 : 1.6; go(c.x + Math.sin(a) * k - p.x, c.z + Math.cos(a) * k - p.z); }
        else go(-g.dx, -g.dz);
        if (left < 0.15) out.b = B.dodge;
        return out;
      }
      if (key === 's2') { const a = b.yaw + Math.PI / 2 * m.side; go(Math.sin(a), Math.cos(a)); } else go(-g.dx, -g.dz);
      if (left < 0.22) out.b = B.dodge;
      return out;
    }
    const fallen = [1, 2, 3].filter(i => i !== seat && s.players[i].down).sort((x, y) => to(p, s.players[x]).d - to(p, s.players[y]).d)[0];
    const helper = fallen && [1, 2, 3].filter(i => !s.players[i].down).sort((x, y) => to(s.players[x], s.players[fallen]).d - to(s.players[y], s.players[fallen]).d)[0];
    if (p.gauge >= 100 && rnd() < 0.1) {
      if (p.kind === 'guard' ? (fallen && to(p, s.players[fallen]).d < 8) || b.act === 'ult' || p.hp < 50 : g.d < 6 || p.kind === 'mage') { out.b = B.ult; return out; }
    }
    if (fallen && helper === seat) {
      const f = to(p, s.players[fallen]);
      if (f.d > 1.4) go(f.dx, f.dz);
      if (p.kind === 'mage' && g.d < 15 && f.d < 2) out.b = B.atk;
      return out;
    }
    const open = E.isOpen(b);
    const range = p.kind === 'mage' ? 10 : 2.9;
    if (g.d > range + 0.6) go(g.dx, g.dz);
    else if (p.kind === 'mage' && g.d < 7) go(-g.dx + g.dz * m.side, -g.dz - g.dx * m.side);
    else { go(g.dz * m.side, -g.dx * m.side); out.mx *= 0.4; out.mz *= 0.4; if (rnd() < 0.01) m.side *= -1; }
    if (rnd() < 0.3) {
      if (p.kind === 'mage') {
        if (p.cd[1] <= 0 && [1, 2, 3].some(i => !s.players[i].down && s.players[i].hp < 60 && to(p, s.players[i]).d < 4)) out.b = B.s2;
        else if (p.cd[0] <= 0 && g.d < 14 && (open && b.stun <= 0 || rnd() < 0.02)) out.b = B.s1;
        else if (g.d < 16) out.b = B.atk;
      } else if (p.kind === 'sword') {
        if (p.cd[1] <= 0 && open && g.d < 4.5) out.b = B.s2;
        else if (p.cd[0] <= 0 && g.d > 3.5 && g.d < 8) out.b = B.s1;
        else if (g.d < 4.5) out.b = B.atk;
      } else if (p.cd[1] <= 0 && g.d < 7 && !key) out.b = B.s2;
      else if (g.d < 4.5) out.b = B.atk;
    }
    return out;
  }

  const AI = { create };
  if (node) module.exports = AI; else root.AI = AI;
})(typeof window !== 'undefined' ? window : globalThis);
