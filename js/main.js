// 入力・進行・画面の文字・部屋
(function () {
  const $ = id => document.getElementById(id), D = DATA, E = ENGINE, B = E.B, Q = new URLSearchParams(location.search);
  const LABEL = { atk: '左クリック', s1: 'E / 右クリック', s2: 'Q', dodge: 'スペース', ult: 'R' };
  const css = c => '#' + c.toString(16).padStart(6, '0');
  const clone = o => JSON.parse(JSON.stringify(o));
  let G = null;                 // 今の試合 {mode, me, cur, prev, ai[], ...}
  let room = null;              // まとめ役だけが持つ {seats:[{conn,name,q,ack,last,inp}|null], code, spect:Set}
  let link = null, lobby = null; // 参加者だけが持つ
  let lastTick = performance.now(), off = [0, 1, 2, 3].map(() => ({ x: 0, z: 0 })), clock = 0, seed = +Q.get('seed') || (Date.now() % 1e6);
  const camS = { yaw: 0, pitch: 0.3, lock: true };

  // ---- 入力 ----
  const keys = {}, press = { v: 0 }; let mouseB = 0, drag = false, padB = 0;
  const KEYB = { KeyE: B.s1, KeyQ: B.s2, KeyR: B.ult, Space: B.dodge };
  const playing = () => G && G.mode !== 'demo' && !G.done;
  const typing = () => document.activeElement && document.activeElement.tagName === 'INPUT';
  addEventListener('keydown', e => { if (typing() || !playing()) return; if (e.code === 'Space' || e.code === 'Tab') e.preventDefault(); if (e.repeat) return; keys[e.code] = true; if (KEYB[e.code]) press.v |= KEYB[e.code]; if (e.code === 'KeyF') camS.lock = !camS.lock; });
  addEventListener('keyup', e => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouseB = 0; });
  $('cv').addEventListener('mousedown', e => {
    SOUND.on(); if (!playing()) return; drag = true;
    if (!document.pointerLockElement && $('cv').requestPointerLock) { const r = $('cv').requestPointerLock(); if (r && r.catch) r.catch(() => {}); }
    const b = e.button === 0 ? B.atk : e.button === 2 ? B.s1 : 0; mouseB |= b; press.v |= b;
  });
  addEventListener('mouseup', e => { drag = false; mouseB &= ~(e.button === 0 ? B.atk : e.button === 2 ? B.s1 : 0); });
  addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('mousemove', e => { if (!playing() || !(document.pointerLockElement || drag)) return; camS.yaw -= e.movementX * 0.0028; camS.pitch = Math.max(-0.1, Math.min(1.1, camS.pitch + e.movementY * 0.002)); });
  function readInput() {
    let r = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), pb = 0;
    const pad = navigator.getGamepads && [...navigator.getGamepads()].find(Boolean);
    if (pad && pad.mapping === 'standard') {
      const dz = v => Math.abs(v) < 0.2 ? 0 : v; r += dz(pad.axes[0]); f -= dz(pad.axes[1]); camS.yaw -= dz(pad.axes[2]) * 0.09; camS.pitch = Math.max(-0.1, Math.min(1.1, camS.pitch + dz(pad.axes[3]) * 0.05));
      const bt = n => pad.buttons[n] && pad.buttons[n].pressed; if (bt(2)) pb |= B.atk; if (bt(0)) pb |= B.dodge; if (bt(3)) pb |= B.s1; if (bt(1)) pb |= B.s2; if (bt(5)) pb |= B.ult; if (bt(11)) pb |= 64; if (pb & 64 && !(padB & 64)) camS.lock = !camS.lock; padB = pb;
    }
    const y = camS.yaw, me = G.cur.players[G.me], bo = G.cur.players[0];
    const aim = G.me && camS.lock ? Math.atan2(bo.x - me.x, bo.z - me.z) : y;
    const rd = v => Math.round(v * 1000) / 1000;
    const out = { mx: rd(Math.sin(y) * f - Math.cos(y) * r), mz: rd(Math.cos(y) * f + Math.sin(y) * r), yaw: rd(aim), b: (press.v | mouseB | pb) & 31 };
    press.v = 0; return out;
  }
  function clean(q) { // 参加者から来た入力は信用せず、数字だけを範囲内で受け取る
    const n = (v, m) => Number.isFinite(v) ? Math.max(-m, Math.min(m, v)) : 0;
    return { seq: Number.isInteger(q[0]) ? q[0] : 0, mx: n(q[1], 1), mz: n(q[2], 1), yaw: n(q[3], 1000), b: (q[4] | 0) & 31 };
  }

  // ---- 進行 ----
  function begin(mode, me, names) {
    seed++;
    const s = E.create();
    G = { mode, me, cur: s, prev: s, names, ai: [0, 1, 2, 3].map(i => AI.create(i, seed)), pend: [], seq: 0, others: [], ev: [], done: false, lastSnap: performance.now() };
    off.forEach(o => { o.x = o.z = 0; }); camS.yaw = s.players[me].yaw; camS.pitch = me ? 0.3 : 0.52; camS.lock = true; press.v = 0; mouseB = 0; lastTick = performance.now(); acc = 0;
    if (mode !== 'demo') { show(null); buildHud(); say(me ? '魔王を討て!' : '3人をなぎ倒せ!', me ? '3人が全員倒れたら負け' : '3人とも倒せば勝ち', me ? '#ffe0a0' : '#ff9a80'); }
  }
  function tick() {
    if (!G) return;
    if (G.mode === 'client') {
      if (G.done) return;
      const inp = Q.has('cpu') ? G.ai[G.me](G.cur) : readInput(); G.seq++; G.pend.push({ seq: G.seq, ...inp }); if (G.pend.length > 45) G.pend.shift();
      link({ t: 'i', q: [G.seq, inp.mx, inp.mz, inp.yaw, inp.b] });
      G.prev = G.cur; G.cur = clone(G.cur); predict(G.cur, inp); return;
    }
    if (G.done) return;
    const inputs = [0, 1, 2, 3].map(i => {
      if (G.mode !== 'demo' && i === G.me && !Q.has('cpu')) return readInput();
      const h = G.mode === 'host' && room && room.seats[i];
      if (h && h.conn && performance.now() - h.last < 3000) {
        while (h.q.length > 3) { const o = h.q.shift(); h.q[0].b |= o.b; }
        if (h.q.length) { h.inp = h.q.shift(); h.ack = h.inp.seq; } else h.inp = { ...h.inp, b: 0 };
        return h.inp;
      }
      return G.ai[i](G.cur);
    });
    const r = E.step(G.cur, inputs); G.prev = G.cur; G.cur = r.state; r.events.forEach(onEvent);
    if (G.mode === 'host') {
      G.ev.push(...r.events);
      if (G.cur.tick % 2 === 0 || G.cur.over) {
        const s = JSON.parse(JSON.stringify(G.cur, (k, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)), io = inputs.map(o => ({ mx: o.mx, mz: o.mz, yaw: o.yaw, b: 0 }));
        room.seats.forEach(h => { if (h && h.conn) send(h.conn, { t: 's', s, ev: G.ev, ack: h.ack, io, names: G.names }); }); G.ev = [];
      }
    }
    if (G.cur.over) finish();
  }
  function predict(s, inp) { const io = G.others.length ? G.others.slice() : [0, 0, 0, 0].map(() => E.NOIN); io[G.me] = inp; const was = s.over; E.advance(s, io); if (!was && s.over) { s.over = false; } }
  function onSnap(m) {
    if (!G || G.mode !== 'client' || G.done) return;
    G.lastSnap = performance.now(); G.others = m.io; G.names = m.names; G.pend = G.pend.filter(p => p.seq > m.ack);
    const old = G.cur, s = m.s; let prev = s;
    if (!s.over) for (const p of G.pend) { prev = clone(s); predict(s, p); }
    // 予測のずれは、見た目だけなめらかに戻す
    s.players.forEach((p, i) => { const dx = old.players[i].x - p.x, dz = old.players[i].z - p.z; if (Math.hypot(dx, dz) < 4) { off[i].x += dx; off[i].z += dz; } else off[i].x = off[i].z = 0; });
    G.prev = prev; G.cur = s; G.rtt = G.pend.length; m.ev.forEach(onEvent); if (s.over) finish();
  }
  let acc = 0;
  const SPEED = Math.min(8, +Q.get('speed') || 1);
  function pump() { const now = performance.now(); acc += (now - lastTick) * SPEED; lastTick = now; if (acc > 400) acc = 400; while (acc >= 1000 / D.TICK) { acc -= 1000 / D.TICK; tick(); } }
  try { // 裏のタブでも止まらないように、Worker の時計で進める
    const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),8)']))); w.onmessage = pump; w.onerror = () => setInterval(pump, 8);
  } catch (e) { setInterval(pump, 8); }

  // ---- 出来事を文字と音にする ----
  const near = (i, col, txt, size) => { const p = G.cur.players[i]; float(p.x, i ? 2.4 : 5, p.z, txt, col, size); };
  function onEvent(e) {
    VIEW.event(e, G.cur); if (G.mode === 'demo') return;
    const me = G.me, S = SOUND.play, nm = i => D.KINDS[D.SEATS[i]].name;
    switch (e.e) {
      case 'act': S(e.i ? (e.a === 'dodge' ? 'swing' : 'swing') : 'w_' + e.a); break;
      case 'bhit': S(e.big ? 'big' : 'hit'); if (me || e.big) near(0, e.i === me || !me ? '#ffe9a8' : '#cfc3b0', e.dmg, e.big ? 38 : e.i === me ? 24 : 17); break;
      case 'hit': S(e.heavy ? 'big' : 'hit'); near(e.i, '#ff8f78', '-' + e.dmg, e.heavy ? 32 : 24); break;
      case 'slam': case 'blast': case 'meteor': S('slam'); break;
      case 'pillar': S('big'); break;
      case 'block': S('block'); near(e.i, '#a9dcff', '防いだ'); break;
      case 'bigblock': S('block'); S('big'); say('受け止めた!', '守り手が大技を防ぎ、魔王の体勢を崩した', '#a9dcff'); break;
      case 'cover': near(e.i, '#a9dcff', e.g ? '守られた!' : '柱で防いだ!'); break;
      case 'just': S('just'); near(e.i, '#ffffff', 'ジャスト回避!', 26); break;
      case 'chain': S('chain', e.n); near(0, '#ffc95e', e.n + '人連携! ダメージ' + D.CHAIN.mult[e.n] + '倍', e.n === 3 ? 34 : 24); break;
      case 'freeze': S('ice'); say('凍った!', me ? '剣士の「氷砕き」で大ダメージ' : '', '#aeeaff'); break;
      case 'shatter': S('ice'); S('big'); say('氷砕き!!', '術師と剣士の連携', '#d8f6ff'); break;
      case 'break': S('big'); say('魔王の体勢が崩れた!', me ? '今だ、全員で攻めろ!' : '少しのあいだ動けない', '#ffe08a'); break;
      case 'crash': S('big'); say('柱に激突!', '魔王がひるんだ', '#ffe08a'); break;
      case 'grab': S('block'); say(e.i === me ? 'つかまれた!' : nm(e.i) + 'をつかんだ!', me ? '攻めれば助けられるかも' : '向いた方向へ投げる', '#d9a0ff'); break;
      case 'throw': S('big'); break;
      case 'down': { S('down'); const up = G.cur.players.slice(1).filter(p => !p.down).length; say(e.i === me ? '倒れた…' : nm(e.i) + 'が倒れた!', up ? (me ? '仲間がそばにいれば復活できる' : 'あと' + up + '人!') : '', '#ff9a80'); break; }
      case 'revive': S('revive'); say(nm(e.i) + '復活!', e.g ? nm(e.g) + 'が助けた' : '', '#9cf5ac'); break;
    }
  }
  let sayT = 0;
  function say(a, b, c) { const el = $('center'); el.textContent = a; const s = document.createElement('small'); s.textContent = b || ''; el.append(s); el.style.color = c; sayT = 1.7; }
  const floats = [];
  function float(x, y, z, txt, col, size) { if (floats.length > 40) floats.shift().el.remove(); const el = document.createElement('span'); el.textContent = txt; el.style.color = col; if (size) el.style.fontSize = size + 'px'; $('floats').append(el); floats.push({ el, x: x + Math.random() - 0.5, y, z, t: 0, r: (Math.random() - 0.5) * 60 }); }

  // ---- 試合中の画面 ----
  let hud = null;
  function el(cls, html) { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; return d; } // html は固定の文だけ。名前は textContent で入れる
  function buildHud() {
    $('team').replaceChildren(); $('skills').replaceChildren(); hud = { mem: [], sk: [] };
    for (let i = 1; i < 4; i++) { const K = D.KINDS[D.SEATS[i]], d = el('mem', '<div class="row"><b>' + K.name + '</b><small></small></div><div class="bar"><i></i><span></span></div>'); d.style.setProperty('--c', css(K.color)); $('team').append(d); hud.mem.push({ d, who: d.querySelector('small'), bar: d.querySelector('.bar'), i: d.querySelector('i'), t: d.querySelector('span') }); }
    const K = D.KINDS[D.SEATS[G.me]];
    for (const n of ['atk', 's1', 's2', 'dodge', 'ult']) { const name = K.moves[n] ? K.moves[n].name : '回避', d = el('sk', '<b>' + LABEL[n] + '</b>' + name + '<i></i><em></em>'); $('skills').append(d); hud.sk.push({ n, d, i: d.querySelector('i'), t: d.querySelector('em'), max: n === 'dodge' && G.me ? D.DODGE.cd : (K.moves[n] || {}).cd }); }
    $('help').innerHTML = 'WASD:移動 マウス:向き' + (G.me ? '<br>F:魔王を追う/自由に見る' : '<br>突進は柱にぶつかると自分がひるむ') + '<br>Esc:マウスを出す';
  }
  function updateHud(dt) {
    const s = G.cur, b = s.players[0], KB = D.KINDS.boss, me = s.players[G.me];
    $('bossHp').style.transform = `scaleX(${b.hp / KB.hp})`; $('bossHpT').textContent = 'HP ' + Math.ceil(b.hp) + ' / ' + KB.hp; $('poise').style.transform = `scaleX(${b.stun > 0 ? 1 : b.poise / D.POISE.max})`;
    $('bossWho').textContent = G.names[0] || ''; const left = Math.max(0, D.TIME - s.tick * E.DT); $('time').textContent = '残り ' + (left / 60 | 0) + ':' + String(left % 60 | 0).padStart(2, '0');
    hud.mem.forEach((m, k) => { const p = s.players[k + 1], max = D.KINDS[p.kind].hp; m.who.textContent = G.names[k + 1] || ''; m.d.classList.toggle('down', p.down); m.bar.classList.toggle('rev', p.down); m.i.style.transform = `scaleX(${p.down ? p.rev : p.hp / max})`; m.t.textContent = p.down ? '倒れている 復活 ' + (p.rev * 100 | 0) + '%' : 'HP ' + Math.ceil(p.hp) + ' / ' + max; });
    hud.sk.forEach(k => { if (k.n === 'ult') { const r = me.gauge >= 100; k.d.classList.toggle('ready', r); k.i.style.transform = `scaleY(${1 - me.gauge / 100})`; k.t.textContent = r ? '使える!' : 'ゲージ ' + (me.gauge | 0) + '%'; } else if (k.max) { const c = me.cd[{ s1: 0, s2: 1, dodge: 2 }[k.n]]; k.i.style.transform = `scaleY(${c / k.max})`; k.t.textContent = c > 0 ? 'あと' + c.toFixed(1) + '秒' : ''; } else k.i.style.transform = 'scaleY(0)'; });
    let w = '';
    const wind = E.phase(b) === 'wind', up = s.players.slice(1).filter(p => !p.down).length;
    if (G.me) { if (b.act === 'ult' && wind) w = '⚠ 終焉の波動! 柱か守り手の盾の後ろへ!'; else if (up === 1) w = me.down ? '⚠ 立っているのはあと1人…' : '⚠ 立っているのは自分だけ! 仲間を起こそう'; else if (left < 30) w = '⚠ 時間切れは魔王の勝ち'; }
    else if (b.poise > 75) w = '⚠ 体勢が崩れそう'; else if (b.hp < KB.hp * 0.15) w = '⚠ HPが残りわずか';
    $('warn').textContent = w;
    $('net').textContent = G.mode === 'client' ? (performance.now() - G.lastSnap > 1500 ? '通信が途切れています…' : '遅れ 約' + Math.round((G.rtt || 0) * 1000 / D.TICK) + 'ms') : G.mode === 'host' ? '部屋 ' + room.code : '';
    sayT -= dt; $('center').style.opacity = Math.max(0, Math.min(1, sayT * 2.5));
  }
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame); const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; clock += dt; if (!G) return;
    const k = Math.exp(-dt * 12); off.forEach(o => { o.x *= k; o.z *= k; });
    const demo = G.mode === 'demo', me = G.cur.players[G.me], b = G.cur.players[0];
    if (!demo && G.me && camS.lock) camS.yaw += E.wrap(Math.atan2(b.x - me.x, b.z - me.z) - camS.yaw) * (1 - Math.exp(-dt * 7));
    if (Q.has('cpu') && !G.me && !demo) camS.yaw += E.wrap(me.yaw - camS.yaw) * (1 - Math.exp(-dt * 4));
    VIEW.render(G.prev, G.cur, G.done ? 1 : Math.min(1, acc / (1000 / D.TICK)), off, { me: G.me, yaw: camS.yaw, pitch: camS.pitch, orbit: demo || G.done }, dt, clock);
    if (!demo && !G.done) updateHud(dt);
    for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.t += dt; if (f.t > 1.1) { f.el.remove(); floats.splice(i, 1); continue; } const p = VIEW.project(f.x, f.y + f.t * 1.4, f.z); f.el.style.opacity = p ? Math.min(1, (1.1 - f.t) * 3) : 0; if (p) f.el.style.transform = `translate(${p.x + f.r}px,${p.y}px) translate(-50%,-50%)`; }
  }

  // ---- 画面の切り替え ----
  function show(id) { $('menu').hidden = !id; $('hud').hidden = !!id; for (const k of ['pTitle', 'pLobby', 'pResult']) $(k).hidden = k !== id; if (id && document.pointerLockElement) document.exitPointerLock(); }
  function demo() { begin('demo', 0, []); }
  function finish() {
    const g = G; if (g.done) return; g.done = true; if (g.mode === 'demo') { setTimeout(() => { if (G === g) demo(); }, 2000); return; }
    SOUND.play('end');
    setTimeout(() => {
      if (G !== g) return; const s = g.cur, win = (s.winner === 'boss') === (g.me === 0);
      $('rTitle').textContent = win ? (g.me ? '討伐成功! 3人の勝ち!' : '魔王の圧勝!') : (g.me ? '全滅… 魔王の勝ち' : '討たれた… 勇者の勝ち'); $('rTitle').style.color = win ? '#ffd98a' : '#c9b8c8'; $('rWhy').textContent = s.reason + '(' + (s.tick * E.DT | 0) + '秒)';
      const tb = $('rTable'); tb.replaceChildren(); const row = (c, t) => { const tr = document.createElement('tr'); c.forEach(v => { const d = document.createElement(t); d.textContent = v; tr.append(d); }); tb.append(tr); };
      row(['役', '名前', '与えたダメージ', '倒れた', '助けた'], 'th'); s.players.forEach((p, i) => row([D.KINDS[p.kind].name, g.names[i] || '', Math.round(p.dealt), i ? p.downs + '回' : '-', i ? p.saves + '回' : '-'], 'td'));
      const cl = g.mode === 'client'; $('bAgain').hidden = $('bBack').hidden = cl; $('rmsg').textContent = cl ? '部屋を作った人が次を始めるのを待っています' : ''; show('pResult');
    }, 1800);
  }
  function seatCards(box, who, me, click) {
    box.replaceChildren(); D.SEATS.forEach((k, i) => { const K = D.KINDS[k], b = document.createElement('button'); b.className = 'card' + (i === me ? ' me' : ''); b.style.setProperty('--c', css(K.color)); b.innerHTML = '<b>' + K.name + '</b><small>' + K.role + '</small>' + (who ? '<em></em>' : ''); if (who) b.querySelector('em').textContent = who[i]; b.onclick = () => { SOUND.on(); click(i); }; box.append(b); });
  }
  const myName = () => { const n = $('name').value.trim().slice(0, 10) || 'ななし'; try { localStorage.setItem('maou-name', n); } catch (e) {} return n; };

  // ---- 部屋(まとめ役) ----
  const send = (c, d) => { if (c.open) c.send(d); };
  const names = () => room.seats.map(h => h ? h.name : 'CPU');
  const mySeat = () => room.seats.findIndex(h => h && h.me);
  function tellLobby() {
    const w = names(); room.seats.forEach((h, i) => { if (h && h.conn) send(h.conn, { t: 'lobby', who: w, you: i }); });
    seatCards($('lobbySeats'), w, mySeat(), i => { if (!room.seats[i]) { const m = mySeat(); room.seats[i] = room.seats[m]; room.seats[m] = null; tellLobby(); } });
  }
  const inGame = () => G && G.mode === 'host' && !G.done;
  function dropConn(c) { if (!room) return; const i = room.seats.findIndex(h => h && h.conn === c); if (i < 0) return; const n = room.seats[i].name; room.was[room.seats[i].pid] = i; room.seats[i] = null; tellLobby(); if (inGame()) { G.names = names(); say(n + 'が抜けた', 'CPUが代わりに戦う', '#e8dcc0'); } else $('lmsg').textContent = n + 'が抜けました'; }
  function hostRoom() {
    const nm = myName(); $('msg').textContent = '部屋を作っています…'; $('bHost').disabled = true;
    NET.host({
      open(code) { if (room) return; $('bHost').disabled = false; $('msg').textContent = ''; room = { code, was: {}, seats: [{ me: true, name: nm }, null, null, null] }; $('roomCode').textContent = code; $('bStart').hidden = false; $('lmsg').textContent = '友だちにコードを伝えてください'; show('pLobby'); tellLobby(); },
      join() {},
      msg(c, d) {
        if (!room) return; const at = room.seats.findIndex(h => h && h.conn === c);
        if (at >= 0) room.seats[at].seen = performance.now();
        if (d.t === 'hi' && at < 0) {
          // 切れて戻ってきた人は同じ席へ。それ以外は、勇者の空席から埋める
          const name = String(d.name || '').slice(0, 10) || 'ななし', pid = String(d.pid || '').slice(0, 40); let i = room.seats.findIndex(h => h && h.pid && h.pid === pid); if (i < 0 && room.was[pid] !== undefined && !room.seats[room.was[pid]]) i = room.was[pid]; if (i < 0) i = [1, 2, 3, 0].find(k => !room.seats[k]) ?? -1;
          if (i < 0) { send(c, { t: 'full' }); setTimeout(() => c.close(), 500); return; }
          const was = room.seats[i]; room.seats[i] = { conn: c, name, pid, q: [], ack: 0, last: performance.now(), seen: performance.now(), inp: E.NOIN }; if (was && was.conn && was.conn !== c) was.conn.close();
          tellLobby(); if (inGame()) { G.names = names(); send(c, { t: 'start', you: i, names: G.names }); }
        } else if (d.t === 'seat' && at >= 0 && !inGame() && Number.isInteger(d.i) && d.i >= 0 && d.i < 4 && !room.seats[d.i]) { room.seats[d.i] = room.seats[at]; room.seats[at] = null; tellLobby(); }
        else if (d.t === 'i' && at >= 0 && Array.isArray(d.q)) { const h = room.seats[at]; h.last = performance.now(); if (h.q.length < 30) h.q.push(clean(d.q)); }
      },
      leave: dropConn,
      error(t) { $('bHost').disabled = false; if (!room) $('msg').textContent = t; },
    });
  }
  function startHost() { const me = mySeat(), n = names(); room.seats.forEach((h, i) => { if (h && h.conn) { Object.assign(h, { q: [], ack: 0, last: performance.now(), inp: E.NOIN }); send(h.conn, { t: 'start', you: i, names: n }); } }); begin('host', me, n); }
  // ---- 部屋(参加者) ----
  let pid; try { pid = sessionStorage.getItem('maou-pid') || crypto.randomUUID(); sessionStorage.setItem('maou-pid', pid); } catch (e) { pid = String(Math.random()); }
  function joinRoom() {
    const code = $('code').value.trim().toUpperCase(); if (code.length !== 5) { $('msg').textContent = '部屋コードは5文字です'; return; }
    const nm = myName(); $('msg').textContent = 'つないでいます…'; $('bJoin').disabled = true;
    const out = t => { $('bJoin').disabled = false; link = null; NET.close(); demo(); show('pTitle'); $('msg').textContent = t; };
    NET.join(code, {
      open(s) { heard = performance.now(); lost = () => out('部屋を作った人との通信が切れました'); link = s; s({ t: 'hi', name: nm, pid }); },
      msg(m) {
        heard = performance.now();
        if (m.t === 'full') out('この部屋は満員です');
        if (m.t === 'lobby') { $('bJoin').disabled = false; lobby = m; $('roomCode').textContent = code; $('bStart').hidden = true; $('lmsg').textContent = '部屋を作った人が始めるのを待っています'; seatCards($('lobbySeats'), m.who, m.you, i => link({ t: 'seat', i })); if (!G || G.mode !== 'client') show('pLobby'); }
        if (m.t === 'tolobby') { demo(); show('pLobby'); }
        if (m.t === 'start') begin('client', m.you, m.names);
        if (m.t === 's') onSnap(m);
      },
      close() { out('部屋が閉じられました'); }, error(t) { out(t); },
    });
  }
  // 2秒ごとに生きていることを知らせ合う。急に消えた相手は、8秒で抜けたことにする
  let heard = 0, lost = null;
  setInterval(() => {
    const now = performance.now();
    if (room) room.seats.forEach(h => { if (!h || !h.conn) return; send(h.conn, { t: 'p' }); if (now - h.seen > 8000) { const c = h.conn; dropConn(c); c.close(); } });
    if (link) { link({ t: 'p' }); if (now - heard > 8000 && lost) lost(); }
  }, 2000);
  function leave() { room = null; link = null; NET.close(); demo(); show('pTitle'); $('msg').textContent = ''; }

  $('bHost').onclick = () => { SOUND.on(); hostRoom(); }; $('bJoin').onclick = () => { SOUND.on(); joinRoom(); }; $('bStart').onclick = () => { SOUND.on(); startHost(); }; $('bLeave').onclick = leave;
  $('bAgain').onclick = () => { if (G.mode === 'host') startHost(); else solo(G.me); };
  $('bBack').onclick = () => { const h = G.mode === 'host'; demo(); if (h) { room.seats.forEach(x => x && x.conn && send(x.conn, { t: 'tolobby' })); tellLobby(); show('pLobby'); } else show('pTitle'); };
  function solo(i) { const n = ['CPU', 'CPU', 'CPU', 'CPU']; n[i] = myName(); begin('solo', i, n); }

  VIEW.init($('cv')); try { $('name').value = localStorage.getItem('maou-name') || ''; } catch (e) {}
  seatCards($('soloSeats'), null, -1, solo); demo(); show('pTitle'); requestAnimationFrame(frame);
  if (Q.has('solo')) solo(Math.max(0, Math.min(3, +Q.get('solo') || 0)));
  window.GAME = { get: () => G, room: () => room }; // 確認用
})();
