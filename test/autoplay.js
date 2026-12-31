// CPU どうしの自動対戦。実行: node test/autoplay.js [試合数] [最初のシード]
const D = require('../js/data.js'), E = require('../js/engine.js'), AI = require('../js/ai.js');
const N = +process.argv[2] || 200, S0 = +process.argv[3] || 1;
const len = [], win = {}, why = {}, uses = {}, evn = {}, dealt = [0, 0, 0, 0]; let bad = 0, hpLeft = 0;
for (let g = 0; g < N; g++) {
  const s = E.create(), ai = [0, 1, 2, 3].map(i => AI.create(i, S0 + g));
  while (!s.over) {
    for (const e of E.advance(s, ai.map(f => f(s)))) { if (e.e === 'act') { const k = s.players[e.i].kind + '.' + e.a; uses[k] = (uses[k] || 0) + 1; } else evn[e.e] = (evn[e.e] || 0) + 1; }
    for (const p of s.players) { // 決まりやぶりの検査
      const vals = [p.x, p.z, p.y, p.hp, p.yaw, p.gauge, p.poise];
      if (vals.some(v => !Number.isFinite(v)) || p.hp < 0 || p.hp > D.KINDS[p.kind].hp || Math.hypot(p.x, p.z) > D.ARENA || (p.held && s.players[0].grab === 0) || p.down !== (p.hp <= 0) && p.kind !== 'boss') { if (bad++ < 5) console.log('決まりやぶり', S0 + g, s.tick, JSON.stringify(p)); }
    }
    if (s.tick > D.TIME * D.TICK) { bad++; break; }
  }
  if (!s.winner) bad++;
  len.push(s.tick / D.TICK); win[s.winner] = (win[s.winner] || 0) + 1; why[s.reason] = (why[s.reason] || 0) + 1; hpLeft += s.players[0].hp;
  s.players.forEach((p, i) => dealt[i] += p.dealt);
}
len.sort((a, b) => a - b); const per = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +(v / N).toFixed(1)]));
console.log({ 試合: N, 勝ち: win, 決着: why, 平均秒: +(len.reduce((a, b) => a + b) / N).toFixed(0), 中央値: len[N >> 1] | 0, 最長: len[N - 1] | 0, 魔王の残りHP平均: hpLeft / N | 0, 与ダメージ: dealt.map(v => v / N | 0), 決まりやぶり: bad });
console.log('1試合の使用回数', per(uses)); console.log('1試合の出来事', per(evn));
process.exit(bad ? 1 : 0);
