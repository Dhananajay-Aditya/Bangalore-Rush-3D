/* Bangalore Rush 3D: the Three.js renderer.
   The game keeps all of its own logic (lanes, spawning, collisions, scoring). Every frame it hands
   render() a snapshot of the world, and this file turns those lane/scroll coordinates into a curving
   3D street: game x (0..360) becomes meters across the road, and distance ahead of the player
   (d = GY - y) becomes meters along a centerline bent by the game's own curve function. */
(function () {
  'use strict';
  var T = THREE, M = window.R3M;
  var XS = 0.04, ZS = 0.07, KX = 1.25, KC = 0.0029, SW = 2.6, CH = 0.16, DROP = 7;
  var DMIN = -260, DMAX = 1900, STEP = 10, NS = (DMAX - DMIN) / STEP + 1, I0 = -DMIN / STEP, LV = 110;
  var GRD = { shops: '#6b6558', green: '#4f8a43', tech: '#767c85', flyover: '#6d6a63', residential: '#85764f', rough: '#6f6352' };
  var BUS_LABELS = ['500D ಸಿಲ್ಕ್ ಬೋರ್ಡ್', '335E ಮೆಜೆಸ್ಟಿಕ್', '201R ಶ್ರೀನಗರ', 'KIA-9 ವಿಮಾನ ನಿಲ್ದಾಣ', 'G-4 ಜಯನಗರ', '356C ಹೆಬ್ಬಾಳ'];
  var ROADC = { underpass: 36, silkboard: 22 };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function C(hex) { return new T.Color(hex); }
  var SKY = { topD: C('#2d78d2'), topE: C('#2a2c66'), midD: C('#79c2ec'), midE: C('#e0688e'), horD: C('#ffe0bd'), horE: C('#ffab6e'), rain: C('#7c8794'), rainTop: C('#4d5866') };
  var GRDC = {}; Object.keys(GRD).forEach(function (k) { GRDC[k] = C(GRD[k]); });
  function shadeHex(hex, amt) {
    var n = parseInt(hex.slice(1), 16), r = clamp((n >> 16) + amt, 0, 255), g = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  /* ---------- a strip of road, pavement or ground that is rebuilt along the centerline each frame ---------- */
  function Ribbon(cols, mat, colors, flip) {
    var n = NS * cols, g = new T.BufferGeometry(), idx = [], i, c;
    this.cols = cols; this.pos = new Float32Array(n * 3); this.nrm = new Float32Array(n * 3); this.uv = new Float32Array(n * 2);
    /* columns on the left side run outwards towards -x, so their triangles are wound the other way to stay front-facing */
    for (i = 0; i < NS - 1; i++) for (c = 0; c < cols - 1; c++) { var a = i * cols + c, b = a + 1, a2 = a + cols, b2 = a2 + 1; if (flip) idx.push(a, a2, b, b, a2, b2); else idx.push(a, b, a2, b, b2, a2); }
    g.setIndex(idx);
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('normal', new T.BufferAttribute(this.nrm, 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('uv', new T.BufferAttribute(this.uv, 2).setUsage(T.DynamicDrawUsage));
    if (colors) { this.col = new Float32Array(n * 3); g.setAttribute('color', new T.BufferAttribute(this.col, 3).setUsage(T.DynamicDrawUsage)); }
    this.g = g; this.mesh = new T.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
  }
  Ribbon.prototype.put = function (i, k, cx, cz, c, s, u, y, nu, ny, uu, vv) {
    var o = i * this.cols + k, p = o * 3;
    this.pos[p] = cx + c * u; this.pos[p + 1] = y; this.pos[p + 2] = cz + s * u;
    this.nrm[p] = c * nu; this.nrm[p + 1] = ny; this.nrm[p + 2] = s * nu;
    this.uv[o * 2] = uu; this.uv[o * 2 + 1] = vv;
  };
  Ribbon.prototype.done = function () {
    var a = this.g.attributes; a.position.needsUpdate = a.normal.needsUpdate = a.uv.needsUpdate = true; if (a.color) a.color.needsUpdate = true;
  };
  /* pavement cross-section from the road edge outwards: [u offset, height kind, normal u, normal y, texture u] */
  var KERB = [[0, 'z', -1, 0, 0.8], [0, 'c', -1, 0, 1.0], [0, 'c', 0, 1, 0.0], [SW - 0.3, 'c', 0, 1, 0.6], [SW - 0.3, 'c', -1, 0, 0.62],
    [SW - 0.3, 'p', -1, 0, 0.7], [SW - 0.3, 'p', 0, 1, 0.7], [SW, 'p', 0, 1, 0.78], [SW, 'p', 1, 0, 0.62], [SW, 'g', 1, 0, 0.78]];
  var GROUND = [0, 22, 110];

  function Engine(cv2d) {
    var stage = cv2d.parentNode;
    this.cv = document.createElement('canvas'); this.cv.id = 'c3d'; this.cv.setAttribute('aria-hidden', 'true');
    stage.insertBefore(this.cv, cv2d);
    var R = this.R = new T.WebGLRenderer({ canvas: this.cv, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.__sbrShot });
    R.outputEncoding = T.sRGBEncoding; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.0;
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
    this.scene = new T.Scene();
    this.scene.fog = new T.FogExp2('#d9e8f0', 0.0105);
    this.cam = new T.PerspectiveCamera(62, 0.6, 0.1, 2000);
    this.X = new Float32Array(NS); this.Z = new Float32Array(NS); this.TH = new Float32Array(NS); this.K = new Float32Array(NS);
    this.FWr = new Float32Array(NS); this.FW = new Float32Array(NS); this.THM = new Array(NS);
    this.blocks = new Map(); this.objs = new Map(); this.pool = {}; this.frame = 0; this.heading = 0; this.lastWs = null;
    this.pvx = 0; this.pYaw = 0; this.pRoll = 0; this.lms = new Map(); this.lmList = [];
    this._v = new T.Vector3(); this._pv = new T.Vector3(); this.camDir = new T.Vector3(); this.camPos = new T.Vector3(); this.camLook = new T.Vector3();
    this.tmpC = new T.Color(); this.tmpC2 = new T.Color();
    this.buildSky(); this.buildLights(); this.buildRoad(); this.buildPlayer();
    if (this.initFx) this.initFx();
  }

  /* ---------- sky, distant skyline, clouds ---------- */
  Engine.prototype.buildSky = function () {
    var U = this.skyU = { top: { value: SKY.topD.clone() }, mid: { value: SKY.midD.clone() }, hor: { value: SKY.horD.clone() }, sunCol: { value: C('#ffe2b0') }, sunDir: { value: new T.Vector3(0, 0.6, -1).normalize() } };
    var mat = this.skyMat = new T.ShaderMaterial({
      uniforms: U, side: T.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 hor; uniform vec3 sunCol; uniform vec3 sunDir; varying vec3 vD;\n' +
        'void main(){ vec3 d = normalize(vD); float h = d.y; vec3 c = mix(hor, mid, smoothstep(0.0, 0.2, h)); c = mix(c, top, smoothstep(0.2, 0.8, h));\n' +
        ' float s = max(dot(d, normalize(sunDir)), 0.0); c += sunCol * (pow(s, 1200.0) * 8.0 + pow(s, 14.0) * 0.45 + pow(s, 3.0) * 0.1);\n' +
        ' gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}'
    });
    var g = this.skyGroup = new T.Group();
    var sky = new T.Mesh(new T.SphereGeometry(1500, 32, 16), mat); sky.frustumCulled = false; sky.renderOrder = -10; g.add(sky);
    var cyl = new T.CylinderGeometry(1100, 1100, 190, 96, 1, true), st = M.tex.skyline(), sl = M.tex.skylineLit();
    st.repeat.set(4, 1); sl.repeat.set(4, 1);
    this.skylineMat = new T.MeshBasicMaterial({ map: st, transparent: true, side: T.BackSide, fog: false, depthWrite: false, color: '#9aa7b4' });
    this.skylineLit = new T.MeshBasicMaterial({ map: sl, transparent: true, side: T.BackSide, fog: false, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 });
    var r1 = new T.Mesh(cyl, this.skylineMat), r2 = new T.Mesh(cyl, this.skylineLit);
    r1.position.y = r2.position.y = 82; r1.renderOrder = -9; r2.renderOrder = -8; g.add(r1); g.add(r2);
    this.cloudMat = new T.SpriteMaterial({ map: M.tex.cloud(), fog: false, transparent: true, depthWrite: false, opacity: 0.85 });
    for (var i = 0; i < 9; i++) {
      var s = new T.Sprite(this.cloudMat), a = i * 0.7 + M.hsh(i * 7) * 0.5 - 2.4, r = 1000;
      s.position.set(Math.sin(a) * r, 150 + M.hsh(i * 3) * 170, -Math.cos(a) * r); s.scale.set(420 + M.hsh(i) * 260, 160 + M.hsh(i * 5) * 80, 1); s.renderOrder = -7; g.add(s);
    }
    this.scene.add(g);
    /* small scene used to bake reflections for car paint, glass and steel */
    this.pmrem = new T.PMREMGenerator(this.R);
    this.envScene = new T.Scene();
    this.envScene.add(new T.Mesh(new T.SphereGeometry(50, 24, 12), mat));
    var eg = new T.Mesh(new T.CircleGeometry(48, 24).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#5a554c' })); eg.position.y = -3; this.envScene.add(eg);
    this.envU = -1; this.envWet = -1; this.envT = 0;
  };

  Engine.prototype.buildLights = function () {
    var s = this.scene;
    this.hemi = new T.HemisphereLight('#cfe3f5', '#6b6050', 0.35); s.add(this.hemi);
    var sun = this.sun = new T.DirectionalLight('#fff1dd', 2.3);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    var sc = sun.shadow.camera; sc.left = -26; sc.right = 26; sc.top = 32; sc.bottom = -32; sc.near = 1; sc.far = 200;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    sun.target.position.set(0, 0, -18); s.add(sun); s.add(sun.target);
  };

  Engine.prototype.buildRoad = function () {
    this.roadTex = { main: M.tex.road(4), back: M.tex.road(3) };
    /* with photo asphalt (js/textures-data.js) each road type has its own normal and dry-roughness maps tiled to match its colour map;
       without it both are the procedural normal map and no roughness map */
    this.roadNrm = { main: M.tex.roadNormal(4), back: M.tex.roadNormal(3) };
    this.roadRgh = { main: M.tex.roadRough ? M.tex.roadRough(4) : null, back: M.tex.roadRough ? M.tex.roadRough(3) : null };
    this.roadKey = 'main';
    var ns = this.roadRgh.main ? 1 : 0.7, kn = M.tex.kerbNormal ? M.tex.kerbNormal() : null;
    this.roadMat = new T.MeshStandardMaterial({ map: this.roadTex.main, roughness: 0.88, metalness: 0, normalMap: this.roadNrm.main, normalScale: new T.Vector2(ns, ns) });
    var kerbMat = new T.MeshStandardMaterial({ map: M.tex.kerb(), roughness: 0.92, side: T.DoubleSide });
    if (kn) { kerbMat.normalMap = kn; kerbMat.normalScale = new T.Vector2(0.9, 0.9); }
    var groundMat = new T.MeshStandardMaterial({ map: M.tex.ground(), vertexColors: true, roughness: 1 });
    this.road = new Ribbon(2, this.roadMat); this.kerbs = [new Ribbon(KERB.length, kerbMat, false, true), new Ribbon(KERB.length, kerbMat)];
    this.grounds = [new Ribbon(GROUND.length, groundMat, true, true), new Ribbon(GROUND.length, groundMat, true)];
    var s = this.scene; s.add(this.road.mesh); this.kerbs.forEach(function (k) { k.mesh.castShadow = true; s.add(k.mesh); }); this.grounds.forEach(function (g) { s.add(g.mesh); });
  };

  Engine.prototype.buildPlayer = function () {
    var SK = window.BR_SKIN ? window.BR_SKIN() : { body: '#f2b705', roof: '#1e7b4f' };
    this.pAuto = M.v.auto(34 * XS, SK.body, SK.roof); this.pBike = M.v.bike('#f2b705', '#1e7b4f', '#b3392f');
    this.scene.add(this.pAuto); this.scene.add(this.pBike);
    if (M.nitroKit) { M.nitroKit(this.pAuto, 'auto'); M.nitroKit(this.pBike, 'bike'); }
    /* swap in the Blender-made auto once the models have loaded */
    var self = this, swap = function (force) {
      if (self.pAuto && self.pAuto.userData.glb && force !== true) return;
      var sk = window.BR_SKIN ? window.BR_SKIN() : { body: '#f2b705', roof: '#1e7b4f' }, na = M.v.auto(34 * XS, sk.body, sk.roof); if (!na.userData.glb && self.pAuto.userData.glb) return;
      if (M.nitroKit) M.nitroKit(na, 'auto');
      na.visible = self.pAuto.visible; self.scene.remove(self.pAuto); self.pAuto = na; self.scene.add(na);
    };
    if (window.R3P && window.R3P.ready) swap(); else window.addEventListener('r3p-ready', swap);
    window.addEventListener('br:skin', function () { swap(true); });   /* a new paint job from the shop */
    this.shieldMat = new T.MeshBasicMaterial({ color: '#ffcf40', transparent: true, opacity: 0.15, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
    this.shield = new T.Mesh(new T.SphereGeometry(1.7, 24, 16), this.shieldMat); this.shield.scale.set(0.8, 0.75, 1.15); this.scene.add(this.shield);
    this.beamHolder = new T.Group(); this.scene.add(this.beamHolder);
    this.spot = new T.SpotLight('#fff1cc', 0, 55, 0.5, 0.65, 1.3); this.spot.position.set(0, 1.0, -1.3);
    this.spot.target.position.set(0, 0, -26); this.beamHolder.add(this.spot); this.beamHolder.add(this.spot.target);
  };

  /* ---------- centerline: integrate the game's curvature into a bent road around the player ---------- */
  Engine.prototype.centerline = function (S) {
    var X = this.X, Z = this.Z, TH = this.TH, K = this.K, ds = STEP * ZS, i, m;
    for (i = 0; i < NS; i++) K[i] = S.curveAt(DMIN + i * STEP) * KC;
    TH[I0] = 0; X[I0] = 0; Z[I0] = 0;
    for (i = I0 + 1; i < NS; i++) { TH[i] = TH[i - 1] + (K[i - 1] + K[i]) * 0.5 * ds; m = (TH[i] + TH[i - 1]) * 0.5; X[i] = X[i - 1] + Math.sin(m) * ds; Z[i] = Z[i - 1] - Math.cos(m) * ds; }
    for (i = I0 - 1; i >= 0; i--) { TH[i] = TH[i + 1] - (K[i + 1] + K[i]) * 0.5 * ds; m = (TH[i] + TH[i + 1]) * 0.5; X[i] = X[i + 1] - Math.sin(m) * ds; Z[i] = Z[i + 1] + Math.cos(m) * ds; }
    for (i = 0; i < NS; i++) { var th = S.themeAt(S.ws + DMIN + i * STEP); this.THM[i] = th; this.FWr[i] = th === 'flyover' ? 1 : 0; }
    var R = 14, acc = 0, n = 0;                                        /* smooth the flyover drop into a ramp */
    for (i = -R; i < NS + R; i++) {
      if (i + R < NS) { acc += this.FWr[i + R]; n++; }
      if (i - R - 1 >= 0) { acc -= this.FWr[i - R - 1]; n--; }
      if (i >= 0 && i < NS) this.FW[i] = acc / n;
    }
  };
  Engine.prototype.at = function (x, d, y, out) {
    var f = (d - DMIN) / STEP, ext = 0, i, t;
    if (f < 0) { ext = f * STEP * ZS; f = 0; } else if (f > NS - 1) { ext = (f - (NS - 1)) * STEP * ZS; f = NS - 1; }
    i = Math.min(NS - 2, f | 0); t = f - i;
    var th = this.TH[i] + (this.TH[i + 1] - this.TH[i]) * t, cx = this.X[i] + (this.X[i + 1] - this.X[i]) * t, cz = this.Z[i] + (this.Z[i + 1] - this.Z[i]) * t, u = (x - 180) * XS;
    cx += Math.sin(th) * ext; cz -= Math.cos(th) * ext;
    this._th = th;
    return out.set(cx + Math.cos(th) * u, y || 0, cz + Math.sin(th) * u);
  };
  Engine.prototype.fwAt = function (d) { var f = clamp((d - DMIN) / STEP, 0, NS - 1.001), i = f | 0; return this.FW[i] + (this.FW[i + 1] - this.FW[i]) * (f - i); };
  /* road width snapped to 10 cm: the game eases roadL/roadR between road types, and builders cache geometry by width */
  Engine.prototype.roadW = function () { return Math.round((this.eL + this.eR) * 10) / 10; };

  Engine.prototype.updateRoad = function (S) {
    var wsm = S.ws % (LV * 64), gws = (S.ws * ZS) % 600, eL = (180 - S.roadL) * XS, eR = (S.roadR - 180) * XS, i, k, side, rb, gr;
    var rk = this.roadKey = S.road === 'back' ? 'back' : 'main';
    this.roadMat.map = this.roadTex[rk]; this.roadMat.normalMap = this.roadNrm[rk];
    /* junction mouths: the pavement drops to road level where a cross road meets the main road, so it does not run across it */
    var xj = [], lml = S.landmarks || [];
    for (i = 0; i < lml.length; i++) if (lml[i].xr && lml[i].span) xj.push(lml[i].w - S.ws, lml[i].span - 3.5 / ZS);
    for (i = 0; i < NS; i++) {
      var d = DMIN + i * STEP, th = this.TH[i], c = Math.cos(th), s = Math.sin(th), cx = this.X[i], cz = this.Z[i], v = (wsm + d) / LV;
      var fw = this.FW[i], par = fw * 1.05, gy = -DROP * fw - 0.03, gcol = GRDC[this.THM[i]] || GRDC.shops;
      this.road.put(i, 0, cx, cz, c, s, -eL, 0, 0, 1, 0, v); this.road.put(i, 1, cx, cz, c, s, eR, 0, 0, 1, 1, v);
      for (side = 0; side < 2; side++) {
        var sg = side ? 1 : -1, e = side ? eR : eL;
        rb = this.kerbs[side];
        var flat = false;
        for (var xi = 0; xi < xj.length; xi += 2) if (Math.abs(d - xj[xi]) < xj[xi + 1]) { flat = true; break; }
        for (k = 0; k < KERB.length; k++) {
          var q = KERB[k], y = q[1] === 'z' ? 0 : q[1] === 'g' ? gy : flat ? 0 : q[1] === 'c' ? CH : CH + par;
          rb.put(i, k, cx, cz, c, s, sg * (e + q[0]), y, sg * q[2], q[3], q[4], v);
        }
        gr = this.grounds[side];
        for (k = 0; k < GROUND.length; k++) {
          var gu = e + SW + GROUND[k];
          gr.put(i, k, cx, cz, c, s, sg * gu, gy, 0, 1, gu / 6, (gws + d * ZS) / 6);
          var o = (i * GROUND.length + k) * 3, dk = k === 0 ? 0.92 : 1;
          gr.col[o] = gcol.r * dk; gr.col[o + 1] = gcol.g * dk; gr.col[o + 2] = gcol.b * dk;
        }
      }
    }
    this.road.done(); this.kerbs[0].done(); this.kerbs[1].done(); this.grounds[0].done(); this.grounds[1].done();
    this.eL = eL; this.eR = eR;
  };

  /* ---------- roadside scenery, one block per SL game units on each side (same hashing as the 2D view) ---------- */
  Engine.prototype.buildBlock = function (S, j, side) {
    var H = M.hsh, w = j * S.SL, th = S.themeAt(w), h = H(j * 2 + (side > 0 ? 1 : 0) + 77), h2 = H(j * 7 + side + 13), vid = ((j % 14) + 14) % 14,
      hv = H(vid * 2 + (side > 0 ? 1 : 0) + 77), h2v = H(vid * 7 + side + 13), front = S.SL * ZS - 0.25, Sc = M.scene;
    var g = new T.Group(), low = new T.Group(); g.add(low); g.userData.low = low; g.userData.side = side;
    if (th !== 'flyover') {
      var npd = th === 'shops' ? (h2 < 0.8 ? 1 + (h < 0.35 ? 1 : 0) : 0) : (h2 < 0.35 ? 1 : 0), peds = [];
      for (var pk = 0; pk < npd; pk++) {
        var pd = M.scene.pedestrian(H(j * 17 + pk * 5 + side * 3)); pd.position.set(-0.7 - H(j * 3 + pk) * 1.3, CH, 0); g.add(pd);
        peds.push({ o: pd, sp: 0.8 + H(j + pk * 7) * 0.6, ph: H(j * 11 + pk) * 10, span: front * 0.9 });
      }
      g.userData.peds = peds;
      var X = window.R3X, nearL = g.userData.near = [];
      if (X && X.street) {
        var dr = H(j * 41 + side * 7), pz = (H(j * 53) - 0.5) * 2;
        /* street props already sit on the pavement in this frame (x=0 outer edge, raised by CH inside the prop) */
        if (th === 'shops' && dr < 0.13) { var vk = ['coconut', 'flowers', 'tea'][Math.floor(H(j * 43) * 3)], ve = X.street[vk](H(j * 47)); ve.position.set(0, 0, pz); g.add(ve); nearL.push(ve); }
        else if (th === 'shops' && dr < 0.22) { var eq = X.street.eatery(H(j * 59)); eq.position.set(0, 0, 0); g.add(eq); nearL.push(eq); }
        else if (dr > 0.92) { var dg = X.street.dog(H(j * 61)); dg.position.set(0, 0, pz * 1.5); g.add(dg); nearL.push(dg); }
        if ((j % 9 + 9) % 9 === 4 && th !== 'green') { var ho = X.street.hoarding(['film', 'flex', 'shop'][Math.floor(H(j * 71) * 3)], H(j * 73)); ho.position.set(0.5, 0, 0); low.add(ho); }
        if (S.fest === 'rajyotsava' && side > 0 && (j % 4 + 4) % 4 === 0) g.add(X.street.bunting(this.roadW() + 2 * SW));
        if (S.fest === 'dasara' && (th === 'shops' || th === 'residential') && H(j * 79) < 0.6) low.add(X.street.lights(front * 0.9, 8));
        if (S.spring && H(j * 83) < 0.35) { var tb = X.street.tabebuia(h); tb.position.set(1.2 + h2 * 2, 0, front * 0.3); low.add(tb); }
      }
      if ((th === 'shops' || th === 'residential') && H(j * 23 + side) < 0.4) {
        var ps = M.v.scooter(['#e5484d', '#2f6f9f', '#efe6d2'][Math.floor(H(j * 31) * 3)], null, H(j * 29 + side), true);
        ps.position.set(-SW + 0.8, CH, (H(j * 37) - 0.5) * front * 0.6); ps.rotation.y = 0.6 + H(j) * 0.4; g.add(ps); g.userData.parked = ps;
      }
      /* scanned street props (js/models-ext.js; skipped while loading): BESCOM-style utility boxes on the pavement,
         manhole covers in the kerb lane, barrels and old tyres outside rough plots */
      var PR = window.R3P;
      if (PR && PR.ready) {
        var pz2 = (H(j * 193 + side) - 0.5) * front * 0.7;
        if ((th === 'shops' || th === 'residential') && H(j * 191 + side) < 0.16) PR.place(g, 'utility_box_01', -0.45, CH, pz2, -Math.PI / 2 + (H(j * 197) - 0.5) * 0.2);
        if (H(j * 199 + side * 3) < 0.14) PR.place(g, 'water_manhole_cover', -SW - 1.3, 0.005, -pz2, H(j * 211) * 6.28);
        if (th === 'rough' && H(j * 223 + side) < 0.55) {
          PR.place(g, 'Barrel_01', -0.6, CH, pz2, H(j * 227) * 6.28);
          if (H(j * 229) < 0.6) PR.place(g, 'Barrel_01', -0.75, CH, pz2 + 0.62, H(j * 233) * 6.28, 0.95);
          for (var ty = 0; ty < 1 + Math.floor(H(j * 239) * 3); ty++) { var tyr = PR.place(g, 'old_tyre', -1.1, CH + 0.08 + ty * 0.16, pz2 - 1.2, 0); if (tyr) tyr.rotation.x = Math.PI / 2; }
        }
      }
    }
    if (j % 2 === 0) { var lg = new T.Group(); Sc.lamp(lg, -SW + 0.35, 0); g.add(lg); g.userData.lamp = lg; }   /* own group, so it can step aside for a direction sign */
    var cv0 = S.curveAt(w - S.ws);
    if (Math.abs(cv0) > 1.2 && j % 2 === 0 && side === (cv0 > 0 ? -1 : 1)) Sc.chevron(g, -SW + 0.7, 1.4, cv0 > 0);
    if (th === 'green' || h > 0.8) {
      if (h < 0.85 || th === 'green') {
        Sc.tree(low, 1.5 + h2 * 6, (h - 0.5) * 2, h2, th === 'green' && h2 > 0.7);
        if (th === 'green' && h > 0.45) Sc.tree(low, 9 + h * 6, -1.5, h, false);
        if (th === 'green' && h2 < 0.5) Sc.bush(low, 0.9, 1.6, h2);
      }
      return g;
    }
    if (th === 'tech') {
      if (((j % 2) + 2) % 2 === 0) { var tg = new T.Group(); tg.position.z = -side * (S.SL * ZS) / 2; low.add(tg); Sc.tech(tg, j, hv, h2v, 2 * S.SL * ZS - 0.6); }
      else Sc.tree(low, 1.4, 0, h2, false);
      return g;
    }
    /* A real business here (OpenStreetMap, S.shops) becomes its storefront; otherwise the usual mix, with some extra
       bakeries, pubs, darshinis and the like on shopping streets. Each building stands in its own plot: narrower than
       the block, with a compound wall, gate, tree or an empty "site for sale" plot in the gaps. */
    var poi = null, PL = S.shops || [];
    for (var pi = 0; pi < PL.length; pi++) if (PL[pi].s === side && Math.abs(PL[pi].w - w) <= S.SL / 2) { poi = PL[pi]; break; }
    var vac = !poi && H(j * 131 + side * 17) < (th === 'flyover' ? 0.05 : 0.12);
    var full = !poi && Sc.bldgReady && Sc.bldgReady() && th !== 'rough', bf = vac ? 0 : front * (poi ? 0.86 : full ? 0.985 : 0.6 + H(j * 137 + side) * 0.32), bz = (front - bf) * (H(j * 139 + side) - 0.5);
    var bgp = new T.Group(); bgp.position.z = bz; low.add(bgp);
    if (Sc.tone) Sc.tone(S.toneAt ? S.toneAt(w) : 0.5);                 /* old, settled or new part of town: sets paint and weathering */
    if (!vac) {
      if (poi && Sc.store) g.userData.onDrop = Sc.store(bgp, poi.k, poi.n, j, hv, h2v, bf);
      else if (th === 'rough' && Sc.rough) { Sc.rough(bgp, j, hv, h2v, Math.max(bf, front * 0.7)); if (H(j * 97 + side) < 0.45) Sc.rubbish(g, H(j * 101 + side)); }
      else if (th === 'residential') Sc.house(bgp, j, hv, h2v, bf);
      else if (th === 'shops' && Sc.store && H(j * 149 + side) < 0.22) g.userData.onDrop = Sc.store(bgp, 'bpfrcwmogxsh'.charAt(Math.floor(H(j * 151 + side) * 12)), '', j, hv, h2v, bf);
      else Sc.shop(bgp, j, th === 'flyover' ? 0.67 + hv * 0.33 : hv, h2v, bf);
    }
    if (Sc.plotFill && th !== 'rough') {
      if (vac) Sc.plotFill(low, j, 0, front, true);
      else { var lo = bz - bf / 2, hi = bz + bf / 2; Sc.plotFill(low, j, (-front / 2 + lo) / 2, lo + front / 2, false); Sc.plotFill(low, j + 7919, (hi + front / 2) / 2, front / 2 - hi, false); }
    }
    if (th === 'rough') return g;
    if (h2 < 0.5 && th !== 'flyover') Sc.bush(g, -0.7, (h2 - 0.25) * 3, h2);
    return g;
  };
  Engine.prototype.syncLandmarks = function (S) {
    var f = this.frame, self = this, list = S.landmarks || [], i, lm, o, d;
    this.lmList = list;
    for (i = 0; i < list.length; i++) {
      lm = list[i]; d = lm.w - S.ws;
      if (d < DMIN || d > DMAX + 300) continue;
      o = this.lms.get(lm.id);
      var XS2 = window.R3X && window.R3X.struct;
      if (!o) {
        if (lm.xr && window.R3X && window.R3X.crossRoad) o = window.R3X.crossRoad(lm.xr, this.roadW(), this.eL, this.eR);   /* the real cross road at a junction */
        else if (lm.sign && window.R3X && window.R3X.signBoard) o = window.R3X.signBoard(lm.sign, this.roadW());   /* checkpoint direction sign on the signal gantry */
        else if (lm.s === 0 && XS2 && XS2[lm.k]) { o = XS2[lm.k](this.roadW()); o.userData.span = ROADC[lm.k] || 20; o.userData.road = true; }
        else o = M.scene.landmark(lm.s === 0 ? 'monument' : lm.k, lm.n, lm.s || 1, lm.kn);
        this.lms.set(lm.id, o); this.scene.add(o);
      }
      o.userData.seen = f; lm.span = o.userData.span / ZS;
      var ls = lm.s || 1;                              /* a roadside fallback for a road-centred kind goes on the right */
      if (o.userData.road) { this.at(180, d, 0, o.position); o.rotation.y = -this._th; if (o.userData.water) o.userData.water.visible = !!S.wet; }
      else {
        this.at(180 + ls * ((ls > 0 ? this.eR : this.eL) + SW) / XS, d, 0, o.position);
        o.rotation.y = -this._th + (ls < 0 ? Math.PI : 0);
        if (o.userData.low) o.userData.low.position.y = -DROP * this.fwAt(d);
        var clash = false;                             /* a roadside landmark never stands across a junction's cross road */
        if (!/cp$/.test(lm.id)) for (var xq = 0; xq < list.length; xq++) { var XL = list[xq]; if (XL.xr && XL.span && Math.abs(XL.w - lm.w) < XL.span + (lm.span || 0) * 0.9) { clash = true; break; } }
        o.visible = !clash;
      }
    }
    this.lms.forEach(function (o, k) { if (o.userData.seen !== f) { self.scene.remove(o); self.lms.delete(k); if (M.dropNames) M.dropNames(o); if (o.userData.onDrop) o.userData.onDrop(); } });
  };
  Engine.prototype.syncBlocks = function (S) {
    var j0 = Math.floor((S.ws + DMIN + 40) / S.SL), j1 = Math.floor((S.ws + DMAX - 60) / S.SL), j, sd, key, b, f = this.frame, self = this;
    for (j = j0; j <= j1; j++) for (sd = -1; sd <= 1; sd += 2) {
      key = j * 2 + (sd > 0 ? 1 : 0); b = this.blocks.get(key);
      if (!b) { b = this.buildBlock(S, j, sd); this.blocks.set(key, b); this.scene.add(b); }
      b.userData.seen = f;
      var d = j * S.SL - S.ws, e = sd > 0 ? this.eR : this.eL;
      this.at(180 + sd * (e + SW) / XS, d, 0, b.position);
      b.rotation.y = -this._th + (sd < 0 ? Math.PI : 0);
      b.userData.low.position.y = -DROP * this.fwAt(d);
      var hide = false;
      for (var q = 0; q < this.lmList.length; q++) { var L = this.lmList[q]; if ((L.s === sd || L.s === 0) && L.span && Math.abs(L.w - j * S.SL) < L.span + S.SL * 0.6) { hide = true; break; } }
      b.userData.low.visible = !hide;
      var cut = false;                                    /* a cross road clears the whole roadside block, props and all */
      for (var q3 = 0; q3 < this.lmList.length; q3++) { var L3 = this.lmList[q3]; if (L3.xr && L3.span && Math.abs(L3.w - j * S.SL) < L3.span + S.SL * 1.1) { cut = true; break; } }
      b.visible = !cut;
      if (b.userData.lamp) {                              /* lamps and their overhead cables near a direction sign would cut through the board */
        var nearSign = false;
        for (var q2 = 0; q2 < this.lmList.length; q2++) { var L2 = this.lmList[q2]; if (L2.sign && L2.s === sd && Math.abs(L2.w - j * S.SL) < S.SL * 2.5) { nearSign = true; break; } }
        b.userData.lamp.visible = !nearSign;
      }
      var near = d < 1000 && d > -220, pdl = b.userData.peds, nl = b.userData.near;
      if (nl) for (var ni = 0; ni < nl.length; ni++) nl[ni].visible = near;
      if (b.userData.parked) b.userData.parked.visible = near;
      if (pdl) for (var pi = 0; pi < pdl.length; pi++) {
        var P = pdl[pi]; P.o.visible = near; if (!near) continue;
        var t = S.elapsed * P.sp * 0.28 + P.ph, fw = t % 2 < 1, tri = fw ? t % 1 : 1 - t % 1, sw = Math.sin(S.elapsed * P.sp * 7 + P.ph) * 0.5;
        P.o.position.z = (tri - 0.5) * P.span; P.o.rotation.y = fw ? Math.PI : 0;
        P.o.userData.legs[0].rotation.x = sw; P.o.userData.legs[1].rotation.x = -sw; P.o.userData.arms[0].rotation.x = -sw * 0.7; P.o.userData.arms[1].rotation.x = sw * 0.7;
      }
    }
    this.blocks.forEach(function (o, k) { if (o.userData.seen !== f) { self.scene.remove(o); self.blocks.delete(k); if (o.userData.onDrop) o.userData.onDrop(); } });
  };

  /* ---------- traffic, pickups and road furniture ---------- */
  Engine.prototype.keyOf = function (e, cross) {
    if (cross) return 'x' + e.t + (e.c || '') + (e.hc || '');
    switch (e.t) {
      case 'car': return 'car' + e.c + e.w;
      case 'scooter': return 'sc' + e.hc + e.bag;
      case 'delivery': return 'dl' + e.hc + e.bag;
      case 'ped': return 'pd' + ((e.seed || 0) * 12 | 0);
      case 'works': case 'puddle': return e.t + e.w + '_' + e.h;
      case 'lorry': return 'lo' + ((e.seed || 0) * 4 | 0);
      case 'cab': case 'tempo': return e.t + e.w;
      case 'bike': return 'bk' + e.jc + e.hc;
      case 'rival': return 'rv' + e.jc;
      case 'cow': return 'cow' + (((e.ph || 0) * 10 | 0) & 3);
      case 'stopline': case 'finish': return e.t + Math.round(this.roadW() * 10) + (e.name || '');
      case 'pothole': case 'bump': case 'ramp': case 'cart': case 'auto': return e.t + e.w + '_' + e.h;
      default: return e.t;
    }
  };
  Engine.prototype.make = function (e, cross) {
    var V = M.v, I = M.item, r = Math.random(), X = window.R3X, XV = X && X.v;
    switch (e.t) {
      case 'car': return V.car((cross ? 42 : e.w) * XS, e.c || '#c9d0d8');
      case 'bus': return V.bus(BUS_LABELS[Math.floor(r * BUS_LABELS.length)]);
      case 'scooter': return V.scooter(e.hc || '#e5484d', cross ? null : e.bag, r);
      case 'auto': return V.auto((cross ? 34 : e.w) * XS, '#e6a700', '#1d1d1d');
      case 'cow': return V.cow(((e.ph || 0) * 10 | 0) & 3);
      case 'cart': return V.cart(e.w * XS, r);
      case 'rival': return V.bike(e.jc, shadeHex(e.jc, 50), '#3a3d44');
      case 'bike': return V.moto ? V.moto(e.jc || '#2b2d31', e.hc || '#e5484d', r) : V.bike(e.jc || '#2b2d31', e.hc || '#e5484d', '#3a3d44');
      case 'pothole': return I.pothole(e.w * XS, e.h * ZS);
      case 'bump': return I.bump(e.w * XS);
      case 'ramp': return I.ramp(e.w * XS, e.h * ZS);
      case 'coin': return I.coin();
      case 'coffee': return I.coffee();
      case 'club': return I.club();
      case 'delivery': return V.scooter(e.hc || '#e5484d', e.bag || '#e8742a', r);
      case 'ped': return M.scene.pedestrian(e.seed || r);
      case 'works': return X && X.street ? X.street.barricade(e.h * ZS, e.w * XS) : I.bump(e.w * XS);
      case 'puddle': var pdl = I.pothole(e.w * XS, e.h * ZS); pdl.userData.inner.material = M.WATER; pdl.userData.puddle = true; return pdl;
      case 'procession': return XV ? XV.procession() : V.cart(2, r);
      case 'volvo': case 'schoolbus': case 'garbage': case 'tanker': case 'milkvan': return XV && XV[e.t] ? XV[e.t]() : V.bus(BUS_LABELS[0]);
      case 'cab': case 'tempo': return XV && XV[e.t] ? XV[e.t](e.w * XS) : V.car(e.w * XS, '#f2f0e8');
      case 'lorry': return XV ? XV.lorry(e.seed || r) : V.bus(BUS_LABELS[1]);
      case 'stopline':
        var rw = this.roadW(), sgn = I.signal(rw), hw = rw / 2;
        if (X && X.struct && X.street) {
          var c1 = X.struct.countdown(), c2 = X.struct.countdown(); c1.group.position.set(-hw + 1.2, 4.25, -0.1); c2.group.position.set(hw - 1.2, 4.25, -0.1);
          sgn.add(c1.group); sgn.add(c2.group); sgn.userData.cds = [c1, c2];
          /* prop frame: x=0 is the pavement's outer edge with -x towards the road, already raised to kerb height */
          var pc = X.street.police(); pc.position.set(-hw - SW, 0, 2.2); pc.rotation.y = Math.PI; sgn.add(pc); sgn.userData.police = pc;
        }
        return sgn;
      case 'finish': return I.finish(this.roadW(), e.name);
    }
    return new T.Group();
  };
  Engine.prototype.acquire = function (e, cross) {
    var key = this.keyOf(e, cross), list = this.pool[key], o = list && list.pop();
    if (!o) {
      o = this.make(e, cross); o.userData.key = key;
      var fm = o.userData.fm = [];                    /* private material copies so each object can fade in */
      o.traverse(function (m) {
        if (!m.isMesh || m.userData.noFade) return;
        if (Array.isArray(m.material)) { if (m.material.some(function (x) { return x.userData.noFade; })) return; m.material = m.material.map(function (x) { var c = x.clone(); c.userData.bt = x.transparent; c.userData.bo = x.opacity; fm.push(c); return c; }); }
        else if (!m.material.userData.noFade) { var c = m.material.clone(); c.userData.bt = m.material.transparent; c.userData.bo = m.material.opacity; m.material = c; fm.push(c); }
      });
      if (o.userData.inner) {
        o.userData.dark = o.userData.inner.material;
        if (e.t === 'pothole') { var wm = o.userData.wetM = M.WATER.clone(); wm.userData.bt = false; wm.userData.bo = 1; fm.push(wm); }
      }
    }
    o.userData.fa = -1; o.userData.px = null; o.userData.lean = 0; o.userData.lw = null;
    this.scene.add(o); return o;
  };
  Engine.prototype.release = function (o) { this.scene.remove(o); (this.pool[o.userData.key] = this.pool[o.userData.key] || []).push(o); };
  Engine.prototype.fade = function (o, a) {
    a = Math.round(a * 20) / 20;
    if (o.userData.fa === a) return; o.userData.fa = a;
    var fm = o.userData.fm;
    for (var i = 0; i < fm.length; i++) { var m = fm[i], tr = a < 1 || m.userData.bt; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } m.opacity = a * (m.userData.bo == null ? 1 : m.userData.bo); }
  };
  Engine.prototype.rider = function (o, down, spin, atk, dir, hasClub) {
    var ud = o.userData;
    if (down) { o.rotation.z = 1.35; o.rotation.y += spin || 0; o.position.y = 0.25; }
    if (ud.arm) { ud.arm.visible = atk > 0.02; ud.arm.scale.x = (dir < 0 ? -1 : 1) * Math.max(0.05, atk); ud.club.visible = !!hasClub; }
  };
  Engine.prototype.place = function (o, e, d, S, cross) {
    this.fade(o, clamp((660 - d) / 140, 0, 1));
    var line = e.t === 'stopline' || e.t === 'finish', ud = o.userData;
    this.at(line ? 180 : e.x, d, 0, o.position);
    o.rotation.set(0, -this._th + (cross ? (e.dir > 0 ? -Math.PI / 2 : Math.PI / 2) : 0), 0, 'YXZ');
    if (cross) return;
    var el = S.elapsed, ph = e.ph || 0;
    switch (e.t) {
      case 'cow': o.rotation.y += ((ph * 1.7) % 1 - 0.5) * 0.7; ud.head.rotation.x = 0.55 + Math.sin(el * 2 + ph) * 0.12; ud.tail.rotation.z = Math.sin(el * 3 + ph) * 0.35; break;
      case 'scooter': case 'bike': case 'delivery': case 'auto': case 'car':
        if (e.st === 'down') { o.rotation.z = -1.35 * (e.dir || 1); o.rotation.y += e.spin || 0; o.position.y = 0.25; break; }
        if (ud.px != null) ud.lean += (clamp(-(e.x - ud.px) * 0.15, -0.22, 0.22) - ud.lean) * 0.2; ud.px = e.x;
        o.rotation.z = e.t === 'scooter' || e.t === 'bike' || e.t === 'delivery' ? ud.lean * 1.4 : ud.lean * 0.15; o.rotation.y += ud.lean * -0.6; break;
      case 'coin': o.position.y = 1.0 + Math.sin(el * 3 + ph) * 0.12; ud.spin.rotation.y = el * 5 + ph; break;
      case 'coffee': o.position.y = 0.1 + Math.sin(el * 2) * 0.05; ud.steam.forEach(function (s, i) { var t = (el * 0.8 + i * 0.5) % 1; s.position.y = 0.8 + t * 0.6; s.material.opacity = 0.25; }); break;
      case 'club': o.position.y = 0.9; ud.spin.rotation.y = el * 3; break;
      case 'rival': this.rider(o, e.st === 'down', e.spin, e.atkT > 0 ? Math.sin((1 - e.atkT / 0.28) * Math.PI) : 0, e.adir, e.club); break;
      case 'pothole': if (ud.inner) ud.inner.material = S.wet ? ud.wetM || M.WATER : ud.dark; break;
      case 'ped':
        if (e.st === 'down') {                                      /* knocked down: thrown onto the road, dazed, with stars */
          var k = clamp((3.2 - e.downT) / 0.3, 0, 1), up = e.downT < 0.5 ? e.downT / 0.5 : 1;
          o.rotation.y += Math.PI / 2; o.rotation.z = -(e.kdir || 1) * 1.45 * k * up; o.position.y += Math.sin(Math.min(1, k) * Math.PI) * 0.6;
          if (ud.legs) { ud.legs[0].rotation.x = 0.2; ud.legs[1].rotation.x = -0.3; ud.arms[0].rotation.x = -1.2; ud.arms[1].rotation.x = 0.9; }
          if (!ud.stars && M.dizzy) ud.stars = M.dizzy(o);
          if (ud.stars) { ud.stars.visible = e.downT > 0.4; ud.stars.rotation.y = el * 4; }
          break;
        }
        if (ud.stars) ud.stars.visible = false;
        o.rotation.y += e.vx > 0 ? -Math.PI / 2 : Math.PI / 2;
        var pw = Math.sin(el * 8 + ph) * 0.5; if (ud.legs) { ud.legs[0].rotation.x = pw; ud.legs[1].rotation.x = -pw; ud.arms[0].rotation.x = -pw * 0.7; ud.arms[1].rotation.x = pw * 0.7; } break;
      case 'procession': if (ud.dancers) ud.dancers.forEach(function (dn, k) { dn.position.y = Math.abs(Math.sin(el * 6 + k)) * 0.18; }); break;
      case 'stopline':
        if (ud.cds && ud.sec !== S.signalSec + S.light) { ud.sec = S.signalSec + S.light; ud.cds.forEach(function (c) { c.set(S.signalSec, S.light === 'green' ? '#3cff7a' : '#ff3b30'); }); }
        if (ud.police) { ud.police.visible = !!S.police; if (ud.police.userData.arm) ud.police.userData.arm.rotation.z = S.light === 'green' ? 1.57 + Math.sin(el * 5) * 0.35 : 0.3; }
        break;
    }
  };
  Engine.prototype.syncEnts = function (S) {
    var f = this.frame, self = this, i, e, o, d;
    function visit(list, cross) {
      for (i = 0; i < list.length; i++) {
        e = list[i]; d = S.GY - e.y;
        if (d < -230 || d > DMAX) continue;
        o = self.objs.get(e); if (!o) { o = self.acquire(e, cross); self.objs.set(e, o); }
        o.userData.seen = f; self.place(o, e, d, S, cross);
      }
    }
    visit(S.ents, false); visit(S.cross, true);
    this.objs.forEach(function (o, k) { if (o.userData.seen !== f) { self.release(o); self.objs.delete(k); } });
  };

  Engine.prototype.updatePlayer = function (S) {
    var P = S.player, bikeMode = S.vehicle === 'bike', on = S.live && !!P;
    this.pAuto.visible = on && !bikeMode; this.pBike.visible = on && bikeMode; this.shield.visible = false;
    if (!on) { this.spot.intensity = 0; return; }
    var o = bikeMode ? this.pBike : this.pAuto;
    if (S.inv > 0 && Math.floor(S.elapsed * 14) % 2) o.visible = false;
    this.at(P.x, 0, 0, o.position);
    /* lean and heading come from how fast the vehicle is actually sliding sideways, smoothed like a suspension */
    var dt = this.pEl == null ? 0 : clamp(S.elapsed - this.pEl, 0, 0.05), vx = 0;
    if (dt > 0 && this.pPrevX != null) vx = (P.x - this.pPrevX) / dt;
    this.pEl = S.elapsed; this.pPrevX = P.x;
    if (dt > 0) {
      this.pvx += (vx - this.pvx) * (1 - Math.exp(-dt * 14));
      var yawT = clamp(Math.atan2(this.pvx * XS, Math.max(150, S.v || 0) * ZS) * 0.6, -0.3, 0.3);
      var rollT = clamp(this.pvx * (bikeMode ? 0.0016 : 0.0003), -0.5, 0.5) + S.curveAt(0) * (bikeMode ? 0.06 : 0.02);
      this.pYaw += (yawT - this.pYaw) * (1 - Math.exp(-dt * 12)); this.pRoll += (rollT - this.pRoll) * (1 - Math.exp(-dt * (bikeMode ? 9 : 7)));
    }
    var rz = -this.pRoll, ry = -this.pYaw, rx = 0, y = 0;
    if (P.spin > 0) ry += (0.7 - P.spin) * 9;
    if (S.mode === 'free' && S.tr) {
      var t = S.tr; y = t.z * 0.012; rx += 0.5 * t.wh - 0.28 * t.st + t.flip; ry += t.spinA + t.drDir * 0.55 * t.dr; rz *= 1 + t.dr;
      if (t.z < 1 && rx > 0) y += Math.sin(rx) * 0.7;
    }
    o.position.y = y; o.rotation.set(rx, ry, rz, 'YXZ');
    /* nitro booster: shown only in Auto Rush and Road Rash; flames flicker while it fires, LEDs say ready or recharging */
    var nos = o.userData.nos, N = S.nitro;
    if (nos) {
      var vis = !!N, fire = N && N.t > 0 ? N.t : 0;
      nos.kit.visible = vis;
      for (var fi = 0; fi < nos.flames.length; fi++) {
        var fl = nos.flames[fi]; fl.visible = vis && fire > 0;
        if (fl.visible) {
          var fk = 0.75 + 0.25 * Math.sin(S.elapsed * 61 + fi * 2.1) + 0.12 * Math.sin(S.elapsed * 137 + fi), ln = (bikeMode ? 0.9 : 1.2) * (0.55 + 0.45 * Math.min(1, fire * 3)) * fk;
          fl.scale.set(1, 1, ln); fl.userData.glow.scale.setScalar((bikeMode ? 0.7 : 0.95) * fk);
        }
      }
      for (var li = 0; li < nos.leds.length; li++) { var lm = nos.leds[li], rd = N && N.ready, lc = fire > 0 ? '#66ccff' : rd ? '#22ff66' : '#ff2a1a'; if (lm.userData.c !== lc) { lm.userData.c = lc; lm.emissive.set(lc); } lm.emissiveIntensity = fire > 0 ? 3 : rd ? 2 : 0.8 + 0.8 * Math.sin(S.elapsed * 8); }
    }
    if (bikeMode) this.rider(o, false, 0, P.atkT > 0 ? Math.sin((1 - P.atkT / 0.22) * Math.PI) : 0, P.atkDir, S.wpn > 0);
    if (S.shield) { this.shield.visible = true; this.shield.position.set(o.position.x, o.position.y + 0.9, o.position.z); this.shieldMat.opacity = 0.12 + 0.07 * Math.sin(S.elapsed * 8); }
    this.beamHolder.position.copy(o.position); this.beamHolder.rotation.y = ry;
    this.spot.intensity = S.beams ? 1.2 + this.u * 2.4 + (S.wet ? 0.8 : 0) : 0;
  };

  /* ---------- time of day, weather, light-up materials ---------- */
  Engine.prototype.updateEnv = function (S) {
    var u = this.u = clamp(S.dusk / 0.18, 0, 1), wet = S.wet ? 1 : 0, U = this.skyU, k, m;
    U.top.value.copy(SKY.topD).lerp(SKY.topE, u); U.mid.value.copy(SKY.midD).lerp(SKY.midE, u); U.hor.value.copy(SKY.horD).lerp(SKY.horE, u);
    if (wet) { U.top.value.lerp(SKY.rainTop, 0.7); U.mid.value.lerp(SKY.rain, 0.7); U.hor.value.lerp(SKY.rain, 0.6); }
    var mist = S.mist ? 1 : 0;
    this.scene.fog.color.copy(U.hor.value); if (mist) this.scene.fog.color.lerp(this.tmpC.set('#c9d2d8'), 0.6);
    this.scene.fog.density = 0.0105 + wet * 0.011 + mist * 0.016;
    var el = 0.95 - 0.75 * u, az = -0.55 + 0.4 * u, cb = Math.cos(el), bx = cb * Math.sin(az), by = Math.sin(el), bz = -cb * Math.cos(az);
    U.sunDir.value.set(bx, by, bz);
    var h = this.heading, ch = Math.cos(h), sh = Math.sin(h), wx = bx * ch + bz * sh, wz = -bx * sh + bz * ch;
    this.sun.position.set(wx * 90, by * 90, -18 + wz * 90);
    this.sunW = (this.sunW || new T.Vector3()).set(wx, by, wz);
    this.sun.color.copy(this.tmpC.set('#fff1dd')).lerp(this.tmpC2.set('#ff9a52'), u);
    this.sun.intensity = (2.3 - 0.9 * u) * (wet ? 0.35 : 1) * (mist ? 0.6 : 1);
    if (window.R3X && window.R3X.lightsMat) window.R3X.lightsMat.emissiveIntensity = 0.8 + Math.max(u, wet * 0.6) * 3;
    U.sunCol.value.copy(this.sun.color).multiplyScalar(wet ? 0.15 : 1);
    this.hemi.intensity = 0.6 + wet * 0.25; this.hemi.color.copy(U.mid.value);
    this.R.toneMappingExposure = 1.0 - wet * 0.08;
    this.skylineMat.color.copy(U.hor.value).lerp(this.tmpC.set(u > 0.5 ? '#3c3550' : '#6f7d8c'), 0.45 + u * 0.2);
    this.skylineLit.opacity = clamp(u * 1.4 - 0.2, 0, 1) * 0.9 + wet * 0.3;
    this.cloudMat.color.copy(this.tmpC.set('#ffffff')).lerp(this.tmpC2.set('#ffb3a0'), u * 0.8); if (wet) this.cloudMat.color.lerp(SKY.rain, 0.7);
    var night = Math.max(u, wet * 0.6);
    M.LM.tail.emissiveIntensity = 0.6 + night * 3; M.LM.head.emissiveIntensity = 0.8 + night * 3; M.LM.lamp.emissiveIntensity = night > 0.2 ? 0.5 + night * 5 : 0.1;
    for (k in M.matCache) { m = M.matCache[k]; if (m.userData.windows) m.emissiveIntensity = night * 1.7; else if (m.userData.sign) m.emissiveIntensity = night * 0.7; }
    var G = M.glowMats;
    if (G.tail) G.tail.opacity = 0.3 + night * 0.65; if (G.head) G.head.opacity = 0.2 + night * 0.7; if (G.lamp) G.lamp.opacity = night > 0.2 ? night * 0.75 : 0;
    if (G.bulb) G.bulb.opacity = 0.6 + night * 0.4; if (G.coin) G.coin.opacity = 0.5;
    ['red', 'amber', 'green'].forEach(function (c) { var on = S.light === c; M.LM.sig[c].emissiveIntensity = on ? 3 : 0; M.LM.sig[c].color.set(on ? M.GLOW_COL[c] : '#2a2d33'); if (G[c]) G[c].opacity = on ? 0.95 : 0; });
    /* dry photo asphalt brings its own roughness map (mean 0.88), so the material factor goes to 1 */
    var rm = wet ? M.tex.roadWet() : this.roadRgh[this.roadKey] || null; if (this.roadMat.roughnessMap !== rm) { this.roadMat.roughnessMap = rm; this.roadMat.needsUpdate = true; }
    this.roadMat.roughness = wet ? 0.75 : rm ? 1 : 0.88; this.roadMat.metalness = wet ? 0.35 : 0; this.roadMat.color.set(wet ? '#8d949c' : '#ffffff');
    var now = performance.now();
    if (!this.cubeEnv && (Math.abs(u - this.envU) > 0.06 || wet !== this.envWet) && now - this.envT > 400) {
      if (this.envRT) this.envRT.dispose();
      this.envRT = this.pmrem.fromScene(this.envScene, 0.02); this.scene.environment = this.envRT.texture;
      this.envU = u; this.envWet = wet; this.envT = now;
    }
  };

  /* chase camera: trails the player sideways a little late so lane changes read, sinks lower and further back
     with speed, rises with Freestyle jumps, banks gently into bends and drifts slowly behind the menu */
  var CAM = { auto: { back: -190, h: 5.0, look: 360 }, bike: { back: -165, h: 4.1, look: 350 } };
  Engine.prototype.updateCamera = function (S) {
    var cam = this.cam, el = S.elapsed, dt = this.camEl == null ? 0.016 : clamp(el - this.camEl, 0, 0.05), live = S.live && !!S.player, red = S.reduce;
    this.camEl = el;
    var px = live ? S.player.x : 180, pre = S.vehicle === 'bike' ? CAM.bike : CAM.auto, spd = clamp(((S.v || 0) - 250) / 900, 0, 1);
    var top = S.view === 'top', nos = live && S.nitro && S.nitro.t > 0;
    /* top view: a high overhead camera a little behind the vehicle, looking steeply down the road */
    var tLat = live ? (px - 180) * (top ? 0.3 : 0.6) : Math.sin(el * 0.25) * 45, tBack = top ? -150 - spd * 25 - (nos ? 10 : 0) : pre.back - spd * 22 - (nos ? 14 : 0), tH = top ? 16 + spd * 3 + (nos ? 1 : 0) : pre.h - spd * 0.55 + (live ? 0 : 1.4);
    var air = live && S.tr ? S.tr.z * 0.012 * 0.55 : 0;
    var c = this.cs || (this.cs = { lat: tLat, back: tBack, h: tH, look: 0, roll: 0, air: 0 });
    var kLat = 1 - Math.exp(-dt * 4.5), kSlow = 1 - Math.exp(-dt * 2.5);
    c.lat += (tLat - c.lat) * kLat; c.back += (tBack - c.back) * kSlow; c.h += (tH - c.h) * kSlow;
    c.air += (air - c.air) * (1 - Math.exp(-dt * 6));
    c.look += ((live ? (px - 180) * (top ? 0.1 : 0.25) + c.lat * 0.5 : c.lat * 0.4) - c.look) * kLat;
    c.ld = c.ld == null ? 0 : c.ld; c.ld += ((top ? 1 : 0) - c.ld) * kSlow;
    var bend = top ? 0 : clamp(-S.curveAt(80) * (S.vehicle === 'bike' ? 0.035 : 0.022), -0.08, 0.08), steer = live && !top ? clamp(-(this.pvx || 0) * 0.00012, -0.05, 0.05) : 0;
    c.roll += (bend + steer - c.roll) * (1 - Math.exp(-dt * 3));
    this.at(180 + c.lat, c.back, 0, this.camPos); this.camPos.y = c.h + c.air;
    this.at(180 + c.look, (pre.look - spd * 30) * (1 - c.ld) + (60 + spd * 30) * c.ld, 0, this.camLook); this.camLook.y = (0.9 + c.air * 0.8) * (1 - c.ld);
    if (S.shake > 0 && !red) {
      var a = Math.min(1, S.shake * 3) * 0.2;
      this.camPos.x += (Math.sin(el * 53) + Math.sin(el * 31.7)) * 0.5 * a; this.camPos.y += (Math.sin(el * 47.3) + Math.sin(el * 23.1)) * 0.5 * a;
    }
    cam.position.copy(this.camPos); cam.lookAt(this.camLook);
    if (!red) cam.rotateZ(c.roll);
    var nk = live && S.nitro && S.nitro.t > 0 ? 1 : 0; this.nosK = (this.nosK || 0) + (nk - (this.nosK || 0)) * (1 - Math.exp(-dt * (nk ? 8 : 2.5)));
    var fov = (this.w > this.h ? 50 : 62) + (red ? 0 : (spd * 9 + this.nosK * 8) * (top ? 0.4 : 1));
    if (Math.abs(fov - cam.fov) > 0.05) { cam.fov += (fov - cam.fov) * (1 - Math.exp(-dt * 3)); cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld(); cam.getWorldDirection(this.camDir);
    this.skyGroup.position.copy(cam.position); this.skyGroup.rotation.y = this.heading;
  };

  Engine.prototype.resize = function (lite) {
    var w = this.cv.clientWidth, h = this.cv.clientHeight, pr = Math.min(lite ? 1 : 2, window.devicePixelRatio || 1), lt = !!lite;
    if (!w || !h) return false;
    /* lite must also re-run on 1x screens, where pr does not change, so MSAA and the shadow map drop with it */
    if (w !== this.w || h !== this.h || pr !== this.pr || lt !== this.lite) {
      this.w = w; this.h = h; this.pr = pr; this.lite = lt; this.R.setPixelRatio(pr); this.R.setSize(w, h, false);
      this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
      if (this.onResize) this.onResize(Math.round(w * pr), Math.round(h * pr), lite);
      this.sun.shadow.mapSize.set(lite ? 1024 : 4096, lite ? 1024 : 4096);
      if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    }
    return true;
  };

  Engine.prototype.render = function (S) {
    if (!this.resize(S.lite)) return;
    this.frame++;
    if (this.lastWs != null) this.heading = (this.heading + S.curveAt(0) * KC * clamp(S.ws - this.lastWs, 0, 80) * ZS) % (Math.PI * 2);
    this.lastWs = S.ws;
    if (S.sceneKey !== this.sceneKey) {                 /* a new stretch: rebuild the roadside with its own scenery and businesses */
      var selfB = this; this.sceneKey = S.sceneKey;
      if (this.blocks) this.blocks.forEach(function (o) { selfB.scene.remove(o); if (o.userData.onDrop) o.userData.onDrop(); }), this.blocks.clear();
    }
    this.centerline(S); this.updateRoad(S); this.syncLandmarks(S); this.syncBlocks(S); this.syncMetro(S); this.syncEnts(S);
    this.updateEnv(S); this.updatePlayer(S); this.updateCop(S); this.syncRacers(S); this.updateCamera(S); this.updateTrain(S);
    if (this.updateFx) this.updateFx(S);
    if (!S.lite) this.envStep();
    this.draw(S);
    if ((S.state === 'menu' || S.state === 'stopped') && this.frame > 90 && this.frame % 3 === 0) this.prewarm();
  };
  Engine.prototype.draw = function () { this.R.render(this.scene, this.cam); };
  /* Online race rivals: each racer's auto or bike in their own colour with a floating name tag, at their real distance
     ahead or behind (S.racers comes from index.html). Names come from other players, so they are only drawn as text. */
  function nameTag(name, col) {
    var c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 256; c.height = 64;
    g.fillStyle = 'rgba(20,21,24,0.8)'; g.beginPath(); if (g.roundRect) g.roundRect(4, 8, 248, 48, 16); else g.rect(4, 8, 248, 48); g.fill();
    g.fillStyle = col; g.beginPath(); g.arc(26, 32, 8, 0, 7); g.fill();
    g.fillStyle = '#ffffff'; g.font = '700 28px "DM Sans", system-ui, sans-serif'; g.textBaseline = 'middle'; g.fillText(name, 42, 33, 200);
    var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding;
    var s = new T.Sprite(new T.SpriteMaterial({ map: t, depthWrite: false, transparent: true, fog: false })); s.scale.set(3.6, 0.9, 1); s.renderOrder = 5;
    return s;
  }
  Engine.prototype.syncRacers = function (S) {
    var L = S.racers || [], f = this.frame, self = this, i, r, o;
    if (!this.racerObjs) this.racerObjs = new Map();
    for (i = 0; i < L.length; i++) {
      r = L[i]; o = this.racerObjs.get(r.k);
      if (o && (o.userData.veh !== r.veh || o.userData.n !== r.n || o.userData.c !== r.c)) { this.dropRacer(r.k, o); o = null; }
      if (!o) {
        o = new T.Group();
        o.add(r.veh === 'b' ? M.v.bike(r.c, '#f1efe6', r.c) : M.v.auto(34 * XS, r.c, '#25282c'));
        var tag = nameTag(r.n, r.c); tag.position.set(0, r.veh === 'b' ? 2.6 : 2.9, 0); o.add(tag);
        o.userData = { veh: r.veh, n: r.n, c: r.c, tag: tag };
        this.racerObjs.set(r.k, o); this.scene.add(o);
      }
      o.userData.seen = f; this.at(r.x, r.d, 0, o.position); o.rotation.set(0, -this._th, 0);
    }
    this.racerObjs.forEach(function (q, k) { if (q.userData.seen !== f) self.dropRacer(k, q); });
  };
  Engine.prototype.dropRacer = function (k, o) {
    this.scene.remove(o); this.racerObjs.delete(k);
    var tg = o.userData.tag; if (tg) { tg.material.map.dispose(); tg.material.dispose(); }
  };
  /* Shader warm-up: the first sight of a landmark compiles its material variants (vertex colours, flat shading, alpha-cut
     foliage and flags), which can stall a frame by ~150 ms mid-drive. While the menu or a checkpoint card is up, build each
     landmark kind once, compile its programs against the same scene and render target the game draws with, upload its
     textures, then drop it. One kind per call, so the menu stays responsive; anything left over compiles on first sight. */
  Engine.prototype.prewarm = function () {
    var q = this.warmQ, R = this.R, P = this.post, o = null, prev;
    if (!q) { var X = window.R3X && window.R3X.lm; q = this.warmQ = X ? Object.keys(X) : []; }
    if (!q.length) return;
    var k = q.shift();
    try {
      o = M.scene.landmark(k, k, 1, ''); o.position.set(0, -400, 0); this.scene.add(o);
      prev = R.getRenderTarget(); if (P && P.ok && P.rt) R.setRenderTarget(P.rt);
      R.compile(this.scene, this.cam);
      if (R.initTexture) o.traverse(function (m) { var mt = m.material; if (mt && !Array.isArray(mt) && mt.map) R.initTexture(mt.map); });
    } catch (e) { /* warm-up is best effort */ }
    if (prev !== undefined) R.setRenderTarget(prev);
    if (o) { this.scene.remove(o); if (M.dropNames) M.dropNames(o); }
  };
  /* the chasing police: a jeep in Auto Rush, a bike in Road Rash; d = -gap puts it right behind you when it closes in */
  Engine.prototype.updateCop = function (S) {
    if (!this.copJeep) { this.copJeep = M.v.jeep(); this.copBike = M.v.bike('#1f3a6e', '#f1efe6', '#e8e4da'); this.scene.add(this.copJeep); this.scene.add(this.copBike); }
    var c = S.cop, on = !!(c && S.live), o = c && c.jeep ? this.copJeep : this.copBike;
    this.copJeep.visible = on && o === this.copJeep; this.copBike.visible = on && o === this.copBike;
    var G = M.glowMats, ph = Math.floor(S.elapsed * 7) % 2;
    if (G.copR) { G.copR.opacity = on ? (ph ? 1 : 0.1) : 0; G.copB.opacity = on ? (ph ? 0.1 : 1) : 0; }
    if (!on) return;
    this.at(c.x, -c.gap, 0, o.position); o.rotation.set(0, -this._th + Math.sin(S.elapsed * 3) * 0.03, 0);
  };
  /* Namma Metro viaduct: one piece every 4 blocks along the left side for the whole metro stretch, so the train never runs
     without a track under it. Each pillar gets an extension below road level so it reaches the ground on raised roads. */
  Engine.prototype.syncMetro = function (S) {
    var X = window.R3X && window.R3X.struct, f = this.frame, self = this, L = 4 * S.SL, k, o, d;
    if (!this.metroP) this.metroP = new Map();
    if (X && X.metroSpan && S.metro) for (k = Math.floor((S.ws + DMIN) / L); k <= Math.floor((S.ws + DMAX) / L); k++) {
      o = this.metroP.get(k);
      if (!o) {
        o = X.metroSpan(L * ZS + 0.3);
        M.h.mesh(M.h.cylG(0.85, 0.95, 9, 12), M.std('#bdb7ab', { r: 0.9 }), 0.8, -4.5, 0, o);
        M.h.box(o, 3.2, 0.8, 3.2, M.std('#a7a49d', { r: 0.95 }), 0.8, -0.1, 0);
        this.metroP.set(k, o); this.scene.add(o);
      }
      o.userData.seen = f; o.visible = S.view !== 'top'; d = k * L - S.ws;   /* overhead the viaduct deck would cover the lanes */
      this.at(180 - (this.eL + SW) / XS, d, 0, o.position); o.rotation.y = -this._th + Math.PI;
    }
    this.metroP.forEach(function (q, key) { if (q.userData.seen !== f) { self.scene.remove(q); self.metroP.delete(key); } });
  };
  Engine.prototype.updateTrain = function (S) {
    var X = window.R3X && window.R3X.struct, dt = this.tEl == null ? 0 : clamp(S.elapsed - this.tEl, 0, 0.05); this.tEl = S.elapsed;
    if (!X || !X.train) return;
    if (!this.train) { this.train = X.train(); this.scene.add(this.train); this.trainW = S.ws + 1800; }
    this.train.visible = !!S.metro && S.view !== 'top';
    if (!S.metro) return;
    this.trainW -= dt * 420; if (this.trainW < S.ws - 500) this.trainW = S.ws + 1900;
    this.at(180 - (this.eL + SW - 2.75) / XS, this.trainW - S.ws, 11.55, this.train.position);
    this.train.rotation.y = -this._th;
  };
  /* Reflections: every 40 frames, capture the street around the camera into a small cube map (one face per frame so
     there is no hitch), then prefilter it for glossy and rough surfaces. Car paint, glass and wet roads reflect the real scene. */
  Engine.prototype.envStep = function () {
    /* own cycle counter so the first capture starts at face 0 with the camera placed; far must reach the sky dome (r 1500) */
    var R = this.R, k = this.envK = this.envK == null ? 0 : (this.envK + 1) % 40;
    if (!this.cubeCam) { this.cubeRT = new T.WebGLCubeRenderTarget(96, { type: T.HalfFloatType }); this.cubeCam = new T.CubeCamera(0.5, 2000, this.cubeRT); this.scene.add(this.cubeCam); }
    if (k === 0) { this.cubeCam.position.set(this.cam.position.x, 2.4, this.cam.position.z - 12); this.cubeCam.updateMatrixWorld(true); }
    if (k < 6) {
      var prev = R.getRenderTarget(), au = R.shadowMap.autoUpdate, sp = this.sparks && this.sparks.pts.visible;
      R.shadowMap.autoUpdate = false; if (this.sparks) { this.sparks.pts.visible = false; this.smoke.pts.visible = false; }
      R.setRenderTarget(this.cubeRT, k); R.render(this.scene, this.cubeCam.children[k]); R.setRenderTarget(prev);
      R.shadowMap.autoUpdate = au; if (this.sparks) { this.sparks.pts.visible = sp; this.smoke.pts.visible = sp; }
    } else if (k === 6) {
      /* refilter into the same target: no reallocation, and an unchanged environment texture keeps every material's program */
      var rt = this.pmrem.fromCubemap(this.cubeRT.texture, this.cubeEnv || null);
      if (this.envRT) { this.envRT.dispose(); this.envRT = null; }
      this.cubeEnv = rt; this.scene.environment = rt.texture;
    }
  };

  /* game coordinates (x across, d ahead, h meters up) to the 360x600 overlay canvas */
  Engine.prototype.project = function (x, d, h) {
    var p = this.at(x, d, h == null ? 0.5 : h, this._pv), cam = this.cam, q = cam.position;
    var depth = (p.x - q.x) * this.camDir.x + (p.y - q.y) * this.camDir.y + (p.z - q.z) * this.camDir.z;
    if (depth < 0.3) return { x: -999, y: -999, s: 0 };
    p.project(cam);
    var ppm = 300 / (depth * Math.tan(cam.fov * Math.PI / 360));
    var VW = 600 * (this.w / this.h || 0.6);
    return { x: (p.x + 1) / 2 * VW - (VW - 360) / 2, y: (1 - p.y) * 300, s: ppm * XS / KX };
  };
  Engine.prototype.show = function (on) { var v = on ? '' : 'none'; if (this.cv.style.display !== v) this.cv.style.display = v; };

  window.Rush3D = {
    Engine: Engine, K: { XS: XS, ZS: ZS },
    create: function (cv2d) {
      var E = new Engine(cv2d);
      return { render: function (S) { E.render(S); }, project: function (x, d, h) { return E.project(x, d, h); }, show: function (on) { E.show(on); },
        fx: function (k, x, d, c, n) { if (E.fx) E.fx(k, x, d, c, n); }, engine: E };
    }
  };
})();
