// 数字の候補を比べる。実行: node test/sweep.js
const D = require('../js/data.js'), E = require('../js/engine.js'), AI = require('../js/ai.js');
const base = JSON.parse(JSON.stringify(D.KINDS.boss)), N = 60;
for (const hp of [15000, 18000]) for (const dm of [0.85, 1, 1.15]) for (const rec of [1]) {
  const b = D.KINDS.boss; b.hp = hp;
  for (const k in b.moves) { b.moves[k].dmg = base.moves[k].dmg * dm; b.moves[k].rec = base.moves[k].rec * rec; }
  let w = 0, t = 0, downs = 0, to = 0;
  for (let g = 0; g < N; g++) {
    const s = E.create(), ai = [0, 1, 2, 3].map(i => AI.create(i, g + 1));
    while (!s.over) E.advance(s, ai.map(f => f(s)));
    w += s.winner === 'boss'; t += s.tick / 30; to += s.tick >= 9000; s.players.forEach(p => downs += p.downs);
  }
  console.log(`HP${hp} 威力x${dm} 隙x${rec}  魔王勝率${(w / N * 100).toFixed(0)}% 平均${(t / N).toFixed(0)}秒 ダウン${(downs / N).toFixed(1)}回 時間切れ${to}`);
}
