// 見た目の土台: 質感(画像+自動で作る凹凸)、形づくり、光のにじみと色の仕上げ
(function () {
  const T = THREE, SRC = window.TEXTURES || {}, cache = {};
  const canvas = n => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
  // 画像が無いとき・読み込み前は、ざらざらの模様で代用する
  function noise(c) { const n = c.width, g = c.getContext('2d'); g.fillStyle = '#8c8682'; g.fillRect(0, 0, n, n); let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 2600; i++) { const v = rnd() * 120 + 70 | 0; g.fillStyle = `rgba(${v},${v},${v},.13)`; g.beginPath(); g.arc(rnd() * n, rnd() * n, rnd() * n * 0.05, 0, 7); g.fill(); } }
  // 明るさを高さとみなして、凹凸(法線)と粗さを作る
  function relief(src, nor, rou, k) {
    const n = src.width, d = src.getContext('2d').getImageData(0, 0, n, n).data, h = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) h[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
    const gn = nor.getContext('2d'), gr = rou.getContext('2d'), a = gn.createImageData(n, n), b = gr.createImageData(n, n), m = n - 1;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, dx = (h[y * n + Math.max(0, x - 1)] - h[y * n + Math.min(m, x + 1)]) * k, dy = (h[Math.min(m, y + 1) * n + x] - h[Math.max(0, y - 1) * n + x]) * k, l = 1 / Math.hypot(dx, dy, 1), j = i * 4;
      a.data[j] = (dx * l * 0.5 + 0.5) * 255; a.data[j + 1] = (dy * l * 0.5 + 0.5) * 255; a.data[j + 2] = (l * 0.5 + 0.5) * 255; a.data[j + 3] = 255;
      b.data[j] = b.data[j + 1] = b.data[j + 2] = 255 - h[i] * 110; b.data[j + 3] = 255;
    }
    gn.putImageData(a, 0, 0); gr.putImageData(b, 0, 0);
  }
  function load(name) {
    if (cache[name]) return cache[name];
    const n = name === 'floor' || name === 'sky' ? 1024 : 512, o = cache[name] = { c: canvas(n), n: canvas(n), r: canvas(n), users: [] }, k = name === 'floor' || name === 'wall' ? 5 : 3.5;
    noise(o.c); if (name !== 'sky' && !SRC[name]) relief(o.c, o.n, o.r, k);
    if (SRC[name]) { const im = new Image(); im.onload = () => { o.c.getContext('2d').drawImage(im, 0, 0, n, n); if (name !== 'sky') relief(o.c, o.n, o.r, k); o.users.forEach(t => { t.needsUpdate = true; }); }; im.src = SRC[name]; }
    return o;
  }
  function tex(name, which, rx, ry) { const o = load(name), base = o['b' + which] || (o['b' + which] = new T.CanvasTexture(o[which])), t = base.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = T.MirroredRepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; if (which === 'c') t.colorSpace = T.SRGBColorSpace; o.users.push(t); return t; }
  const made = {};
  function mat(name, color, o) {
    const p = Object.assign({ rx: 1, ry: 1, bump: 1, rough: 1, metal: 0 }, o), key = name + p.rx + '_' + p.ry; const m = made[key] || (made[key] = { map: tex(name, 'c', p.rx, p.ry), normalMap: tex(name, 'n', p.rx, p.ry), roughnessMap: tex(name, 'r', p.rx, p.ry) });
    return new T.MeshStandardMaterial({ color, ...m, normalScale: new T.Vector2(p.bump, p.bump), roughness: p.rough, metalness: p.metal, side: p.side || T.FrontSide });
  }

  // ---- 形 ----
  // 表面を少しゆがめて、手作り感のある形にする
  function rough(geo, amp, f) { const p = geo.attributes.position, v = new T.Vector3(); f = f || 2.3; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const s = 1 + amp * (Math.sin(v.x * f + v.y * 1.7) + Math.sin(v.y * f * 1.3 + v.z * 2.1) + Math.sin(v.z * f + v.x * 2.9)) / 3; p.setXYZ(i, v.x * s, v.y * (1 + (s - 1) * 0.4), v.z * s); } geo.computeVertexNormals(); return geo; }
  // 先が細くなる曲がった形(角・爪)
  function horn(pts, r, seg) { seg = seg || 22; const m = 9, c = new T.CatmullRomCurve3(pts.map(q => new T.Vector3(...q))), g = new T.TubeGeometry(c, seg, r, m), p = g.attributes.position, v = new T.Vector3(); for (let i = 0; i <= seg; i++) { const o = c.getPointAt(i / seg), s = Math.pow(1 - i / seg, 0.75) * (1 + (i % 3 === 0 ? 0.08 : 0)) + 0.01; for (let j = 0; j <= m; j++) { const k = i * (m + 1) + j; v.fromBufferAttribute(p, k).sub(o).multiplyScalar(s).add(o); p.setXYZ(k, v.x, v.y, v.z); } } g.computeVertexNormals(); return g; }
  const lathe = (pts, n) => new T.LatheGeometry(new T.SplineCurve(pts.map(q => new T.Vector2(q[0], q[1]))).getPoints(26), n || 28);
  const cap = (r, l) => new T.CapsuleGeometry(r, l, 6, 16);

  // 同じ親・同じ材質の動かない部品を1つにまとめて、描く回数を減らす
  function merge(root) {
    const sets = new Map(); root.traverse(o => { if (!o.isMesh || o.children.length || o.userData.keep || o.isInstancedMesh || !o.visible || !o.material.normalMap && !o.material.isMeshStandardMaterial || o.material.transparent) return; const k = o.parent.uuid + o.material.uuid + o.castShadow; if (!sets.has(k)) sets.set(k, []); sets.get(k).push(o); });
    for (const l of sets.values()) { if (l.length < 2) continue; const gs = l.map(o => { o.updateMatrix(); return (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix); }), n = gs.reduce((a, g) => a + g.attributes.position.count, 0), out = new T.BufferGeometry(); for (const [k, z] of [['position', 3], ['normal', 3], ['uv', 2]]) { const a = new Float32Array(n * z); let at = 0; for (const g of gs) { a.set(g.attributes[k].array, at); at += g.attributes[k].array.length; } out.setAttribute(k, new T.BufferAttribute(a, z)); } const m = new T.Mesh(out, l[0].material); m.castShadow = l[0].castShadow; m.receiveShadow = true; l[0].parent.add(m); l.forEach(o => { o.parent.remove(o); o.geometry.dispose(); }); }
  }

  // ---- 仕上げ: 明るい所のにじみ、色調、周りの暗さ ----
  function finisher(ren) {
    const q = new T.Mesh(new T.PlaneGeometry(2, 2)), sc = new T.Scene(), cm = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); q.frustumCulled = false; sc.add(q);
    const hf = { type: T.HalfFloatType }, main = new T.WebGLRenderTarget(4, 4, { ...hf, samples: 2 }), A = [0, 1, 2].map(() => [new T.WebGLRenderTarget(4, 4, { ...hf, depthBuffer: false }), new T.WebGLRenderTarget(4, 4, { ...hf, depthBuffer: false })]);
    const vs = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
    const sh = (fs, un) => new T.ShaderMaterial({ vertexShader: vs, fragmentShader: 'varying vec2 u;' + fs, uniforms: un, depthTest: false, depthWrite: false, toneMapped: false });
    const bright = sh('uniform sampler2D t;void main(){vec3 c=min(texture2D(t,u).rgb,vec3(12.));float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.9,1.8,l),1.);}', { t: { value: null } });
    const blur = sh('uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture2D(t,u).rgb*.227;c+=(texture2D(t,u+d*1.385).rgb+texture2D(t,u-d*1.385).rgb)*.316;c+=(texture2D(t,u+d*3.231).rgb+texture2D(t,u-d*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}', { t: { value: null }, d: { value: new T.Vector2() } });
    const last = sh(`uniform sampler2D t,a,b,c;uniform float k;
      vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
      void main(){vec3 x=texture2D(t,u).rgb+(texture2D(a,u).rgb*.5+texture2D(b,u).rgb*.4+texture2D(c,u).rgb*.35)*.75;
      x=aces(x*1.05);float l=dot(x,vec3(.3,.59,.11));x=mix(vec3(l),x,1.08);x+=mix(vec3(-.004,.004,.016),vec3(.014,.004,-.01),l);
      vec2 v=u-.5;x*=1.-dot(v,v)*.85;x=pow(max(x,0.),vec3(1./2.2));x+=(fract(sin(dot(u*900.+k,vec2(12.9,78.2)))*43758.5)-.5)*.018;gl_FragColor=vec4(x,1.);}`, { t: { value: null }, a: { value: null }, b: { value: null }, c: { value: null }, k: { value: 0 } });
    const pass = (m, to) => { q.material = m; ren.setRenderTarget(to); ren.render(sc, cm); };
    return {
      size(w, h) { main.setSize(w, h); A.forEach((p, i) => p.forEach(r => r.setSize(Math.max(2, w >> (i + 2)), Math.max(2, h >> (i + 2))))); },
      render(scene, cam, t) {
        ren.setRenderTarget(main); ren.render(scene, cam); bright.uniforms.t.value = main.texture; pass(bright, A[0][0]);
        A.forEach(([x, y], i) => { const w = x.width, h = x.height, d = blur.uniforms.d.value, s = blur.uniforms.t; s.value = i ? A[i - 1][0].texture : x.texture; d.set(1.3 / w, 0); pass(blur, y); s.value = y.texture; d.set(0, 1.3 / h); pass(blur, x); });
        const n = last.uniforms; n.t.value = main.texture; n.a.value = A[0][0].texture; n.b.value = A[1][0].texture; n.c.value = A[2][0].texture; n.k.value = t % 10; pass(last, null);
      },
    };
  }
  window.LOOK = { mat, tex, rough, horn, lathe, cap, finisher, merge };
})();
