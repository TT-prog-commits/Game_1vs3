// 実行: node --test test/rules.test.js
const test = require('node:test'), assert = require('node:assert');
const D = require('../js/data.js'), E = require('../js/engine.js');
const none = () => [0, 0, 0, 0].map(() => ({ mx: 0, mz: 0, yaw: 0, b: 0 }));
const put = (s, i, x, z, yaw = 0) => Object.assign(s.players[i], { x, z, yaw });
function arena() { const s = E.create(); put(s, 0, 0, 0); put(s, 1, -15, 0); put(s, 2, -15, 3); put(s, 3, -15, -3); return s; }
function run(s, inp, n) { const ev = []; for (let k = 0; k < n; k++) ev.push(...E.advance(s, typeof inp === 'function' ? inp(k) : inp)); return ev; }
const press = (i, b, yaw = 0) => k => { const a = none(); a[i].yaw = yaw; if (k === 0) a[i].b = b; return a; };

test('step は元の状態を書き換えず、同じ入力なら同じ結果になる', () => {
  const s = E.create(), before = JSON.stringify(s), i = press(0, E.B.atk)(0);
  assert.deepEqual(E.step(s, i), E.step(s, i)); assert.equal(JSON.stringify(s), before);
});
test('大地砕きは、当たると吹き飛ばす', () => {
  const s = arena(); put(s, 2, 0, 4);
  const ev = run(s, press(0, E.B.s1), 30);
  assert.ok(ev.some(e => e.e === 'hit' && e.i === 2)); assert.equal(s.players[2].hp, 115 - D.KINDS.boss.moves.s1.dmg); assert.ok(s.players[2].z > 5);
});
test('回避中は当たらず、直前ならジャスト回避になる', () => {
  const s = arena(); put(s, 2, 0, 4);
  const ev = run(s, k => { const a = none(); if (k === 0) a[0].b = E.B.s1; if (k === 23) a[2] = { mx: -1, mz: 0, yaw: Math.PI, b: E.B.dodge }; return a; }, 30);
  assert.equal(s.players[2].hp, 115); assert.ok(ev.some(e => e.e === 'just'));
});
test('盾構えは大技を受け止め、後ろの仲間も守る', () => {
  const s = arena(); put(s, 1, 0, 4, Math.PI); put(s, 2, 0, 6);
  const ev = run(s, k => { const a = none(); a[1].yaw = Math.PI; if (k === 0) a[0].b = E.B.s1; if (k === 15) a[1].b = E.B.s1; return a; }, 30);
  assert.ok(ev.some(e => e.e === 'bigblock')); assert.ok(ev.some(e => e.e === 'cover' && e.i === 2));
  assert.equal(s.players[2].hp, 115); assert.ok(s.players[0].poise > 30);
});
test('つかみは盾を無視して、投げ飛ばす', () => {
  const s = arena(); put(s, 1, 0, 3, Math.PI);
  const ev = run(s, k => { const a = none(); a[1].yaw = Math.PI; if (k === 0) a[0].b = E.B.dodge; if (k === 2) a[1].b = E.B.s1; return a; }, 60);
  assert.ok(ev.some(e => e.e === 'grab')); assert.ok(ev.some(e => e.e === 'throw')); assert.equal(s.players[1].hp, 150 - D.KINDS.boss.moves.dodge.dmg);
});
test('突進で柱にぶつかると、柱が壊れて魔王がひるむ', () => {
  const s = arena(); put(s, 0, 9, 0);
  const ev = run(s, press(0, E.B.s2), 40);
  assert.ok(ev.some(e => e.e === 'crash')); assert.ok(!s.pillars[0].ok); assert.ok(s.players[0].stun > 0);
});
test('柱の後ろにいれば、終焉の波動を防げる', () => {
  const s = arena(); s.players[0].gauge = 100; put(s, 1, 12, 12); put(s, 2, -6, 0);
  const ev = run(s, press(0, E.B.ult), 60);
  assert.equal(s.players[1].hp, 150); assert.ok(ev.some(e => e.e === 'cover' && e.i === 1 && e.g === 0)); assert.ok(s.players[2].hp < 115);
});
test('3人が続けて当てると連携になる', () => {
  const s = arena(); put(s, 1, -2, 2.4); put(s, 2, 2, 2.4); put(s, 3, 0, 9);
  const ev = run(s, k => { const a = none(); [1, 2, 3].forEach(i => { a[i].yaw = Math.atan2(-s.players[i].x, -s.players[i].z); a[i].b = E.B.atk; }); return a; }, 30);
  assert.ok(ev.some(e => e.e === 'chain' && e.n === 3));
});
test('隙に氷結を当てると凍り、氷砕きで割れる', () => {
  const s = arena(); put(s, 3, 0, 8); put(s, 2, 2.6, 0); s.players[0].act = 's1'; s.players[0].at = 28;
  const ev = run(s, k => { const a = none(); a[3].yaw = Math.PI; a[2].yaw = -Math.PI / 2; if (k === 0) a[3].b = E.B.s1; if (k === 18) a[2].b = E.B.s2; return a; }, 45);
  assert.ok(ev.some(e => e.e === 'freeze')); assert.ok(ev.some(e => e.e === 'shatter'));
});
test('倒れた仲間のそばにいると復活する', () => {
  const s = arena(); Object.assign(s.players[1], { down: true, hp: 0, downs: 1 }); put(s, 2, -14, 0);
  const ev = run(s, none(), 65);
  assert.ok(ev.some(e => e.e === 'revive')); assert.equal(s.players[1].hp, 60);
});
test('同時に決着したら討伐が優先、全滅と時間切れは魔王の勝ち', () => {
  const kill = s => [1, 2, 3].forEach(i => Object.assign(s.players[i], { down: true, hp: 0 }));
  let s = arena(); kill(s); s.players[0].hp = 0; run(s, none(), 1); assert.equal(s.winner, 'heroes');
  s = arena(); kill(s); run(s, none(), 1); assert.equal(s.winner, 'boss');
  s = arena(); s.tick = D.TIME * D.TICK - 1; run(s, none(), 1); assert.equal(s.winner, 'boss');
});
