/* Bangalore Rush 3D: temples, churches, the Ulsoor gurudwara and the City Market Jamia Masjid (Three.js r149 classic build).
   Needs models.js first (window.R3M); load after models-landmarks.js. Merges its builders into window.R3X.lm (never overwrites).
   Same local frame as models-landmarks.js: the road is on -X with the pavement edge at x=0, y is up, z runs along the road.
   Each builder fills group p and returns its half-length along z in metres. No per-frame logic, no external assets. */
(function () {
  'use strict';
  var T = THREE, M = window.R3M;
  if (!M || !M.h) return;
  var h = M.h, std = M.std, G = h.G, TX = h.TX, hsh = M.hsh, PI = Math.PI;
  var KN = '"Noto Sans Kannada", "Kannada Sangam MN", "Nirmala UI", sans-serif';
  var CLOTH = ['#c0392b', '#e67e22', '#f1c40f', '#16a085', '#2980b9', '#8e44ad', '#d35400', '#e84393', '#2c3e50', '#ecf0f1', '#27ae60', '#b03060'];
  var GREENS = ['#4f8a43', '#3f7a3a', '#5e9a4c', '#477f3c'];
  var GOLD = std('#d6a83a', { r: 0.28, m: 0.85 }), STEEL = std('#c3c7cc', { r: 0.3, m: 0.85 }), DARK = std('#1b1916', { r: 0.9 });
  var PAVE = std('#b5b0a6', { r: 0.9 }), LAWN = std('#4f8a43', { r: 1 }), WASH = std('#efe9dc', { r: 0.85 });
  var WATERM = std('#2f6577', { r: 0.06, m: 0.5 }), LAKEM = std('#3c6f7d', { r: 0.08, m: 0.4 });

  /* ---------- small helpers (file-local copies of the models-landmarks.js ones, plus a few more) ---------- */
  function bx(p, w, ht, d, mat, x, y, z) { return h.box(p, w, ht, d, mat, x, y, z); }
  function cy(p, rt, rb, ht, seg, mat, x, y, z) { return h.mesh(h.cylG(rt, rb, ht, seg), mat, x, y, z, p); }
  function ball() { return G('tqball', function () { return new T.SphereGeometry(1, 20, 14); }); }
  function ell(p, mat, x, y, z, rx, ry, rz) { var m = h.mesh(ball(), mat, x, y, z, p); m.scale.set(rx, ry, rz); return m; }
  function coneG(r, ht, seg) {                     /* base at y=0 */
    return G('tqcone' + r + ',' + ht + ',' + seg, function () { var c = new T.ConeGeometry(r, ht, seg); c.translate(0, ht / 2, 0); if (seg === 4) c.rotateY(PI / 4); return c; });
  }
  function cone(p, r, ht, seg, mat, x, y, z) { return h.mesh(coneG(r, ht, seg), mat, x, y, z, p); }
  function domeG() { return G('tqdome', function () { return new T.SphereGeometry(1, 24, 12, 0, PI * 2, 0, PI / 2); }); }
  function flat(p, w, d, mat, x, y, z) {          /* horizontal plane, w along x, d along z */
    var m = h.mesh(G('tqpl' + w + ',' + d, function () { var q = new T.PlaneGeometry(w, d); q.rotateX(-PI / 2); return q; }), mat, x, y, z, p, true);
    m.receiveShadow = true; return m;
  }
  /* vertical plane facing the road (-X) unless dir is 'z' (+Z) or 'nz' (-Z): used for one-off facade paintings */
  function plane(p, mat, w, ht, x, y, z, dir) {
    var m = new T.Mesh(G('tqfp' + (dir || 'x') + w + 'x' + ht, function () {
      var q = new T.PlaneGeometry(w, ht); if (!dir || dir === 'x') q.rotateY(-PI / 2); else if (dir === 'nz') q.rotateY(PI); return q;
    }), mat);
    m.position.set(x, y, z); m.receiveShadow = true; p.add(m); return m;
  }
  /* instanced copies; each q = [x, y, z, rotY, sx, sy, sz, rotZ, colour] (everything after z optional; sy, sz default to sx) */
  var O3 = new T.Object3D(), C3 = new T.Color();
  function inst(p, geo, mat, pts) {
    var im = new T.InstancedMesh(geo, mat, pts.length), i, q;
    for (i = 0; i < pts.length; i++) {
      q = pts[i]; O3.position.set(q[0], q[1], q[2]); O3.rotation.set(0, q[3] || 0, q[7] || 0);
      O3.scale.set(q[4] || 1, q[5] || q[4] || 1, q[6] || q[4] || 1); O3.updateMatrix(); im.setMatrixAt(i, O3.matrix);
      if (q[8]) im.setColorAt(i, C3.set(q[8]));
    }
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; p.add(im); return im;
  }
  var icCache = {};                                /* white materials kept apart for instance-coloured meshes */
  function icM(r, fl) { var k = r + (fl ? 'f' : ''); return icCache[k] || (icCache[k] = new T.MeshStandardMaterial({ color: '#ffffff', roughness: r, flatShading: !!fl })); }
  /* a capsule between two points (limbs of the statues) */
  var V1 = new T.Vector3(), UP = new T.Vector3(0, 1, 0);
  function caps(p, a, b, r, mat) {
    V1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); var L = V1.length(); V1.normalize();
    var m = h.mesh(G('tqcap' + r + ',' + L.toFixed(2), function () { return new T.CapsuleGeometry(r, L, 6, 14); }), mat, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, p);
    m.quaternion.setFromUnitVectors(UP, V1); return m;
  }
  /* people: two instanced meshes for a whole crowd */
  function crowd(p, n, seed, x0, x1, z0, z1, y0) {
    var b = [], hd = [], i, x, z, s, y = y0 || 0, r;
    for (i = 0; i < n; i++) {
      r = function (k) { return hsh(seed * 977 + i * 131 + k * 17); };
      x = x0 + (x1 - x0) * r(1); z = z0 + (z1 - z0) * r(2); s = 0.9 + r(5) * 0.18;
      b.push([x, y + 0.63 * s, z, 0, 1, s, 1, 0, h.pick(CLOTH, r(3))]);
      hd.push([x, y + 1.38 * s, z, 0, 1, 1, 1, 0, h.pick(h.SKIN, r(4))]);
    }
    inst(p, G('tqpb', function () { return new T.CylinderGeometry(0.17, 0.23, 1.25, 8); }), icM(0.85), b);
    inst(p, h.sphereG(0.12, 8, 6), icM(0.8), hd);
  }
  /* broadleaf trees (rain trees, gulmohar when flowering): each item [x, z, size, flowering, baseY] */
  function grove(p, list, seed) {
    var tr = [], cn = [];
    list.forEach(function (q, i) {
      var s = q[2] || 1, v = hsh(seed * 31 + i * 7 + 1), y = q[4] || 0, k, a, r;
      tr.push([q[0], y + 1.7 * s, q[1], 0, s]);
      for (k = 0; k < 5; k++) {
        a = k * 1.3 + v * 3; r = (k ? 1.6 : 2.2) * s;
        cn.push([q[0] + Math.cos(a) * (k ? 1.4 : 0) * s, y + (4.2 + (k ? (k % 2) * 0.6 : 0.6)) * s, q[1] + Math.sin(a) * (k ? 1.4 : 0) * s, v * 6, r, r * 0.72, r, 0, q[3] && k % 2 ? '#d8452b' : GREENS[(k + i) % 4]]);
      }
    });
    inst(p, h.cylG(0.22, 0.34, 3.4, 8), std('#5b4636', { r: 0.95, flat: true }), tr);
    inst(p, G('tqcanopy', function () { return new T.IcosahedronGeometry(1, 1); }), icM(0.9, true), cn);
  }
  /* coconut palms: three instanced meshes for any number; each item [x, z, height, baseY] */
  function coco(p, list, seed) {
    var tk = [], fr = [], nut = [];
    list.forEach(function (q, i) {
      var H = q[2] || 9, v = hsh(seed * 53 + i * 11 + 2), lean = 0.05 + v * 0.13, dir = hsh(seed * 7 + i * 29) * PI * 2, y = q[3] || 0, k;
      var tx = -Math.sin(lean) * H, ty = Math.cos(lean) * H, ox = tx * Math.cos(dir), oz = -tx * Math.sin(dir);
      tk.push([q[0] + ox / 2, y + ty / 2, q[1] + oz / 2, dir, 1, H, 1, lean]);
      for (k = 0; k < 9; k++) fr.push([q[0] + ox, y + ty, q[1] + oz, k * 0.7 + v * 3, 1, 1, 1, -0.3 - (k % 3) * 0.2]);
      nut.push([q[0] + ox, y + ty - 0.3, q[1] + oz, 0, 0.5]);
    });
    inst(p, G('tqtrunk', function () { return new T.CylinderGeometry(0.15, 0.23, 1, 7); }), std('#86735a', { r: 0.95, flat: true }), tk);
    inst(p, G('tqfrond', function () { var b = new T.PlaneGeometry(3.6, 0.75, 3, 1); b.translate(1.8, 0, 0); b.rotateX(-PI / 2); return b; }), std('#4a8a3a', { r: 0.85, side: true, flat: true }), fr);
    inst(p, h.sphereG(1, 8, 6), std('#6a7a2a', { r: 0.8 }), nut);
  }
  /* bilingual sign facing the road; postBoard stands it on two posts */
  function bboard(p, lines, bg, fg, w, ht, x, y, z, lit) {
    var key = 'tqbb' + lines.join('|') + bg + fg + w + 'x' + ht;
    var tex = TX(key, function () {
      var cw = 1024, ch = Math.max(96, Math.round(1024 * ht / w));
      return h.canvasTex(cw, ch, function (g) {
        g.fillStyle = bg; g.fillRect(0, 0, cw, ch); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(10, 10, cw - 20, ch - 20);
        g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
        var n = lines.length, lh = (ch - 30) / n, i;
        for (i = 0; i < n; i++) { g.font = '700 ' + Math.floor(lh * 0.6) + 'px ' + KN; g.fillText(lines[i], cw / 2, 15 + lh * (i + 0.52), cw - 60); }
      });
    });
    var m = std('#ffffff', { r: 0.5, map: tex, e: lit ? '#ffffff' : null, ei: 0 });
    if (lit) { m.emissiveMap = m.map; m.userData.sign = true; }
    return plane(p, m, w, ht, x, y, z, 'x');
  }
  function postBoard(p, lines, bg, fg, w, ht, x, y, z) {
    var pole = std('#6f747b', { r: 0.45, m: 0.6 });
    bx(p, 0.12, y + ht / 2, 0.12, pole, x + 0.1, (y + ht / 2) / 2, z - w / 2 + 0.3);
    bx(p, 0.12, y + ht / 2, 0.12, pole, x + 0.1, (y + ht / 2) / 2, z + w / 2 - 0.3);
    return bboard(p, lines, bg, fg, w, ht, x - 0.02, y, z, false);
  }

  /* ---------- geometry ---------- */
  /* box whose UVs are in world units: one texture tile covers tu metres across and tv metres up */
  function tboxG(w, ht, d, tu, tv) {
    return G('tqtb' + [w, ht, d, tu, tv].join(','), function () {
      var g = new T.BoxGeometry(w, ht, d), uv = g.attributes.uv, dims = [[d, ht], [d, ht], [w, d], [w, d], [w, ht], [w, ht]], i, f;
      for (i = 0; i < uv.count; i++) { f = dims[Math.floor(i / 4)]; uv.setXY(i, uv.getX(i) * f[0] / tu, uv.getY(i) * f[1] / tv); }
      return g;
    });
  }
  function tbx(p, w, ht, d, mat, x, y, z, tu, tv) { return h.mesh(tboxG(w, ht, d, tu, tv), mat, x, y, z, p); }
  function latheG(key, pts, seg) { return G('tqla' + key, function () { return new T.LatheGeometry(pts.map(function (q) { return new T.Vector2(q[0], q[1]); }), seg || 16); }); }
  var ONION = [[0.72, 0], [0.9, 0.08], [1, 0.22], [0.98, 0.36], [0.86, 0.52], [0.64, 0.66], [0.4, 0.77], [0.2, 0.86], [0.08, 0.93], [0.02, 1]];
  var KAL = [[0.01, 0], [0.3, 0], [0.33, 0.05], [0.2, 0.1], [0.34, 0.24], [0.4, 0.38], [0.33, 0.52], [0.15, 0.6], [0.19, 0.66], [0.08, 0.73], [0.05, 1.05], [0.01, 1.08]];
  function onionG() { return latheG('onion', ONION, 18); }          /* unit onion dome: scale (r, height, r) */
  function kalashaG() { return latheG('kalasha', KAL, 10); }        /* pot finial, 1.08 m tall at scale 1 */
  function shalaG() {                                                /* unit barrel vault, axis along z, curved side up */
    return G('tqshala', function () { var c = new T.CylinderGeometry(1, 1, 1, 14, 1, false, 0, PI); c.rotateX(PI / 2); c.rotateZ(PI / 2); return c; });
  }
  function prismG() {                                                /* unit gable: triangle across z (base 1, height 1), length 1 along x */
    return G('tqprism', function () {
      var s = new T.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1);
      var g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5); g.rotateY(PI / 2); return g;
    });
  }
  /* lumpy granite boulder: an icosphere pushed in and out by a hash of each vertex position (so shared corners stay shut) */
  function rockG(seed) {
    return G('tqrock' + seed, function () {
      var g = new T.IcosahedronGeometry(1, 2), pa = g.attributes.position, i, x, y, z, n;
      for (i = 0; i < pa.count; i++) {
        x = pa.getX(i); y = pa.getY(i); z = pa.getZ(i);
        n = 0.84 + 0.26 * hsh(seed * 7919 + Math.round(x * 40) * 73 + Math.round(y * 40) * 151 + Math.round(z * 40) * 283);
        pa.setXYZ(i, x * n, (y < 0 ? y * 0.3 : y) * n, z * n);
      }
      g.computeVertexNormals(); return g;
    });
  }
  /* snow-capped peak with vertex colours: grey rock below, snow above a ragged line */
  function peakG(seed) {
    return G('tqpeak' + seed, function () {
      var g = new T.ConeGeometry(1, 1, 14, 7, true), pa, n, col, i, x, y, z, k, j, c = new T.Color(), snow = new T.Color('#eef1f4'), rock = new T.Color('#7b7670');
      g.translate(0, 0.5, 0); pa = g.attributes.position; n = pa.count; col = new Float32Array(n * 3);
      for (i = 0; i < n; i++) {
        x = pa.getX(i); y = pa.getY(i); z = pa.getZ(i);
        k = hsh(seed * 131 + Math.round(x * 40) * 977 + Math.round(y * 40) * 59 + Math.round(z * 40) * 7);
        j = y > 0.98 ? 0 : 0.24 * (k - 0.5) * (0.4 + (1 - y));
        pa.setXYZ(i, x * (1 + j), y + (y > 0.02 && y < 0.98 ? (k - 0.5) * 0.07 : 0), z * (1 + j));
        if (y + (k - 0.5) * 0.25 > 0.45) c.copy(snow); else c.copy(rock).multiplyScalar(0.85 + k * 0.3);
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
      g.setAttribute('color', new T.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
    });
  }

  /* ---------- textures ---------- */
  /* canvas colour that renders the same as an untextured std() face of that hex (std colours are not sRGB-decoded, textures are) */
  var CC = new T.Color();
  function sc(hex) {
    CC.set(hex);
    var f = function (v) { v = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; return Math.round(Math.max(0, Math.min(1, v)) * 255); };
    return 'rgb(' + f(CC.r) + ',' + f(CC.g) + ',' + f(CC.b) + ')';
  }
  function speckle(g, w, ht, n, a, light) {
    for (var i = 0; i < n; i++) {
      g.fillStyle = (light && hsh(i * 3 + 1) < 0.5) ? 'rgba(255,255,255,' + (a * hsh(i * 7 + 2)).toFixed(3) + ')' : 'rgba(0,0,0,' + (a * hsh(i * 7 + 2)).toFixed(3) + ')';
      g.fillRect(hsh(i * 11 + 3) * w, hsh(i * 13 + 4) * ht, 1 + hsh(i * 17) * 2, 1 + hsh(i * 19) * 2);
    }
  }
  function archPath(g, kind, x, y, w, hh) {      /* opening outline: top-left x,y; w wide; hh tall */
    var r = w / 2, cx = x + r;
    g.beginPath(); g.moveTo(x, y + hh);
    if (kind === 'point') { g.lineTo(x, y + w * 0.62); g.quadraticCurveTo(x + w * 0.04, y + w * 0.12, cx, y); g.quadraticCurveTo(x + w * 0.96, y + w * 0.12, x + w, y + w * 0.62); }
    else if (kind === 'ogee') { g.lineTo(x, y + w * 0.55); g.quadraticCurveTo(x, y + w * 0.16, cx - w * 0.13, y + w * 0.1); g.lineTo(cx, y); g.lineTo(cx + w * 0.13, y + w * 0.1); g.quadraticCurveTo(x + w, y + w * 0.16, x + w, y + w * 0.55); }
    else if (kind === 'rect') { g.lineTo(x, y); g.lineTo(x + w, y); }
    else { g.lineTo(x, y + r); g.arc(cx, y + r, r, PI, 0); }
    g.lineTo(x + w, y + hh); g.closePath();
  }
  function stoneTex() {                           /* granite ashlar, one tile = 2 x 2 m */
    return TX('tqstone', function () {
      return h.canvasTex(256, 256, function (g, w, ht) {
        var i, j, v;
        g.fillStyle = sc('#8f887c'); g.fillRect(0, 0, w, ht);
        for (j = 0; j < 4; j++) for (i = -1; i < 3; i++) {
          v = hsh(j * 7 + i * 13 + 5) * 0.2 - 0.1;
          g.fillStyle = v > 0 ? 'rgba(255,255,255,' + v.toFixed(3) + ')' : 'rgba(0,0,0,' + (-v).toFixed(3) + ')';
          g.fillRect(i * 128 + (j % 2) * 64 + 2, j * 64 + 2, 124, 60);
        }
        g.fillStyle = 'rgba(30,26,22,.45)';
        for (j = 0; j < 4; j++) { g.fillRect(0, j * 64, w, 2); for (i = 0; i < 2; i++) g.fillRect(i * 128 + (j % 2) * 64, j * 64, 2, 64); }
        speckle(g, w, ht, 3000, 0.16, true);
      }, true);
    });
  }
  function stoneM() { return std('#ffffff', { r: 0.92, map: stoneTex() }); }
  function rockTex() {                            /* weathered granite of the Bengaluru hillocks: rain streaks and lichen */
    return TX('tqrock', function () {
      return h.canvasTex(256, 256, function (g, w, ht) {
        var i;
        g.fillStyle = '#8a8278'; g.fillRect(0, 0, w, ht);
        for (i = 0; i < 40; i++) { g.fillStyle = 'rgba(40,36,32,' + (0.08 + hsh(i * 5) * 0.14).toFixed(3) + ')'; g.fillRect(hsh(i * 3 + 1) * w, 0, 3 + hsh(i * 7) * 10, ht); }
        for (i = 0; i < 60; i++) {
          g.fillStyle = 'rgba(' + (hsh(i) < 0.5 ? '60,58,50' : '205,200,190') + ',' + (0.06 + hsh(i * 9) * 0.1).toFixed(3) + ')';
          g.beginPath(); g.arc(hsh(i * 11) * w, hsh(i * 13) * ht, 4 + hsh(i * 17) * 18, 0, PI * 2); g.fill();
        }
        speckle(g, w, ht, 4000, 0.18, true);
      }, true);
    });
  }
  function rockM() { return std('#ffffff', { r: 0.95, flat: true, map: rockTex() }); }
  function kaviTex() {                            /* red-ochre and white temple-wall stripes; one tile = 0.9 m, full wall height */
    return TX('tqkavi', function () {
      return h.canvasTex(128, 128, function (g, w, ht) {
        g.fillStyle = sc('#efe9dc'); g.fillRect(0, 0, w, ht);
        g.fillStyle = '#a8432a'; g.fillRect(w / 2, ht * 0.16, w / 2, ht * 0.84);
        g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, ht * 0.14, w, 3);
        speckle(g, w, ht, 400, 0.1);
      }, true);
    });
  }
  function kaviM() { return std('#ffffff', { r: 0.9, map: kaviTex() }); }
  function kaviWall(p, x, z0, z1, ht, y) { var m = kaviM(); return h.mesh(tboxG(0.5, ht, z1 - z0, 0.9, ht), [m, m, WASH, WASH, m, m], x, (y || 0) + ht / 2, (z0 + z1) / 2, p); }
  function kaviWallX(p, x0, x1, z, ht, y) { var m = kaviM(); return h.mesh(tboxG(x1 - x0, ht, 0.5, 0.9, ht), [m, m, WASH, WASH, m, m], (x0 + x1) / 2, (y || 0) + ht / 2, z, p); }

  /* Dravidian painted stucco: palettes for the gopuram tiers, vimanas and shrine walls */
  var GOPAL = {
    ragi: { base: '#ebe4d4', band: '#9c3a22', kudu: '#2f78b0', pil: '#e2b23a', niche: '#3a86c0', shala: '#b5482a', fig: ['#c0392b', '#2e86c1', '#27ae60', '#e67e22', '#8e44ad', '#e84393'], skin: ['#3b6cc0', '#e8b48c', '#d08f5c', '#2f9a6a'] },
    kadu: { base: '#e0d6bf', band: '#8a5434', kudu: '#6a8c78', pil: '#cbb07a', niche: '#9a8b70', shala: '#a8603a', fig: ['#a84a3a', '#5b7fa6', '#6f8f5a', '#c9893a', '#8a6a9a', '#b06070'], skin: ['#5b7fa6', '#d8b08a', '#c49a6c'] },
    bana: { base: '#f2d2bc', band: '#b02a1e', kudu: '#14967a', pil: '#f1c40f', niche: '#1f63b0', shala: '#d0541a', fig: ['#e74c3c', '#f39c12', '#16a085', '#8e44ad', '#e84393', '#27ae60', '#2e86c1'], skin: ['#2e6fd0', '#f0c090', '#2e9a6a', '#e8a070'] }
  };
  function figure(g, cx, y0, fh, col, skin) {     /* a four-armed deity in a niche: crown, head, arms, robe */
    var r = fh * 0.085, sy = y0 + r * 4.1;
    g.fillStyle = '#e2b43c'; g.beginPath(); g.moveTo(cx - r * 0.95, y0 + r * 1.7); g.lineTo(cx, y0); g.lineTo(cx + r * 0.95, y0 + r * 1.7); g.closePath(); g.fill();
    g.fillStyle = skin; g.beginPath(); g.arc(cx, y0 + r * 2.4, r, 0, PI * 2); g.fill();
    g.strokeStyle = skin; g.lineWidth = Math.max(2, r * 0.5); g.lineCap = 'round'; g.beginPath();
    g.moveTo(cx - r, sy); g.lineTo(cx - r * 2.3, sy - r * 1.7); g.moveTo(cx + r, sy); g.lineTo(cx + r * 2.3, sy - r * 1.7);
    g.moveTo(cx - r, sy); g.lineTo(cx - r * 1.9, sy + r * 2.3); g.moveTo(cx + r, sy); g.lineTo(cx + r * 1.9, sy + r * 2.3); g.stroke();
    g.beginPath(); g.moveTo(cx - r * 1.2, sy - r * 0.5); g.lineTo(cx + r * 1.2, sy - r * 0.5); g.lineTo(cx + r * 0.8, sy + r * 3); g.lineTo(cx - r * 0.8, sy + r * 3); g.closePath(); g.fill();
    g.fillStyle = '#e2b43c'; g.fillRect(cx - r * 1.1, sy, r * 2.2, r * 0.4);
    g.fillStyle = col; g.beginPath(); g.moveTo(cx - r, sy + r * 3); g.lineTo(cx + r, sy + r * 3); g.lineTo(cx + r * 1.6, y0 + fh * 0.94); g.lineTo(cx - r * 1.6, y0 + fh * 0.94); g.closePath(); g.fill();
    g.fillStyle = skin; g.fillRect(cx - r * 1.3, y0 + fh * 0.94, r * 2.6, r * 0.6);
  }
  function tierTex(v) {                           /* one gopuram storey: kudu-arch cornice, pilasters, niches of deities, dark central opening */
    return TX('tqtier' + v, function () {
      var P = GOPAL[v];
      return h.canvasTex(512, 256, function (g, w, ht) {
        var i, x, cw = w / 7, nx, nw, ny = 50, nh = ht - 84, fh;
        g.fillStyle = sc(P.base); g.fillRect(0, 0, w, ht);
        g.fillStyle = sc(P.band); g.fillRect(0, 0, w, 30); g.fillRect(0, ht - 24, w, 24);
        for (x = 13; x < w; x += 26) { g.fillStyle = P.kudu; g.beginPath(); g.arc(x, 29, 10, PI, 0); g.fill(); g.fillStyle = P.pil; g.fillRect(x - 2, 6, 4, 8); }
        g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, 30, w, 6);
        for (i = 0; i < 7; i++) {
          x = cw * i; nx = x + 15; nw = cw - 30;
          g.fillStyle = P.pil; g.fillRect(x + 2, 38, 8, ht - 64); g.fillRect(x + cw - 10, 38, 8, ht - 64);
          g.fillStyle = i === 3 ? '#15120f' : P.niche;
          g.beginPath(); g.moveTo(nx, ny + nh); g.lineTo(nx, ny + nw / 2); g.arc(nx + nw / 2, ny + nw / 2, nw / 2, PI, 0); g.lineTo(nx + nw, ny + nh); g.closePath(); g.fill();
          if (i === 3) continue;
          fh = Math.min(nh - 12, nw * 2.5);
          figure(g, nx + nw / 2, ny + nh - fh - 2, fh, P.fig[(i * 3 + v.length) % P.fig.length], P.skin[i % P.skin.length]);
        }
        g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(0, ht - 24, w, 3);
        speckle(g, w, ht, 1500, 0.1);
      });
    });
  }
  function tierMat(v) { return std('#ffffff', { r: 0.85, map: tierTex(v) }); }
  function wallTex(v) {                           /* shrine wall: pilasters and a devakoshta niche; tile = one bay, full height */
    return TX('tqwall' + v, function () {
      var P = GOPAL[v];
      return h.canvasTex(256, 256, function (g, w, ht) {
        g.fillStyle = sc(P.base); g.fillRect(0, 0, w, ht);
        g.fillStyle = sc(P.band); g.fillRect(0, 0, w, 26); g.fillRect(0, ht - 30, w, 30);
        g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 26, w, 5);
        g.fillStyle = P.pil; g.fillRect(0, 31, 14, ht - 61); g.fillRect(w - 14, 31, 14, ht - 61);
        g.fillStyle = P.niche; g.fillRect(w / 2 - 34, 62, 68, 150);
        g.fillStyle = P.pil; g.fillRect(w / 2 - 44, 52, 88, 12);
        figure(g, w / 2, 76, 132, P.fig[1], P.skin[0]);
        speckle(g, w, ht, 900, 0.1);
      }, true);
    });
  }
  /* one repeating wall bay with a window: o = {wall, trim, glass, arch, pil, ww, wt, wb, band, stain, louvre, bars, edge} */
  function bayTex(key, o) {
    return TX('tqbay' + key, function () {
      return h.canvasTex(256, 256, function (g, w, ht) {
        var ww = w * (o.ww || 0.4), x0 = (w - ww) / 2, y0 = ht * (o.wt || 0.2), y1 = ht * (o.wb || 0.86), bd = o.band || 16, i, j, a;
        var arch = o.arch === 'cusp' ? 'round' : o.arch;
        g.fillStyle = sc(o.wall); g.fillRect(0, 0, w, ht);
        speckle(g, w, ht, 1200, 0.07);
        if (o.pil) { g.fillStyle = sc(o.trim); g.fillRect(0, 0, 16, ht); g.fillRect(w - 16, 0, 16, ht); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(16, 0, 3, ht); g.fillRect(w - 19, 0, 3, ht); }
        g.fillStyle = sc(o.trim); g.fillRect(0, 0, w, bd); g.fillRect(0, ht - 12, w, 12);
        g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, bd, w, 4);
        g.fillStyle = sc(o.trim); archPath(g, arch, x0 - 8, y0 - 8, ww + 16, y1 - y0 + 8); g.fill();
        g.fillStyle = o.glass; archPath(g, arch, x0, y0, ww, y1 - y0); g.fill();
        if (o.stain) {
          g.save(); archPath(g, arch, x0, y0, ww, y1 - y0); g.clip();
          for (j = 0; j < 14; j++) for (i = 0; i < 4; i++) { g.fillStyle = o.stain[Math.floor(hsh(i * 31 + j * 7 + 3) * o.stain.length)]; g.fillRect(x0 + i * ww / 4 + 1, y0 + j * (y1 - y0) / 14 + 1, ww / 4 - 2, (y1 - y0) / 14 - 2); }
          g.restore();
        }
        g.strokeStyle = sc(o.trim);
        if (o.louvre) { g.lineWidth = 3; for (j = y0 + ww * 0.6; j < y1; j += 9) { g.beginPath(); g.moveTo(x0, j); g.lineTo(x0 + ww, j); g.stroke(); } }
        if (o.bars) { g.lineWidth = 3; g.beginPath(); g.moveTo(x0 + ww / 2, y0); g.lineTo(x0 + ww / 2, y1); for (j = y0 + ww * 0.5; j < y1; j += (y1 - y0) / 5) { g.moveTo(x0, j); g.lineTo(x0 + ww, j); } g.stroke(); }
        if (o.arch === 'cusp') {                  /* multifoil arch: bites of the frame colour round the head of the opening */
          g.fillStyle = sc(o.trim);
          for (i = 0; i < 5; i++) { a = PI + (i + 0.5) / 5 * PI; g.beginPath(); g.arc(x0 + ww / 2 + Math.cos(a) * ww / 2, y0 + ww / 2 + Math.sin(a) * ww / 2, ww * 0.12, 0, PI * 2); g.fill(); }
        }
        if (o.edge) { g.strokeStyle = o.edge; g.lineWidth = 4; archPath(g, arch, x0 - 8, y0 - 8, ww + 16, y1 - y0 + 8); g.stroke(); }
        g.fillStyle = sc(o.trim); g.fillRect(x0 - 12, y1, ww + 24, 7);
      }, true);
    });
  }
  function repTex(base, key, rx, ry) {
    return TX('tqrep' + key, function () { var t = base.clone(); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.needsUpdate = true; return t; });
  }
  var SKN = '#dfe6ea', THROAT = '#4f6f9a', HAIR = '#2a211b';
  function faceTex() {                            /* wraps the whole head; the face sits at u = 0.5 */
    return TX('tqface', function () {
      return h.canvasTex(512, 256, function (g, w, ht) {
        var c = w / 2, i;
        g.fillStyle = sc(SKN); g.fillRect(0, 0, w, ht);
        g.fillStyle = sc(HAIR); g.fillRect(0, 0, w, 58); g.fillRect(0, 0, w * 0.32, 150); g.fillRect(w * 0.68, 0, w * 0.32, 150);
        g.strokeStyle = '#f7f5ee'; g.lineWidth = 4;
        for (i = 0; i < 3; i++) { g.beginPath(); g.moveTo(c - 30, 80 + i * 8); g.quadraticCurveTo(c, 76 + i * 8, c + 30, 80 + i * 8); g.stroke(); }
        g.fillStyle = '#b3262c'; g.beginPath(); g.ellipse(c, 90, 3.5, 8, 0, 0, PI * 2); g.fill();          /* third eye */
        g.strokeStyle = '#2a211b'; g.lineWidth = 3.5; g.beginPath();
        g.moveTo(c - 40, 112); g.quadraticCurveTo(c - 24, 103, c - 8, 110); g.moveTo(c + 8, 110); g.quadraticCurveTo(c + 24, 103, c + 40, 112); g.stroke();
        g.lineWidth = 3; g.beginPath();                                                                      /* eyes closed in meditation */
        g.moveTo(c - 36, 122); g.quadraticCurveTo(c - 23, 130, c - 10, 122); g.moveTo(c + 10, 122); g.quadraticCurveTo(c + 23, 130, c + 36, 122); g.stroke();
        g.strokeStyle = 'rgba(70,80,95,.45)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(c - 3, 116); g.lineTo(c - 6, 146); g.quadraticCurveTo(c, 152, c + 6, 146); g.stroke();
        g.fillStyle = '#b4646a'; g.beginPath(); g.ellipse(c, 166, 13, 4.5, 0, 0, PI * 2); g.fill();
        [w * 0.25, w * 0.75].forEach(function (x) {
          g.fillStyle = sc('#c9d2d8'); g.beginPath(); g.ellipse(x, 128, 12, 26, 0, 0, PI * 2); g.fill();
          g.strokeStyle = '#d6a83a'; g.lineWidth = 4; g.beginPath(); g.arc(x, 166, 11, 0, PI * 2); g.stroke();
        });
      });
    });
  }
  function tigerTex() {
    return TX('tqtiger', function () {
      return h.canvasTex(512, 128, function (g, w, ht) {
        var i, x;
        g.fillStyle = '#c8862e'; g.fillRect(0, 0, w, ht);
        g.fillStyle = 'rgba(255,240,200,.25)'; g.fillRect(0, ht * 0.6, w, ht * 0.4);
        g.fillStyle = '#1e1610';
        for (i = 0; i < 34; i++) {
          x = i * 15 + hsh(i * 3) * 6;
          g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + 8, ht * 0.3, x + 2, ht * (0.55 + hsh(i) * 0.3)); g.lineTo(x + 5, ht * 0.3); g.quadraticCurveTo(x + 6, ht * 0.15, x + 6, 0); g.fill();
        }
      });
    });
  }
  function lingTex() {                            /* black linga with the three ash lines and a kumkum dot on its front (u = 0.75) */
    return TX('tqling', function () {
      return h.canvasTex(256, 128, function (g, w, ht) {
        var i;
        g.fillStyle = sc('#232325'); g.fillRect(0, 0, w, ht);
        g.fillStyle = '#efeee8'; for (i = 0; i < 3; i++) g.fillRect(156, 22 + i * 12, 72, 6);
        g.fillStyle = '#c0221c'; g.beginPath(); g.arc(192, 41, 6, 0, PI * 2); g.fill();
      });
    });
  }
  function clockTex() {                           /* Holy Trinity clock stage: one face of the tower */
    return TX('tqclock', function () {
      return h.canvasTex(256, 284, function (g, w, ht) {
        var i, cx = 128, cyc = 118;
        g.fillStyle = sc('#f3f1ea'); g.fillRect(0, 0, w, ht);
        g.fillStyle = sc('#d3cec2'); g.fillRect(0, 0, 14, ht); g.fillRect(w - 14, 0, 14, ht);
        g.fillStyle = '#20252b'; g.beginPath(); g.arc(cx, cyc, 84, 0, PI * 2); g.fill();
        g.fillStyle = '#f6f3e8'; g.beginPath(); g.arc(cx, cyc, 74, 0, PI * 2); g.fill();
        g.fillStyle = '#20252b';
        for (i = 0; i < 12; i++) { g.save(); g.translate(cx, cyc); g.rotate(i / 12 * PI * 2); g.fillRect(-3, -70, 6, i % 3 ? 10 : 18); g.restore(); }
        g.strokeStyle = '#20252b'; g.lineCap = 'round';
        g.lineWidth = 7; g.beginPath(); g.moveTo(cx, cyc); g.lineTo(cx - 30, cyc - 22); g.stroke();
        g.lineWidth = 4; g.beginPath(); g.moveTo(cx, cyc); g.lineTo(cx + 34, cyc - 52); g.stroke();
        g.fillStyle = '#c9a23a'; g.beginPath(); g.arc(cx, cyc, 7, 0, PI * 2); g.fill();
        g.fillStyle = '#2c3138'; archPath(g, 'round', 104, 218, 48, 56); g.fill();
      });
    });
  }
  function doorTex(kind) {
    return TX('tqdoor' + kind, function () {
      return h.canvasTex(128, 216, function (g, w, ht) {
        g.fillStyle = sc('#f3f1ea'); g.fillRect(0, 0, w, ht);
        g.fillStyle = sc('#d3cec2'); archPath(g, kind, 4, 4, w - 8, ht - 4); g.fill();
        g.fillStyle = '#4a3222'; archPath(g, kind, 16, 16, w - 32, ht - 16); g.fill();
        g.strokeStyle = '#2c1d14'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, 16 + (w - 32) / 2); g.lineTo(w / 2, ht); g.stroke();
        g.strokeRect(24, 90, 32, 50); g.strokeRect(72, 90, 32, 50); g.strokeRect(24, 150, 32, 50); g.strokeRect(72, 150, 32, 50);
      });
    });
  }
  function markFront() {                          /* St Mark's west front behind the portico: pilasters, arched door and windows */
    return TX('tqmarkf', function () {
      return h.canvasTex(512, 320, function (g, w, ht) {
        var i;
        g.fillStyle = sc('#ece3c8'); g.fillRect(0, 0, w, ht); speckle(g, w, ht, 2000, 0.06);
        g.fillStyle = sc('#f7f3e8'); g.fillRect(0, 0, w, 22); g.fillRect(0, ht - 18, w, 18);
        [12, 112, 176, 320, 384, 484].forEach(function (x) { g.fillRect(x, 22, 16, ht - 40); });
        archPath(g, 'round', 206, 88, 100, ht - 100); g.fill();
        g.fillStyle = '#3d2a1c'; archPath(g, 'round', 216, 98, 80, ht - 116); g.fill();
        g.strokeStyle = '#2a1c12'; g.lineWidth = 3; g.beginPath(); g.moveTo(256, 140); g.lineTo(256, ht - 18); g.stroke();
        for (i = 0; i < 2; i++) {
          var cx = i ? 448 : 64;
          g.fillStyle = sc('#f7f3e8'); archPath(g, 'round', cx - 30, 70, 60, 150); g.fill();
          g.fillStyle = '#2e3b45'; archPath(g, 'round', cx - 22, 78, 44, 136); g.fill();
          g.fillStyle = sc('#f7f3e8'); g.beginPath(); g.arc(i ? 352 : 144, 92, 22, 0, PI * 2); g.fill();
          g.fillStyle = '#2e3b45'; g.beginPath(); g.arc(i ? 352 : 144, 92, 15, 0, PI * 2); g.fill();
        }
      });
    });
  }
  function maryFront() {                          /* St Mary's tower front: Gothic portal with receding orders, gable hood, rose window */
    return TX('tqmaryf', function () {
      return h.canvasTex(256, 512, function (g, w, ht) {
        var i, a, cr = sc('#e4dac2'), gr = sc('#6c7378'), cols = ['#2f5fb3', '#c0392b', '#e6b422', '#1f8a70'];
        g.fillStyle = gr; g.fillRect(0, 0, w, ht); speckle(g, w, ht, 3000, 0.08, true);
        g.fillStyle = cr; g.fillRect(0, 0, 16, ht); g.fillRect(w - 16, 0, 16, ht); g.fillRect(0, 0, w, 10);
        for (i = 0; i < 4; i++) { g.fillStyle = i % 2 ? gr : cr; archPath(g, 'point', 58 + i * 10, 250 + i * 12, 140 - i * 20, ht - 250 - i * 12); g.fill(); }
        g.fillStyle = '#3a281c'; archPath(g, 'point', 98, 300, 60, ht - 300); g.fill();
        g.fillStyle = '#3f63a8'; archPath(g, 'point', 98, 300, 60, 46); g.fill();
        g.strokeStyle = cr; g.lineWidth = 2; g.beginPath(); g.moveTo(128, 346); g.lineTo(128, ht); g.stroke();
        g.lineWidth = 6; g.beginPath(); g.moveTo(40, 300); g.lineTo(128, 198); g.lineTo(216, 300); g.stroke();
        g.fillStyle = cr; g.beginPath(); g.arc(128, 128, 64, 0, PI * 2); g.fill();
        for (i = 0; i < 12; i++) { a = i / 12 * PI * 2; g.fillStyle = cols[i % 4]; g.beginPath(); g.moveTo(128, 128); g.arc(128, 128, 56, a + 0.05, a + PI / 6 - 0.05); g.closePath(); g.fill(); }
        g.fillStyle = cr; g.beginPath(); g.arc(128, 128, 15, 0, PI * 2); g.fill();
        g.fillStyle = '#e6b422'; g.beginPath(); g.arc(128, 128, 8, 0, PI * 2); g.fill();
        [80, 176].forEach(function (x) { g.fillStyle = cr; archPath(g, 'point', x - 12, 18, 24, 58); g.fill(); g.fillStyle = '#2f5fb3'; archPath(g, 'point', x - 8, 22, 16, 52); g.fill(); });
      });
    });
  }
  function mosqueFront() {                        /* Jamia Masjid portal (pishtaq): green-framed great arch with arched galleries inside */
    return TX('tqmosf', function () {
      return h.canvasTex(256, 512, function (g, w, ht) {
        var i, j, gr = '#1f6b43';
        g.fillStyle = sc('#f5f4ef'); g.fillRect(0, 0, w, ht); speckle(g, w, ht, 1500, 0.05);
        g.strokeStyle = gr; g.lineWidth = 7; g.strokeRect(10, 10, w - 20, ht - 10);
        g.fillStyle = gr; g.fillRect(24, 26, w - 48, 22);
        g.fillStyle = '#f5f4ef'; for (i = 0; i < 26; i++) g.fillRect(30 + i * 7.5, 30 + (i % 3) * 4, 4, 10 - (i % 3) * 3);
        g.fillStyle = sc('#dedcd3'); archPath(g, 'ogee', 34, 70, w - 68, ht - 70); g.fill();
        g.strokeStyle = gr; g.lineWidth = 5; archPath(g, 'ogee', 34, 70, w - 68, ht - 70); g.stroke();
        for (j = 0; j < 2; j++) for (i = 0; i < 3; i++) { g.fillStyle = '#2b3833'; archPath(g, 'ogee', 66 + i * 44, 170 + j * 100, 30, 66); g.fill(); g.strokeStyle = gr; g.lineWidth = 3; g.stroke(); }
        g.fillStyle = '#1d4a32'; archPath(g, 'ogee', 92, 380, 72, ht - 380); g.fill();
        g.strokeStyle = '#d6b04a'; g.lineWidth = 3; g.stroke();
      });
    });
  }
  function guruFront() {                          /* gurudwara porch: gilded multifoil arch in white marble with floral inlay */
    return TX('tqgurf', function () {
      return h.canvasTex(256, 216, function (g, w, ht) {
        var i, a, m = sc('#f4f2ec');
        g.fillStyle = m; g.fillRect(0, 0, w, ht); speckle(g, w, ht, 1000, 0.05);
        g.fillStyle = '#d9b450'; g.fillRect(0, 0, w, 12); archPath(g, 'round', 58, 40, 140, ht - 40); g.fill();
        g.fillStyle = '#3a2c22'; archPath(g, 'round', 66, 48, 124, ht - 48); g.fill();
        g.fillStyle = '#d9b450';
        for (i = 0; i < 5; i++) { a = PI + (i + 0.5) / 5 * PI; g.beginPath(); g.arc(128 + Math.cos(a) * 62, 110 + Math.sin(a) * 62, 13, 0, PI * 2); g.fill(); }
        g.fillStyle = m;
        for (i = 0; i < 5; i++) { a = PI + (i + 0.5) / 5 * PI; g.beginPath(); g.arc(128 + Math.cos(a) * 64, 110 + Math.sin(a) * 64, 8, 0, PI * 2); g.fill(); }
        [[28, 60], [228, 60], [28, 150], [228, 150]].forEach(function (q, k) {
          for (i = 0; i < 5; i++) { a = i / 5 * PI * 2; g.fillStyle = k % 2 ? '#c0392b' : '#2e8b57'; g.beginPath(); g.arc(q[0] + Math.cos(a) * 7, q[1] + Math.sin(a) * 7, 5, 0, PI * 2); g.fill(); }
          g.fillStyle = '#d9b450'; g.beginPath(); g.arc(q[0], q[1], 4, 0, PI * 2); g.fill();
        });
      });
    });
  }
  function flagTex() {                            /* Nishan Sahib: saffron pennant with the blue Khanda */
    return TX('tqflag', function () {
      return h.canvasTex(256, 128, function (g, w, ht) {
        g.fillStyle = '#f08a1c'; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, ht / 2); g.lineTo(0, ht); g.closePath(); g.fill();
        g.strokeStyle = '#1d3f8a'; g.fillStyle = '#1d3f8a'; g.lineWidth = 6; g.beginPath(); g.arc(70, 64, 22, 0, PI * 2); g.stroke();
        g.fillRect(66, 24, 8, 74);
        g.lineWidth = 5; g.beginPath(); g.arc(70, 50, 40, 0.65 * PI, 1.25 * PI); g.stroke(); g.beginPath(); g.arc(70, 50, 40, -0.25 * PI, 0.35 * PI); g.stroke();
      });
    });
  }
  var pkM = null, gaM = null, flM = null;
  function peakM() { return pkM || (pkM = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, flatShading: true })); }
  function gangaM() { return gaM || (gaM = new T.MeshStandardMaterial({ color: '#dff3ff', roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.8, emissive: '#7fc8ff', emissiveIntensity: 0.15, depthWrite: false })); }
  function flagM() { return flM || (flM = new T.MeshStandardMaterial({ map: flagTex(), alphaTest: 0.5, side: T.DoubleSide, roughness: 0.8 })); }

  /* ---------- Dravidian temple parts ---------- */
  /* gopuram: stone base with the doorway, n stepped painted storeys, a barrel-vault (shala) crown with a row of kalashas.
     o = {x: front face, z, y, W along the road, D deep, bh base height, n storeys, th storey height, k/kd top width/depth ratios, v palette, nk kalashas} */
  function gopuram(p, o) {
    var P = GOPAL[o.v], x0 = o.x, z = o.z, W = o.W, D = o.D, y = o.y || 0, n = o.n, cx = x0 + D / 2, i, t, f, wi = W, di = D;
    var sm = tierMat(o.v), tp = std(P.base, { r: 0.9 }), mats = [sm, sm, tp, tp, sm, sm], band = std(P.band, { r: 0.8 });
    tbx(p, D, o.bh, W, stoneM(), cx, y + o.bh / 2, z, 2, 2);
    var dh = Math.min(o.bh * 0.7, 5), dw = Math.min(W * 0.24, 2.4);
    bx(p, 0.16, dh + 0.7, dw + 1.0, std('#b9b1a3', { r: 0.85 }), x0 - 0.06, y + (dh + 0.7) / 2, z);
    bx(p, 0.1, dh, dw, DARK, x0 - 0.12, y + dh / 2, z);
    y += o.bh;
    var corn = [[cx, y + 0.18, z, 0, D + 0.7, 0.36, W + 0.7]]; y += 0.36;
    for (i = 0; i < n; i++) {
      f = n > 1 ? i / (n - 1) : 0;
      wi = W * (0.9 - (0.9 - o.k) * f); di = D * (0.85 - (0.85 - o.kd) * f); t = o.th * (1 - 0.05 * i);
      h.mesh(h.boxG(di, t, wi), mats, cx, y + t / 2, z, p); y += t;
      corn.push([cx, y + 0.13, z, 0, di + 0.55, 0.26, wi + 0.55]); y += 0.26;
    }
    inst(p, h.boxG(1, 1, 1), band, corn);
    var L = wi * 0.95, rs = di * 0.45, sy = rs * 1.3, ks = [], nk = o.nk || 5;
    h.mesh(shalaG(), std(P.shala, { r: 0.6 }), cx, y, z, p).scale.set(rs, sy, L);
    inst(p, G('tqgable', function () { return new T.TorusGeometry(1, 0.13, 5, 14, PI); }), band, [[cx, y, z - L / 2, 0, rs * 1.08, sy * 1.08, 1], [cx, y, z + L / 2, 0, rs * 1.08, sy * 1.08, 1]]);
    for (i = 0; i < nk; i++) ks.push([cx, y + sy - 0.08, z + (i - (nk - 1) / 2) * (L * 0.86 / (nk - 1)), 0, 1]);
    inst(p, kalashaG(), GOLD, ks);
    return y + sy + 1.08;
  }
  /* vimana over a sanctum: square stepped storeys, octagonal neck, octagonal stupi dome and one kalasha */
  function vimana(p, x, z, y, s, n, v) {
    var P = GOPAL[v], sm = tierMat(v), tp = std(P.base, { r: 0.9 }), mats = [sm, sm, tp, tp, sm, sm], corn = [], i, w = s, t = s * 0.28;
    for (i = 0; i < n; i++) {
      w = s * (1 - 0.2 * i);
      h.mesh(h.boxG(w, t, w), mats, x, y + t / 2, z, p); y += t;
      corn.push([x, y + 0.09, z, 0, w + 0.35, 0.18, w + 0.35]); y += 0.18;
    }
    inst(p, h.boxG(1, 1, 1), std(P.band, { r: 0.8 }), corn);
    var nr = w * 0.3, ks = Math.max(0.5, s * 0.16);
    cy(p, nr, nr * 1.1, nr * 0.8, 8, tp, x, y + nr * 0.4, z); y += nr * 0.8;
    h.mesh(G('tqstupi', function () { return new T.SphereGeometry(1, 8, 6, 0, PI * 2, 0, PI / 2); }), std(P.shala, { r: 0.6, flat: true }), x, y, z, p).scale.set(nr * 1.7, nr * 1.5, nr * 1.7);
    y += nr * 1.5;
    h.mesh(kalashaG(), GOLD, x, y - 0.05, z, p).scale.setScalar(ks);
    return y + ks * 1.08;
  }
  function shrine(p, x, z, y, s, v) {             /* small painted shrine with its own vimana */
    var wm = std('#ffffff', { r: 0.9, map: wallTex(v) }), tp = std(GOPAL[v].base, { r: 0.9 });
    h.mesh(tboxG(s, s * 1.1, s, s / 2, s * 1.1), [wm, wm, tp, tp, wm, wm], x, y + s * 0.55, z, p);
    return vimana(p, x, z, y + s * 1.1, s * 0.92, 2, v);
  }
  function stambha(p, x, z, y, ht) {              /* gilded dhwaja stambha (flag mast) */
    bx(p, 1.2, 0.9, 1.2, stoneM(), x, y + 0.45, z);
    cy(p, 0.14, 0.2, ht, 10, GOLD, x, y + 0.9 + ht / 2, z);
    inst(p, h.boxG(0.08, 0.5, 0.9), GOLD, [[x, y + 0.9 + ht - 0.6, z], [x, y + 0.9 + ht - 1.3, z]]);
    cone(p, 0.22, 0.7, 8, GOLD, x, y + 0.9 + ht, z);
  }
  function hall(p, x0, x1, z0, z1, y, ht, nx, nz, pm, rm) {   /* pillared mantapa: square pillars with bracket capitals, flat slab roof */
    var pts = [], caps2 = [], i, j, px, pz;
    for (i = 0; i < nx; i++) for (j = 0; j < nz; j++) {
      px = x0 + 0.4 + (x1 - x0 - 0.8) * i / (nx - 1); pz = z0 + 0.4 + (z1 - z0 - 0.8) * j / (nz - 1);
      pts.push([px, y + ht / 2, pz]); caps2.push([px, y + ht - 0.15, pz]);
    }
    inst(p, h.boxG(0.46, ht, 0.46), pm, pts);
    inst(p, h.boxG(0.8, 0.3, 0.8), pm, caps2);
    bx(p, x1 - x0 + 0.7, 0.45, z1 - z0 + 0.7, rm, (x0 + x1) / 2, y + ht + 0.22, (z0 + z1) / 2);
    return y + ht + 0.45;
  }
  function frontSteps(p, mat, xf, xb, n, ht, w, z, y0) {   /* solid flight rising from xf (bottom) to xb (top, height ht) */
    var run = (xb - xf) / n, pts = [], i, s;
    for (i = 0; i < n; i++) { s = (i + 1) * ht / n; pts.push([(xf + i * run + xb) / 2, (y0 || 0) + s / 2, z, 0, xb - xf - i * run, s, w]); }
    return inst(p, h.boxG(1, 1, 1), mat, pts);
  }
  function nandi(p, x, y, z, s, ry) {             /* seated black-stone bull, head toward -x before ry */
    var g = new T.Group(), b = std('#2b2a28', { r: 0.4, m: 0.1 });
    g.position.set(x, y, z); g.rotation.y = ry || 0; g.scale.setScalar(s); p.add(g);
    ell(g, b, 0.15, 0.55, 0, 1.05, 0.55, 0.58); ell(g, b, -0.5, 0.98, 0, 0.34, 0.3, 0.3);
    ell(g, b, -1.0, 1.08, 0, 0.36, 0.32, 0.27); ell(g, b, -1.3, 0.92, 0, 0.2, 0.17, 0.21);
    inst(g, coneG(0.06, 0.35, 6), b, [[-0.95, 1.33, -0.16, 0, 1, 1, 1, 0.5], [-0.95, 1.33, 0.16, 0, 1, 1, 1, 0.5]]);
    inst(g, ball(), b, [[-0.6, 0.22, -0.32, 0, 0.35, 0.2, 0.16], [-0.6, 0.22, 0.32, 0, 0.35, 0.2, 0.16]]);
    h.mesh(G('tqbell', function () { var t = new T.TorusGeometry(0.33, 0.05, 5, 14); t.rotateY(PI / 2); return t; }), GOLD, -0.72, 0.92, 0, g, true).rotation.z = 0.5;
    return g;
  }

  /* ---------- the Shivoham statue: a 65 ft seated Shiva built from smooth primitives (local origin = seat, faces -x) ---------- */
  var TORSO = [[2.3, 0], [2.4, 1.2], [2.6, 2.6], [2.95, 4.0], [3.25, 5.3], [3.3, 6.2], [3.0, 6.9], [2.2, 7.35], [1.2, 7.6], [0.01, 7.7]];   /* broad V-shaped chest */
  function clothTex() {                           /* small tiling tiger-skin print for the waist cloth */
    return TX('tqcloth', function () {
      return h.canvasTex(128, 64, function (g, w, ht) {
        var i, x;
        g.fillStyle = '#d0802a'; g.fillRect(0, 0, w, ht);
        g.fillStyle = 'rgba(255,236,190,.35)'; g.fillRect(0, ht * 0.72, w, ht * 0.28);
        g.fillStyle = '#1c140e';
        for (i = 0; i < 8; i++) { x = i * 16 + hsh(i * 5 + 1) * 5; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + 7, ht * 0.35, x + 1, ht * (0.6 + hsh(i) * 0.3)); g.lineTo(x + 4, ht * 0.3); g.quadraticCurveTo(x + 5, ht * 0.12, x + 6, 0); g.fill(); }
      }, true);
    });
  }
  function torsoFront(y, z) {                     /* front surface x of the torso (and pectoral planes) at local height y, side z */
    var ly = y - 1.8, R = 0, i, a, b, x;
    for (i = 1; i < TORSO.length; i++) if (ly <= TORSO[i][1]) { a = TORSO[i - 1]; b = TORSO[i]; R = a[0] + (b[0] - a[0]) * Math.max(0, ly - a[1]) / (b[1] - a[1]); break; }
    x = 0.3 - 0.6 * Math.sqrt(Math.max(0, R * R - z * z));
    if (y > 5.9 && y < 7.5 && Math.abs(z) < 2) x = Math.min(x, -1.62 + (Math.abs(z) - 1.0) * 0.21);
    return x;
  }
  var JATA = [[1.25, 0], [1.45, 0.8], [1.5, 1.8], [1.3, 2.8], [0.95, 3.7], [0.55, 4.4], [0.2, 4.8], [0.01, 4.9]];
  function shiva(p, x, y, z, S) {
    var g = new T.Group(); g.position.set(x, y, z); g.scale.setScalar(S); p.add(g);
    var skin = std(SKN, { r: 0.55 }), hair = std(HAIR, { r: 0.8 }), thr = std(THROAT, { r: 0.5 }), snake = std('#3e4d3a', { r: 0.45 });
    ell(g, std('#ffffff', { r: 0.8, map: tigerTex() }), -1.0, 1.3, 0, 3.6, 1.6, 6.3);       /* crossed legs wrapped in the tiger skin */
    caps(g, [-3.75, 1.5, -4.5], [-3.1, 2.0, 3.4], 1.0, skin);                                  /* shins crossed in padmasana */
    caps(g, [-3.5, 1.6, 4.5], [-2.9, 2.1, -3.4], 1.0, skin);
    h.mesh(latheG('torso2', TORSO, 24), skin, 0.3, 1.8, 0, g).scale.set(0.6, 1, 1);
    inst(g, h.rboxG(0.36, 1.5, 1.9, 0.15), skin, [[-1.44, 6.7, -1.0, -0.21, 1, 1, 1, 0.06], [-1.44, 6.7, 1.0, 0.21, 1, 1, 1, 0.06]]);   /* flat pectoral planes */
    var cl = std('#ffffff', { r: 0.8, map: repTex(clothTex(), 'cloth3', 3, 1), side: true });              /* tiger-skin cloth at the waist */
    h.mesh(G('tqwaist', function () { return new T.CylinderGeometry(2.75, 3.0, 2.2, 24, 1, true); }), cl, 0.3, 3.3, 0, g).scale.set(0.62, 1, 1);
    bx(g, 0.14, 1.7, 1.4, std('#ffffff', { r: 0.8, map: clothTex() }), -1.62, 3.0, 0).rotation.z = -0.12;
    var mala = [], prev = null, acc = 0, t, q, sgn, k;                                                  /* rudraksha mala on the chest */
    for (k = 0; k <= 300; k++) {
      t = -1.5 + k / 100; sgn = t < 0 ? -1 : 1;
      if (Math.abs(t) <= 1) q = [0, 5.3 + 3.4 * t * t, 1.45 * t]; else q = [0, 8.7 + 1.8 * (Math.abs(t) - 1), sgn * (1.45 + 0.3 * (Math.abs(t) - 1))];
      q[0] = torsoFront(q[1], q[2]) - 0.15;
      if (prev) acc += Math.sqrt(Math.pow(q[0] - prev[0], 2) + Math.pow(q[1] - prev[1], 2) + Math.pow(q[2] - prev[2], 2));
      if (!prev || acc >= 0.36) { mala.push([q[0], q[1], q[2], 0, 0.17]); acc = 0; }
      prev = q;
    }
    mala.push([torsoFront(5.05, 0) - 0.2, 5.05, 0, 0, 0.26]);
    inst(g, h.sphereG(1, 8, 6), std('#3a2418', { r: 0.6 }), mala);
    inst(g, ball(), skin, [[-2.5, 2.7, -2.8, 0, 0.55, 0.35, 1.0], [-2.5, 2.7, 2.8, 0, 0.55, 0.35, 1.0],   /* soles turned up */
      [0.3, 7.9, -3.0, 0, 1.5], [0.3, 7.9, 3.0, 0, 1.5],                                                       /* shoulders */
      [-3.8, 2.75, -4.6, 0, 0.85, 0.55, 0.75], [-3.8, 2.75, 4.6, 0, 0.85, 0.55, 0.75]]);                       /* hands resting on the knees */
    [-1, 1].forEach(function (s) {
      caps(g, [0.3, 7.7, s * 3.4], [-0.5, 3.8, s * 4.9], 1.05, skin);
      caps(g, [-0.5, 3.8, s * 4.9], [-3.5, 2.9, s * 4.6], 0.85, skin);
    });
    cy(g, 1.0, 1.15, 1.8, 14, thr, 0.15, 9.3, 0);                                                /* Neelakantha: the blue throat */
    h.mesh(G('tqcoil', function () { var t = new T.TorusGeometry(1.35, 0.3, 8, 20); t.rotateX(PI / 2); return t; }), snake, 0.15, 9.0, 0, g);
    caps(g, [-0.5, 9.1, -1.2], [-0.95, 10.3, -1.75], 0.28, snake);
    ell(g, snake, -0.95, 10.75, -1.8, 0.3, 0.8, 0.7);                                           /* Vasuki's raised hood */
    h.mesh(G('tqhead', function () { var s = new T.SphereGeometry(1, 24, 18); s.rotateY(PI); return s; }), std('#ffffff', { r: 0.55, map: faceTex() }), -0.05, 11.7, 0, g).scale.set(1.45, 1.8, 1.4);
    ell(g, hair, 0.65, 11.0, 0, 1.2, 2.5, 1.7);                                                 /* matted locks behind the head */
    h.mesh(latheG('jata', JATA, 16), hair, 0.15, 12.6, 0, g);                                   /* the tall jata bun */
    h.mesh(G('tqmoon', function () { var t = new T.TorusGeometry(0.62, 0.13, 6, 14, PI * 1.2); t.rotateY(PI / 2); return t; }), std('#f4f2e8', { r: 0.3, e: '#ffffff', ei: 0.15 }), -1.32, 15.0, 0.75, g).rotation.x = -0.9;
    return g;
  }
  function ganesha(p, x, y, z, s) {               /* seated Ganesha, facing -x */
    var g = new T.Group(), b = std('#d8913a', { r: 0.55 }), red = std('#a8261c', { r: 0.7 });
    g.position.set(x, y, z); g.scale.setScalar(s); p.add(g);
    ell(g, red, -0.6, 0.9, 0, 2.2, 1.0, 3.0);
    ell(g, b, 0, 3.0, 0, 2.0, 2.2, 2.3);
    ell(g, b, 0.2, 4.9, 0, 1.4, 1.2, 1.9);
    ell(g, b, -0.2, 6.6, 0, 1.35, 1.5, 1.35);
    inst(g, ball(), b, [[0.1, 6.6, -1.6, 0, 0.35, 1.3, 1.1], [0.1, 6.6, 1.6, 0, 0.35, 1.3, 1.1]]);
    caps(g, [-1.4, 6.2, 0], [-1.9, 4.6, 0.3], 0.42, b);
    caps(g, [-1.9, 4.6, 0.3], [-1.6, 3.6, 0.9], 0.32, b);
    [-1, 1].forEach(function (k) { caps(g, [0.2, 5.0, k * 1.9], [-0.9, 3.2, k * 2.5], 0.5, b); });
    cone(g, 1.0, 2.2, 10, GOLD, -0.1, 7.7, 0);
    return g;
  }

  /* ======================================================================== LANDMARKS */
  var lm = {
    /* Ragigudda Sri Prasanna Anjaneya: shrines on a granite hillock (Jayanagar 9th Block), stairs up the rock, painted entrance gopuram below */
    ragigudda: function (p, name) {
      var st = stoneM(), rk = rockM(), Y = 11.4, i, steps = [];
      flat(p, 33, 44, PAVE, 17.5, 0.03, 0);
      kaviWall(p, 1.8, -22, -12.9, 2.4); kaviWall(p, 1.8, -3.1, 22, 2.4);
      kaviWallX(p, 2.05, 34, -21.75, 2.4); kaviWallX(p, 2.05, 34, 21.75, 2.4);
      gopuram(p, { x: 1.4, z: -8, W: 9.6, D: 6.6, bh: 5.6, n: 5, th: 2.3, k: 0.55, kd: 0.42, v: 'ragi', nk: 7 });
      [[23, 5, 12.5, 10.2, 13.5, 1], [14.5, 13.5, 7, 6, 7.5, 2], [31.5, -6, 8, 7.5, 8.5, 3], [17, -5, 5, 4.5, 5.5, 4], [32.5, 15, 6, 5.2, 6.5, 5]].forEach(function (q) {
        var m = h.mesh(rockG(q[5]), rk, q[0], 0, q[1], p); m.scale.set(q[2], q[3], q[4]); m.rotation.y = q[5] * 1.3;
      });
      for (i = 0; i < 38; i++) steps.push([6.77 + i * 0.31, 0.15 + i * 0.3, 4]);                 /* stone steps up the rock face */
      inst(p, h.boxG(0.34, 0.3, 3), st, steps);
      var a = Math.atan2(11.4, 11.8), L = Math.sqrt(11.8 * 11.8 + 11.4 * 11.4), mx = 12.5, my = 5.7;
      bx(p, L, 0.8, 3, st, mx + Math.sin(a) * 0.6, my - Math.cos(a) * 0.6, 4).rotation.z = a;
      [2.35, 5.65].forEach(function (z) { bx(p, L, 1.0, 0.3, WASH, mx - Math.sin(a) * 0.55, my + Math.cos(a) * 0.55, z).rotation.z = a; });
      tbx(p, 13, 8.4, 15, st, 25, 7.2, 4, 2, 2);                                                 /* built terrace on the summit */
      var wm = std('#ffffff', { r: 0.9, map: wallTex('ragi') }), tp = std(GOPAL.ragi.base, { r: 0.9 });
      h.mesh(tboxG(6, 5, 6, 3, 5), [wm, wm, tp, tp, wm, wm], 28, Y + 2.5, 4, p);              /* Anjaneya sanctum */
      vimana(p, 28, 4, Y + 5, 5.6, 3, 'ragi');
      hall(p, 19.4, 25, 0.8, 7.2, Y, 3.6, 3, 4, WASH, WASH);
      shrine(p, 22, -1.8, Y, 2.8, 'ragi');                                                       /* Rama-Sita-Lakshmana */
      shrine(p, 30, 10, Y, 2.6, 'ragi');                                                         /* Shiva */
      stambha(p, 20.2, 9.8, Y, 7);
      shrine(p, 12, -17.5, 0, 3.2, 'ragi');                                                      /* Ganesha and Navagraha shrine at the foot */
      coco(p, [[3.4, -18, 10], [3.8, 17.5, 11], [9.5, 18.5, 9], [36.5, -17, 12], [37, 18.5, 10], [6.5, -18.5, 9.5]], 1);
      grove(p, [[33, -15.5, 1.1], [39, 4, 1.2], [5.5, 9.5, 0.9, 1]], 1);
      crowd(p, 7, 11, 8.4, 10.4, -15, 0); crowd(p, 5, 12, 19.8, 24.6, 1.2, 6.8, Y); crowd(p, 4, 13, 0.25, 1.2, -16, 4);
      postBoard(p, [name || 'Ragigudda Anjaneya Temple', 'ರಾಗಿಗುಡ್ಡ ಆಂಜನೇಯ ದೇವಸ್ಥಾನ'], '#7a1f1f', '#ffe9b0', 6.4, 1.5, 0.9, 2.1, 12);
      return 24;
    },

    /* Kadu Malleshwara (1669, Malleshwaram): Dravidian Shiva temple on a raised site; the Nandi Tirtha kalyani (really across the road) beside it */
    kadumalleshwara: function (p, name) {
      var st = stoneM(), sm = std('#9a9286', { r: 0.9 }), Y = 2.4, ZC = -8, NZ = 17, NX = 11.5, i, k, rings = [], cp = [], e = 6.2;
      flat(p, 36, 48, PAVE, 18, 0.02, 0);
      h.mesh(tboxG(28, Y, 30, 2, 2), [st, st, PAVE, st, st, st], 19.5, Y / 2, ZC, p);           /* the mound, faced in granite */
      frontSteps(p, sm, 1.5, 5.5, 8, Y, 7, ZC);
      gopuram(p, { x: 5.6, z: ZC, y: Y, W: 8.6, D: 5.6, bh: 4.6, n: 5, th: 1.85, k: 0.5, kd: 0.4, v: 'kadu', nk: 5 });
      kaviWall(p, 6.0, ZC - 15, ZC - 4.35, 2.2, Y); kaviWall(p, 6.0, ZC + 4.35, ZC + 15, 2.2, Y);
      kaviWallX(p, 6.25, 33.5, ZC - 14.75, 2.2, Y); kaviWallX(p, 6.25, 33.5, ZC + 14.75, 2.2, Y);
      stambha(p, 12.6, ZC, Y, 8);
      hall(p, 13.4, 15.6, ZC - 1.1, ZC + 1.1, Y, 2.6, 2, 2, sm, sm);                              /* Nandi mantapa */
      nandi(p, 14.5, Y, ZC, 0.75, PI);
      hall(p, 16.2, 23, ZC - 4.5, ZC + 4.5, Y, 3.8, 4, 4, sm, sm);                                /* stone mukha mantapa */
      tbx(p, 6.5, 5, 6.6, st, 26.25, Y + 2.5, ZC, 2, 2);                                          /* garbhagriha */
      vimana(p, 26.25, ZC, Y + 5, 6.0, 3, 'kadu');
      /* Nandi Tirtha: stepped kalyani in a pillared cloister; the Nandi pours water onto a linga */
      var sx = [11, 9.4, 7.8, 6.2, 4.6], sy = [1.1, 0.85, 0.6, 0.35], O, I, wd, hk;
      for (k = 0; k < 4; k++) {
        O = sx[k]; I = sx[k + 1]; wd = (O - I) / 2; hk = sy[k];
        rings.push([NX - O / 2 + wd / 2, hk / 2, NZ, 0, wd, hk, O], [NX + O / 2 - wd / 2, hk / 2, NZ, 0, wd, hk, O], [NX, hk / 2, NZ - O / 2 + wd / 2, 0, I, hk, wd], [NX, hk / 2, NZ + O / 2 - wd / 2, 0, I, hk, wd]);
      }
      inst(p, h.boxG(1, 1, 1), sm, rings);
      flat(p, 4.7, 4.7, WATERM, NX, 0.2, NZ);
      for (i = -2; i <= 2; i++) { cp.push([NX - e, 1.6, NZ + i * 3.1], [NX + e, 1.6, NZ + i * 3.1]); if (Math.abs(i) < 2) cp.push([NX + i * 3.1, 1.6, NZ - e], [NX + i * 3.1, 1.6, NZ + e]); }
      inst(p, h.boxG(0.42, 3.2, 0.42), sm, cp);
      inst(p, h.boxG(1, 1, 1), WASH, [[NX - e, 3.4, NZ, 0, 1.4, 0.4, 13.8], [NX + e, 3.4, NZ, 0, 1.4, 0.4, 13.8], [NX, 3.4, NZ - e, 0, 11, 0.4, 1.4], [NX, 3.4, NZ + e, 0, 11, 0.4, 1.4]]);
      bx(p, 1.4, 1.9, 2.0, sm, 16.85, 0.95, NZ);
      nandi(p, 16.95, 1.9, NZ, 0.6, 0);
      cy(p, 0.42, 0.45, 0.25, 12, DARK, 15.8, 0.97, NZ); cy(p, 0.2, 0.2, 0.55, 10, DARK, 15.8, 1.37, NZ);
      caps(p, [16.05, 2.4, NZ], [15.85, 1.62, NZ], 0.05, gangaM());
      bboard(p, ['ನಂದಿ ತೀರ್ಥ · NANDI TIRTHA'], '#5a2a1a', '#ffe9b0', 5.5, 0.7, 4.56, 3.95, NZ, false);
      grove(p, [[8.8, ZC - 11.5, 1.0, 0, Y], [8.8, ZC + 11.5, 1.1, 0, Y], [31, ZC - 11.5, 1.2, 0, Y], [31, ZC + 11.5, 1.0, 1, Y], [20, ZC - 11.8, 0.9, 0, Y], [20, ZC + 11.8, 1.0, 0, Y],
        [37, ZC - 6, 1.3], [37, ZC + 7, 1.2], [36.5, NZ, 1.1], [21, NZ + 2, 1.0]], 2);
      crowd(p, 7, 21, 0.3, 1.4, ZC - 13, NZ + 6); crowd(p, 4, 22, 12.2, 15.8, ZC - 12, ZC - 5, Y); crowd(p, 4, 23, 12.2, 15.8, ZC + 5, ZC + 12, Y); crowd(p, 3, 24, 2.5, 4.4, NZ - 5, NZ + 5);
      postBoard(p, [name || 'Kadu Malleshwara Temple', 'ಕಾಡು ಮಲ್ಲೇಶ್ವರ ದೇವಸ್ಥಾನ'], '#5a2a1a', '#ffe9b0', 6.4, 1.5, 0.9, 2.1, ZC + 9.6);
      return 25;
    },

    /* Banashankari Amma temple (1915, Kanakapura Road): busy front mantapa, colourful gopuram, flower and pooja stalls */
    banashankari: function (p, name) {
      var Pb = GOPAL.bana, tm = tierMat('bana'), pil = std('#d9a336', { r: 0.6 }), roofM = std('#efe6d6', { r: 0.85 }), i, j, z;
      flat(p, 33, 44, PAVE, 16.5, 0.02, 0);
      var top = hall(p, 1.6, 9.6, -8, 8, 0, 4.4, 4, 6, pil, roofM);
      h.mesh(h.boxG(8.6, 1.0, 16.6), [tm, tm, roofM, roofM, tm, tm], 5.6, top + 0.5, 0, p);   /* parapet frieze of deities */
      inst(p, kalashaG(), GOLD, [[1.6, top + 1.0, -8, 0, 0.8], [1.6, top + 1.0, 8, 0, 0.8], [1.6, top + 1.0, -2.7, 0, 0.6], [1.6, top + 1.0, 2.7, 0, 0.6]]);
      bboard(p, [name || 'Banashankari Temple', 'ಬನಶಂಕರಿ ದೇವಸ್ಥಾನ'], '#8a1c1c', '#ffe9b0', 8, 1.5, 1.22, 3.55, 0, true);
      gopuram(p, { x: 9.8, z: 0, W: 10, D: 6.4, bh: 5.2, n: 5, th: 2.15, k: 0.52, kd: 0.4, v: 'bana', nk: 7 });
      var wm = std('#ffffff', { r: 0.9, map: wallTex('bana') }), tp = std(Pb.base, { r: 0.9 });
      h.mesh(tboxG(6, 5, 10, 2.5, 5), [wm, wm, tp, tp, wm, wm], 19.4, 2.5, 0, p);              /* navaranga */
      h.mesh(tboxG(6.4, 5.6, 7, 3.2, 5.6), [wm, wm, tp, tp, wm, wm], 25.6, 2.8, 0, p);         /* sanctum of the goddess */
      vimana(p, 25.6, 0, 5.6, 6.2, 3, 'bana');
      kaviWall(p, 6.0, -21, -8.2, 2.6); kaviWall(p, 6.0, 8.2, 21, 2.6);
      kaviWallX(p, 6.25, 32, -20.75, 2.6); kaviWallX(p, 6.25, 32, 20.75, 2.6);
      var cnt = [], can = [], heap = [], post = [], gar = [], FC = ['#ff8c1a', '#f6f3ea', '#d61f3a', '#f2d21a', '#ff8c1a', '#5b7a2a', '#e84393'];
      var TC = ['#e5484d', '#2f6f9f', '#f2c21c', '#2d8a5b', '#d8742a', '#8e44ad'];
      [-1, 1].forEach(function (s) {
        for (i = 0; i < 3; i++) {
          z = s * (10.6 + i * 3.6);
          cnt.push([3.4, 0.45, z, 0, 2.2, 0.9, 3.2, 0, ['#6b5238', '#2f6f9f', '#7a3b2a'][i]]);
          can.push([3.0, 2.75, z, 0, 3.6, 0.08, 3.4, 0.16, TC[i + (s > 0 ? 3 : 0)]]);
          post.push([1.35, 1.2, z - 1.55], [1.35, 1.2, z + 1.55]);
          gar.push([1.45, 2.2, z, PI / 2, 1, 1, 1, PI / 2]);
          for (j = 0; j < 3; j++) heap.push([3.1, 1.05, z - 1.0 + j * 1.0, 0, 0.55, 0.28, 0.5, 0, FC[(i * 3 + j + (s > 0 ? 2 : 0)) % FC.length]]);
        }
      });
      inst(p, h.boxG(1, 1, 1), icM(0.9), cnt); inst(p, h.boxG(1, 1, 1), icM(0.75), can); inst(p, ball(), icM(0.95), heap);
      inst(p, h.cylG(0.05, 0.05, 2.4, 6), std('#8a8f96', { r: 0.5, m: 0.6 }), post);
      inst(p, G('tqgar', function () { return new T.CylinderGeometry(0.08, 0.08, 3.1, 6); }), std('#ff8c1a', { r: 0.9 }), gar);   /* marigold strings */
      coco(p, [[30, -16.5, 11], [30.5, 16.5, 10], [13, -16.5, 9], [13, 16.5, 9.5]], 3);
      grove(p, [[24, -16, 1.2], [24, 16, 1.1, 1]], 3);
      crowd(p, 16, 31, 0.3, 1.1, -20, 20); crowd(p, 9, 32, 2.4, 9.2, -7.2, 7.2); crowd(p, 5, 33, 7.5, 15, 9, 19); crowd(p, 4, 34, 7.5, 15, -19, -9);
      return 22;
    },

    /* Shivoham Shiva temple (1995, Kemp Fort, Old Airport Road): 65 ft seated Shiva before an artificial snowy Kailash, Ganga from his hair */
    shivastatue: function (p, name) {
      var rk = rockM(), stoneR = std('#9c968c', { r: 0.9 }), i, pads = [], fl = [], pa = [], pb = [];
      flat(p, 20, 60, PAVE, 10, 0.02, 0);
      inst(p, h.boxG(1, 1, 1), stoneR, [[10, 0.3, -11, 0, 12.6, 0.6, 0.6], [10, 0.3, 11, 0, 12.6, 0.6, 0.6], [4, 0.3, 0, 0, 0.6, 0.6, 21.4], [16, 0.3, 0, 0, 0.6, 0.6, 21.4]]);
      flat(p, 11.4, 21.4, WATERM, 10, 0.35, 0);                                                      /* lotus pond */
      for (i = 0; i < 30; i++) { var ps = 0.6 + hsh(i * 7) * 0.5; pads.push([4.8 + hsh(i * 3 + 1) * 10.4, 0.38, -10.2 + hsh(i * 5 + 2) * 20.4, hsh(i) * 6, ps, 1, ps, 0, GREENS[i % 4]]); }
      inst(p, h.cylG(1, 1, 0.05, 12), icM(0.7), pads);
      for (i = 0; i < 10; i++) fl.push([pads[i * 3][0], 0.42, pads[i * 3][2], 0, 1, 1, 1, 0, i % 3 ? '#f08cae' : '#fbf3f6']);
      inst(p, coneG(0.3, 0.45, 7), icM(0.6), fl);
      h.mesh(rockG(7), rk, 22, 0, 0, p).scale.set(8.5, 4.0, 10.5);                                  /* rock seat */
      h.mesh(h.cylG(6.4, 6.9, 0.9, 18), stoneR, 22.3, 3.75, 0, p).scale.set(1, 1, 1.12);
      [[38, 0, 14, 31, 0], [33, -15, 11, 21, 1], [34, 16, 11.5, 23, 0], [27, -22, 7.5, 12, 1], [26, 22, 7, 11, 0]].forEach(function (q, k) { (q[4] ? pb : pa).push([q[0], 0, q[1], k * 1.7, q[2], q[3], q[2]]); });
      inst(p, peakG(1), peakM(), pa); inst(p, peakG(2), peakM(), pb);                               /* Mount Kailash */
      shiva(p, 22.4, 4.2, 0, 1.12);
      var tx = 21.4, tz = -9.4;                                                                      /* trishula with the damaru tied on */
      cy(p, 0.2, 0.25, 18, 10, STEEL, tx, 12.4, tz);
      h.mesh(G('tqtriU', function () { var t = new T.TorusGeometry(1.3, 0.17, 6, 16, PI); t.rotateZ(PI); t.rotateY(PI / 2); return t; }), STEEL, tx, 22.3, tz, p);
      cone(p, 0.32, 3.0, 8, STEEL, tx, 21.0, tz);
      inst(p, coneG(0.2, 1.4, 8), STEEL, [[tx, 22.25, tz - 1.3], [tx, 22.25, tz + 1.3]]);
      h.mesh(latheG('damaru', [[0.6, 0], [0.14, 0.6], [0.6, 1.2]], 14), std('#8f3b22', { r: 0.6 }), tx - 0.1, 19.4, tz + 0.8, p).rotation.x = PI / 2;
      var gp = [[22.55, 23.4, 0.1], [22.3, 24.4, 1.8], [21.8, 23.0, 5.4], [21.4, 18.5, 8.3], [21.1, 11, 8.9], [20.3, 5.2, 9.4], [17.5, 1.6, 9.9], [15.3, 0.4, 10.0]];
      p.add(new T.Mesh(G('tqganga', function () { return new T.TubeGeometry(new T.CatmullRomCurve3(gp.map(function (q) { return new T.Vector3(q[0], q[1], q[2]); })), 60, 0.42, 8, false); }), gangaM()));
      ell(p, gangaM(), 15.3, 0.38, 10.0, 1.0, 0.22, 1.0).castShadow = false;
      var lx = 7.5, lz = -19, blk = std('#232325', { r: 0.35 });                                    /* the 25 ft linga at the entrance */
      cy(p, 2.6, 2.9, 1.3, 22, blk, lx, 0.65, lz); bx(p, 1.8, 0.5, 1.0, blk, lx - 3.1, 1.05, lz);
      h.mesh(h.cylG(1.25, 1.3, 4.8, 22), std('#ffffff', { r: 0.35, map: lingTex() }), lx, 3.7, lz, p);
      h.mesh(domeG(), blk, lx, 6.1, lz, p).scale.setScalar(1.25);
      bx(p, 6, 1.2, 6.4, stoneR, 11.5, 0.6, 19); ganesha(p, 11.5, 1.2, 19, 0.95);                   /* the 32 ft Ganesha beside him */
      crowd(p, 12, 41, 0.4, 3.4, -24, 24); crowd(p, 6, 42, 5, 15.5, 12.2, 15.2);
      grove(p, [[2.6, -27, 1.0], [2.6, 27, 1.1, 1]], 4);
      coco(p, [[16.5, -25, 10], [17.5, 25.5, 9]], 4);
      postBoard(p, [name || 'Shivoham Shiva Temple', 'ಶಿವೋಹಂ ಶಿವ ದೇವಸ್ಥಾನ'], '#8a3412', '#ffe9b0', 6.2, 1.5, 0.9, 2.1, -12.5);
      return 32;
    },

    /* Gurudwara Sri Guru Singh Sabha (1943, Kensington Road by Ulsoor lake): white marble, gilded onion domes and chhatris, Nishan Sahib */
    gurudwara: function (p, name) {
      var mar = std('#f4f2ec', { r: 0.45 }), mar2 = std('#e6e2d8', { r: 0.55 }), R = 11, cp = [], cs = [], od = [], fn = [];
      var bay = std('#ffffff', { r: 0.5, map: bayTex('guru', { wall: '#f4f2ec', trim: '#e6e2d8', glass: '#33404a', arch: 'cusp', ww: 0.42, wt: 0.2, wb: 0.86, edge: '#c9a23a', band: 14 }) });
      flat(p, 34, 40, LAWN, 17.5, 0.02, 0); flat(p, 6, 8, mar2, 3.2, 0.04, 0);
      bx(p, 26, 1.0, 28, mar2, 19, 0.5, 0);
      frontSteps(p, mar2, 3.8, 6, 3, 1.0, 9, 0);
      h.mesh(tboxG(22, 9, 24, 3, 4.5), [bay, bay, mar, mar, bay, bay], 19, 5.5, 0, p);           /* two-storey darbar hall */
      bx(p, 22.8, 0.25, 24.8, GOLD, 19, 10.1, 0); bx(p, 22.6, 0.8, 24.6, mar2, 19, 10.6, 0);
      tbx(p, 9, 3.2, 9, bay, 19, R + 1.6, 0, 3, 3.2); bx(p, 9.6, 0.4, 9.6, mar2, 19, R + 3.4, 0);
      cy(p, 3.7, 3.9, 0.7, 20, mar, 19, R + 3.95, 0);
      h.mesh(onionG(), GOLD, 19, R + 4.3, 0, p).scale.set(4.3, 6.6, 4.3);                         /* the great gilded dome */
      h.mesh(kalashaG(), GOLD, 19, R + 10.8, 0, p).scale.setScalar(1.4);
      [[8.9, -11.1], [8.9, 11.1], [29.1, -11.1], [29.1, 11.1], [8.9, -6.8], [8.9, 6.8]].forEach(function (q) {   /* chhatris on the roof */
        [-0.6, 0.6].forEach(function (a) { [-0.6, 0.6].forEach(function (b) { cp.push([q[0] + a, R + 0.8, q[1] + b]); }); });
        cs.push([q[0], R + 1.7, q[1]]); od.push([q[0], R + 1.8, q[1], 0, 0.85, 1.3, 0.85]); fn.push([q[0], R + 3.05, q[1], 0, 0.45]);
      });
      [[-4.1, -4.1], [-4.1, 4.1], [4.1, -4.1], [4.1, 4.1]].forEach(function (q) { od.push([19 + q[0], R + 3.6, q[1], 0, 0.8, 1.3, 0.8]); fn.push([19 + q[0], R + 4.85, q[1], 0, 0.4]); });
      bx(p, 2.6, 7.6, 9.4, mar, 6.7, 4.8, 0);                                                        /* entrance porch */
      plane(p, std('#ffffff', { r: 0.5, map: guruFront() }), 9.4, 7.6, 5.38, 4.8, 0);
      bx(p, 2.9, 0.6, 9.8, mar2, 6.7, 8.9, 0);
      [-3.4, 3.4].forEach(function (z) { od.push([6.7, 9.2, z, 0, 0.75, 1.2, 0.75]); fn.push([6.7, 10.35, z, 0, 0.35]); });
      od.push([6.7, 9.2, 0, 0, 1.1, 1.8, 1.1]); fn.push([6.7, 10.95, 0, 0, 0.5]);
      inst(p, h.cylG(0.12, 0.12, 1.6, 8), mar, cp); inst(p, h.boxG(1.7, 0.2, 1.7), mar2, cs);
      inst(p, onionG(), GOLD, od); inst(p, kalashaG(), GOLD, fn);
      var nx = 3.0, nz = -12;                                                                         /* Nishan Sahib in its saffron chola */
      bx(p, 2.6, 0.9, 2.6, mar2, nx, 0.45, nz);
      cy(p, 0.16, 0.22, 24, 10, std('#e8801a', { r: 0.7 }), nx, 12.9, nz);
      cone(p, 0.32, 1.7, 8, STEEL, nx, 24.9, nz);
      h.mesh(G('tqkring', function () { var t = new T.TorusGeometry(0.42, 0.07, 6, 16); t.rotateY(PI / 2); return t; }), STEEL, nx, 25.2, nz, p);
      plane(p, flagM(), 4.6, 2.3, nx, 23.3, nz + 2.45);
      flat(p, 16, 40, LAKEM, 44, 0.05, 0);                                                           /* Ulsoor lake behind */
      inst(p, h.boxG(1, 1, 1), mar2, [[35.2, 0.3, 0, 0, 1.2, 0.6, 38], [36.2, 0.15, 0, 0, 0.8, 0.3, 38]]);
      grove(p, [[33, -16.5, 1.1], [33, 16.5, 1.2], [4.2, 16, 0.9, 1], [12, -17, 1.0], [24, 17, 1.0]], 5);
      crowd(p, 9, 51, 1.5, 5.5, -9, 9); crowd(p, 5, 52, 9, 29, 12.4, 13.6, 1);
      postBoard(p, [name || 'Gurudwara Sri Guru Singh Sabha', 'ಗುರುದ್ವಾರ'], '#1d3f8a', '#ffd36b', 6, 1.4, 0.9, 2.0, 9.5);
      return 21;
    },

    /* St Mark's Cathedral (1812, west end of MG Road): cream classical church on St Paul's lines, central dome, portico, round-arched windows */
    stmarks: function (p, name) {
      var cr = std('#ece3c8', { r: 0.8 }), wh = std('#f6f2e6', { r: 0.7 }), roofM = std('#a19a8e', { r: 0.85 }), col = [], cb = [];
      var bt = bayTex('mark', { wall: '#ece3c8', trim: '#f7f3e8', glass: '#2e3b45', arch: 'round', pil: true, ww: 0.34, wt: 0.2, wb: 0.8, bars: true });
      var dt = bayTex('markd', { wall: '#ece3c8', trim: '#f7f3e8', glass: '#2e3b45', arch: 'round', pil: true, ww: 0.42, wt: 0.2, wb: 0.84 });
      var bay = std('#ffffff', { r: 0.8, map: bt });
      flat(p, 44, 36, LAWN, 22.5, 0.02, 0); flat(p, 6, 4.4, PAVE, 3.2, 0.04, 0);
      bx(p, 31, 0.8, 18, wh, 23.5, 0.4, 0);
      h.mesh(tboxG(28, 10, 16, 3.5, 10), [bay, bay, cr, cr, bay, bay], 23.5, 5.8, 0, p);       /* nave */
      h.mesh(tboxG(9, 10, 26, 3.5, 10), [bay, bay, cr, cr, bay, bay], 27, 5.8, 0, p);          /* transepts */
      bx(p, 28.6, 0.6, 16.6, wh, 23.5, 11.1, 0); bx(p, 9.6, 0.6, 26.6, wh, 27, 11.1, 0);
      h.mesh(prismG(), roofM, 23.5, 11.4, 0, p).scale.set(28, 2.6, 16.2);
      var tr2 = h.mesh(prismG(), roofM, 27, 11.4, 0, p); tr2.scale.set(26.2, 2.6, 9.2); tr2.rotation.y = PI / 2;
      h.mesh(G('tqapseM', function () { return new T.CylinderGeometry(6, 6, 10, 14, 1, false, 0, PI); }), std('#ffffff', { r: 0.8, map: repTex(bt, 'mark5', 5, 1) }), 37.5, 5.8, 0, p);   /* semicircular chancel */
      h.mesh(G('tqapseR', function () { return new T.SphereGeometry(1, 14, 6, PI / 2, PI, 0, PI / 2); }), roofM, 37.5, 10.8, 0, p).scale.set(6.1, 2.6, 6.1);
      h.mesh(h.cylG(5, 5, 3.6, 24), std('#ffffff', { r: 0.8, map: repTex(dt, 'markd10', 10, 1) }), 27, 13.2, 0, p);   /* drum */
      cy(p, 5.45, 5.45, 0.5, 24, wh, 27, 15.25, 0);
      h.mesh(domeG(), std('#cfccc2', { r: 0.55 }), 27, 15.5, 0, p).scale.set(5.1, 5.6, 5.1);
      cy(p, 0.95, 0.95, 1.8, 12, wh, 27, 21.9, 0); h.mesh(domeG(), wh, 27, 22.8, 0, p).scale.set(1.05, 1.0, 1.05);   /* lantern */
      bx(p, 0.18, 2.0, 0.18, GOLD, 27, 24.8, 0); bx(p, 0.18, 0.18, 1.1, GOLD, 27, 25.2, 0);
      [-4.6, -1.6, 1.6, 4.6].forEach(function (z) { col.push([6.0, 4.2, z]); cb.push([6.0, 0.97, z], [6.0, 7.43, z]); });   /* portico */
      bx(p, 4.6, 0.8, 11.6, wh, 7.3, 0.4, 0); frontSteps(p, wh, 3.6, 5.0, 3, 0.8, 9, 0);
      inst(p, h.cylG(0.42, 0.48, 6.8, 14), wh, col); inst(p, h.boxG(1.1, 0.34, 1.1), wh, cb);
      bx(p, 4.2, 1.0, 11.4, wh, 7.5, 8.1, 0);
      h.mesh(prismG(), wh, 7.5, 8.6, 0, p).scale.set(4.2, 2.4, 11.6);
      plane(p, std('#ffffff', { r: 0.8, map: markFront() }), 16, 10, 9.48, 5.8, 0);
      grove(p, [[4, -14.5, 1.2], [4, 14.5, 1.1, 1], [37, -15, 1.25], [42, 13, 1.2], [15, -14.5, 1.0], [16, 14.8, 0.9]], 6);
      crowd(p, 7, 61, 1.2, 4.2, -9, 9);
      postBoard(p, [name || "St Mark's Cathedral", 'ಸಂತ ಮಾರ್ಕರ ಕೆಥೆಡ್ರಲ್'], '#2b3f66', '#ffffff', 6.2, 1.4, 0.9, 2.0, -9.5);
      return 19;
    },

    /* Holy Trinity Church (1851, Trinity Circle): white English Renaissance church, Ionic portico, clock and bell tower with a spire, big lawn */
    trinity: function (p, name) {
      var wh = std('#f3f1ea', { r: 0.7 }), tr = std('#d3cec2', { r: 0.8 }), roofM = std('#8f8a82', { r: 0.85 }), spM = std('#e7e4db', { r: 0.6 }), col = [], cb = [], vo = [];
      var bay = std('#ffffff', { r: 0.75, map: bayTex('trin', { wall: '#f3f1ea', trim: '#d3cec2', glass: '#2c3a44', arch: 'round', pil: true, ww: 0.36, wt: 0.22, wb: 0.82, bars: true }) });
      var lv = std('#ffffff', { r: 0.75, map: bayTex('trinb', { wall: '#f3f1ea', trim: '#d3cec2', glass: '#2c3138', arch: 'round', pil: true, louvre: true, ww: 0.5, wt: 0.16, wb: 0.84 }) });
      var ck = std('#ffffff', { r: 0.7, map: clockTex() });
      flat(p, 48, 45, LAWN, 24.5, 0.02, 0); flat(p, 7, 3.6, PAVE, 3.6, 0.04, 0);
      bx(p, 33, 0.6, 17, tr, 29.5, 0.3, 0);
      h.mesh(tboxG(26, 10, 15, 3.6, 10), [bay, bay, wh, wh, bay, bay], 29, 5.6, 0, p);           /* nave */
      bx(p, 26.6, 0.5, 15.6, tr, 29, 10.85, 0);
      h.mesh(prismG(), roofM, 29, 11.1, 0, p).scale.set(26.2, 4.2, 15.6);
      h.mesh(tboxG(5, 8, 10, 3.6, 8), [bay, bay, wh, wh, bay, bay], 44.5, 4.6, 0, p);           /* chancel */
      h.mesh(prismG(), roofM, 44.6, 8.6, 0, p).scale.set(5.2, 3.0, 10.4);
      tbx(p, 6, 12, 6, bay, 14, 6, 0, 3, 6);                                                         /* west tower */
      bx(p, 6.5, 0.5, 6.5, tr, 14, 12.25, 0);
      h.mesh(h.boxG(5.4, 6, 5.4), [wh, ck, wh, wh, ck, ck], 14, 15.5, 0, p);                        /* clock stage */
      bx(p, 5.9, 0.4, 5.9, tr, 14, 18.7, 0);
      tbx(p, 4.8, 5, 4.8, lv, 14, 21.4, 0, 2.4, 5);                                                  /* belfry */
      bx(p, 5.4, 0.5, 5.4, tr, 14, 24.15, 0);
      inst(p, coneG(0.35, 2.2, 4), spM, [[11.6, 24.4, -2.4], [11.6, 24.4, 2.4], [16.4, 24.4, -2.4], [16.4, 24.4, 2.4]]);
      cone(p, 2.2, 12, 8, spM, 14, 24.4, 0);                                                         /* spire */
      cy(p, 0.06, 0.06, 1.6, 6, GOLD, 14, 37.0, 0); bx(p, 0.1, 0.1, 0.8, GOLD, 14, 37.3, 0);
      bx(p, 5.2, 0.6, 11.4, tr, 9.2, 0.3, 0); frontSteps(p, tr, 5.0, 6.6, 3, 0.6, 9, 0);             /* Ionic portico */
      [-4.4, -1.5, 1.5, 4.4].forEach(function (z) { col.push([7.3, 4.4, z]); cb.push([7.3, 0.75, z]); vo.push([7.3, 8.1, z]); });
      inst(p, h.cylG(0.4, 0.46, 7.6, 14), wh, col); inst(p, h.boxG(1.0, 0.3, 1.0), wh, cb); inst(p, h.boxG(0.9, 0.35, 1.35), tr, vo);
      bx(p, 4.6, 0.9, 11.2, wh, 9.1, 8.65, 0);
      h.mesh(prismG(), wh, 9.1, 9.1, 0, p).scale.set(4.6, 2.2, 11.4);
      plane(p, std('#ffffff', { r: 0.8, map: doorTex('round') }), 2.6, 4.4, 10.98, 2.8, 0);
      grove(p, [[5, -18.5, 1.3], [6, 18, 1.2, 1], [40, -18, 1.4], [44, 17.5, 1.2], [24, -17.5, 1.1], [27, 17.5, 1.0], [3.5, -9, 0.9]], 7);
      crowd(p, 6, 71, 1.0, 5.0, -6, 6);
      postBoard(p, [name || 'Holy Trinity Church', 'ಹೋಲಿ ಟ್ರಿನಿಟಿ ಚರ್ಚ್'], '#22313f', '#ffffff', 6, 1.4, 0.9, 2.0, 11);
      return 23;
    },

    /* St Mary's Basilica (1882, Shivajinagar): grey and cream Gothic church, stained glass, 160 ft (48 m) facade tower and spire */
    stmarys: function (p, name) {
      var gr = std('#6c7378', { r: 0.85 }), cr = std('#e4dac2', { r: 0.8 }), roofM = std('#4f565b', { r: 0.7 }), spM = std('#656c71', { r: 0.75 }), i, bt2 = [], pn = [];
      var bt = bayTex('mary', { wall: '#6c7378', trim: '#e4dac2', glass: '#2a3550', arch: 'point', pil: true, ww: 0.36, wt: 0.14, wb: 0.86, stain: ['#2f5fb3', '#c0392b', '#e6b422', '#1f8a70', '#7d3c98', '#2f5fb3'] });
      var bay = std('#ffffff', { r: 0.75, map: bt });
      var bel = std('#ffffff', { r: 0.75, map: bayTex('maryb', { wall: '#6c7378', trim: '#e4dac2', glass: '#262b31', arch: 'point', pil: true, louvre: true, ww: 0.46, wt: 0.14, wb: 0.86 }) });
      flat(p, 13, 34, PAVE, 6.5, 0.03, 0); flat(p, 40, 34, LAWN, 32, 0.02, 0);
      bx(p, 38, 0.6, 17, cr, 30, 0.3, 0);
      h.mesh(tboxG(30, 13, 15, 3.75, 13), [bay, bay, gr, gr, bay, bay], 27, 7.1, 0, p);         /* nave */
      h.mesh(prismG(), roofM, 27, 13.6, 0, p).scale.set(30.2, 6.5, 15.6);
      h.mesh(tboxG(8, 13, 26, 4, 13), [bay, bay, gr, gr, bay, bay], 36, 7.1, 0, p);             /* transepts */
      var tp2 = h.mesh(prismG(), roofM, 36, 13.6, 0, p); tp2.scale.set(26.2, 6.5, 8.6); tp2.rotation.y = PI / 2;
      h.mesh(G('tqapse', function () { return new T.CylinderGeometry(7.5, 7.5, 13, 12, 1, true, 0, PI); }), std('#ffffff', { r: 0.75, map: repTex(bt, 'mary6', 6, 1) }), 42, 7.1, 0, p);
      h.mesh(G('tqapser', function () { return new T.ConeGeometry(7.8, 6.5, 12, 1, false, 0, PI); }), roofM, 42, 16.85, 0, p);
      for (i = 0; i < 5; i++) [-1, 1].forEach(function (s) { bt2.push([13.6 + i * 3.75, 6.2, s * 7.9]); pn.push([13.6 + i * 3.75, 11.8, s * 7.9]); });   /* buttresses and pinnacles */
      [[32.2, -13.3], [32.2, 13.3], [39.8, -13.3], [39.8, 13.3]].forEach(function (q) { pn.push([q[0], 13.6, q[1]]); });
      inst(p, h.boxG(0.9, 11.2, 0.8), cr, bt2); inst(p, coneG(0.32, 3.0, 4), cr, pn);
      inst(p, h.cylG(0.9, 0.9, 18, 8), cr, [[12.3, 9.6, -7.6], [12.3, 9.6, 7.6]]);                 /* flanking turrets */
      inst(p, coneG(1.05, 5.5, 8), spM, [[12.3, 18.6, -7.6], [12.3, 18.6, 7.6]]);
      tbx(p, 7, 16, 7, bay, 9, 8, 0, 3.5, 8);                                                        /* facade tower */
      plane(p, std('#ffffff', { r: 0.75, map: maryFront() }), 7, 16, 5.48, 8, 0);
      inst(p, h.boxG(0.9, 16.4, 0.9), cr, [[5.6, 8.2, -3.6], [5.6, 8.2, 3.6], [12.4, 8.2, -3.6], [12.4, 8.2, 3.6]]);
      bx(p, 7.6, 0.5, 7.6, cr, 9, 16.25, 0);
      tbx(p, 6.4, 7.5, 6.4, bel, 9, 20.25, 0, 3.2, 7.5);
      bx(p, 7.1, 0.6, 7.1, cr, 9, 24.3, 0);
      inst(p, coneG(0.45, 4.5, 4), cr, [[5.9, 24.6, -3.1], [5.9, 24.6, 3.1], [12.1, 24.6, -3.1], [12.1, 24.6, 3.1]]);
      cone(p, 2.9, 22.5, 8, spM, 9, 24.6, 0);                                                        /* the spire, cross at about 48 m */
      bx(p, 0.2, 1.8, 0.2, GOLD, 9, 47.9, 0); bx(p, 0.2, 0.2, 1.0, GOLD, 9, 48.3, 0);
      grove(p, [[2.8, -13.2, 1.0], [2.8, 13.2, 1.1], [47, -13.5, 1.2], [48, 12.5, 1.1, 1], [20, -12.5, 0.9], [20, 12.5, 0.9]], 8);
      crowd(p, 10, 81, 0.5, 4.8, -10, 10);
      postBoard(p, [name || "St Mary's Basilica", 'ಸೇಂಟ್ ಮೇರಿ ಬಸಿಲಿಕ'], '#2c3e66', '#ffffff', 6, 1.4, 0.9, 2.0, -9.5);
      return 18;
    },

    /* Jamia Masjid (City Market, by KR Market): white marble mosque, storeys of arches, green trim, twin minarets with balconies, market crowd */
    jamiamasjid: function (p, name) {
      var wh = std('#f5f4ef', { r: 0.5 }), wh2 = std('#e5e3dc', { r: 0.6 }), grn = std('#0f5a34', { r: 0.6 }), whS = std('#f5f4ef', { r: 0.5, side: true });
      var bay = std('#ffffff', { r: 0.55, map: bayTex('masjid', { wall: '#f5f4ef', trim: '#e2e0d8', glass: '#33433d', arch: 'ogee', ww: 0.56, wt: 0.2, wb: 0.92, edge: '#1f6b43', band: 12 }) });
      var mt = bayTex('minar', { wall: '#f5f4ef', trim: '#e2e0d8', glass: '#2b3833', arch: 'ogee', ww: 0.26, wt: 0.3, wb: 0.72, band: 8 });
      var mt1 = std('#ffffff', { r: 0.55, map: repTex(mt, 'minar1', 8, 4) }), mt2 = std('#ffffff', { r: 0.55, map: repTex(mt, 'minar2', 8, 2) });
      var mer = [], pm = [], od = [], fn = [], kp = [], i, mx = 6.2, MZ = [-11.6, 11.6];
      function mins(y) { return MZ.map(function (z) { return [mx, y, z]; }); }
      flat(p, 32, 30, PAVE, 16, 0.03, 0);
      h.mesh(tboxG(25, 15, 26, 3.25, 3.75), [bay, bay, wh2, wh2, bay, bay], 17.5, 7.5, 0, p);   /* four storeys of arches */
      bx(p, 25.4, 0.4, 26.4, grn, 17.5, 15.2, 0);
      for (i = 0; i < 25; i++) mer.push([5.1, 15.75, -12.5 + i * 1.04], [29.9, 15.75, -12.5 + i * 1.04]);
      for (i = 1; i < 24; i++) mer.push([5.1 + i * 1.04, 15.75, -12.9], [5.1 + i * 1.04, 15.75, 12.9]);
      inst(p, h.boxG(0.35, 0.7, 0.55), wh, mer);                                                    /* kangura merlons */
      bx(p, 2.6, 21, 11, wh, 4.9, 10.5, 0);                                                          /* the great portal */
      plane(p, std('#ffffff', { r: 0.55, map: mosqueFront() }), 11, 21, 3.58, 10.5, 0);
      bx(p, 2.8, 0.4, 11.2, grn, 4.9, 21.2, 0);
      for (i = 0; i < 10; i++) pm.push([4.9, 21.75, -4.95 + i * 1.1]);
      inst(p, h.boxG(0.5, 0.7, 0.5), wh, pm);
      inst(p, h.cylG(0.3, 0.34, 4, 8), wh, [[3.9, 23.4, -5.2], [3.9, 23.4, 5.2]]);                  /* guldasta pinnacles */
      od.push([3.9, 25.4, -5.2, 0, 0.5, 0.9, 0.5], [3.9, 25.4, 5.2, 0, 0.5, 0.9, 0.5]); fn.push([3.9, 26.25, -5.2, 0, 0.3], [3.9, 26.25, 5.2, 0, 0.3]);
      inst(p, h.cylG(1.6, 1.75, 15.6, 8), mt1, mins(7.8));                                           /* twin minarets */
      inst(p, h.cylG(2.25, 1.6, 0.6, 16), wh2, mins(15.9));
      inst(p, G('tqrail2.25', function () { return new T.CylinderGeometry(2.25, 2.25, 0.8, 16, 1, true); }), whS, mins(16.6));
      inst(p, h.cylG(1.2, 1.3, 7.2, 8), mt2, mins(19.8));
      inst(p, h.cylG(1.85, 1.2, 0.5, 16), wh2, mins(23.65));
      inst(p, G('tqrail1.85', function () { return new T.CylinderGeometry(1.85, 1.85, 0.7, 16, 1, true); }), whS, mins(24.25));
      inst(p, h.cylG(0.92, 1.0, 4.0, 8), mt2, mins(25.9));
      inst(p, h.cylG(1.3, 1.3, 0.3, 12), wh2, mins(28.05));
      inst(p, h.cylG(0.8, 0.8, 1.7, 8), std('#2b3833', { r: 0.8 }), mins(29.05));
      MZ.forEach(function (z) { for (i = 0; i < 8; i++) kp.push([mx + Math.cos(i * PI / 4) * 1.08, 29.05, z + Math.sin(i * PI / 4) * 1.08]); });
      inst(p, h.cylG(0.1, 0.1, 1.7, 6), wh, kp);
      inst(p, h.cylG(1.4, 1.4, 0.3, 12), wh2, mins(30.05));
      MZ.forEach(function (z) { od.push([mx, 30.2, z, 0, 1.25, 2.1, 1.25]); fn.push([mx, 32.2, z, 0, 0.6]); });
      cy(p, 3.5, 3.7, 1.8, 20, wh, 17, 16.3, 0);                                                     /* main dome */
      od.push([17, 17.2, 0, 0, 4.2, 6.8, 4.2]); fn.push([17, 23.9, 0, 0, 1.2]);
      [[9, -9], [9, 9], [26, -9], [26, 9]].forEach(function (q) { od.push([q[0], 17.0, q[1], 0, 1.2, 1.9, 1.2]); fn.push([q[0], 18.85, q[1], 0, 0.5]); });
      inst(p, h.cylG(1.1, 1.1, 1.6, 8), wh, [[9, 16.2, -9], [9, 16.2, 9], [26, 16.2, -9], [26, 16.2, 9]]);
      inst(p, onionG(), wh, od); inst(p, kalashaG(), GOLD, fn);
      var cart = [], heap = [], umb = [], pole = [], FR = ['#f2c21c', '#d93a2b', '#ff8c1a', '#5a8a2a', '#e8e0c8', '#8e3b8a'];
      [-10, -6.5, 6.5, 10].forEach(function (z, k) {                                                  /* KR Market barrows */
        cart.push([2.2, 0.75, z, 0, 1.3, 0.3, 2.3, 0, ['#2f6f9f', '#7a5a3a', '#2d8a5b', '#b03a2e'][k]]);
        heap.push([2.2, 1.05, z - 0.55, 0, 0.55, 0.3, 0.5, 0, FR[k % 6]], [2.2, 1.05, z + 0.55, 0, 0.55, 0.3, 0.5, 0, FR[(k + 3) % 6]]);
        umb.push([2.2, 2.3, z, 0, 1, 1, 1, 0, ['#e5484d', '#2f6f9f', '#f2c21c', '#2d8a5b'][k]]); pole.push([2.2, 1.2, z]);
      });
      inst(p, h.boxG(1, 1, 1), icM(0.8), cart); inst(p, h.boxG(1.1, 0.6, 2.0), DARK, cart.map(function (q) { return [q[0], 0.3, q[2]]; }));
      inst(p, ball(), icM(0.95), heap); inst(p, coneG(1.5, 0.6, 10), icM(0.75), umb); inst(p, h.cylG(0.04, 0.04, 2.4, 5), std('#8a8f96', { r: 0.5, m: 0.6 }), pole);
      crowd(p, 22, 91, 0.3, 3.3, -13, 13);
      postBoard(p, [name || 'Jamia Masjid', 'ಜಾಮಿಯಾ ಮಸೀದಿ'], '#0f5a34', '#ffffff', 5.6, 1.4, 0.9, 2.1, 8.4);
      return 15;
    }
  };

  window.R3X = window.R3X || {};
  window.R3X.lm = Object.assign(window.R3X.lm || {}, lm);
})();
