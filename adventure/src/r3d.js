'use strict';
// 3D 渲染層：用 Three.js 把世界畫成「玩具模型」風格的立體場景（斜俯視鏡頭、柔和陰影、移軸景深）。
// 遊戲邏輯、碰撞、對話仍然在 game.js；這裡只負責把 G.st（遊戲狀態）畫出來。
// 座標換算：1 格（16 像素）= 1 單位；2D 的 (x, y) 對應 3D 的 (x/16, 高度, y/16)。
// 網址加 ?r=2d 可以切回原本的 2D 像素畫面；瀏覽器不支援 WebGL 時也會自動退回 2D。
(function () {
  const q = new URLSearchParams(location.search);
  if (!window.THREE || q.get('r') === '2d') return;
  try { init(); } catch (err) { console.error('3D 初始化失敗，改用 2D 畫面', err); G.r3d = undefined; }

  function init() {
    const T3 = THREE, PI = Math.PI;
    const renderer = new T3.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T3.PCFSoftShadowMap;
    const isGL2 = renderer.capabilities.isWebGL2, maxAniso = renderer.capabilities.getMaxAnisotropy();

    // ───────────── 共用工具 ─────────────
    function hash(x, y, s) {
      let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul((s | 0) + 1, 1442695041);
      h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296;
    }
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const GEO = {
      box: new T3.BoxGeometry(1, 1, 1),
      sph: new T3.SphereGeometry(1, 20, 14),
      sphLo: new T3.SphereGeometry(1, 10, 8),
      cyl: new T3.CylinderGeometry(1, 1, 1, 16),
      cyl8: new T3.CylinderGeometry(1, 1, 1, 8),
      cone: new T3.ConeGeometry(1, 1, 14),
      cone6: new T3.ConeGeometry(1, 1, 5),
      ico: new T3.IcosahedronGeometry(1, 0),
      ico1: new T3.IcosahedronGeometry(1, 1),
      dode: new T3.DodecahedronGeometry(1, 0),
      oct: new T3.OctahedronGeometry(1, 0),
      plane: new T3.PlaneGeometry(1, 1),
      torus: new T3.TorusGeometry(1, 0.16, 8, 28),
      ring: new T3.TorusGeometry(1, 0.05, 6, 40),
      cap: new T3.SphereGeometry(1, 20, 10, 0, PI * 2, 0, 1.15)
    };
    const tapers = {};
    function taper(t) { return tapers[t] || (tapers[t] = new T3.CylinderGeometry(t, 1, 1, 16)); }

    const matCache = {};
    function M(color, o) {
      o = o || {};
      const key = color + '|' + JSON.stringify(o);
      if (matCache[key]) return matCache[key];
      let m;
      if (o.basic) m = new T3.MeshBasicMaterial({ color, transparent: o.op != null, opacity: o.op == null ? 1 : o.op, side: o.ds ? T3.DoubleSide : T3.FrontSide, blending: o.add ? T3.AdditiveBlending : T3.NormalBlending, depthWrite: !o.add, fog: false });
      else m = new T3.MeshStandardMaterial({ color, roughness: o.r == null ? 0.78 : o.r, metalness: o.m || 0, flatShading: !!o.flat, emissive: o.e || '#000000', emissiveIntensity: o.ei == null ? 1 : o.ei, transparent: o.op != null, opacity: o.op == null ? 1 : o.op, side: o.ds ? T3.DoubleSide : T3.FrontSide, depthWrite: o.op == null || o.op > 0.9 });
      return (matCache[key] = m);
    }
    function part(parent, geo, color, x, y, z, sx, sy, sz, o) {
      const m = new T3.Mesh(geo, M(color, o));
      m.position.set(x, y, z); m.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz);
      m.castShadow = !(o && o.noShadow); m.receiveShadow = true; parent.add(m); return m;
    }
    function grp(parent, x, y, z, name) { const g = new T3.Group(); g.position.set(x || 0, y || 0, z || 0); if (name) g.name = name; if (parent) parent.add(g); return g; }
    function canvasTex(w, h, fn) { const c = G.mk(w, h); fn(c.getContext('2d'), w, h); const t = new T3.CanvasTexture(c); t.anisotropy = maxAniso; return t; }

    // 批次（InstancedMesh）：同一種幾何形狀的大量靜態物件合併成一次繪製
    const baseMats = {};
    function baseMat(k) {
      if (baseMats[k]) return baseMats[k];
      let m;
      if (k === 'flat') m = new T3.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, flatShading: true });
      else if (k === 'lamp') m = new T3.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, emissive: '#ff5a24', emissiveIntensity: 0.55 });
      else if (k === 'glass') m = new T3.MeshStandardMaterial({ color: '#ffffff', roughness: 0.2, metalness: 0.2, emissive: '#2a4a70', emissiveIntensity: 0.4 });
      else m = new T3.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 });
      return (baseMats[k] = m);
    }
    const _m4 = new T3.Matrix4(), _q = new T3.Quaternion(), _e = new T3.Euler(), _p = new T3.Vector3(), _s = new T3.Vector3(), _c = new T3.Color();
    function Batch() { this.items = new Map(); }
    Batch.prototype.add = function (geo, mk, col, px, py, pz, sx, sy, sz, rx, ry, rz, sh) {
      if (sh == null) sh = 3;
      const key = geo.uuid + '|' + mk + '|' + sh;
      let it = this.items.get(key); if (!it) this.items.set(key, it = { geo, mk, sh, list: [] });
      it.list.push([px, py, pz, sx, sy, sz, rx || 0, ry || 0, rz || 0, col]);
    };
    Batch.prototype.build = function (parent) {
      for (const it of this.items.values()) {
        const mesh = new T3.InstancedMesh(it.geo, baseMat(it.mk), it.list.length);
        it.list.forEach((a, i) => {
          _e.set(a[6], a[7], a[8]); _q.setFromEuler(_e);
          _m4.compose(_p.set(a[0], a[1], a[2]), _q, _s.set(a[3], a[4], a[5])); mesh.setMatrixAt(i, _m4); mesh.setColorAt(i, _c.set(a[9]));
        });
        mesh.castShadow = !!(it.sh & 1); mesh.receiveShadow = !!(it.sh & 2); mesh.frustumCulled = false;
        parent.add(mesh);
      }
    };

    // ───────────── 場景、燈光、鏡頭 ─────────────
    const scene = new T3.Scene();
    const hemi = new T3.HemisphereLight('#eaf6ff', '#5a4a30', 0.58); scene.add(hemi);
    const sun = new T3.DirectionalLight('#fff2d8', 0.8);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 70 });
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
    scene.add(sun); scene.add(sun.target);
    const lamp = new T3.PointLight('#ffcf8a', 0, 26, 1.6); scene.add(lamp);
    for (const l of [hemi, sun, lamp]) l.layers.enable(1); // 主角單獨重畫（圖層 1）時也要有光
    const camera = new T3.PerspectiveCamera(30, 1.6, 0.5, 220);

    const worldHolder = grp(scene), entLayer = grp(scene), playerLayer = grp(scene), titleLayer = grp(scene), selectLayer = grp(scene);

    // 後製：移軸景深（上下模糊、中間清楚）＋暗角
    let rt = null;
    const post = new T3.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, res: { value: new T3.Vector2(1, 1) }, amt: { value: 3 }, focus: { value: 0.47 }, band: { value: 0.18 }, vig: { value: 0.55 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: [
        'uniform sampler2D tDiffuse; uniform vec2 res; uniform float amt, focus, band, vig; varying vec2 vUv;',
        'void main(){',
        '  float d = abs(vUv.y - focus); float r = smoothstep(band, band + 0.32, d) * amt;',
        '  vec4 c = texture2D(tDiffuse, vUv);',
        '  if (r > 0.2) {',
        '    vec2 p = r / res; vec4 a = c; float n = 1.0;',
        '    #define S(x, y) a += texture2D(tDiffuse, vUv + vec2(x, y) * p); n += 1.0;',
        '    S(1.0, 0.0) S(-1.0, 0.0) S(0.0, 1.0) S(0.0, -1.0) S(0.7, 0.7) S(-0.7, 0.7) S(0.7, -0.7) S(-0.7, -0.7)',
        '    S(0.5, 0.0) S(-0.5, 0.0) S(0.0, 0.5) S(0.0, -0.5) S(0.35, 0.35) S(-0.35, 0.35) S(0.35, -0.35) S(-0.35, -0.35)',
        '    c = a / n;',
        '  }',
        '  vec2 v = vUv - 0.5; c.rgb *= 1.0 - dot(v, v) * vig;',
        '  float l = dot(c.rgb, vec3(0.299, 0.587, 0.114)); c.rgb = mix(vec3(l), c.rgb, 1.1);',
        '  gl_FragColor = vec4(c.rgb, 1.0);',
        '}'
      ].join('\n'),
      depthTest: false, depthWrite: false
    });
    const postScene = new T3.Scene(), postCam = new T3.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    postScene.add(new T3.Mesh(new T3.PlaneGeometry(2, 2), post));
    let viewW = 960, viewH = 600, dpr = 1;
    function resize(cw, ch, ratio) {
      viewW = cw; viewH = ch; dpr = ratio;
      renderer.setPixelRatio(ratio); renderer.setSize(cw, ch);
      const w = Math.round(cw * ratio), h = Math.round(ch * ratio);
      if (rt) rt.dispose();
      const opt = {};
      if (isGL2 && T3.WebGLMultisampleRenderTarget) { rt = new T3.WebGLMultisampleRenderTarget(w, h, opt); rt.samples = 4; }
      else rt = new T3.WebGLRenderTarget(w, h, opt);
      post.uniforms.res.value.set(w, h); post.uniforms.tDiffuse.value = rt.texture; post.uniforms.amt.value = 2.6 * ratio;
      camera.aspect = cw / ch; camera.updateProjectionMatrix();
    }

    // 主角被房子、樹擋住時畫出半透明剪影。分三步：
    // 1. 畫整個場景，但主角只投影子、不寫入顏色和深度
    // 2. 只畫主角（圖層 1），深度測試改成「比場景更遠才畫」→ 得到被擋住部分的剪影
    // 3. 再正常畫一次主角，蓋掉沒被擋住的部分
    const silMat = new T3.MeshBasicMaterial({ color: '#30245c', transparent: true, opacity: 0.55, depthFunc: T3.GreaterDepth, depthWrite: false, fog: false });
    const playerMats = new Set();
    function setPlayerDraw(on) { for (const m of playerMats) { m.colorWrite = on; m.depthWrite = on; } }
    function present(xray) {
      renderer.setRenderTarget(rt);
      if (xray) setPlayerDraw(false);
      renderer.render(scene, camera);
      if (xray) {
        const bg = scene.background; scene.background = null;
        renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; camera.layers.set(1);
        scene.overrideMaterial = silMat; renderer.render(scene, camera);
        scene.overrideMaterial = null; setPlayerDraw(true); renderer.render(scene, camera);
        camera.layers.set(0); renderer.autoClear = true; renderer.shadowMap.autoUpdate = true; scene.background = bg;
      }
      renderer.setRenderTarget(null); renderer.render(postScene, postCam);
    }

    // ───────────── 材質貼圖 ─────────────
    const waterTex = canvasTex(128, 128, (x, w, h) => {
      x.fillStyle = '#4a9cf0'; x.fillRect(0, 0, w, h);
      const r = G.rng(7);
      for (let i = 0; i < 46; i++) { x.strokeStyle = i % 3 ? 'rgba(170,215,255,0.55)' : 'rgba(255,255,255,0.7)'; x.lineWidth = 1.5; const a = r() * w, b = r() * h, l = 6 + r() * 14; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + l / 2, b - 3, a + l, b); x.stroke(); }
    });
    waterTex.wrapS = waterTex.wrapT = T3.RepeatWrapping;
    const waterMat = new T3.MeshStandardMaterial({ color: '#ffffff', map: waterTex, transparent: true, opacity: 0.8, roughness: 0.22, metalness: 0.1, emissive: '#1c4c92', emissiveIntensity: 0.3, depthWrite: false });
    const signTex = canvasTex(64, 40, (x, w, h) => {
      x.fillStyle = '#d8b07a'; x.fillRect(0, 0, w, h); x.fillStyle = '#8a5a2e'; x.fillRect(0, 0, w, 3); x.fillRect(0, h - 3, w, 3);
      x.strokeStyle = '#6b4423'; x.lineWidth = 3; x.beginPath(); x.moveTo(32, 8); x.lineTo(32, 32); x.moveTo(12, 20); x.lineTo(52, 20); x.stroke();
      x.fillStyle = '#b8322a'; x.beginPath(); x.arc(32, 20, 5, 0, PI * 2); x.fill();
    });
    const talTex = canvasTex(32, 48, (x, w, h) => {
      x.fillStyle = '#ffe066'; x.fillRect(0, 0, w, h); x.fillStyle = '#d99a12'; x.fillRect(0, 0, w, 4);
      x.strokeStyle = '#d8342c'; x.lineWidth = 3; x.beginPath(); x.moveTo(16, 8); x.lineTo(16, 42); x.moveTo(8, 14); x.lineTo(24, 14); x.moveTo(9, 24); x.quadraticCurveTo(16, 32, 23, 24); x.moveTo(8, 36); x.lineTo(24, 36); x.stroke();
    });
    const tokenTex = canvasTex(64, 88, (x, w, h) => {
      x.fillStyle = '#b8322a'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffd23a'; x.fillRect(6, 6, w - 12, h - 12); x.fillStyle = '#b8322a'; x.fillRect(10, 10, w - 20, h - 20);
      x.fillStyle = '#ffd23a'; x.font = 'bold 40px "Microsoft JhengHei","PingFang TC","Noto Sans TC",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('令', w / 2, h / 2 + 2);
    });
    function texMat(tex, o) { return new T3.MeshStandardMaterial(Object.assign({ map: tex, roughness: 0.8 }, o || {})); }

    // ───────────── 地圖建構 ─────────────
    const PX = 32; // 地面貼圖每格像素
    function groundKind(c) {
      if ('_YX'.includes(c)) return 'sand';
      if (c === 'P') return 'plaza';
      if ('~='.includes(c)) return 'water';
      if ('FcW^'.includes(c)) return 'wood';
      if ('kuw'.includes(c)) return 'stone';
      return 'grass';
    }
    const DYN = 'bsSX'; // 遊戲中會改變的圖塊：草叢、樹樁、隱藏樓梯、石獅

    function buildWorld(grid, mw, mh, indoor) {
      const w = { grid, mw, mh, indoor, group: new T3.Group(), dyn: {}, chars: grid.map(r => r.slice()), disp: [] };
      const E = indoor ? 0 : 8, ew = mw + 2 * E, eh = mh + 2 * E;
      const at = (x, y) => {
        if (x >= 0 && y >= 0 && x < mw && y < mh) return grid[y][x];
        if (indoor) return null;
        return grid[clamp(y, 0, mh - 1)][clamp(x, 0, mw - 1)];
      };
      // 地面貼圖
      const gc = G.mk(ew * PX, eh * PX), cx = gc.getContext('2d');
      const each = fn => { for (let y = -E; y < mh + E; y++) for (let x = -E; x < mw + E; x++) { const c = at(x, y); if (c) fn(c, x, y, (x + E) * PX, (y + E) * PX); } };
      each((c, x, y, px, py) => {
        const k = groundKind(c);
        if (k === 'water') return;
        if (k === 'wood') {
          for (let i = 0; i < 4; i++) { cx.fillStyle = (y * 4 + i) % 2 ? '#c8975a' : '#bd8c50'; cx.fillRect(px, py + i * 8, PX, 8); cx.fillStyle = '#94652f'; cx.fillRect(px, py + i * 8 + 7, PX, 1); cx.fillRect(px + Math.floor(hash(x, y, i) * 28), py + i * 8, 1, 7); }
        } else if (k === 'stone') {
          cx.fillStyle = '#7d7d8e'; cx.fillRect(px, py, PX, PX); cx.fillStyle = '#5e5e6e';
          cx.fillRect(px, py + 15, PX, 2); cx.fillRect(px, py + 31, PX, 1); cx.fillRect(px + ((y & 1) ? 8 : 22), py, 2, 15); cx.fillRect(px + ((y & 1) ? 24 : 6), py + 17, 2, 15);
          for (let i = 0; i < 6; i++) { cx.fillStyle = i % 2 ? '#8e8ea0' : '#6c6c7c'; cx.fillRect(px + hash(x, y, i) * 30, py + hash(y, x, i) * 30, 2, 2); }
        } else {
          cx.fillStyle = ((x + y) & 1) ? '#74c456' : '#6cbb4f'; cx.fillRect(px, py, PX, PX);
          for (let i = 0; i < 7; i++) { const a = px + 2 + hash(x, y, i * 2) * 26, b = py + 3 + hash(x, y, i * 2 + 1) * 26; cx.fillStyle = i % 3 ? '#5aa843' : '#93d873'; cx.fillRect(a, b, 2, 3); cx.fillRect(a + 3, b - 1, 2, 3); }
        }
      });
      each((c, x, y, px, py) => {
        if (groundKind(c) !== 'sand') return;
        cx.fillStyle = '#dcbf80'; cx.beginPath(); roundRect(cx, px - 5, py - 5, PX + 10, PX + 10, 11); cx.fill();
      });
      each((c, x, y, px, py) => {
        const k = groundKind(c);
        if (k === 'sand') for (let i = 0; i < 6; i++) { cx.fillStyle = i % 2 ? '#d6b878' : '#f5e4b4'; cx.fillRect(px + 2 + hash(x, y, i + 40) * 27, py + 2 + hash(x, y, i + 60) * 27, 3, 2); }
        if (k === 'plaza') {
          cx.fillStyle = '#c4baa2'; cx.fillRect(px, py, PX, PX); cx.fillStyle = '#968b74';
          cx.fillRect(px, py, PX, 1); cx.fillRect(px, py + 16, PX, 1); cx.fillRect(px + ((y & 1) ? 0 : 16), py, 1, 16); cx.fillRect(px + ((y & 1) ? 16 : 0), py + 16, 1, 16);
          cx.fillStyle = '#d6cdb8'; cx.fillRect(px + 2, py + 2, 10, 1); cx.fillRect(px + 18, py + 18, 10, 1);
        }
        if (c === '^') {
          cx.fillStyle = '#b8322a'; cx.fillRect(px + 1, py + 2, PX - 2, PX - 4); cx.strokeStyle = '#ffd23a'; cx.lineWidth = 2; cx.strokeRect(px + 4, py + 5, PX - 8, PX - 10);
          cx.fillStyle = '#ffd23a'; cx.beginPath(); cx.moveTo(px + 16, py + 9); cx.lineTo(px + 22, py + 16); cx.lineTo(px + 16, py + 23); cx.lineTo(px + 10, py + 16); cx.fill();
        }
      });
      each((c, x, y, px, py) => { if (groundKind(c) === 'water') cx.clearRect(px, py, PX, PX); });
      const gtex = new T3.CanvasTexture(gc); gtex.anisotropy = maxAniso;
      const gplane = new T3.Mesh(new T3.PlaneGeometry(ew, eh), new T3.MeshStandardMaterial({ map: gtex, alphaTest: 0.5, roughness: 1 }));
      gplane.rotation.x = -PI / 2; gplane.position.set(mw / 2, 0, mh / 2); gplane.receiveShadow = true; w.group.add(gplane);
      w.disp.push(gplane.geometry, gplane.material, gtex);

      // 水面與河床
      const B = new Batch();
      let hasWater = false;
      each((c, x, y) => {
        if (groundKind(c) !== 'water') return; hasWater = true;
        for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
          const n = at(x + dx, y + dy); if (!n || groundKind(n) === 'water') continue;
          if (dx === 0) B.add(GEO.box, 'std', '#6e5236', x + 0.5, -0.28, y + (dy < 0 ? 0.03 : 0.97), 1, 0.56, 0.06, 0, 0, 0, 2);
          else B.add(GEO.box, 'std', '#6e5236', x + (dx < 0 ? 0.03 : 0.97), -0.28, y + 0.5, 0.06, 0.56, 1, 0, 0, 0, 2);
        }
      });
      if (hasWater) {
        const wg = new T3.PlaneGeometry(ew, eh), uv = wg.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ew / 3, uv.getY(i) * eh / 3);
        const wp = new T3.Mesh(wg, waterMat); wp.rotation.x = -PI / 2; wp.position.set(mw / 2, -0.17, mh / 2); wp.receiveShadow = true; wp.renderOrder = 2; w.group.add(wp);
        const bed = new T3.Mesh(new T3.PlaneGeometry(ew, eh), M('#2e6476', { r: 1 })); bed.rotation.x = -PI / 2; bed.position.set(mw / 2, -0.56, mh / 2); bed.receiveShadow = true; w.group.add(bed);
        w.disp.push(wg, bed.geometry);
      }

      // 物件
      each((c, x, y) => {
        const oob = x < 0 || y < 0 || x >= mw || y >= mh;
        if (DYN.includes(c)) { const g = dynProp(c, x, y); if (!g) return; w.group.add(g); if (!oob) w.dyn[x + ',' + y] = g; return; }
        staticProp(B, c, x, y, at, indoor, mh);
      });
      buildHouses(w, B, grid, mw, mh);
      B.build(w.group);
      return w;
    }
    function roundRect(x, a, b, w, h, r) { x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
    function disposeWorld(w) { for (const d of w.disp) d.dispose(); for (const c of w.group.children) if (c.isInstancedMesh) c.dispose && c.dispose(); }

    function tree(B, x, z, s, blossom, seed) {
      const r = i => hash(seed, i, 7);
      B.add(GEO.cyl8, 'std', '#7a4f2c', x, 0.22 * s, z, 0.085 * s, 0.44 * s, 0.085 * s);
      const greens = blossom ? ['#3d9648', '#47a052'] : ['#2f8a3a', '#2a7d35', '#34913f'], c1 = greens[Math.floor(r(1) * greens.length)];
      B.add(GEO.ico1, 'flat', c1, x, 0.78 * s, z, 0.55 * s, 0.46 * s, 0.55 * s, 0, r(2) * 6, 0);
      B.add(GEO.ico1, 'flat', blossom ? '#5cb464' : '#41a24a', x - 0.1 * s, 1.08 * s, z + 0.05 * s, 0.36 * s, 0.32 * s, 0.36 * s, 0, r(3) * 6, 0);
      B.add(GEO.ico1, 'flat', c1, x + 0.2 * s, 0.92 * s, z + 0.16 * s, 0.26 * s, 0.24 * s, 0.26 * s, 0, r(4) * 6, 0);
      if (blossom) for (let i = 0; i < 9; i++) {
        const a = r(10 + i) * PI * 2, th = 0.3 + r(20 + i) * 1.1;
        B.add(GEO.ico, 'flat', i % 3 ? '#ff9db5' : '#ffd6e0', x + Math.sin(th) * Math.cos(a) * 0.55 * s, (0.78 + Math.cos(th) * 0.46) * s, z + Math.sin(th) * Math.sin(a) * 0.55 * s, 0.09 * s, 0.09 * s, 0.09 * s, 0, a, 0);
      }
    }

    function staticProp(B, c, x, y, at, indoor, mh) {
      const h = (i) => hash(x, y, i), X = x + 0.5, Z = y + 0.5;
      switch (c) {
        case '.':
          if (h(1) < 0.3) for (let i = 0; i < 3; i++) B.add(GEO.cone6, 'flat', i ? '#4f9e3a' : '#62b448', X - 0.3 + h(2) * 0.6 + i * 0.05, 0.07, Z - 0.3 + h(3) * 0.6 + (i - 1) * 0.04, 0.03, 0.15 + i * 0.03, 0.03, (i - 1) * 0.3, 0, (i - 1) * 0.35, 0);
          if (h(4) < 0.06) B.add(GEO.sphLo, 'std', ['#ffffff', '#ffe066', '#ff9db5'][Math.floor(h(5) * 3)], X - 0.3 + h(6) * 0.6, 0.06, Z - 0.3 + h(7) * 0.6, 0.055, 0.04, 0.055, 0, 0, 0, 0);
          break;
        case 'T': tree(B, X + (h(1) - 0.5) * 0.24, Z + (h(2) - 0.5) * 0.2, 0.9 + h(3) * 0.28, false, x * 131 + y); break;
        case 'Y': tree(B, X, Z, 1.05, true, x * 131 + y); break;
        case 'B':
          for (let i = 0; i < 3; i++) {
            const px = x + 0.18 + h(i * 3) * 0.64, pz = y + 0.18 + h(i * 3 + 1) * 0.64, hh = 1.35 + h(i * 3 + 2) * 0.55;
            B.add(GEO.cyl8, 'std', i % 2 ? '#8fcf5a' : '#7cbd4b', px, hh / 2, pz, 0.065, hh, 0.065);
            for (let yy = 0.32; yy < hh - 0.1; yy += 0.38) B.add(GEO.cyl8, 'std', '#5f9a3c', px, yy, pz, 0.076, 0.035, 0.076, 0, 0, 0, 2);
            for (let k = 0; k < 3; k++) { const a = h(20 + i * 3 + k) * PI * 2; B.add(GEO.ico, 'flat', k ? '#5aa83f' : '#79c255', px + Math.cos(a) * 0.12, hh - 0.04 + k * 0.05, pz + Math.sin(a) * 0.12, 0.26, 0.06, 0.1, 0, a, 0.35); }
          }
          break;
        case '#': {
          const col = ['#9a6a3e', '#93653a', '#a0703f'][Math.floor(h(1) * 3)];
          B.add(GEO.box, 'std', col, X, 0.47, Z, 1, 0.94, 1);
          B.add(GEO.box, 'std', '#7a4f2a', X, 0.3, Z, 1.008, 0.05, 1.008, 0, 0, 0, 2);
          B.add(GEO.box, 'std', '#86592f', X, 0.62, Z, 1.008, 0.04, 1.008, 0, 0, 0, 2);
          B.add(GEO.box, 'std', '#66b44a', X, 0.97, Z, 1.0, 0.08, 1.0);
          if (h(2) < 0.35) B.add(GEO.dode, 'flat', '#8a5a32', X - 0.3 + h(3) * 0.6, 0.2 + h(4) * 0.5, y + 1.0, 0.12, 0.1, 0.06);
          break;
        }
        case 'o':
          B.add(GEO.dode, 'flat', '#9a9ca6', X, 0.2, Z, 0.42, 0.32, 0.38, 0, h(1) * 3, 0);
          B.add(GEO.dode, 'flat', '#868993', X + 0.28, 0.1, Z + 0.22, 0.16, 0.13, 0.15, 0, h(2) * 3, 0);
          break;
        case 'G':
          B.add(GEO.box, 'flat', '#8d9099', X, 0.3, Z - 0.1, 0.56, 0.56, 0.16);
          B.add(GEO.cyl, 'flat', '#8d9099', X, 0.58, Z - 0.1, 0.28, 0.16, 0.28, PI / 2, 0, 0);
          B.add(GEO.box, 'std', '#5d6068', X, 0.4, Z - 0.015, 0.22, 0.3, 0.01, 0, 0, 0, 2);
          B.add(GEO.sphLo, 'flat', '#7a5a3a', X, 0.02, Z + 0.22, 0.34, 0.1, 0.3, 0, 0, 0, 2);
          break;
        case 'L':
          B.add(GEO.box, 'std', '#8f887a', X, 0.05, Z, 0.3, 0.1, 0.3);
          B.add(GEO.cyl8, 'std', '#5a3a1e', X, 0.6, Z, 0.04, 1.1, 0.04);
          B.add(GEO.box, 'std', '#5a3a1e', X + 0.12, 1.12, Z, 0.3, 0.05, 0.05);
          B.add(GEO.sphLo, 'lamp', '#e23a2c', X + 0.24, 0.92, Z, 0.15, 0.17, 0.15);
          B.add(GEO.cyl8, 'std', '#ffd23a', X + 0.24, 1.08, Z, 0.08, 0.04, 0.08);
          B.add(GEO.cyl8, 'std', '#ffd23a', X + 0.24, 0.76, Z, 0.08, 0.04, 0.08);
          B.add(GEO.box, 'std', '#ffd23a', X + 0.24, 0.68, Z, 0.02, 0.1, 0.02);
          break;
        case 'f':
          B.add(GEO.box, 'std', '#8a5a2e', X, 0.28, Z, 0.09, 0.56, 0.09);
          B.add(GEO.box, 'std', '#c99a62', X, 0.22, Z, 1.0, 0.06, 0.05);
          B.add(GEO.box, 'std', '#c99a62', X, 0.42, Z, 1.0, 0.06, 0.05);
          break;
        case '=':
          for (let i = 0; i < 4; i++) B.add(GEO.box, 'std', i % 2 ? '#9a6a36' : '#ad7b42', X, 0.05, y + 0.135 + i * 0.245, 0.98, 0.07, 0.22);
          B.add(GEO.box, 'std', '#6b4423', x + 0.1, -0.04, Z, 0.08, 0.1, 1);
          B.add(GEO.box, 'std', '#6b4423', x + 0.9, -0.04, Z, 0.08, 0.1, 1);
          for (const s of [-1, 1]) {
            const n = at(x + s, y); if (n === '=') continue;
            const rx = X + s * 0.46;
            B.add(GEO.box, 'std', '#8a5a2e', rx, 0.25, y + 0.15, 0.07, 0.4, 0.07); B.add(GEO.box, 'std', '#8a5a2e', rx, 0.25, y + 0.85, 0.07, 0.4, 0.07);
            B.add(GEO.box, 'std', '#a8763e', rx, 0.43, Z, 0.07, 0.06, 1.0);
            B.add(GEO.cyl8, 'std', '#5a3a1e', rx, -0.3, Z, 0.06, 0.6, 0.06);
          }
          break;
        case 'W': case 'w': {
          const front = y === mh - 1, hgt = front ? 0.3 : (y <= 2 ? 2.0 : 1.7);
          const col = c === 'W' ? ['#7a4a2a', '#3a2416', '#5e3820'] : ['#4c4c5c', '#22222a', '#3a3a48'];
          B.add(GEO.box, 'std', col[0], X, hgt / 2, Z, 1, hgt, 1);
          B.add(GEO.box, 'std', col[1], X, hgt + 0.005, Z, 1.0, 0.012, 1.0, 0, 0, 0, 2);
          const s = at(x, y + 1);
          if (!front && s && !'Ww'.includes(s)) for (let yy = 0.3; yy < hgt; yy += 0.42) B.add(GEO.box, 'std', col[2], X, yy, y + 1.004, 1.0, 0.035, 0.01, 0, 0, 0, 2);
          break;
        }
        case 'c':
          B.add(GEO.box, 'std', '#8a5a2e', X, 0.25, Z, 1, 0.5, 0.7);
          B.add(GEO.box, 'std', '#b98450', X, 0.53, Z, 1.0, 0.06, 0.78);
          if (h(1) < 0.5) { B.add(GEO.cyl, 'std', h(2) < 0.5 ? '#d8c8a0' : '#5a86b8', X - 0.2 + h(3) * 0.4, 0.66, Z, 0.09, 0.2, 0.09); }
          break;
        case 'u':
          for (let i = 0; i < 4; i++) { const hh = 0.1 * (i + 1); B.add(GEO.box, 'std', ['#9a9aa6', '#8a8a96', '#7a7a86', '#6c6c78'][i], X, hh / 2, y + 0.2 + i * 0.2, 0.8, hh, 0.2); }
          break;
      }
    }

    function dynProp(c, x, y) {
      const g = new T3.Group(), X = x + 0.5, Z = y + 0.5, h = i => hash(x, y, i + 90);
      g.position.set(X, 0, Z);
      if (c === 'b') {
        part(g, GEO.ico1, '#2f8a3b', 0, 0.24, 0.02, 0.4, 0.3, 0.38, { flat: true });
        part(g, GEO.ico1, '#3a9a45', -0.18, 0.34, 0.06, 0.24, 0.22, 0.24, { flat: true });
        part(g, GEO.ico1, '#4caf50', 0.12, 0.42, -0.02, 0.22, 0.2, 0.22, { flat: true });
        for (let i = 0; i < 4; i++) { const a = h(i) * PI * 2; part(g, GEO.sphLo, '#e8402f', Math.cos(a) * 0.3, 0.22 + h(i + 5) * 0.25, Math.abs(Math.sin(a)) * 0.3, 0.04); }
        g.rotation.y = h(9) * PI;
      } else if (c === 's') {
        part(g, GEO.cyl, '#8a5a2e', 0, 0.09, 0, 0.18, 0.18, 0.18);
        part(g, GEO.cyl, '#d1a46a', 0, 0.185, 0, 0.16, 0.01, 0.16);
        part(g, GEO.ring, '#a87a40', 0, 0.19, 0, 0.09, 0.09, 0.09).rotation.x = PI / 2;
        for (let i = 0; i < 3; i++) { const a = i * 2.1 + h(1); part(g, GEO.box, '#7a4f2a', Math.cos(a) * 0.18, 0.03, Math.sin(a) * 0.18, 0.12, 0.05, 0.06).rotation.y = -a; }
      } else if (c === 'S') {
        part(g, GEO.box, '#141018', 0, 0.006, 0, 0.82, 0.012, 0.82, { noShadow: true });
        ['#8a8a96', '#6c6c78', '#4c4c56'].forEach((col, i) => part(g, GEO.box, col, 0, 0.014, 0.24 - i * 0.2, 0.66, 0.008, 0.14, { noShadow: true }));
        for (const [a, b, w, d] of [[0, -0.44, 1, 0.12], [0, 0.44, 1, 0.12], [-0.44, 0, 0.12, 1], [0.44, 0, 0.12, 1]]) part(g, GEO.box, '#9a9aa6', a, 0.05, b, w, 0.1, d);
      } else if (c === 'X') {
        // 石獅（原創造型）：面向南方
        const s = new T3.Group(); g.add(s); s.rotation.y = (x % 2 ? -0.25 : 0.25);
        const o = { flat: true };
        part(s, GEO.box, '#7d808a', 0, 0.11, 0, 0.84, 0.22, 0.84, o);
        part(s, GEO.box, '#9a9da7', 0, 0.42, -0.06, 0.5, 0.42, 0.56, o);
        for (const sx of [-1, 1]) { part(s, GEO.box, '#9a9da7', sx * 0.16, 0.32, 0.2, 0.14, 0.22, 0.14, o); part(s, GEO.sph, '#8d9099', sx * 0.16, 0.24, 0.29, 0.08, 0.05, 0.08, o); }
        part(s, GEO.ico1, '#8d9099', 0, 0.78, 0.06, 0.32, 0.3, 0.26, o);
        part(s, GEO.sph, '#a9acb5', 0, 0.8, 0.2, 0.22, 0.2, 0.18, o);
        part(s, GEO.sph, '#a9acb5', 0, 0.72, 0.36, 0.11, 0.08, 0.06, o);
        for (const sx of [-1, 1]) {
          part(s, GEO.sph, '#e23a2c', sx * 0.08, 0.86, 0.36, 0.035, 0.035, 0.02, { e: '#e23a2c', ei: 0.8 });
          part(s, GEO.sph, '#8d9099', sx * 0.19, 0.98, 0.12, 0.07, 0.06, 0.05, o);
        }
        part(s, GEO.box, '#44464d', 0, 0.68, 0.39, 0.12, 0.025, 0.02);
        part(s, GEO.ico1, '#9a9da7', 0, 0.62, -0.38, 0.12, 0.16, 0.1, o);
      } else return null;
      return g;
    }

    function buildHouses(w, B, grid, mw, mh) {
      const seen = new Set(), isH = (x, y) => x >= 0 && y >= 0 && x < mw && y < mh && 'RHD'.includes(grid[y][x]);
      for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
        if (!isH(x, y) || seen.has(x + ',' + y)) continue;
        let x0 = x, x1 = x, y0 = y, y1 = y; const st = [[x, y]]; seen.add(x + ',' + y);
        while (st.length) {
          const [a, b] = st.pop(); x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (a + dx) + ',' + (b + dy); if (isH(a + dx, b + dy) && !seen.has(k)) { seen.add(k); st.push([a + dx, b + dy]); } }
        }
        const Wd = x1 - x0 + 1, Dp = y1 - y0 + 1, cxh = x0 + Wd / 2, czh = y0 + Dp / 2, base = 0.18, wallH = 1.45, top = base + wallH, zf = y1 + 1 - 0.06;
        B.add(GEO.box, 'std', '#8f887a', cxh, base / 2, czh, Wd, base, Dp);
        B.add(GEO.box, 'std', '#efe3c2', cxh, base + wallH / 2, czh, Wd - 0.12, wallH, Dp - 0.12);
        for (const sx of [x0 + 0.06, x1 + 1 - 0.06]) for (const sz of [y0 + 0.06, y1 + 1 - 0.06]) B.add(GEO.box, 'std', '#7a4a2a', sx, base + wallH / 2, sz, 0.14, wallH, 0.14);
        B.add(GEO.box, 'std', '#7a4a2a', cxh, top - 0.06, zf + 0.01, Wd, 0.12, 0.1);
        B.add(GEO.box, 'std', '#7a4a2a', cxh, base + 0.05, zf + 0.01, Wd, 0.1, 0.1);
        // 屋頂（兩坡式，四角上翹）
        const hw = Dp / 2 + 0.3, rh = 1.05, len = Wd + 0.5;
        const sh = new T3.Shape(); sh.moveTo(-hw, 0); sh.lineTo(hw, 0); sh.lineTo(0, rh); sh.closePath();
        const rg = new T3.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false });
        const roof = new T3.Mesh(rg, M('#c0443a', { flat: true, r: 0.7 })); roof.rotation.y = PI / 2; roof.position.set(x0 - 0.25, top, czh); roof.castShadow = roof.receiveShadow = true; w.group.add(roof); w.disp.push(rg);
        const ang = Math.atan2(rh, hw);
        for (const s of [1, -1]) for (let i = 1; i <= 3; i++) {
          const t = i / 4; B.add(GEO.box, 'std', '#9a2e24', cxh, top + rh * t + 0.01, czh + s * hw * (1 - t), len, 0.035, 0.06, s * ang, 0, 0, 2);
        }
        B.add(GEO.box, 'std', '#7a241c', cxh, top + rh + 0.02, czh, len + 0.1, 0.1, 0.18);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add(GEO.cone, 'std', '#ffd23a', cxh + sx * (len / 2), top + 0.1, czh + sz * hw, 0.06, 0.22, 0.06, sz * 0.7, 0, -sx * 0.5);
        for (let x2 = x0; x2 <= x1; x2++) {
          const c = grid[y1][x2], X = x2 + 0.5;
          if (c === 'D') {
            B.add(GEO.box, 'std', '#5a3410', X, base + 0.55, zf + 0.02, 0.8, 1.1, 0.06);
            B.add(GEO.box, 'std', '#24140a', X, base + 0.5, zf + 0.04, 0.6, 0.95, 0.05);
            B.add(GEO.box, 'std', '#b8322a', X, base + 1.22, zf + 0.06, 0.62, 0.2, 0.04);
            B.add(GEO.box, 'std', '#9a948a', X, 0.04, zf + 0.2, 0.9, 0.08, 0.3);
          } else if ((x2 - x0) % 2 === 1 && grid[y1][x2 - 1] !== 'D' && grid[y1][x2 + 1] !== 'D') {
            B.add(GEO.box, 'std', '#7a4a2a', X, base + 0.82, zf + 0.02, 0.52, 0.52, 0.05);
            B.add(GEO.box, 'glass', '#6fa8e0', X, base + 0.82, zf + 0.04, 0.4, 0.4, 0.04);
            B.add(GEO.box, 'std', '#7a4a2a', X, base + 0.82, zf + 0.065, 0.04, 0.4, 0.02);
            B.add(GEO.box, 'std', '#7a4a2a', X, base + 0.82, zf + 0.065, 0.4, 0.04, 0.02);
          }
        }
      }
    }

    // ───────────── 角色模型 ─────────────
    function heroModel(k) {
      const g = new T3.Group(), P = {};
      const C = k === 0
        ? { fur: '#7a4418', skin: '#f6c89a', band: '#ffd23a', top: '#d8342c', sash: '#ffd23a', pants: '#8a2a1e', shoe: '#3a2416', eye: '#1a1208', arm: '#7a4418' }
        : { hair: '#27408f', skin: '#fbd9b5', band: '#ff8a5c', top: '#2bb3a3', sash: '#f25c8a', pants: '#1f8a7e', shoe: '#f4f4f4', eye: '#14204a', arm: '#2bb3a3' };
      const body = P.body = grp(g, 0, 0, 0, 'body');
      for (const s of [-1, 1]) {
        const leg = grp(body, 0.085 * s, 0.2, 0); P[s < 0 ? 'legR' : 'legL'] = leg;
        part(leg, GEO.cyl, C.pants, 0, -0.07, 0, 0.06, 0.14, 0.06);
        part(leg, GEO.sph, C.shoe, 0, -0.16, 0.03, 0.075, 0.055, 0.1);
      }
      if (k === 0) {
        part(body, taper(0.78), C.top, 0, 0.35, 0, 0.19, 0.3, 0.17);
        part(body, GEO.torus, C.sash, 0, 0.27, 0, 0.19, 0.17, 0.3).rotation.x = PI / 2;
        part(body, GEO.sph, C.sash, 0.07, 0.25, 0.17, 0.045);
        part(body, GEO.box, C.sash, 0.09, 0.17, 0.17, 0.04, 0.12, 0.02);
        const tail = new T3.CatmullRomCurve3([[0, 0.27, -0.14], [0.04, 0.27, -0.32], [0.09, 0.45, -0.42], [0.04, 0.64, -0.38], [-0.05, 0.68, -0.28]].map(a => new T3.Vector3(a[0], a[1], a[2])));
        const tm = new T3.Mesh(new T3.TubeGeometry(tail, 24, 0.03, 6, false), M(C.fur)); tm.castShadow = true; body.add(tm); P.tail = tm;
      } else {
        part(body, taper(0.45), C.top, 0, 0.25, 0, 0.29, 0.38, 0.27);
        part(body, taper(0.8), C.top, 0, 0.47, 0, 0.16, 0.16, 0.14);
        part(body, GEO.torus, C.sash, 0, 0.41, 0, 0.16, 0.16, 0.5).rotation.x = PI / 2;
        part(body, GEO.box, C.sash, -0.05, 0.3, -0.17, 0.04, 0.22, 0.02).rotation.z = 0.15;
        part(body, GEO.box, C.sash, 0.05, 0.3, -0.17, 0.04, 0.22, 0.02).rotation.z = -0.15;
        part(body, GEO.cyl, C.hair, 0, 0.52, -0.13, 0.14, 0.34, 0.08);
      }
      for (const s of [-1, 1]) {
        const arm = grp(body, 0.2 * s, 0.47, 0); P[s < 0 ? 'armR' : 'armL'] = arm; arm.rotation.z = s * 0.15;
        part(arm, k ? taper(0.6) : GEO.cyl, C.arm, 0, -0.1, 0, k ? 0.065 : 0.05, 0.2, k ? 0.065 : 0.05);
        part(arm, GEO.sph, k ? C.skin : C.fur, 0, -0.21, 0, 0.055);
      }
      const head = P.head = grp(body, 0, 0.73, 0, 'head');
      if (k === 0) {
        part(head, GEO.sph, C.fur, 0, 0, 0, 0.27, 0.26, 0.26);
        part(head, GEO.sph, C.skin, 0, -0.03, 0.12, 0.2, 0.18, 0.16);
        part(head, GEO.sph, C.skin, 0, -0.09, 0.22, 0.11, 0.07, 0.08);
        for (const s of [-1, 1]) {
          part(head, GEO.sph, C.eye, s * 0.075, 0.0, 0.255, 0.035, 0.05, 0.025);
          part(head, GEO.sph, '#ffffff', s * 0.065, 0.018, 0.278, 0.012, 0.012, 0.008, { noShadow: true });
          part(head, GEO.sph, C.skin, s * 0.27, -0.01, 0.02, 0.07, 0.08, 0.05);
        }
        part(head, GEO.sph, '#5a2e1a', 0, -0.065, 0.3, 0.022, 0.015, 0.015);
        part(head, GEO.box, '#a8432e', 0, -0.12, 0.285, 0.06, 0.012, 0.01);
        part(head, GEO.torus, C.band, 0, 0.12, 0, 0.238, 0.238, 0.14, { m: 0.4, r: 0.4 }).rotation.x = PI / 2;
        part(head, GEO.sph, C.band, 0, 0.13, 0.235, 0.035, 0.035, 0.022, { m: 0.4, r: 0.4 });
        part(head, GEO.cone, C.fur, 0.02, 0.29, 0.02, 0.07, 0.13, 0.07).rotation.z = -0.3;
      } else {
        part(head, GEO.sph, C.skin, 0, 0, 0, 0.24, 0.23, 0.23);
        part(head, GEO.sph, C.hair, 0, 0.03, -0.05, 0.255, 0.25, 0.23);
        part(head, GEO.cap, C.hair, 0, 0.0, 0.0, 0.25, 0.25, 0.25).rotation.x = 0.38;
        for (const s of [-1, 1]) {
          part(head, GEO.sph, C.hair, s * 0.17, 0.2, -0.04, 0.09);
          part(head, GEO.sph, C.sash, s * 0.12, 0.15, 0.03, 0.035);
          part(head, GEO.sph, C.eye, s * 0.08, -0.01, 0.205, 0.035, 0.05, 0.02);
          part(head, GEO.sph, '#ffffff', s * 0.07, 0.008, 0.222, 0.012, 0.012, 0.006, { noShadow: true });
          part(head, GEO.sph, '#f59ab0', s * 0.13, -0.07, 0.175, 0.03, 0.018, 0.012, { noShadow: true });
          part(head, GEO.cyl, C.hair, s * 0.2, -0.12, 0.02, 0.04, 0.22, 0.04);
        }
        part(head, GEO.box, '#c0506a', 0, -0.1, 0.21, 0.035, 0.01, 0.01);
      }
      // 武器：平時背在背上，攻擊時換到揮擊用的那一把
      function weapon(parent) {
        const wg = grp(parent);
        if (k === 0) {
          part(wg, GEO.cyl, '#d8342c', 0, 0.55, 0, 0.03, 1.0, 0.03);
          part(wg, GEO.cyl, '#ffd23a', 0, 0.06, 0, 0.042, 0.12, 0.042, { m: 0.4, r: 0.35 });
          part(wg, GEO.cyl, '#ffd23a', 0, 1.04, 0, 0.042, 0.12, 0.042, { m: 0.4, r: 0.35 });
        } else {
          part(wg, GEO.cyl, '#b8322a', 0, 0.08, 0, 0.022, 0.16, 0.022);
          part(wg, GEO.box, '#ffd23a', 0, 0.17, 0, 0.14, 0.03, 0.05, { m: 0.4, r: 0.35 });
          part(wg, GEO.box, '#e4ecf4', 0, 0.45, 0, 0.05, 0.52, 0.016, { m: 0.6, r: 0.25 });
          part(wg, GEO.cone, '#e4ecf4', 0, 0.74, 0, 0.025, 0.07, 0.008, { m: 0.6, r: 0.25 });
          part(wg, GEO.sph, '#f25c8a', 0, -0.04, 0, 0.03);
        }
        return wg;
      }
      const back = P.wBack = grp(body, 0, 0.42, -0.2);
      const bw = weapon(back); bw.scale.setScalar(k ? 0.9 : 0.75); bw.rotation.z = k ? 2.6 : 0.8; bw.position.set(k ? 0.14 : 0.3, k ? 0.18 : -0.26, 0);
      const sw = P.wSwing = grp(body, 0, 0.4, 0); sw.visible = false;
      const iw = weapon(sw); iw.rotation.x = PI / 2; iw.position.z = 0.05;
      // 竹釣竿：釣魚時才出現，握在右手往前上方伸出；rodTip 是釣線的起點
      const rod = P.rod = grp(body, -0.2, 0.3, 0.12); rod.rotation.x = 0.85; rod.visible = false;
      part(rod, GEO.cyl, '#5a3a1e', 0, 0.1, 0, 0.026, 0.24, 0.026);
      part(rod, GEO.cyl, '#c9a24a', 0, 0.78, 0, 0.014, 1.14, 0.014);
      for (let y = 0.4; y < 1.3; y += 0.28) part(rod, GEO.cyl, '#a8823a', 0, y, 0, 0.019, 0.025, 0.019);
      const rl = part(rod, GEO.cyl, '#3a3a44', 0.035, 0.18, 0, 0.045, 0.03, 0.045); rl.rotation.z = PI / 2;
      P.rodTip = grp(rod, 0, 1.35, 0);
      g.userData.P = P; g.userData.k = k; g.userData.yaw = 0;
      return g;
    }
    function animHero(m, a) {
      const P = m.userData.P, moving = a.walk > 0, ph = a.walk * PI / 2, sw = moving ? Math.sin(ph) : 0;
      P.legL.rotation.x = sw * 0.7; P.legR.rotation.x = -sw * 0.7;
      P.armL.rotation.x = -sw * 0.6; P.armR.rotation.x = sw * 0.6; P.armR.rotation.y = 0;
      P.body.position.y = moving ? Math.abs(Math.sin(ph)) * 0.04 : Math.sin(a.t * 2.5) * 0.008;
      P.head.rotation.z = moving ? Math.sin(ph) * 0.05 : 0;
      P.body.rotation.y = 0;
      if (a.atk > 0) {
        const k = 1 - a.atk / 0.3, e = 1 - Math.pow(1 - Math.min(1, k / 0.55), 3);
        P.wSwing.visible = true; P.wBack.visible = false;
        P.wSwing.rotation.y = -1.75 + 3.5 * e; P.armR.rotation.x = -1.35; P.armR.rotation.y = -0.6 + 1.6 * e;
        P.body.rotation.y = -0.35 + 0.7 * e;
      } else { P.wSwing.visible = false; P.wBack.visible = true; }
      if (P.tail) P.tail.rotation.y = Math.sin(a.t * 3) * 0.12;
      // 釣魚姿勢：拿竿（收線時身體後仰、會被魚拉得晃動）；釣到時雙手把魚舉過頭
      P.rod.visible = !!a.fish && a.fish !== 'caught'; P.body.rotation.x = 0;
      if (a.fish === 'caught') { P.armL.rotation.x = P.armR.rotation.x = -2.9; P.armL.rotation.z = 0.35; P.armR.rotation.z = -0.35; }
      else {
        P.armL.rotation.z = 0.15; P.armR.rotation.z = -0.15;
        if (a.fish) {
          P.armR.rotation.x = -0.95; P.armL.rotation.x = -0.7;
          if (a.fish === 'reel') { P.body.rotation.x = -0.14 + (a.strug ? Math.sin(a.t * 40) * 0.05 : 0); P.rod.rotation.x = 0.55 + (a.strug ? Math.sin(a.t * 33) * 0.12 : 0); }
          else P.rod.rotation.x = a.fish === 'bite' ? 0.7 : 0.85;
        }
      }
    }

    function npcModel(kind) {
      const cfg = {
        elder: { robe: '#e8b923', trim: '#b8322a', hat: '#b8322a' },
        villager: { robe: '#3f6fb5', trim: '#f4f4f4', hat: '#2a1a10' },
        owner: { robe: '#b8322a', trim: '#ffd23a', hat: '#1f5e2a' },
        fisher: { robe: '#8a6a44', trim: '#3a6a8a', hat: '#d8b060' }
      }[kind];
      const g = new T3.Group(), body = grp(g, 0, 0, 0, 'body');
      part(body, taper(0.5), cfg.robe, 0, 0.27, 0, 0.27, 0.5, 0.25);
      part(body, GEO.torus, cfg.trim, 0, 0.05, 0, 0.265, 0.25, 0.5).rotation.x = PI / 2;
      part(body, GEO.torus, cfg.trim, 0, 0.36, 0, 0.18, 0.17, 0.4).rotation.x = PI / 2;
      for (const s of [-1, 1]) { const a = part(body, GEO.cyl, cfg.robe, s * 0.14, 0.4, 0.07, 0.065, 0.2, 0.065); a.rotation.x = -0.9; a.rotation.z = -s * 0.3; part(body, GEO.sph, '#f6c89a', s * 0.07, 0.34, 0.17, 0.05); }
      const head = grp(body, 0, 0.68, 0, 'head');
      part(head, GEO.sph, '#f6c89a', 0, 0, 0, 0.21, 0.2, 0.2);
      for (const s of [-1, 1]) part(head, GEO.sph, '#1a1208', s * 0.07, 0.01, 0.185, 0.025, 0.035, 0.015);
      if (kind === 'elder') {
        part(head, GEO.cyl, cfg.hat, 0, 0.16, -0.01, 0.17, 0.12, 0.17);
        part(head, GEO.torus, '#ffd23a', 0, 0.11, -0.01, 0.18, 0.18, 0.2).rotation.x = PI / 2;
        part(head, GEO.sph, '#ffd23a', 0, 0.24, -0.01, 0.045);
        const bd = part(head, GEO.cone, '#f4f4f4', 0, -0.2, 0.12, 0.13, 0.3, 0.08); bd.rotation.x = PI;
        for (const s of [-1, 1]) { part(head, GEO.sph, '#f4f4f4', s * 0.06, -0.07, 0.18, 0.06, 0.025, 0.03); part(head, GEO.sph, '#f4f4f4', s * 0.075, 0.06, 0.18, 0.04, 0.015, 0.015); }
        part(body, GEO.cyl, '#8a5a2e', -0.27, 0.5, 0.06, 0.025, 1.0, 0.025);
        part(body, GEO.sph, '#e8a23a', -0.27, 1.04, 0.06, 0.07); part(body, GEO.sph, '#e8a23a', -0.27, 0.95, 0.06, 0.09);
      } else if (kind === 'fisher') {
        // 老漁翁：斗笠、白鬍子、背著魚簍、手拿釣竿
        part(head, GEO.cone, cfg.hat, 0, 0.2, 0, 0.36, 0.2, 0.36, { flat: true });
        part(head, GEO.cyl, '#b8904a', 0, 0.1, 0, 0.37, 0.02, 0.37);
        const bd = part(head, GEO.cone, '#f4f4f4', 0, -0.17, 0.12, 0.1, 0.22, 0.07); bd.rotation.x = PI;
        for (const s of [-1, 1]) part(head, GEO.sph, '#f4f4f4', s * 0.06, -0.06, 0.18, 0.055, 0.022, 0.03);
        part(body, taper(1.25), '#b8904a', 0, 0.42, -0.24, 0.13, 0.26, 0.11, { flat: true });
        part(body, GEO.torus, '#8a6a3a', 0, 0.55, -0.24, 0.13, 0.11, 0.3).rotation.x = PI / 2;
        const rd = part(body, GEO.cyl, '#c9a24a', -0.24, 0.75, 0.15, 0.014, 1.2, 0.014); rd.rotation.x = 0.5;
      } else if (kind === 'villager') {
        part(head, GEO.cap, cfg.hat, 0, 0.0, -0.01, 0.215, 0.215, 0.215).rotation.x = 0.3;
        part(head, GEO.sph, cfg.hat, 0, 0.2, -0.05, 0.07);
        part(head, GEO.box, '#a8432e', 0, -0.08, 0.19, 0.05, 0.01, 0.01);
      } else {
        part(head, GEO.cyl, cfg.hat, 0, 0.17, 0, 0.16, 0.1, 0.16);
        part(head, GEO.cyl, cfg.hat, 0, 0.12, 0, 0.27, 0.025, 0.27);
        part(head, GEO.box, '#a8432e', 0, -0.08, 0.19, 0.05, 0.01, 0.01);
        part(body, GEO.box, '#f4f4f4', 0, 0.2, 0.2, 0.22, 0.28, 0.02).rotation.x = -0.2;
      }
      return g;
    }
    function signModel() {
      const g = new T3.Group();
      part(g, GEO.cyl8, '#6b4423', 0, 0.3, 0, 0.045, 0.6, 0.045);
      part(g, GEO.box, '#8a5a2e', 0, 0.66, 0, 0.84, 0.52, 0.07);
      const face = new T3.Mesh(GEO.plane, texMat(signTex)); face.scale.set(0.78, 0.46, 1); face.position.set(0, 0.66, 0.037); g.add(face);
      part(g, GEO.box, '#6b4423', 0, 0.94, 0, 0.9, 0.05, 0.1);
      return g;
    }
    function chestModel() {
      const g = new T3.Group();
      part(g, GEO.box, '#9a5a22', 0, 0.2, 0, 0.7, 0.36, 0.5);
      for (const s of [-1, 1]) part(g, GEO.box, '#ffd23a', s * 0.27, 0.2, 0, 0.06, 0.37, 0.51, { m: 0.4, r: 0.4 });
      const lid = grp(g, 0, 0.38, -0.25, 'lid');
      const lb = part(lid, GEO.cyl, '#c07a30', 0, 0, 0.25, 0.25, 0.7, 0.25); lb.rotation.z = PI / 2; lb.scale.set(0.15, 0.7, 0.25);
      for (const s of [-1, 1]) { const b = part(lid, GEO.cyl, '#ffd23a', s * 0.27, 0, 0.25, 0.26, 0.06, 0.17, { m: 0.4, r: 0.4 }); b.rotation.z = PI / 2; b.scale.set(0.16, 0.06, 0.26); }
      part(lid, GEO.box, '#ffd23a', 0, -0.03, 0.51, 0.1, 0.12, 0.03, { m: 0.5, r: 0.3 });
      part(g, GEO.box, '#2a1404', 0, 0.37, 0, 0.62, 0.02, 0.42, { noShadow: true });
      return g;
    }
    function ghostModel() {
      const g = new T3.Group(), pts = [];
      for (const [r, y] of [[0, 1.0], [0.18, 0.98], [0.3, 0.9], [0.38, 0.75], [0.41, 0.55], [0.42, 0.35], [0.45, 0.18], [0.5, 0.04], [0.46, 0.0]]) pts.push(new T3.Vector2(r * 0.8, y * 0.8));
      const lg = new T3.LatheGeometry(pts, 18), pos = lg.attributes.position;
      for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y < 0.08) { const a = Math.atan2(pos.getZ(i), pos.getX(i)); pos.setY(i, y + Math.sin(a * 6) * 0.04); } }
      lg.computeVertexNormals();
      const b = new T3.Mesh(lg, M('#f2f4ff', { e: '#9aa4e0', ei: 0.35, op: 0.88, ds: true, r: 0.5 })); b.name = 'skirt'; b.castShadow = true; g.add(b);
      for (const s of [-1, 1]) { part(g, GEO.sph, '#27284a', s * 0.1, 0.5, 0.27, 0.05, 0.075, 0.03); part(g, GEO.sph, '#f2f4ff', s * 0.36, 0.34, 0.06, 0.08, 0.06, 0.08, { e: '#9aa4e0', ei: 0.35, op: 0.88 }); }
      part(g, GEO.sph, '#e2586a', 0, 0.38, 0.3, 0.05, 0.025, 0.02);
      return g;
    }
    function archerModel() {
      const g = new T3.Group();
      for (const s of [-1, 1]) part(g, GEO.box, '#2a1a10', s * 0.09, 0.08, 0, 0.1, 0.16, 0.14);
      part(g, taper(0.8), '#3b4f9a', 0, 0.33, 0, 0.2, 0.32, 0.17);
      part(g, GEO.torus, '#f2a23a', 0, 0.24, 0, 0.19, 0.18, 0.5).rotation.x = PI / 2;
      part(g, GEO.sph, '#c9503c', 0, 0.68, 0, 0.23, 0.22, 0.22);
      for (const s of [-1, 1]) {
        const h = part(g, GEO.cone, '#f4e0a0', s * 0.13, 0.9, -0.02, 0.05, 0.16, 0.05); h.rotation.z = -s * 0.5;
        part(g, GEO.sph, '#ffffff', s * 0.08, 0.72, 0.18, 0.06, 0.06, 0.04); part(g, GEO.sph, '#111111', s * 0.08, 0.72, 0.215, 0.03, 0.03, 0.015);
      }
      part(g, GEO.box, '#5a1a10', 0, 0.58, 0.2, 0.14, 0.03, 0.02);
      for (const s of [-1, 1]) part(g, GEO.cone, '#ffffff', s * 0.05, 0.6, 0.2, 0.015, 0.05, 0.015).rotation.x = PI;
      const bow = part(g, new T3.TorusGeometry(0.32, 0.022, 6, 18, PI), '#7a4a1e', 0, 0.45, 0.24, 1);
      bow.rotation.z = -PI / 2; bow.rotation.y = -PI / 2;
      part(g, GEO.cyl, '#e8e8e8', 0, 0.45, 0.24, 0.006, 0.64, 0.006, { noShadow: true });
      const qv = part(g, GEO.cyl, '#8a5a2e', 0.0, 0.48, -0.2, 0.07, 0.36, 0.07); qv.rotation.x = 0.3;
      part(g, GEO.cone, '#f4f4f4', 0.0, 0.7, -0.26, 0.06, 0.1, 0.06);
      return g;
    }
    function turretModel() {
      const g = new T3.Group(), rise = grp(g, 0, -1.1, 0, 'rise'), o = { r: 0.5 };
      [[0.18, 0.16], [0.42, 0.15], [0.64, 0.14]].forEach(([y, r], i) => { part(rise, GEO.sph, '#7d4fd0', 0, y, 0.02 * i, r, r, r, o); part(rise, GEO.sph, '#c9a8f0', 0, y, 0.06 + 0.02 * i, r * 0.72, r * 0.85, r * 0.72, o); });
      const head = grp(rise, 0, 0.88, 0.05, 'head');
      part(head, GEO.sph, '#7d4fd0', 0, 0, 0, 0.25, 0.21, 0.26, o);
      part(head, GEO.sph, '#8d5fe0', 0, -0.04, 0.2, 0.15, 0.1, 0.14, o);
      for (const s of [-1, 1]) {
        part(head, GEO.sph, '#fff36a', s * 0.11, 0.06, 0.18, 0.06, 0.06, 0.04, { e: '#fff36a', ei: 0.6 });
        part(head, GEO.sph, '#111111', s * 0.11, 0.06, 0.215, 0.025, 0.035, 0.01);
        const hn = part(head, GEO.cone, '#ffd23a', s * 0.12, 0.24, -0.04, 0.035, 0.18, 0.035, { m: 0.3, r: 0.4 }); hn.rotation.z = -s * 0.35; hn.rotation.x = -0.4;
      }
      part(head, GEO.box, '#3a1f6a', 0, -0.09, 0.3, 0.14, 0.02, 0.03);
      part(head, GEO.cone, '#6a3fb0', 0, 0.12, -0.24, 0.08, 0.22, 0.04).rotation.x = -1.0;
      const rip = part(g, GEO.ring, '#d8ecff', 0, -0.16, 0, 0.42, 0.42, 0.42, { basic: true, op: 0.7 }); rip.rotation.x = PI / 2; rip.name = 'ripple'; rip.castShadow = false;
      return g;
    }
    function heartGeo() {
      const s = new T3.Shape();
      s.moveTo(5, 5); s.bezierCurveTo(5, 5, 4, 0, 0, 0); s.bezierCurveTo(-6, 0, -6, 7, -6, 7); s.bezierCurveTo(-6, 11, -3, 15.4, 5, 19);
      s.bezierCurveTo(12, 15.4, 16, 11, 16, 7); s.bezierCurveTo(16, 7, 16, 0, 10, 0); s.bezierCurveTo(7, 0, 5, 5, 5, 5);
      const g = new T3.ExtrudeGeometry(s, { depth: 3, bevelEnabled: true, bevelThickness: 2, bevelSize: 1.5, bevelSegments: 3, curveSegments: 16 });
      g.center(); g.rotateZ(PI); g.scale(0.045, 0.045, 0.045); return g;
    }
    let HEART_GEO = null;
    function pickModel(kind) {
      const g = new T3.Group();
      if (kind === 'coin') {
        const c = part(g, GEO.cyl, '#ffd23a', 0, 0.12, 0, 0.12, 0.035, 0.12, { m: 0.6, r: 0.3, e: '#8a5a08', ei: 0.3 }); c.rotation.x = PI / 2;
        const h = part(g, GEO.box, '#8a5a08', 0, 0.12, 0, 0.05, 0.05, 0.045); h.rotation.z = PI / 4;
      } else if (kind === 'hpick') {
        HEART_GEO = HEART_GEO || heartGeo();
        part(g, HEART_GEO, '#e8283a', 0, 0.14, 0, 0.26, 0.26, 0.26, { r: 0.35, e: '#600010', ei: 0.4 });
      } else if (kind === 'tal') {
        const m = new T3.Mesh(GEO.box, [M('#d99a12'), M('#d99a12'), M('#d99a12'), M('#d99a12'), texMat(talTex), texMat(talTex)]);
        m.scale.set(0.17, 0.26, 0.01); m.position.y = 0.15; m.castShadow = true; g.add(m);
      } else if (kind === 'pill') {
        part(g, GEO.sph, '#e8402f', 0, 0.12, 0, 0.1, 0.11, 0.1, { r: 0.3 });
        part(g, GEO.torus, '#ffd23a', 0, 0.12, 0, 0.1, 0.1, 0.25, { m: 0.4 }).rotation.x = PI / 2;
        part(g, GEO.cyl, '#8a5a2e', 0, 0.24, 0, 0.025, 0.05, 0.025);
      } else if (kind === 'orb') {
        part(g, GEO.sph, '#b07cf0', 0, 0.13, 0, 0.1, 0.1, 0.1, { e: '#8a4fd8', ei: 0.9 });
        part(g, GEO.sph, '#d8c0ff', 0, 0.13, 0, 0.15, 0.15, 0.15, { op: 0.35, e: '#8a4fd8', ei: 0.5 });
      } else if (kind === 'token') {
        const m = new T3.Mesh(GEO.box, [M('#ffd23a'), M('#ffd23a'), M('#ffd23a'), M('#ffd23a'), texMat(tokenTex), texMat(tokenTex)]);
        m.scale.set(0.36, 0.5, 0.05); m.position.y = 0.25; g.add(m);
      } else if (kind === 'heart0' || kind === 'heart2') {
        HEART_GEO = HEART_GEO || heartGeo();
        part(g, HEART_GEO, kind === 'heart2' ? '#e8283a' : '#3a2a44', 0, 0, 0, 1, 1, 1, { r: 0.35, e: kind === 'heart2' ? '#600010' : '#000000', ei: 0.4 });
      }
      return g;
    }
    // 魚（側面沿 x 軸，頭朝 +x）；草鞋和河蚌是特殊造型
    function fishModel(id) {
      const F = G.fish[id], g = new T3.Group(), c0 = F.col[0], c1 = F.col[1], fin = F.fin || c0;
      if (id === 'sandal') {
        part(g, GEO.box, c0, 0, 0.03, 0, 0.52, 0.05, 0.2, { flat: true });
        for (const x of [-0.12, 0.1]) { const s = part(g, GEO.torus, c1, x, 0.06, 0, 0.09, 0.09, 0.35); s.rotation.y = PI / 2; }
        part(g, GEO.box, c1, 0.2, 0.07, 0, 0.04, 0.06, 0.12);
        return g;
      }
      if (id === 'clam') {
        part(g, GEO.sph, c0, 0, 0.05, 0, 0.22, 0.08, 0.18, { r: 0.5 });
        const top = part(g, GEO.sph, c0, -0.03, 0.1, 0, 0.22, 0.08, 0.18, { r: 0.5 }); top.rotation.z = 0.45;
        for (const z of [-0.1, 0, 0.1]) part(g, GEO.box, c1, -0.02, 0.15, z, 0.2, 0.012, 0.012);
        part(g, GEO.sph, '#ffffff', 0.08, 0.08, 0, 0.05, 0.05, 0.05, { r: 0.15, m: 0.3, e: '#ffffff', ei: 0.2 });
        return g;
      }
      const shiny = { r: 0.4, m: id === 'redscale' || id === 'goldfish' ? 0.3 : 0.1 };
      part(g, GEO.sph, c0, 0, 0, 0, 0.3, 0.14, 0.095, shiny);
      part(g, GEO.sph, c1, 0.02, -0.05, 0, 0.25, 0.08, 0.088, shiny);
      const tail = part(g, GEO.cone, fin, -0.38, 0, 0, 0.13, 0.17, 0.025); tail.rotation.z = -PI / 2;
      part(g, GEO.cone, fin, -0.02, 0.15, 0, 0.09, 0.12, 0.015);
      for (const s of [-1, 1]) {
        const pf = part(g, GEO.cone, fin, 0.08, -0.07, s * 0.07, 0.04, 0.09, 0.01); pf.rotation.x = s * 0.9;
        part(g, GEO.sph, '#ffffff', 0.2, 0.035, s * 0.065, 0.032, 0.032, 0.02);
        part(g, GEO.sph, '#111111', 0.212, 0.035, s * 0.078, 0.018, 0.018, 0.01);
      }
      if (id === 'koi') for (const [x, y, s] of [[0.08, 0.08, 0.1], [-0.1, 0.07, 0.09], [0.2, 0.06, 0.05]]) part(g, GEO.sph, c1, x, y, 0, s, s * 0.55, 0.09);
      if (id === 'catfish') for (const s of [-1, 1]) for (const a of [0.3, -0.2]) { const w = part(g, GEO.cyl, '#2a2420', 0.34, -0.03, s * 0.05, 0.006, 0.2, 0.006); w.rotation.z = -PI / 2 + a; w.rotation.y = s * 0.5; }
      if (id === 'redscale') part(g, GEO.cone, fin, -0.02, 0.17, 0, 0.12, 0.15, 0.02, shiny);
      part(g, GEO.box, '#5a2a2a', 0.29, -0.02, 0, 0.02, 0.012, 0.05);
      return g;
    }
    function shotModel(kind) {
      const g = new T3.Group();
      if (kind === 'fire') {
        part(g, GEO.sph, '#ffb020', 0, 0, 0, 0.15, 0.15, 0.15, { basic: true });
        part(g, GEO.sph, '#f2601c', 0, 0, 0, 0.21, 0.21, 0.21, { basic: true, op: 0.5, add: true });
        part(g, GEO.sph, '#fff6c0', 0, 0, 0, 0.08, 0.08, 0.08, { basic: true });
      } else if (kind === 'bolt') {
        part(g, GEO.sph, '#7fd0ff', 0, 0, 0, 0.14, 0.14, 0.14, { basic: true });
        part(g, GEO.sph, '#2f8fe8', 0, 0, 0, 0.22, 0.22, 0.22, { basic: true, op: 0.5, add: true });
        part(g, GEO.sph, '#ffffff', 0, 0, 0, 0.07, 0.07, 0.07, { basic: true });
      } else {
        const s = part(g, GEO.cyl8, '#7a4a1e', 0, 0, 0, 0.015, 0.6, 0.015); s.rotation.z = PI / 2;
        const h = part(g, GEO.cone, '#d0d4dc', 0.33, 0, 0, 0.04, 0.1, 0.04, { m: 0.5 }); h.rotation.z = -PI / 2;
        for (const s2 of [-1, 1]) part(g, GEO.box, '#f4f4f4', -0.27, s2 * 0.025, 0, 0.1, 0.03, 0.01);
      }
      return g;
    }
    function fxModel(kind) {
      const g = new T3.Group(), mat = new T3.MeshBasicMaterial({ color: kind === 'puff' ? '#ffffff' : kind === 'spark' ? '#fff3a0' : '#5cbf55', transparent: true, side: T3.DoubleSide, fog: false });
      const n = kind === 'puff' ? 6 : kind === 'spark' ? 6 : 7, geo = kind === 'puff' ? GEO.sphLo : kind === 'spark' ? GEO.oct : GEO.plane;
      for (let i = 0; i < n; i++) g.add(new T3.Mesh(geo, mat));
      g.userData.mat = mat; g.userData.kind = kind;
      return g;
    }
    // 月牙斬、旋風棍
    const slashGrp = grp(playerLayer), arcGeo = new T3.RingGeometry(0.42, 0.85, 28, 1, -1.15, 2.3), arcGeo2 = new T3.RingGeometry(0.72, 0.85, 28, 1, -1.15, 2.3);
    const slashMat = new T3.MeshBasicMaterial({ color: '#ffd860', transparent: true, side: T3.DoubleSide, blending: T3.AdditiveBlending, depthWrite: false, fog: false });
    const slashMat2 = new T3.MeshBasicMaterial({ color: '#fffbe0', transparent: true, side: T3.DoubleSide, blending: T3.AdditiveBlending, depthWrite: false, fog: false });
    const slashArc = new T3.Mesh(arcGeo, slashMat), slashEdge = new T3.Mesh(arcGeo2, slashMat2);
    slashArc.rotation.x = slashEdge.rotation.x = -PI / 2; slashGrp.add(slashArc); slashGrp.add(slashEdge);
    const spinGrp = grp(playerLayer);
    for (let i = 0; i < 2; i++) { const a = new T3.Mesh(arcGeo, slashMat), b = new T3.Mesh(arcGeo2, slashMat2); a.rotation.x = b.rotation.x = -PI / 2; a.rotation.z = b.rotation.z = i * PI; a.scale.setScalar(1.35); b.scale.setScalar(1.35); spinGrp.add(a); spinGrp.add(b); }

    // 主角（每位一個）：放進圖層 1，並使用專屬材質，才能分開控制剪影那幾次繪製
    function asPlayer(m) {
      const cache = new Map();
      m.traverse(o => {
        o.layers.enable(1);
        if (!o.isMesh) return;
        const src = o.material; if (!cache.has(src)) { const c = src.clone(); cache.set(src, c); playerMats.add(c); }
        o.material = cache.get(src);
      });
      return m;
    }
    const players = [asPlayer(heroModel(0)), asPlayer(heroModel(1))];
    players.forEach(p => { p.scale.setScalar(1.15); playerLayer.add(p); });

    // ───────────── 每幀同步 ─────────────
    let world = null, titleWorld = null, last = performance.now(), clock = 0;
    function tick() { const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt; return dt; }
    function setWorld(w) {
      if (worldHolder.children[0] === w.group) return;
      worldHolder.clear(); worldHolder.add(w.group);
    }
    let envMode = null;
    const BG = { in: new T3.Color('#0c0a12'), out: new T3.Color('#9ccbe8'), sel: new T3.Color('#141032') }, FOG = new T3.Fog('#9ccbe8', 34, 62);
    function applyEnv(indoor) {
      const mode = indoor === 'sel' ? 'sel' : indoor ? 'in' : 'out';
      if (mode === envMode) return; envMode = mode;
      if (mode === 'sel') { scene.background = BG.sel; scene.fog = null; hemi.intensity = 0.6; sun.intensity = 1.0; lamp.intensity = 0; return; }
      if (indoor) {
        scene.background = BG.in; scene.fog = null;
        hemi.intensity = 0.55; sun.intensity = 0.7; lamp.intensity = 0.7;
      } else {
        scene.background = BG.out; scene.fog = FOG;
        hemi.intensity = 0.58; sun.intensity = 0.8; lamp.intensity = 0;
      }
    }
    function syncDyn(w) {
      for (let y = 0; y < w.mh; y++) for (let x = 0; x < w.mw; x++) {
        const c = w.grid[y][x]; if (c === w.chars[y][x]) continue;
        w.chars[y][x] = c; const k = x + ',' + y;
        if (w.dyn[k]) { w.group.remove(w.dyn[k]); delete w.dyn[k]; }
        const g = dynProp(c, x, y); if (g) { w.group.add(g); w.dyn[k] = g; }
      }
    }
    function aimCamera(tx, tz, dist, pitch, yaw, ty) {
      const cy = Math.sin(pitch) * dist, h = Math.cos(pitch) * dist;
      camera.position.set(tx + Math.sin(yaw || 0) * h, (ty || 0) + cy, tz + Math.cos(yaw || 0) * h);
      camera.lookAt(tx, ty || 0, tz);
      sun.position.set(tx - 7, 18, tz + 9); sun.target.position.set(tx, 0, tz);
      lamp.position.set(tx, 5, tz);
    }
    function approachYaw(cur, target, k) { let d = target - cur; while (d > PI) d -= PI * 2; while (d < -PI) d += PI * 2; return cur + d * Math.min(1, k); }

    const entModels = new Map();
    const TPL = {};
    function tpl(key, fn) { if (!TPL[key]) TPL[key] = fn(); return TPL[key].clone(true); }
    function makeEnt(e) {
      switch (e.type) {
        case 'npc': return tpl('npc_' + e.spr, () => npcModel(e.spr));
        case 'sign': return tpl('sign', signModel);
        case 'chest': return tpl('chest', chestModel);
        case 'ghost': return tpl('ghost', ghostModel);
        case 'archer': return tpl('archer', archerModel);
        case 'turret': return tpl('turret', turretModel);
        case 'shot': return tpl('shot_' + e.kind, () => shotModel(e.kind));
        case 'pick': return tpl('pick_' + e.kind, () => pickModel(e.kind));
        case 'fx': return fxModel(e.kind);
      }
      return null;
    }
    function syncEnts(st, dt) {
      const seen = new Set(), p = st.p;
      for (const e of st.ents) {
        let m = entModels.get(e);
        if (!m) { m = makeEnt(e); if (!m) continue; entModels.set(e, m); entLayer.add(m); m.userData.yaw = 0; }
        seen.add(e);
        m.visible = !(e.flash > 0 && Math.floor(e.flash * 30) % 2);
        const bx = e.x / 16, bz = (e.y - 4) / 16, ud = m.userData;
        switch (e.type) {
          case 'npc': {
            const d = Math.hypot(p.x - e.x, p.y - e.y);
            ud.yaw = approachYaw(ud.yaw, d < 52 ? Math.atan2(p.x - e.x, p.y - e.y) : 0, dt * 6);
            m.position.set(bx, 0, bz); m.rotation.y = ud.yaw; m.rotation.x = LEAN;
            const b = m.getObjectByName('body'); if (b) b.scale.y = 1 + Math.sin(st.t * 2 + e.x) * 0.015;
            break;
          }
          case 'sign': m.position.set(bx, 0, bz); break;
          case 'chest': { m.position.set(bx, 0, bz); const lid = m.getObjectByName('lid'); lid.rotation.x += ((e.open ? -1.9 : 0) - lid.rotation.x) * Math.min(1, dt * 9); break; }
          case 'ghost':
            ud.yaw = approachYaw(ud.yaw, Math.atan2(p.x - e.x, p.y - e.y), dt * 4);
            m.position.set(bx, 0.12 + Math.sin(e.t * 4) * 0.07, bz); m.rotation.y = ud.yaw; m.rotation.z = Math.sin(e.t * 2.3) * 0.08; m.rotation.x = LEAN;
            break;
          case 'archer': {
            m.position.set(bx, 0, bz); m.rotation.y = e.face < 0 ? -PI / 2 : PI / 2;
            m.rotation.x = LEAN;
            break;
          }
          case 'turret': {
            m.position.set(bx, 0, bz); m.visible = true;
            const r = m.getObjectByName('rise'); r.position.y += ((e.up ? -0.02 : -1.15) - r.position.y) * Math.min(1, dt * 7);
            const hd = m.getObjectByName('head'); hd.visible = !(e.flash > 0 && Math.floor(e.flash * 30) % 2);
            ud.yaw = approachYaw(ud.yaw, Math.atan2(p.x - e.x, p.y - e.y), dt * 5); r.rotation.y = ud.yaw;
            const rp = m.getObjectByName('ripple'), s = 0.42 + ((e.t * 0.8) % 1) * 0.25; rp.scale.set(s, s, s);
            break;
          }
          case 'shot':
            m.position.set(e.x / 16, 0.45, (e.y + 7) / 16);
            if (e.kind === 'arrow') m.rotation.y = e.vx < 0 ? PI : 0; else { const s = 1 + Math.sin(clock * 30) * 0.12; m.scale.set(s, s, s); }
            break;
          case 'pick':
            m.visible = e.life > 2 || Math.floor(e.t * 10) % 2 === 1;
            m.position.set(bx, 0.05 + Math.abs(Math.sin(e.t * 5)) * 0.08, bz); m.rotation.y = e.t * 2.5;
            break;
          case 'fx': {
            const k = Math.min(1, e.t / 0.45), kind = ud.kind;
            m.position.set(e.x / 16, 0, kind === 'leaf' ? e.y / 16 : (e.y + 4) / 16);
            ud.mat.opacity = 1 - k;
            m.children.forEach((c, i) => {
              if (kind === 'puff') { const a = i * PI / 3, r = 0.12 + k * 0.5, s = (0.12 + k * 0.1) * (1 - 0.3 * k); c.position.set(Math.cos(a) * r, 0.45 + k * 0.4, Math.sin(a) * r * 0.6); c.scale.set(s, s, s); }
              else if (kind === 'spark') { const a = i * PI / 3 + 0.3, r = 0.08 + k * 0.55, s = 0.07 * (1 - k * 0.7); c.position.set(Math.cos(a) * r, 0.45 + Math.sin(a) * r, 0.2); c.scale.set(s, s, s); c.rotation.z = k * 4; }
              else { const a = i * 0.9, r = 0.1 + k * 0.7, s = 0.12; c.position.set(Math.cos(a) * r, 0.3 + 0.55 * k - 0.9 * k * k, Math.sin(a) * r * 0.7); c.scale.set(s, s * 0.6, s); c.rotation.set(k * 6 + i, k * 4, i); }
            });
            break;
          }
        }
      }
      for (const [e, m] of entModels) if (!seen.has(e)) { entLayer.remove(m); if (m.userData.mat) m.userData.mat.dispose(); entModels.delete(e); }
    }
    function clearEnts() { for (const [, m] of entModels) { entLayer.remove(m); if (m.userData.mat) m.userData.mat.dispose(); } entModels.clear(); }

    // 彈弓屋小遊戲
    let miniGrp = null;
    function syncMini(st) {
      if (!st.mini) { if (miniGrp) miniGrp.visible = false; return; }
      if (!miniGrp) {
        miniGrp = grp(scene);
        part(miniGrp, GEO.cyl, '#3a2416', 10, 1.75, 3.3, 0.04, 15.6, 0.04).rotation.z = PI / 2;
        miniGrp.userData.lan = [0, 1, 2].map(() => {
          const l = grp(miniGrp);
          part(l, GEO.cyl8, '#3a2416', 0, 0.2, 0, 0.008, 0.4, 0.008, { noShadow: true });
          const body = part(l, GEO.sph, '#e23a2c', 0, -0.12, 0, 0.2, 0.22, 0.2, { e: '#ff5a24', ei: 0.5 }); body.name = 'lb';
          part(l, GEO.cyl8, '#ffd23a', 0, 0.08, 0, 0.1, 0.05, 0.1); part(l, GEO.cyl8, '#ffd23a', 0, -0.33, 0, 0.1, 0.05, 0.1);
          part(l, GEO.box, '#ffd23a', 0, -0.42, 0, 0.025, 0.12, 0.025);
          return l;
        });
        miniGrp.userData.hitMat = M('#ffffff', { e: '#fff6c0', ei: 1.2 });
        miniGrp.userData.stones = [0, 1, 2].map(() => part(miniGrp, GEO.sph, '#c8ccd4', 0, 0, 0, 0.07));
      }
      miniGrp.visible = true;
      const m = st.mini, ud = miniGrp.userData;
      m.targets.forEach((t, i) => {
        const l = ud.lan[i], lb = l.getObjectByName('lb'); l.position.set(t.x / 16, 1.35, 3.3);
        lb.material = t.hit > 0 ? ud.hitMat : M('#e23a2c', { e: '#ff5a24', ei: 0.5 });
        const s = t.hit > 0 ? 1.25 : 1; l.scale.set(s, s, s); l.rotation.z = Math.sin(clock * 3 + i) * 0.08;
      });
      ud.stones.forEach((s, i) => {
        const st2 = m.stones[i]; s.visible = !!st2; if (!st2) return;
        const z = 3.3 + (st2.y - 40) / 16, k = clamp((z - 3.3) / 5.4, 0, 1);
        s.position.set(st2.x / 16, 0.45 + (1 - k) * 0.9, z);
      });
    }

    // 釣魚：釣線（會下垂的曲線）、浮標、水波；釣到時把魚舉在主角頭上
    const fishGrp = grp(playerLayer), bobber = grp(fishGrp);
    part(bobber, GEO.sph, '#e8402f', 0, 0.05, 0, 0.065, 0.06, 0.065, { r: 0.35 });
    part(bobber, GEO.sph, '#ffffff', 0, 0.0, 0, 0.062, 0.05, 0.062, { r: 0.35 });
    part(bobber, GEO.cyl8, '#333333', 0, 0.14, 0, 0.007, 0.12, 0.007);
    const bobRip = new T3.Mesh(GEO.ring, M('#e8f4ff', { basic: true, op: 0.7 })); bobRip.rotation.x = PI / 2; fishGrp.add(bobRip);
    const LINE_N = 20, lineGeo = new T3.BufferGeometry();
    lineGeo.setAttribute('position', new T3.Float32BufferAttribute(new Float32Array((LINE_N + 1) * 3), 3));
    const fline = new T3.Line(lineGeo, new T3.LineBasicMaterial({ color: '#f4f4f4', transparent: true, opacity: 0.9 })); fline.frustumCulled = false; fishGrp.add(fline);
    const held = grp(fishGrp); let heldId = null;
    const _tip = new T3.Vector3(), _bp = new T3.Vector3();
    function syncFishing(f, P) {
      fishGrp.visible = !!f; if (!f) return;
      const caught = f.phase === 'caught';
      bobber.visible = fline.visible = !caught; bobRip.visible = !caught && f.phase !== 'cast'; held.visible = caught;
      if (caught) {
        if (heldId !== f.fish) { held.clear(); held.add(tpl('fish_' + f.fish, () => fishModel(f.fish))); heldId = f.fish; held.scale.setScalar(1.5); }
        held.position.set(P.position.x, P.position.y + 1.62 + Math.sin(clock * 4) * 0.03, P.position.z); held.rotation.set(0, Math.sin(clock * 1.5) * 0.4, 0);
        return;
      }
      P.updateMatrixWorld(true); P.userData.P.rodTip.getWorldPosition(_tip);
      if (f.phase === 'cast') { const k = Math.min(1, f.t / 0.45); _bp.set(f.bx / 16, -0.15, f.by / 16).lerp(_tip, 1 - k); _bp.y += Math.sin(k * PI) * 1.2; }
      else _bp.set(f.vx / 16, -0.15 + f.vh / 16, f.vy / 16);
      bobber.position.copy(_bp);
      const busy = f.phase === 'bite' || f.strug, s = busy ? 0.22 + ((clock * 3) % 1) * 0.35 : 0.12 + ((clock * 0.8) % 1) * 0.2;
      bobRip.position.set(_bp.x, -0.16, _bp.z); bobRip.scale.setScalar(s); bobRip.material.opacity = 0.75 * (1 - (s - 0.12) / 0.6);
      const sag = f.phase === 'wait' ? 0.45 : f.phase === 'cast' ? 0.15 : 0.04, pos = lineGeo.attributes.position;
      for (let i = 0; i <= LINE_N; i++) {
        const t = i / LINE_N;
        pos.setXYZ(i, _tip.x + (_bp.x - _tip.x) * t, _tip.y + (_bp.y + 0.06 - _tip.y) * t - sag * 4 * t * (1 - t), _tip.z + (_bp.z - _tip.z) * t);
      }
      pos.needsUpdate = true;
    }
    const _sv = new T3.Vector3();
    function toScreen(px, py, h) { _sv.set(px / 16, h / 16, (py - 4) / 16).project(camera); return { x: (_sv.x + 1) / 2 * G.W, y: (1 - _sv.y) / 2 * G.H }; }

    function groundY(st, x, y) { const c = st.grid && st.grid[Math.floor(y / 16)] && st.grid[Math.floor(y / 16)][Math.floor(x / 16)]; return c === '=' ? 0.1 : 0; }
    const DIR_YAW = [0, PI, -PI / 2, PI / 2];
    const LEAN = -0.26; // 角色整體微微朝鏡頭後仰，讓斜俯視時也看得到臉

    function renderPlay(st) {
      const dt = tick(), d = G.maps[st.map];
      if (!world || world.grid !== st.grid) {
        if (world) disposeWorld(world);
        world = buildWorld(st.grid, st.mw, st.mh, !!d.indoor); clearEnts();
        players.forEach(m => { m.userData.yaw = DIR_YAW[st.p.dir]; });
      }
      setWorld(world); syncDyn(world); applyEnv(world.indoor);
      titleLayer.visible = selectLayer.visible = false; entLayer.visible = playerLayer.visible = true;
      waterTex.offset.x = (clock * 0.03) % 1; waterTex.offset.y = (Math.sin(clock * 0.7) * 0.02);
      const tx = (st.cam.x + G.W / 2) / 16, tz = (st.cam.y + G.H / 2) / 16;
      aimCamera(tx, tz + 0.6, world.indoor ? 20 : 21, 0.86);
      // 主角
      const p = st.p;
      players.forEach((m, i) => { m.visible = i === p.hero; });
      const P = players[p.hero];
      if (!(p.inv > 0 && Math.floor(p.inv * 14) % 2)) P.visible = true; else P.visible = false;
      P.position.set(p.x / 16, groundY(st, p.x, p.y - 4), (p.y - 4) / 16);
      const ud = P.userData; ud.yaw = approachYaw(ud.yaw, DIR_YAW[p.dir], dt * 16);
      P.rotation.y = ud.yaw + (p.spin > 0 ? (1 - p.spin / 0.32) * PI * 4 : 0); P.rotation.x = LEAN;
      const fi = st.fishing;
      animHero(P, { walk: p.walk, atk: p.atk, t: clock, fish: fi && fi.phase, strug: fi && fi.strug });
      syncFishing(fi, P);
      slashGrp.visible = p.atk > 0.1;
      if (slashGrp.visible) {
        const k = 1 - (p.atk - 0.1) / 0.2;
        slashGrp.position.set(P.position.x, P.position.y + 0.42, P.position.z);
        slashGrp.rotation.y = DIR_YAW[p.dir] - PI / 2 - 0.5 + k * 1.0;
        slashMat.opacity = 0.85 * (1 - k * 0.7); slashMat2.opacity = 1 - k * 0.6;
      }
      spinGrp.visible = p.spin > 0;
      if (spinGrp.visible) { spinGrp.position.set(P.position.x, P.position.y + 0.42, P.position.z); spinGrp.rotation.y = -clock * 22; slashMat.opacity = 0.85; slashMat2.opacity = 1; }
      syncEnts(st, dt); syncMini(st);
      present(true);
    }

    // ───────────── 標題、選角 ─────────────
    const titleHeroes = [heroModel(0), heroModel(1)];
    titleHeroes.forEach(h => { h.scale.setScalar(1.6); titleLayer.add(h); });
    const ray = new T3.Raycaster(), ground = new T3.Plane(new T3.Vector3(0, 1, 0), 0), _v = new T3.Vector3();
    function screenToGround(sx, sy, y) { ground.constant = -(y || 0); ray.setFromCamera({ x: sx / G.W * 2 - 1, y: -(sy / G.H * 2 - 1) }, camera); return ray.ray.intersectPlane(ground, _v) ? _v.clone() : new T3.Vector3(); }
    function renderTitle(st) {
      const dt = tick();
      if (!titleWorld) { const b = G.maps.hub; titleWorld = buildWorld(b.base.map(r => r.slice()), b.w, b.h, false); }
      setWorld(titleWorld); applyEnv(false);
      titleLayer.visible = true; selectLayer.visible = entLayer.visible = playerLayer.visible = false; if (miniGrp) miniGrp.visible = false;
      waterTex.offset.x = (clock * 0.03) % 1;
      aimCamera(20, 16.2, 14, 0.62, Math.sin(clock * 0.12) * 0.22);
      camera.updateMatrixWorld();
      [[82, 138], [238, 138]].forEach(([sx, sy], i) => {
        const h = titleHeroes[i], pt = screenToGround(sx, sy);
        h.position.copy(pt); h.rotation.y = Math.atan2(camera.position.x - pt.x, camera.position.z - pt.z) + (i ? -0.35 : 0.35);
        animHero(h, { walk: clock * 6 + i * 2, atk: 0, t: clock });
      });
      present(false);
    }
    let stage = null;
    function buildStage() {
      const g = grp(selectLayer);
      part(g, GEO.cyl, '#2a2350', 0, -0.1, -1, 9, 0.2, 7);
      g.userData.peds = [0, 1].map(() => {
        const p = grp(g);
        part(p, GEO.cyl, '#3d3470', 0, 0.12, 0, 0.62, 0.24, 0.62);
        part(p, GEO.cyl, '#4c4288', 0, 0.26, 0, 0.55, 0.04, 0.55);
        const ring = p.userData.ring = new T3.Mesh(GEO.ring, new T3.MeshStandardMaterial({ color: '#ffd23a', emissive: '#ffd23a', emissiveIntensity: 0 }));
        ring.position.y = 0.29; ring.scale.setScalar(0.58); ring.rotation.x = PI / 2; p.add(ring);
        return p;
      });
      g.userData.heroes = [heroModel(0), heroModel(1)];
      g.userData.heroes.forEach((h, i) => { h.scale.setScalar(1.15); g.userData.peds[i].add(h); h.position.y = 0.28; });
      for (let i = 0; i < 14; i++) {
        const a = i / 14 * PI * 2, r = 6 + (i % 3);
        part(g, GEO.cone6, i % 2 ? '#3a2f6e' : '#2e2560', Math.cos(a) * r, 0.9, -4 - Math.abs(Math.sin(a)) * 3, 1.2, 2 + (i % 4) * 0.6, 1.2, { flat: true });
      }
      for (let i = 0; i < 6; i++) part(g, GEO.ico1, '#ffffff', -5 + i * 2, 2.6 + (i % 2) * 0.5, -5, 0.6, 0.3, 0.4, { flat: true, op: 0.6 });
      return g;
    }
    function renderSelect(st) {
      const dt = tick();
      if (!stage) stage = buildStage();
      worldHolder.clear();
      applyEnv('sel');
      titleLayer.visible = entLayer.visible = playerLayer.visible = false; selectLayer.visible = true; if (miniGrp) miniGrp.visible = false;
      aimCamera(0, 0.4, 7, 0.32, 0, 0.4);
      camera.updateMatrixWorld();
      stage.userData.peds.forEach((p, i) => {
        const pt = screenToGround(i ? 228 : 92, 142, 0); p.position.set(pt.x, 0, pt.z);
        const on = st.heroSel === i, h = stage.userData.heroes[i];
        const rm = p.userData.ring.material; rm.emissiveIntensity = on ? 0.9 + Math.sin(clock * 6) * 0.3 : 0; rm.color.set(on ? '#ffd23a' : '#5a4c94');
        h.rotation.y = on ? h.rotation.y + dt * 1.6 : approachYaw(h.rotation.y, 0, dt * 5);
        animHero(h, { walk: on ? clock * 7 : 0, atk: 0, t: clock });
      });
      present(false);
    }

    // ───────────── 圖示（HUD、存檔用）：把 3D 模型拍成小圖 ─────────────
    const iconCache = {}, iconScene = new T3.Scene(), iconCam = new T3.PerspectiveCamera(22, 1, 0.1, 50);
    iconScene.add(new T3.HemisphereLight('#ffffff', '#6b5a3c', 0.9));
    const iconSun = new T3.DirectionalLight('#ffffff', 0.9); iconSun.position.set(2, 4, 5); iconScene.add(iconSun);
    const ICON_RES = 192, iconRT = new T3.WebGLRenderTarget(ICON_RES, ICON_RES), iconBuf = new Uint8Array(ICON_RES * ICON_RES * 4);
    function icon(name) {
      if (iconCache[name]) return iconCache[name];
      if (name === 'heart1') {
        const a = icon('heart2'), b = icon('heart0'), c = G.mk(a.width, a.height), x = c.getContext('2d');
        x.drawImage(b, 0, 0); x.clearRect(0, 0, a.width / 2, a.height); x.drawImage(a, 0, 0, a.width / 2, a.height, 0, 0, a.width / 2, a.height);
        return (iconCache[name] = c);
      }
      let obj;
      if (name === 'hero0' || name === 'hero1') { obj = heroModel(+name[4]); obj.rotation.y = 0.35; }
      else if (name.startsWith('fish_')) { obj = fishModel(name.slice(5)); obj.rotation.set(0.25, 0.3, 0.1); }
      else { obj = pickModel(name); if (!/^heart/.test(name)) obj.rotation.y = name === 'coin' ? 0.5 : 0.4; }
      iconScene.add(obj); obj.updateMatrixWorld(true);
      const box = new T3.Box3().setFromObject(obj), ctr = box.getCenter(new T3.Vector3()), size = box.getSize(new T3.Vector3());
      const dist = Math.max(size.x, size.y) / 2 / Math.tan(11 * PI / 180) * 1.08 + size.z;
      iconCam.position.set(ctr.x, ctr.y + dist * 0.12, ctr.z + dist); iconCam.lookAt(ctr);
      const prev = renderer.getClearAlpha(), prevCol = renderer.getClearColor(new T3.Color());
      renderer.setRenderTarget(iconRT); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(iconScene, iconCam);
      renderer.readRenderTargetPixels(iconRT, 0, 0, ICON_RES, ICON_RES, iconBuf);
      renderer.setRenderTarget(null); renderer.setClearColor(prevCol, prev);
      iconScene.remove(obj);
      const big = G.mk(ICON_RES, ICON_RES), bx = big.getContext('2d'), img = bx.createImageData(ICON_RES, ICON_RES);
      for (let y = 0; y < ICON_RES; y++) img.data.set(iconBuf.subarray((ICON_RES - 1 - y) * ICON_RES * 4, (ICON_RES - y) * ICON_RES * 4), y * ICON_RES * 4);
      bx.putImageData(img, 0, 0);
      const out = G.mk(96, 96), ox = out.getContext('2d'); ox.imageSmoothingEnabled = true; ox.imageSmoothingQuality = 'high'; ox.drawImage(big, 0, 0, 96, 96);
      return (iconCache[name] = out);
    }

    G.r3d = { canvas: renderer.domElement, resize, renderPlay, renderTitle, renderSelect, icon, toScreen };
    const stageEl = document.getElementById('stage');
    stageEl.insertBefore(renderer.domElement, stageEl.firstChild);
  }
})();
