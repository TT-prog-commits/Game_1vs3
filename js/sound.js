// 音は全部その場で合成する(音声ファイルなし)
(function () {
  let ac = null, noise = null;
  function on() {
    try {
      if (!ac) { ac = new AudioContext(); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { ac = null; }
  }
  function env(v, len) { const g = ac.createGain(), t = ac.currentTime; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len); g.connect(ac.destination); return g; }
  function tone(f0, f1, len, v, type) { if (!ac || ac.state !== 'running') return; const o = ac.createOscillator(), t = ac.currentTime; o.type = type || 'triangle'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); o.connect(env(v, len)); o.start(); o.stop(t + len); }
  function hiss(f, len, v) { if (!ac || ac.state !== 'running') return; const s = ac.createBufferSource(), q = ac.createBiquadFilter(); s.buffer = noise; q.type = 'lowpass'; q.frequency.value = f; s.connect(q); q.connect(env(v, len)); s.start(0, Math.random() * 0.4, len); }
  const S = {
    swing: () => hiss(1800, 0.12, 0.1), hit: () => { hiss(1200, 0.12, 0.2); tone(220, 90, 0.12, 0.16); }, big: () => { hiss(700, 0.4, 0.5); tone(120, 35, 0.5, 0.5); },
    slam: () => { hiss(400, 0.7, 0.7); tone(80, 28, 0.7, 0.6); }, block: () => { tone(900, 500, 0.3, 0.25, 'square'); hiss(3000, 0.1, 0.2); }, just: () => { tone(900, 1800, 0.18, 0.2); },
    // 魔王の構えは技ごとに違う音で知らせる
    w_atk: () => tone(180, 240, 0.12, 0.08, 'sawtooth'), w_s1: () => tone(70, 210, 0.7, 0.22, 'sawtooth'), w_s2: () => { tone(330, 330, 0.12, 0.2, 'square'); setTimeout(() => tone(330, 330, 0.12, 0.2, 'square'), 200); },
    w_dodge: () => tone(620, 300, 0.3, 0.22, 'square'), w_ult: () => { tone(45, 420, 1.6, 0.3, 'sawtooth'); hiss(500, 1.6, 0.2); },
    chain: n => { [0, 1, 2].slice(0, n).forEach(k => setTimeout(() => tone(520 * [1, 1.25, 1.5][k], 520 * [1, 1.25, 1.5][k], 0.2, 0.16), k * 70)); },
    ice: () => { tone(1400, 2600, 0.35, 0.16); hiss(6000, 0.2, 0.12); }, down: () => tone(400, 80, 0.7, 0.25), revive: () => { tone(440, 880, 0.35, 0.2); }, end: () => [262, 330, 392, 523].forEach((f, k) => setTimeout(() => tone(f, f, 0.6, 0.2), k * 140)),
  };
  window.SOUND = { on, play: (n, a) => { if (ac && S[n]) S[n](a); } };
})();
