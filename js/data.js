// ルールの数字と画面の文は、全部ここにまとめる(秒・メートル単位)
(function (root) {
  const DATA = {
    TICK: 30,            // 1秒に進める回数
    TIME: 300,           // 制限時間(秒)。切れたら魔王の勝ち
    ARENA: 22,           // 闘技場の半径
    PILLARS: [[9, 9], [-9, 9], [9, -9], [-9, -9]],
    PILLAR_R: 1.4,
    CHAIN: { window: 2.5, mult: [1, 1, 1.25, 1.6] }, // 違う人が続けて当てた人数ごとの倍率
    POISE: { max: 100, decay: 2.5, stun: 4, mult: 1.5 }, // 体勢。たまると崩れる
    OPENING_MULT: 1.25,  // 大技のあとの隙に当てたときの倍率
    REVIVE: { range: 2.4, base: 2.0, perDown: 0.8, hp: 0.4 },
    DODGE: { time: 0.4, inv: 0.3, speed: 15, cd: 1.0, just: 0.14, gauge: 15 },
    KINDS: {
      boss: {
        name: '魔王', role: '1人で3人をなぎ倒す', hp: 18000, speed: 6.0, r: 1.5, color: 0xb0302c,
        moves: {
          atk:   { name: 'なぎ払い', wind: 0.4, act: 0.12, rec: 0.45, range: 5.2, arc: 1.25, dmg: 10, kb: 9, up: 3, move: 0.45 },
          s1:    { name: '大地砕き', wind: 0.8, act: 0.12, rec: 1.1, ahead: 4, radius: 6, dmg: 23, kb: 15, up: 9, cd: 6, heavy: true, move: 0.15 },
          s2:    { name: '突進', wind: 0.6, act: 0.7, rec: 0.8, speed: 23, radius: 2.7, dmg: 17, kb: 16, up: 7, cd: 7, heavy: true, move: 0 },
          dodge: { name: 'つかみ投げ', wind: 0.35, act: 0.15, rec: 0.7, range: 4.4, arc: 0.8, dmg: 17, cd: 8, hold: 0.8, throwSpeed: 21, move: 0.6 },
          ult:   { name: '終焉の波動', wind: 1.7, act: 0.12, rec: 1.8, radius: 17, dmg: 40, kb: 18, up: 10, heavy: true, move: 0 },
        },
        crashStun: 1.6,  // 突進で柱にぶつかったとき
      },
      guard: {
        name: '守り手', role: '大技を受け止めて仲間を守る', hp: 150, speed: 6.8, r: 0.6, color: 0x3f7fd6,
        moves: {
          atk: { name: '盾打ち', wind: 0.16, act: 0.08, rec: 0.24, range: 3.4, arc: 1.1, dmg: 13, poise: 1.6, move: 0.5 },
          s1:  { name: '盾構え', wind: 0.07, act: 1.4, rec: 0.15, cd: 4, cut: 0.15, cover: 5, blockPoise: 38, move: 0.35 },
          s2:  { name: '体当たり', wind: 0.12, act: 0.3, rec: 0.3, speed: 20, range: 2.4, dmg: 26, poise: 13, cd: 6, move: 0 },
          ult: { name: '守護の光', wind: 0.4, act: 0.1, rec: 0.3, radius: 9, inv: 4, heal: 40, move: 0 },
        },
      },
      sword: {
        name: '剣士', role: '隙に大きな一撃を入れる', hp: 115, speed: 7.2, r: 0.6, color: 0xe08a2e,
        moves: {
          atk: { name: '斬る', wind: 0.12, act: 0.08, rec: 0.2, range: 3.4, arc: 1.1, dmg: 16, poise: 1.1, move: 0.5 },
          s1:  { name: '突進斬り', wind: 0.1, act: 0.28, rec: 0.25, speed: 24, range: 2.6, dmg: 34, poise: 5, cd: 5, move: 0 },
          s2:  { name: '氷砕き', wind: 0.55, act: 0.1, rec: 0.45, range: 3.8, arc: 1.0, dmg: 62, frozenMult: 2.2, poise: 9, cd: 7, move: 0.25 },
          ult: { name: '大切断', wind: 0.55, act: 0.12, rec: 0.6, range: 6, arc: 1.3, dmg: 210, poise: 22, move: 0.2 },
        },
      },
      mage: {
        name: '術師', role: '凍らせて足を止め、仲間を癒す', hp: 95, speed: 6.6, r: 0.6, color: 0x9a5fd8,
        moves: {
          atk: { name: '光弾', wind: 0.16, act: 0.04, rec: 0.3, shot: 'bolt', speed: 24, dmg: 13, poise: 0.8, move: 0.55 },
          s1:  { name: '氷結', wind: 0.35, act: 0.04, rec: 0.3, shot: 'ice', speed: 20, dmg: 18, poise: 5, slow: 3, freeze: 1.8, cd: 8, move: 0.2 },
          s2:  { name: '癒しの輪', wind: 0.3, act: 0.04, rec: 0.25, radius: 4.5, time: 4, heal: 9, cd: 12, move: 0.2 },
          ult: { name: '隕石', wind: 0.6, act: 0.04, rec: 0.4, radius: 5, delay: 1.0, dmg: 170, poise: 28, move: 0 },
        },
      },
    },
    SEATS: ['boss', 'guard', 'sword', 'mage'],
    GAUGE: { heroDeal: 0.045, heroTake: 0.4, bossDeal: 0.22, bossTake: 0.009 }, // 必殺ゲージのたまり方(100で使える)
  };
  if (typeof module !== 'undefined') module.exports = DATA; else root.DATA = DATA;
})(typeof window !== 'undefined' ? window : globalThis);
