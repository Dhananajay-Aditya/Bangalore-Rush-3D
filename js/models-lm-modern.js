/* Bangalore Rush 3D: modern Bengaluru landmarks (Three.js r149 classic build).
   Needs models.js first (window.R3M) and loads after models-landmarks.js; merges its builders into window.R3X.lm (never overwrites).
   Same local frame as models-landmarks.js: the road is on -X with the pavement edge at x=0, y is up, z runs along the road.
   Each builder (p, name) fills the group p and returns its half-length along z in metres.
   Repeated parts (trees, palms, people, pillars, beams, vehicles, light aircraft) are InstancedMeshes so each landmark
   stays well under ~120 meshes. Kinds: infosys, forum, mantri, halmuseum, iimb, christ, jakkur, chinnaswamy, bannerghatta. */
(function () {
  'use strict';
  var T = THREE, M = window.R3M;
  if (!M || !M.h) return;
  var h = M.h, std = M.std, G = h.G, TX = h.TX, hsh = M.hsh, LAMP = M.LM.lamp, PI = Math.PI;
  var KN = '"Noto Sans Kannada", "Kannada Sangam MN", "Nirmala UI", sans-serif';
  var EN = '"DM Sans", system-ui, "Helvetica Neue", Arial, sans-serif';
  var DV = '"Noto Sans Devanagari", "Kohinoor Devanagari", "Devanagari Sangam MN", "Nirmala UI", sans-serif';
  var CLOTH = ['#c0392b', '#e67e22', '#f1c40f', '#16a085', '#2980b9', '#8e44ad', '#d35400', '#e84393', '#2c3e50', '#ecf0f1', '#27ae60', '#b03060'];
  var GREENS = ['#4f8a43', '#3f7a3a', '#5e9a4c', '#477f3c', '#56913f'];

  /* ---------- small helpers (file-local copies, cache keys prefixed mx_) ---------- */
  function geo(key, make) { return G('mx_' + key, make); }
  function bx(p, w, ht, d, mat, x, y, z) { return h.box(p, w, ht, d, mat, x, y, z); }
  function cy(p, rt, rb, ht, seg, mat, x, y, z) { return h.mesh(h.cylG(rt, rb, ht, seg), mat, x, y, z, p); }
  function blk(p, mats, sx, sy, sz, x, y, z) { return h.block(p, mats, sx, sy, sz, x, y, z); }   /* x..x+sx, y..y+sy, centred on z */
  function sph(r, ws, hs) { return geo('sph' + r + ',' + ws + ',' + hs, function () { return new T.SphereGeometry(r, ws, hs); }); }
  function flat(p, w, d, mat, x, y, z) {          /* horizontal plane, w along x, d along z */
    var m = h.mesh(geo('pl' + w + ',' + d, function () { var q = new T.PlaneGeometry(w, d); q.rotateX(-PI / 2); return q; }), mat, x, y, z, p, true);
    m.receiveShadow = true; return m;
  }
  function disc(p, r, mat, x, y, z, sz) {
    var m = h.mesh(geo('disc' + r, function () { var q = new T.CircleGeometry(r, 36); q.rotateX(-PI / 2); return q; }), mat, x, y, z, p, true);
    m.receiveShadow = true; if (sz) m.scale.z = sz; return m;
  }
  function grp(p, x, y, z, ry) { var g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry || 0; p.add(g); return g; }
  function rng(seed) { var k = 0; return function () { return hsh(seed * 7919 + (k++) * 104729 + 13); }; }
  function shade(hex, d) {
    var n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (v) { return Math.max(0, Math.min(255, Math.round(v + d))); });
    return 'rgb(' + c.join(',') + ')';
  }
  function shp(pts) { var s = new T.Shape(), i; s.moveTo(pts[0][0], pts[0][1]); for (i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); return s; }
  /* profile in the x-y plane extruded along z (centred) */
  function prismZ(key, pts, d) { return geo('pz' + key, function () { var g = new T.ExtrudeGeometry(shp(pts), { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return g; }); }
  /* profile in the z-y plane (first coordinate is z) extruded along x (centred) */
  function prismX(key, pts, d) { return geo('px' + key, function () { var g = new T.ExtrudeGeometry(shp(pts), { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); g.rotateY(-PI / 2); return g; }); }
  /* flat plan shape [x, z] with thickness th (centred on y=0): wings, tailplanes */
  function slabG(key, pts, th) { return geo('sl' + key, function () { var g = new T.ExtrudeGeometry(shp(pts), { depth: th, bevelEnabled: false }); g.translate(0, 0, -th / 2); g.rotateX(PI / 2); return g; }); }

  /* ---------- instancing ---------- */
  var iMats = {};
  function iM(r, m, fl, side) {                  /* white materials for instance colours (kept apart from std so programs never switch) */
    var k = [r, m, fl, side].join('|');
    return iMats[k] || (iMats[k] = new T.MeshStandardMaterial({ color: '#ffffff', roughness: r, metalness: m || 0, flatShading: !!fl, side: side ? T.DoubleSide : T.FrontSide }));
  }
  var _o = null, _c = null;
  /* pts: [x, y, z, ry, sx, sy, sz, rx, rz] (rotation order YXZ); cols: a colour per instance on a white iM material */
  function instX(p, g, mat, pts, cols, noShadow) {
    if (!pts.length) return null;
    var im = new T.InstancedMesh(g, mat, pts.length), i, q, s;
    _o = _o || new T.Object3D(); _c = _c || new T.Color(); _o.rotation.order = 'YXZ';
    for (i = 0; i < pts.length; i++) {
      q = pts[i]; s = q[4] || 1;
      _o.position.set(q[0], q[1], q[2]); _o.rotation.set(q[7] || 0, q[3] || 0, q[8] || 0);
      _o.scale.set(s, q[5] || s, q[6] || s); _o.updateMatrix(); im.setMatrixAt(i, _o.matrix);
      if (cols) im.setColorAt(i, _c.set(cols[i % cols.length]));
    }
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = !noShadow; im.receiveShadow = true; im.frustumCulled = false; p.add(im); return im;
  }
  /* one multi-part object at several poses, one InstancedMesh per part.
     part: [geometry, material, [[x, y, z, rx, ry, rz, sx, sy, sz], ...], colours or null, castShadow (default true)]
     pose: [x, y, z, ry, colourIndex] */
  function kit(p, parts, poses) {
    var P = new T.Matrix4(), L = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ'), v = new T.Vector3(), s = new T.Vector3(), c = new T.Color();
    parts.forEach(function (pt) {
      var at = pt[2], im = new T.InstancedMesh(pt[0], pt[1], poses.length * at.length), k = 0;
      poses.forEach(function (ps) {
        at.forEach(function (a) {
          P.compose(v.set(ps[0], ps[1], ps[2]), q.setFromEuler(e.set(0, ps[3] || 0, 0)), s.set(1, 1, 1));
          L.compose(v.set(a[0], a[1], a[2]), q.setFromEuler(e.set(a[3] || 0, a[4] || 0, a[5] || 0)), s.set(a[6] || 1, a[7] || 1, a[8] || 1));
          P.multiply(L); im.setMatrixAt(k, P);
          if (pt[3]) im.setColorAt(k, c.set(pt[3][(ps[4] || 0) % pt[3].length]));
          k++;
        });
      });
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = pt[4] !== false; im.receiveShadow = true; im.frustumCulled = false; p.add(im);
    });
  }

  /* ---------- vegetation and people ---------- */
  var barkM = null;
  function bark() { return barkM || (barkM = std('#5b4636', { r: 0.95, flat: true })); }
  /* trees: [x, z, size]; extra blobs: [x, y, z, sx, sy, sz, colour] (bushes, creepers, bougainvillea, flower beds) */
  function grove(p, trees, seed, flower, extra) {
    var tr = [], cn = [], cc = [], R = rng(seed || 1);
    (trees || []).forEach(function (t) {
      var s = t[2] || 1, a0 = R() * 6, k;
      tr.push([t[0], 1.7 * s, t[1], a0, s]);
      for (k = 0; k < 4; k++) {
        var a = a0 + k * 2.1, r = (k ? 1.6 : 2.3) * s, off = k ? 1.35 * s : 0, fl = R(), gi = R();
        cn.push([t[0] + Math.cos(a) * off, (k ? 4.3 + (k % 2) * 0.6 : 4.9) * s, t[1] + Math.sin(a) * off, a, r, r * 0.72, r]);
        cc.push(flower && k % 2 && fl < 0.75 ? flower : GREENS[Math.floor(gi * GREENS.length)]);
      }
    });
    (extra || []).forEach(function (b, i) { cn.push([b[0], b[1], b[2], i * 1.7, b[3], b[4], b[5]]); cc.push(b[6] || GREENS[i % GREENS.length]); });
    if (tr.length) instX(p, h.cylG(0.22, 0.34, 3.4, 7), bark(), tr);
    if (cn.length) instX(p, geo('can', function () { return new T.IcosahedronGeometry(1, 1); }), iM(0.9, 0, true), cn, cc);
  }
  function bushRow(list, col) {                   /* [x, z, size] -> grove extra blobs */
    return list.map(function (b) { var s = b[2] || 1; return [b[0], 0.42 * s, b[1], 0.95 * s, 0.6 * s, 0.95 * s, b[3] || col]; });
  }
  var palmMat = null, palmDepth = null;
  function palmM() {
    if (palmMat) return palmMat;
    var t = TX('mx_palmleaf', function () {
      return h.canvasTex(512, 128, function (g, W, H) {
        var n = 12, sw = W / n, i, y;
        g.clearRect(0, 0, W, H);
        for (i = 0; i < n; i++) {
          var cx = (i + 0.5) * sw;
          for (y = 3; y < H - 2; y += 3) {
            var t2 = y / H, hw = Math.sin(Math.min(1, t2 * 1.12) * PI) * sw * 0.47 + 1.5;
            g.strokeStyle = (y / 3) % 2 ? '#3f7a32' : '#4f8f3c'; g.lineWidth = 2.2;
            g.beginPath(); g.moveTo(cx, y); g.lineTo(cx - hw, y + 6); g.moveTo(cx, y); g.lineTo(cx + hw, y + 6); g.stroke();
          }
          g.strokeStyle = '#6d7a3a'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, H - 4); g.stroke();
        }
      });
    });
    palmMat = new T.MeshStandardMaterial({ map: t, alphaTest: 0.45, side: T.DoubleSide, roughness: 0.85 });
    palmDepth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: t, alphaTest: 0.45 });
    return palmMat;
  }
  function palms(p, pts) {                        /* [x, z, height] */
    var tr = [], cr = [];
    pts.forEach(function (q, i) { var ht = q[2] || 7.5; tr.push([q[0], ht / 2, q[1], i, 1, ht / 7, 1]); cr.push([q[0], ht - 0.55, q[1], i * 0.7, 1]); });
    instX(p, h.cylG(0.15, 0.24, 7, 7), std('#7a6248', { r: 0.95, flat: true }), tr);
    var c = instX(p, geo('pcrown', function () { return new T.ConeGeometry(2.9, 1.5, 12, 1, true); }), palmM(), cr);
    c.customDepthMaterial = palmDepth;
  }
  function conifers(p, pts) {                     /* tall araucaria-like trees: [x, z, height] */
    var tr = [], cn = [];
    pts.forEach(function (q, i) { var ht = q[2] || 14; tr.push([q[0], 1.5, q[1]]); cn.push([q[0], 2 + ht * 0.45, q[1], i, 1, ht * 0.9 / 12, 1]); });
    instX(p, h.cylG(0.18, 0.3, 3, 6), bark(), tr);
    instX(p, geo('conif', function () { return new T.ConeGeometry(1.9, 12, 8, 3); }), std('#2f5a2c', { r: 0.9, flat: true }), cn);
  }
  function crowd(p, n, seed, x0, x1, z0, z1) {    /* cheap people: two InstancedMeshes for the whole group */
    var bp = [], hp = [], bc = [], hc = [], R = rng(seed), i;
    for (i = 0; i < n; i++) {
      var x = x0 + (x1 - x0) * R(), z = z0 + (z1 - z0) * R(), s = 0.9 + R() * 0.18;
      bp.push([x, 0.63 * s, z, 0, s]); hp.push([x, 1.38 * s, z, 0, s]);
      bc.push(CLOTH[Math.floor(R() * CLOTH.length)]); hc.push(h.SKIN[Math.floor(R() * h.SKIN.length)]);
    }
    instX(p, geo('pb', function () { return new T.CylinderGeometry(0.17, 0.23, 1.25, 8); }), iM(0.85), bp, bc);
    instX(p, sph(0.12, 8, 6), iM(0.8), hp, hc, true);
  }

  /* ---------- vehicles (front faces -Z, as in models.js): poses [x, z, ry, colourIndex] ---------- */
  function cars(p, poses, cols) {
    kit(p, [
      [h.boxG(1.8, 0.72, 4.3), iM(0.35, 0.3), [[0, 0.64, 0]], cols],
      [h.boxG(1.6, 0.56, 2.2), h.GLASS, [[0, 1.27, 0.2]]],
      [geo('whl', function () { var c = new T.CylinderGeometry(0.32, 0.32, 0.24, 10); c.rotateZ(PI / 2); return c; }), h.BLACK, [[-0.82, 0.32, -1.35], [0.82, 0.32, -1.35], [-0.82, 0.32, 1.35], [0.82, 0.32, 1.35]], null, false]
    ], poses.map(function (q) { return [q[0], 0, q[1], q[2] || 0, q[3] || 0]; }));
  }
  function autos(p, poses) {                      /* Bengaluru autos: green body, yellow front, black hood */
    kit(p, [
      [h.boxG(1.3, 0.5, 2.3), std('#2e8b3a', { r: 0.5 }), [[0, 0.58, 0.15]]],
      [h.boxG(1.05, 0.8, 0.6), std('#f2c21c', { r: 0.5 }), [[0, 1.05, -0.9]]],
      [geo('acan', function () { var c = new T.CylinderGeometry(0.7, 0.7, 2.0, 12, 1, true, -PI / 2, PI); c.rotateX(-PI / 2); c.scale(1, 0.55, 1); return c; }), std('#1c1d20', { r: 0.8, side: true }), [[0, 1.45, 0.1]]],
      [geo('awhl', function () { var c = new T.CylinderGeometry(0.24, 0.24, 0.14, 10); c.rotateZ(PI / 2); return c; }), h.BLACK, [[0, 0.24, -1.0], [-0.6, 0.24, 0.8], [0.6, 0.24, 0.8]], null, false]
    ], poses.map(function (q) { return [q[0], 0, q[1], q[2] || 0, 0]; }));
  }

  /* ---------- signs and textures ---------- */
  function fontFor(s) { return /[ಀ-೿]/.test(s) ? KN : /[ऀ-ॿ]/.test(s) ? DV : EN; }
  /* lines: [text, yFrac, sizeFrac (of the canvas height), colour, weight] */
  function txtTex(key, cw, ch, bg, lines, border) {
    return TX('mx_t' + key, function () {
      return h.canvasTex(cw, ch, function (g) {
        if (bg) { g.fillStyle = bg; g.fillRect(0, 0, cw, ch); }
        if (border) { var b = Math.max(4, ch * 0.035); g.strokeStyle = border; g.lineWidth = b; g.strokeRect(b * 1.5, b * 1.5, cw - b * 3, ch - b * 3); }
        g.textAlign = 'center'; g.textBaseline = 'middle';
        lines.forEach(function (L) {
          g.fillStyle = L[3]; g.font = (L[4] || '700') + ' ' + Math.round(ch * L[2]) + 'px ' + fontFor(L[0]);
          g.fillText(L[0], cw / 2, ch * L[1], cw * 0.92);
        });
      });
    });
  }
  /* a sign plane; ry defaults to -PI/2 (faces the road, -X); 0 faces +Z, PI faces -Z. lit signs glow at night (userData.sign) */
  function sign(p, tex, w, ht, x, y, z, ry, lit, alpha) {
    var m = std('#ffffff', { r: 0.5, map: tex, e: lit ? '#ffffff' : null, ei: 0 });
    if (lit) { m.emissiveMap = tex; m.userData.sign = true; }
    if (alpha) m.alphaTest = 0.5;
    var q = new T.Mesh(geo('sp' + w + 'x' + ht, function () { return new T.PlaneGeometry(w, ht); }), m);
    q.position.set(x, y, z); q.rotation.y = ry == null ? -PI / 2 : ry; p.add(q); return q;
  }
  function bboard(p, lines, bg, fg, w, ht, x, y, z, lit) {   /* same look as the boards in models-landmarks.js */
    var key = 'mx_bb' + lines.join('|') + bg + fg + w + 'x' + ht;
    var tex = TX(key, function () {
      var cw = 1024, ch = Math.max(96, Math.round(1024 * ht / w));
      return h.canvasTex(cw, ch, function (g) {
        g.fillStyle = bg; g.fillRect(0, 0, cw, ch); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(10, 10, cw - 20, ch - 20);
        g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
        var n = lines.length, lh = (ch - 30) / n, i;
        for (i = 0; i < n; i++) { g.font = '700 ' + Math.floor(lh * 0.6) + 'px ' + KN; g.fillText(lines[i], cw / 2, 15 + lh * (i + 0.52), cw - 60); }
      });
    });
    return sign(p, tex, w, ht, x, y, z, -PI / 2, lit);
  }
  function postBoard(p, lines, bg, fg, w, ht, x, y, z) {   /* name board on two posts, faces the road */
    var pole = std('#6f747b', { r: 0.45, m: 0.6 });
    bx(p, 0.12, y + ht / 2, 0.12, pole, x + 0.1, (y + ht / 2) / 2, z - w / 2 + 0.3);
    bx(p, 0.12, y + ht / 2, 0.12, pole, x + 0.1, (y + ht / 2) / 2, z + w / 2 - 0.3);
    return bboard(p, lines, bg, fg, w, ht, x - 0.02, y, z, false);
  }
  /* a colour map and its night emissive map from one painter: paint(g, em, W, H) draws the wall when em is false and only the
     lit parts (windows, hoardings) when em is true. Any random stream used in both passes must be drawn the same in both. */
  function litMat(key, W, H, paint, r, m) {
    var t = TX('mx_' + key, function () {
      return {
        map: h.canvasTex(W, H, function (g) { paint(g, false, W, H); }),
        emap: h.canvasTex(W, H, function (g) { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); paint(g, true, W, H); })
      };
    });
    return std('#ffffff', { r: r != null ? r : 0.7, m: m || 0, map: t.map, emap: t.emap });
  }
  function ptex(key, W, H, paint, rep) { return TX('mx_' + key, function () { return h.canvasTex(W, H, function (g) { paint(g, W, H); }, rep); }); }
  function pmat(key, W, H, paint, r, m) { return std('#ffffff', { r: r != null ? r : 0.8, m: m || 0, map: ptex(key, W, H, paint) }); }
  function paintStone(g, x0, y0, w, ht, course, base, R, rough) {   /* coursed granite / rubble */
    var y, x, i;
    g.save(); g.beginPath(); g.rect(x0, y0, w, ht); g.clip();
    g.fillStyle = rough ? '#4a4741' : shade(base, -42); g.fillRect(x0, y0, w, ht);
    for (y = y0; y < y0 + ht; y += course) {
      x = x0 - R() * course * 2;
      while (x < x0 + w) {
        var bw = course * (1.3 + R() * 1.9), c = shade(base, (R() - 0.5) * 34);
        g.fillStyle = c;
        if (rough) { g.beginPath(); g.moveTo(x + 1 + R() * 3, y + 2); g.lineTo(x + bw - 2, y + 1 + R() * 3); g.lineTo(x + bw - 1 - R() * 3, y + course - 2); g.lineTo(x + 2, y + course - 1 - R() * 3); g.fill(); }
        else g.fillRect(x + 1, y + 1, bw - 2, course - 2);
        x += bw;
      }
    }
    for (i = 0; i < w * ht / 60; i++) { g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.1)'; g.fillRect(x0 + R() * w, y0 + R() * ht, 2, 2); }
    g.restore();
  }
  function stoneMat(key, wM, hM, base, rough, course) {     /* stone texture sized to the face it covers (about 36 px a metre) */
    var W = Math.min(2048, Math.max(64, Math.round(wM * 36))), H = Math.min(1024, Math.max(32, Math.round(hM * 36)));
    return pmat('st' + key, W, H, function (g) { paintStone(g, 0, 0, W, H, course || 18, base, rng(W + H * 3), rough); }, 0.95);
  }
  function glassPaint(a, b, cw, ch, seed, litF, mull) {    /* curtain wall: tinted gradient, sky streaks, mullions, lit cells */
    return function (g, em, W, H) {
      var R = rng(seed), S = rng(seed + 50), x, y, i;
      if (!em) {
        var gr = g.createLinearGradient(0, 0, W * 0.4, H); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, W, H);
        g.fillStyle = 'rgba(255,255,255,0.09)';
        for (i = 0; i < 4; i++) { var x0 = S() * W; g.beginPath(); g.moveTo(x0, 0); g.lineTo(x0 + W * 0.15, 0); g.lineTo(x0 - W * 0.1, H); g.lineTo(x0 - W * 0.25, H); g.fill(); }
      }
      for (y = 0; y < H; y += ch) for (x = 0; x < W; x += cw) {
        var r1 = R(), r2 = R();
        if (r1 < litF) { g.fillStyle = em ? (r2 < 0.3 ? '#d6e6ff' : '#ffdca0') : 'rgba(255,236,200,0.10)'; g.fillRect(x + 2, y + 2, cw - 4, ch - 4); }
      }
      if (!em) { g.fillStyle = mull; for (y = 0; y < H; y += ch) g.fillRect(0, y, W, 3); for (x = 0; x < W; x += cw) g.fillRect(x, 0, 3, H); }
    };
  }
  function ad(g, x, y, w, ht, bg, l1, c1, l2, c2) {        /* a hoarding painted on a facade */
    g.fillStyle = bg; g.fillRect(x, y, w, ht);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = c1; g.font = '800 ' + Math.round(ht * 0.24) + 'px ' + fontFor(l1); g.fillText(l1, x + w / 2, y + ht * 0.36, w * 0.9);
    if (l2) { g.fillStyle = c2; g.font = '800 ' + Math.round(ht * 0.17) + 'px ' + fontFor(l2); g.fillText(l2, x + w / 2, y + ht * 0.7, w * 0.9); }
  }

  /* ---------- custom geometry ---------- */
  function pyrG(s, ht) {                           /* square pyramid, flat faces; each face maps the whole texture (apex at v=1) */
    return geo('pyr' + s + ',' + ht, function () {
      var a = s / 2, C = [[-a, a], [a, a], [a, -a], [-a, -a]], pos = [], uv = [], i, b, c;
      for (i = 0; i < 4; i++) { b = C[i]; c = C[(i + 1) % 4]; pos.push(b[0], 0, b[1], c[0], 0, c[1], 0, ht, 0); uv.push(0, 0, 1, 0, 0.5, 1); }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals(); return g;
    });
  }
  var glassCache = null, latDepth = null;
  function glassM() {
    return glassCache || (glassCache = new T.MeshStandardMaterial({ color: '#bfe6ef', roughness: 0.08, metalness: 0.25, transparent: true, opacity: 0.35, side: T.DoubleSide, depthWrite: false }));
  }
  var chainMat = null;
  function chainM() {
    if (chainMat) return chainMat;
    var t = ptex('chain', 64, 64, function (g) {
      g.clearRect(0, 0, 64, 64); g.strokeStyle = '#c3c8cc'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(-8, -8); g.lineTo(72, 72); g.moveTo(72, -8); g.lineTo(-8, 72); g.stroke();
    }, true);
    chainMat = new T.MeshStandardMaterial({ map: t, alphaTest: 0.35, side: T.DoubleSide, roughness: 0.5, metalness: 0.5 });
    return chainMat;
  }
  function fenceG(len, ht) {                       /* chain-link panel facing -X, the diamond about 0.6 m */
    return geo('fence' + len + 'x' + ht, function () {
      var q = new T.PlaneGeometry(len, ht), uv = q.attributes.uv, i;
      for (i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / 0.6, uv.getY(i) * ht / 0.6);
      q.rotateY(-PI / 2); return q;
    });
  }

  /* ---------- aircraft for the HAL museum (nose toward local -X, origin on the ground) ---------- */
  function marut(p, x, z, ry) {                   /* HAL HF-24 Marut: slim twin-jet fighter, 45-degree swept wings, natural metal */
    var g = grp(p, x, 0, z, ry), mt = std('#a9b0b5', { r: 0.35, m: 0.7 }), con = std('#a9a398', { r: 0.9 }), fy = 2.4;
    bx(g, 13, 0.8, 4.4, con, 0, 0.4, 0);
    h.mesh(geo('marfus', function () { var c = new T.CylinderGeometry(0.62, 0.78, 10, 12); c.rotateZ(PI / 2); return c; }), mt, 1.5, fy, 0, g);
    h.mesh(geo('marnose', function () { var c = new T.ConeGeometry(0.62, 3.6, 12); c.rotateZ(PI / 2); return c; }), mt, -5.3, fy, 0, g);
    h.mesh(sph(1, 12, 8), h.GLASS, -2.8, fy + 0.55, 0, g).scale.set(1.5, 0.5, 0.48);
    h.mesh(slabG('marw', [[-1.5, 0], [2.6, 4.5], [4.0, 4.5], [3.3, 0], [4.0, -4.5], [2.6, -4.5]], 0.18), mt, 0, fy - 0.25, 0, g);
    h.mesh(slabG('mart', [[5.0, 0], [6.6, 2.3], [7.4, 2.3], [7.1, 0], [7.4, -2.3], [6.6, -2.3]], 0.12), mt, 0, fy + 0.1, 0, g);
    h.mesh(prismZ('marf', [[4.2, 0.5], [6.4, 3.4], [7.3, 3.4], [7.0, 0.5]], 0.16), mt, 0, fy, 0, g);
    instX(g, h.cylG(0.08, 0.08, 1.0, 6), h.BLACK, [[-3.8, 1.3, 0], [1.6, 1.3, 1.2], [1.6, 1.3, -1.2]]);
  }
  function kiran(p, x, z, ry) {                   /* HAL HJT-16 Kiran: straight-wing jet trainer, side-by-side cockpit, white and red */
    var g = grp(p, x, 0, z, ry), wh = std('#eceeef', { r: 0.4, m: 0.2 }), rd = std('#c8322b', { r: 0.45, m: 0.1 }), con = std('#a9a398', { r: 0.9 }), fy = 2.0;
    bx(g, 9, 0.6, 3.6, con, 0.4, 0.3, 0);
    h.mesh(geo('kirfus', function () { var c = new T.CylinderGeometry(0.66, 0.42, 7.2, 12); c.rotateZ(PI / 2); return c; }), wh, 0.6, fy, 0, g);
    h.mesh(sph(1, 12, 8), wh, -3.0, fy - 0.05, 0, g).scale.set(1.3, 0.62, 0.66);
    h.mesh(sph(1, 12, 8), h.GLASS, -1.7, fy + 0.55, 0, g).scale.set(1.35, 0.55, 0.72);
    h.mesh(slabG('kirw', [[-0.9, 0], [-0.5, 5.35], [0.6, 5.35], [1.1, 0], [0.6, -5.35], [-0.5, -5.35]], 0.2), wh, 0, fy - 0.45, 0, g);
    instX(g, h.boxG(1.25, 0.24, 0.9), rd, [[0.05, fy - 0.45, 4.85], [0.05, fy - 0.45, -4.85]]);
    h.mesh(slabG('kirt', [[3.0, 0], [3.3, 1.9], [4.0, 1.9], [4.3, 0], [4.0, -1.9], [3.3, -1.9]], 0.12), rd, 0, fy + 0.25, 0, g);
    h.mesh(prismZ('kirf', [[2.6, 0.4], [3.9, 2.4], [4.5, 2.4], [4.4, 0.4]], 0.14), rd, 0, fy, 0, g);
    instX(g, h.cylG(0.07, 0.07, 0.8, 6), h.BLACK, [[-2.4, 1.0, 0], [0.6, 1.0, 1.3], [0.6, 1.0, -1.3]]);
  }
  function dhruv(p, x, z, ry) {                   /* HAL Dhruv ALH: four-blade helicopter on skids */
    var g = grp(p, x, 0, z, ry), wh = std('#eef0f1', { r: 0.4, m: 0.2 }), bl = std('#1f4f9a', { r: 0.45 }), dk = std('#2a2d31', { r: 0.6 });
    h.mesh(sph(1, 16, 12), wh, 0, 1.75, 0, g).scale.set(3.2, 1.35, 1.2);
    h.mesh(sph(1, 16, 12), h.GLASS, -2.1, 2.0, 0, g).scale.set(1.6, 1.0, 1.0);
    h.mesh(geo('dhboom', function () { var c = new T.CylinderGeometry(0.22, 0.55, 6.5, 10); c.rotateZ(-PI / 2); return c; }), wh, 5.6, 2.2, 0, g);
    h.mesh(prismZ('dhfin', [[8.3, 2.1], [9.0, 2.1], [9.7, 4.0], [9.1, 4.0]], 0.14), bl, 0, 0, 0, g);
    bx(g, 0.7, 0.08, 2.4, bl, 7.6, 2.3, 0);
    cy(g, 0.18, 0.22, 0.8, 8, dk, 0.2, 3.35, 0); cy(g, 0.4, 0.4, 0.25, 8, dk, 0.2, 3.8, 0);
    instX(g, h.boxG(13.2, 0.06, 0.42), dk, [[0.2, 3.92, 0, 0.4], [0.2, 3.92, 0, 0.4 + PI / 2]]);
    instX(g, h.boxG(0.06, 2.0, 0.22), dk, [[9.3, 3.2, 0.35, 0, 1, 1, 1, 0], [9.3, 3.2, 0.35, 0, 1, 1, 1, PI / 2]]);
    instX(g, geo('skid', function () { var c = new T.CylinderGeometry(0.07, 0.07, 4.8, 6); c.rotateZ(PI / 2); return c; }), dk, [[0, 0.12, 1.15], [0, 0.12, -1.15]]);
    instX(g, h.boxG(0.1, 0.55, 2.4), dk, [[-1.2, 0.42, 0], [1.3, 0.42, 0]]);
  }

  /* ======================================================================== LANDMARKS */
  var lm = {
    /* Infosys, Electronic City: the dark blue-glass pyramid in its reflecting pool, the white dome, office blocks with red
       columns and glass, palms and lawns behind a walled gate with the blue Infosys name on a granite monolith. */
    infosys: function (p, name) {
      var lawn = std('#4f8a43', { r: 1 }), asph = std('#3b3c40', { r: 0.9 }), wallM = std('#d8cfbb', { r: 0.9 }), stone = std('#8f8a82', { r: 0.8 });
      var wh = std('#f2f2ee', { r: 0.5, m: 0.1 }), roof = std('#6d737b', { r: 0.85 }), paveL = std('#cfc8b6', { r: 0.9 }), water = std('#2c5866', { r: 0.05, m: 0.6 });
      flat(p, 60, 72, lawn, 30, 0.02, 0);
      flat(p, 42, 6.5, asph, 24, 0.04, 7);                                              /* drive in from the gate (z 3..11) */
      bx(p, 0.35, 1.8, 37, wallM, 3.2, 0.9, -15.5); bx(p, 0.35, 1.8, 25, wallM, 3.2, 0.9, 23.5);
      bx(p, 1.1, 3, 1.1, stone, 3.2, 1.5, 2.6); bx(p, 1.1, 3, 1.1, stone, 3.2, 1.5, 11.4);
      bx(p, 0.25, 1.1, 0.25, std('#2a2c30', { r: 0.6 }), 4.4, 0.55, 3.6);
      bx(p, 0.12, 0.12, 6.4, std('#d83a2f', { r: 0.6 }), 4.4, 1.05, 6.8);                /* boom barrier */
      bx(p, 2.4, 2.6, 2.4, wh, 5.8, 1.3, 13.4); bx(p, 3.0, 0.25, 3.0, std('#1f6fae', { r: 0.5 }), 5.8, 2.72, 13.4);
      bx(p, 1.0, 1.9, 8.4, stone, 1.6, 0.95, -6);                                        /* granite monolith with the logo */
      sign(p, txtTex('inflogo', 1024, 164, '#f4f6f8', [['Infosys', 0.53, 0.74, '#007cc3', '700']]), 7.8, 1.25, 1.08, 1.05, -6, -PI / 2, true);
      /* the pyramid: dark blue-green reflective glass, square, about 56 degrees, standing in a pool */
      var pyr = litMat('infpyr', 512, 512, function (g, em, W, H) {
        var R = rng(11), S = rng(12), x, y;
        if (!em) {
          var gr = g.createLinearGradient(0, H, 0, 0); gr.addColorStop(0, '#15263a'); gr.addColorStop(0.6, '#294866'); gr.addColorStop(1, '#4f7590');
          g.fillStyle = gr; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(200,225,255,0.10)';
          for (x = 0; x < 4; x++) { var x0 = S() * W; g.beginPath(); g.moveTo(x0, 0); g.lineTo(x0 + 40, 0); g.lineTo(x0 - 60, H); g.lineTo(x0 - 100, H); g.fill(); }
        }
        for (y = 0; y < H; y += 32) for (x = 0; x < W; x += 32) {
          var a = R(), b = R();
          if (a < 0.16 && y > 128) { g.fillStyle = em ? (b < 0.4 ? '#cfe3ff' : '#ffd89a') : 'rgba(120,150,190,0.25)'; g.fillRect(x + 2, y + 2, 28, 28); }
        }
        if (!em) { g.fillStyle = 'rgba(170,190,210,0.75)'; for (y = 0; y < H; y += 32) g.fillRect(0, y, W, 2); for (x = 0; x < W; x += 32) g.fillRect(x, 0, 2, H); }
      }, 0.08, 0.85);
      flat(p, 36, 36, paveL, 25, 0.03, -14); flat(p, 33, 33, water, 25, 0.05, -14); flat(p, 4, 3.5, paveL, 8.5, 0.07, -14);
      h.mesh(pyrG(28, 21), pyr, 25, 0.06, -14, p);
      bx(p, 3, 3.2, 6, h.GLASS, 10.5, 1.6, -14);                                         /* entrance vestibule */
      /* the white dome (multimedia centre) on a glazed drum */
      var dm = litMat('infdome', 512, 256, function (g, em, W, H) {
        var Q = rng(21), x, y;
        if (!em) {
          g.fillStyle = '#eeeeea'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(120,125,130,.55)'; g.lineWidth = 2;
          for (y = 0; y < H; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
          for (x = 0; x < W; x += W / 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
        }
        for (x = 0; x < W; x += W / 24) { var a = Q(); if (!em || a < 0.5) { g.fillStyle = em ? '#ffd89a' : '#3a4654'; g.fillRect(x + 3, H - 40, W / 24 - 6, 22); } }
      }, 0.45, 0.1);
      cy(p, 9.6, 9.6, 2.8, 28, h.GLASS, 30, 1.4, 23); cy(p, 9.9, 9.9, 0.35, 28, wh, 30, 2.8, 23);
      h.mesh(geo('idome', function () { return new T.SphereGeometry(9.5, 28, 12, 0, PI * 2, 0, PI / 2); }), dm, 30, 2.8, 23, p);
      cy(p, 1.2, 1.2, 1.0, 12, wh, 30, 12.6, 23);
      /* office blocks: cream bands and red columns (as along the campus walks), and a glass block */
      var fa = litMat('infa', 512, 256, function (g, em, W, H) {
        var Q = rng(31), f, x, y, fh = H / 4;
        if (!em) g.fillStyle = '#e4dccd', g.fillRect(0, 0, W, H);
        for (f = 0; f < 4; f++) {
          y = f * fh;
          if (!em) { g.fillStyle = '#9aa1a8'; g.fillRect(0, y + fh * 0.62, W, fh * 0.1); g.fillStyle = '#34404c'; g.fillRect(0, y + fh * 0.18, W, fh * 0.4); }
          for (x = 0; x < W; x += 16) { var a = Q(); if (em && a < 0.4) { g.fillStyle = '#ffe0a8'; g.fillRect(x + 1, y + fh * 0.18 + 2, 14, fh * 0.4 - 4); } }
          if (!em) { g.fillStyle = 'rgba(200,210,220,.5)'; for (x = 0; x < W; x += 16) g.fillRect(x, y + fh * 0.18, 1.5, fh * 0.4); }
        }
        if (!em) { g.fillStyle = '#b5312b'; for (x = 8; x < W; x += 64) g.fillRect(x, 0, 11, H); g.fillStyle = '#7f8890'; g.fillRect(0, 0, W, 6); }
      }, 0.6);
      blk(p, [fa, fa, roof, roof, fa, fa], 14, 17, 28, 44, 0, -20);
      var ft = h.facadeMat('tech', 0, 10, 3);
      blk(p, [ft, ft, roof, roof, ft, ft], 13, 24, 30, 45, 0, 19);
      bx(p, 4, 1.6, 6, roof, 51, 17.8, -20); bx(p, 4, 2, 5, roof, 51.5, 25, 19);
      palms(p, [[9, 11.8, 8], [16, 11.8, 7.4], [9, 2.6, 7.8], [30, 2.6, 7.2], [41, 2.6, 8.2], [6, -33, 8.5], [40, -34.5, 7.6], [6, -22, 7], [41.5, -2, 7.8], [17, -33, 7.2]]);
      grove(p, [[8, 21, 1.1], [12, 31, 1.0], [41, 34, 1.1], [57, 1, 0.9]], 3, '#e46aa9',
        bushRow([[1.5, -33], [1.5, -29], [1.5, -25], [1.5, -21], [1.5, -17], [1.5, -13], [1.5, 1], [1.5, 15], [1.5, 31], [1.5, 34.5]]).concat(
          bushRow([[5.5, 1.6, 0.8, '#d8452b'], [7, 1.6, 0.8, '#f4c430'], [5.5, 12.4, 0.8, '#e84393'], [7, 12.4, 0.8, '#f4c430']])));
      crowd(p, 10, 5, 12, 40, 4.5, 10);
      postBoard(p, [name || 'Infosys', 'ಇನ್ಫೋಸಿಸ್'], '#007cc3', '#ffffff', 4.8, 1.2, 1.0, 1.3, 23);
      return 36;
    },

    /* The Forum (now Nexus Koramangala), Hosur Road: pale yellow mall block with red bands and hoardings, a tall glass atrium
       under a swept red roof, the PVR Cinemas band on the top corner, and a forecourt with a taxi and auto stand. */
    forum: function (p, name) {
      var pave = std('#b5b0a6', { r: 0.9 }), yel = std('#e2d68c', { r: 0.85 }), red = std('#b3262e', { r: 0.55 }), roof = std('#7d7a72', { r: 0.95 }), wh = std('#efefea', { r: 0.6 });
      flat(p, 16, 66, pave, 8, 0.03, 0);
      var fac = litMat('forumfac', 1024, 512, function (g, em, W, H) {
        var Q = rng(41), i, x;
        if (!em) {
          g.fillStyle = '#e2d68c'; g.fillRect(0, 0, W, H);
          g.strokeStyle = 'rgba(120,110,60,.18)'; g.lineWidth = 1.5;
          for (i = 0; i < H; i += 25) { g.beginPath(); g.moveTo(0, i); g.lineTo(W, i); g.stroke(); }
          for (i = 0; i < W; i += 50) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, H); g.stroke(); }
          g.fillStyle = '#b3262e'; g.fillRect(0, 0, W, 18); g.fillRect(0, 372, W, 16);
          g.fillStyle = '#8f1d24'; g.fillRect(0, 18, W, 4);
        }
        for (x = 6; x < W; x += 64) {                                                   /* shopfronts along the ground floor */
          var a = Q(), c = h.AWN[Math.floor(Q() * h.AWN.length)];
          if (!em) { g.fillStyle = '#26323c'; g.fillRect(x, 410, 56, 98); g.fillStyle = a < 0.5 ? '#f2e6c8' : '#e8eef4'; g.fillRect(x + 4, 440, 48, 64); g.fillStyle = c; g.fillRect(x, 396, 56, 12); }
          else { g.fillStyle = '#ffe3b0'; g.fillRect(x + 4, 440, 48, 64); g.fillStyle = c; g.fillRect(x, 396, 56, 12); }
        }
        if (em) g.globalAlpha = 0.85;
        ad(g, 30, 130, 270, 200, '#1c3f94', 'MEGA SALE', '#ffffff', 'UPTO 50% OFF', '#f2c21c');
        ad(g, 700, 110, 150, 230, '#f4f1ea', 'NEW', '#222222', 'ARRIVALS', '#c8322b');
        ad(g, 870, 130, 130, 200, '#e84393', 'FASHION', '#ffffff', 'ಹಬ್ಬದ ಆಫರ್', '#fff4b0');
        g.globalAlpha = 1;
      }, 0.8);
      blk(p, [yel, fac, roof, roof, yel, yel], 34, 25, 60, 16, 0, 0);                    /* x 16..50, z -30..30 */
      blk(p, yel, 18, 4, 24, 26, 25, -14);                                              /* cinema floors on the roof */
      var ga = litMat('forumgl', 256, 512, glassPaint('#6a98a8', '#1f3a48', 32, 40, 5, 0.45, 'rgba(220,230,235,.85)'), 0.1, 0.6);
      blk(p, [ga, ga, roof, roof, ga, ga], 6, 22, 18, 10, 0, 0);                         /* glass atrium x 10..16 */
      h.mesh(geo('fwing', function () {                                                 /* the swept red roof over the atrium */
        var s = new T.Shape(); s.moveTo(17.5, 21.6); s.quadraticCurveTo(12, 22.4, 6.5, 27.2); s.lineTo(7.4, 27.6); s.quadraticCurveTo(12.6, 23.4, 17.5, 22.5); s.lineTo(17.5, 21.6);
        var g = new T.ExtrudeGeometry(s, { depth: 22, bevelEnabled: false, curveSegments: 10 }); g.translate(0, 0, -11); return g;
      }), red, 0, 0, 0, p);
      instX(p, h.cylG(0.35, 0.35, 24.6, 10), red, [[10.2, 12.3, 10.6], [10.2, 12.3, -10.6]]);
      sign(p, txtTex('forum', 1024, 232, '#b3262e', [['THE FORUM', 0.55, 0.6, '#ffffff', '800']], '#f2c21c'), 15, 3.4, 9.97, 17.4, 0, -PI / 2, true);
      var pvr = txtTex('pvr', 1024, 210, '#14306e', [['PVR CINEMAS', 0.54, 0.6, '#f2c21c', '800']]);
      bx(p, 0.7, 3.6, 16, std('#14306e', { r: 0.5 }), 15.65, 21.8, -22);
      sign(p, pvr, 15.6, 3.2, 15.27, 21.8, -22, -PI / 2, true); sign(p, pvr, 15.6, 3.2, 25, 21.8, -30.03, PI, true);
      bx(p, 4.5, 0.4, 14, red, 7.75, 5.2, 0);                                           /* entrance canopy */
      instX(p, h.cylG(0.18, 0.18, 5.0, 8), wh, [[6, 2.5, -6.4], [6, 2.5, 6.4]]);
      cars(p, [[4.2, -20, 0, 0], [4.2, -14.5, 0, 1], [4.2, -9, 0, 0]], ['#f4f4f2', '#c9ccd0']);
      autos(p, [[3.6, 12.5, 0], [3.6, 15.8, 0], [3.6, 19.1, 0], [5.6, 23, 0.5]]);
      instX(p, h.cylG(0.08, 0.12, 7, 8), std('#6f747b', { r: 0.45, m: 0.6 }), [[1.2, 3.5, -2], [1.2, 3.5, 9], [1.2, 3.5, 28]]);
      instX(p, h.boxG(0.9, 0.18, 0.4), LAMP, [[0.9, 7, -2], [0.9, 7, 9], [0.9, 7, 28]], null, true);
      grove(p, [[1.8, -28.5, 1.0]], 4, null, bushRow([[13.5, -14, 1.2], [13.5, 14, 1.2], [13.5, -24, 1.1], [13.5, 24, 1.1]]));
      crowd(p, 18, 9, 5.4, 9.6, -26, 26);
      postBoard(p, [name || 'Forum Mall', 'ಫೋರಂ ಮಾಲ್'], '#b3262e', '#ffffff', 4.8, 1.2, 1.0, 1.3, -25);
      return 31;
    },

    /* Mantri Square, Sampige Road, Malleshwaram: a long mall clad in orange panels with a tall glass atrium and a steel and
       glass entrance canopy, banners on the grey end block, and the elevated Green Line station beside it with its skywalk. */
    mantri: function (p, name) {
      var pave = std('#b5b0a6', { r: 0.9 }), con = std('#bdb7ab', { r: 0.9 }), roof = std('#7d7a72', { r: 0.95 }), wh = std('#eeeeea', { r: 0.5, m: 0.2 });
      var grn = std('#2e9a48', { r: 0.5 }), metal = std('#9aa1a8', { r: 0.4, m: 0.6, side: true }), orange = std('#d88a4f', { r: 0.8 });
      flat(p, 16, 74, pave, 8, 0.03, 0);
      var fac = litMat('mantrifac', 1024, 512, function (g, em, W, H) {
        var R = rng(51), Q = rng(52), x, y, i;
        if (!em) {
          for (y = 10; y < 450; y += 23) for (x = 0; x < 740; x += 53) { g.fillStyle = shade('#d88a4f', (R() - 0.5) * 18); g.fillRect(x, y, 53, 23); }
          g.strokeStyle = 'rgba(120,60,25,.45)'; g.lineWidth = 1.5;
          for (y = 10; y < 450; y += 23) { g.beginPath(); g.moveTo(0, y); g.lineTo(740, y); g.stroke(); }
          for (x = 0; x < 740; x += 53) { g.beginPath(); g.moveTo(x, 10); g.lineTo(x, 450); g.stroke(); }
          g.fillStyle = '#d9dcdf'; g.fillRect(740, 10, 284, 440);
          g.strokeStyle = 'rgba(90,95,100,.35)'; for (y = 10; y < 450; y += 40) { g.beginPath(); g.moveTo(740, y); g.lineTo(W, y); g.stroke(); }
          ['#c8202f', '#1f4fa8', '#c8202f', '#f2a81d'].forEach(function (c, k) {
            var bx0 = 772 + k * 64; g.fillStyle = c; g.fillRect(bx0, 70, 38, 300);
            g.fillStyle = '#ffffff'; g.beginPath(); g.arc(bx0 + 19, 120, 13, 0, PI * 2); g.fill(); for (i = 0; i < 4; i++) g.fillRect(bx0 + 6, 170 + i * 40, 26, 8);
          });
          g.fillStyle = '#eeeeea'; g.fillRect(0, 0, W, 10); g.fillStyle = '#2b2f33'; g.fillRect(0, 446, W, 6);
        }
        if (em) g.globalAlpha = 0.85;
        ad(g, 40, 110, 230, 190, '#6d1b8a', 'SHOPPING', '#ffffff', 'FESTIVAL', '#ffd34d');
        g.globalAlpha = 1;
        for (x = 4; x < W; x += 60) {
          var a = Q();
          if (!em) { g.fillStyle = '#26323c'; g.fillRect(x, 454, 54, 58); g.fillStyle = a < 0.5 ? '#f2e6c8' : '#e8eef4'; g.fillRect(x + 4, 462, 46, 48); }
          else { g.fillStyle = '#ffe3b0'; g.fillRect(x + 4, 462, 46, 48); }
        }
      }, 0.75);
      blk(p, [orange, fac, roof, roof, orange, orange], 40, 27, 58, 16, 0, -7);         /* x 16..56, z -36..22 */
      bx(p, 6, 2.2, 8, roof, 40, 28.1, -20); bx(p, 5, 1.8, 6, roof, 46, 27.9, 4);
      var ga = litMat('mantrigl', 256, 512, glassPaint('#9cc4d2', '#2e5566', 26, 36, 7, 0.4, 'rgba(235,240,242,.9)'), 0.1, 0.6);
      blk(p, [ga, ga, roof, roof, ga, ga], 4, 29, 16, 12, 0, -8);                         /* glass atrium x 12..16, z -16..0 */
      sign(p, txtTex('mantri', 1024, 190, '#1b2430', [['MANTRI SQUARE', 0.54, 0.6, '#ffffff', '800']]), 14, 2.6, 11.97, 25.6, -8, -PI / 2, true);
      var beams = []; for (var bz = -14; bz <= -2; bz += 1.5) beams.push([9, 6.2, bz, 0, 1, 1, 1, 0, 0.12]);
      instX(p, h.boxG(6.4, 0.22, 0.22), wh, beams);                                       /* steel and glass entrance canopy */
      var cg = bx(p, 6.4, 0.06, 12.4, glassM(), 9, 6.34, -8); cg.rotation.z = 0.12; cg.castShadow = false;
      instX(p, h.cylG(0.16, 0.16, 6.1, 8), wh, [[6.4, 3.05, -13.6], [6.4, 3.05, -2.4]]);
      /* Mantri Square Sampige Road station (Green Line): piers, concourse deck, glazed platform box, curved roof, stairs, skywalk */
      instX(p, h.cylG(0.95, 1.05, 8.2, 14), con, [[7.5, 4.1, 14], [7.5, 4.1, 30]]);
      instX(p, h.boxG(10, 1.0, 2.6), con, [[7.5, 7.7, 14], [7.5, 7.7, 30]]);
      bx(p, 11.4, 1.4, 28, con, 7.6, 8.9, 22);
      bx(p, 0.12, 0.55, 28, grn, 1.86, 8.75, 22);
      var stw = litMat('mstation', 512, 128, function (g, em, W, H) {
        var Q = rng(53), x;
        if (!em) { g.fillStyle = '#5c6a74'; g.fillRect(0, 0, W, H); g.fillStyle = '#2e9a48'; g.fillRect(0, H - 14, W, 14); }
        for (x = 0; x < W; x += 16) { var a = Q(); if (!em) { g.fillStyle = a < 0.5 ? '#8fa3ad' : '#7d9099'; g.fillRect(x + 2, 14, 12, H - 34); } else if (a < 0.6) { g.fillStyle = '#e8f0ff'; g.fillRect(x + 2, 14, 12, H - 34); } }
        if (!em) { g.fillStyle = '#d8dde0'; g.fillRect(0, 0, W, 10); }
      }, 0.4, 0.3);
      blk(p, [stw, stw, roof, roof, stw, stw], 10.6, 4.0, 27.4, 2.3, 9.6, 22);
      h.mesh(geo('mroof', function () { var c = new T.CylinderGeometry(10, 10, 28, 16, 1, true, -0.62, 1.24); c.rotateX(-PI / 2); return c; }), metal, 7.6, 13.6 - 10 * Math.cos(0.62), 22, p);
      sign(p, txtTex('msta', 1024, 160, '#2e9a48', [['ಮಂತ್ರಿ ಸ್ಕ್ವೇರ್ ಸಂಪಿಗೆ ರಸ್ತೆ', 0.3, 0.33, '#ffffff', '700'], ['MANTRI SQUARE SAMPIGE ROAD', 0.73, 0.3, '#ffffff', '700']]), 11, 1.7, 2.27, 12.0, 22, -PI / 2, true);
      var st = bx(p, 2.6, 0.45, 14.1, con, 3.6, 4.1, 2.25); st.rotation.x = -Math.atan2(8.2, 11.5);   /* stairs up to the concourse */
      bx(p, 3.2, 3, 4.2, h.GLASS, 14.5, 11.1, 17);                                       /* skywalk into the mall */
      autos(p, [[2.8, -20, 0], [2.8, -23.4, 0], [2.8, -26.8, 0]]);
      grove(p, [[2, -33.5, 1.0], [1.8, 27, 0.9]], 6, null, bushRow([[13.5, -30, 1.1], [13.5, -22, 1.1], [13.5, 4, 1.1]]));
      crowd(p, 18, 11, 4.5, 12, -30, 6);
      postBoard(p, [name || 'Mantri Square', 'ಮಂತ್ರಿ ಸ್ಕ್ವೇರ್'], '#1b2430', '#f6a04d', 4.8, 1.2, 1.0, 1.3, -33);
      return 37;
    },

    /* HAL Heritage Centre and Aerospace Museum, Old Airport Road: the yellow and brick-red heritage centre with its glazed top
       floor, the tall patterned "A" sculpture and fountain before it, an HF-24 Marut, a Kiran trainer and a Dhruv helicopter
       on the lawns, a barrel-roofed exhibit hangar and the mock ATC tower. */
    halmuseum: function (p, name) {
      var lawn = std('#4f8a43', { r: 1 }), pave = std('#c9bfa8', { r: 0.95 }), yel = std('#e8c440', { r: 0.8 }), roofM = std('#6b4a36', { r: 0.8 });
      var wh = std('#f1f1ed', { r: 0.6 }), con = std('#a9a398', { r: 0.9 }), dk = std('#2a2d31', { r: 0.7 });
      flat(p, 60, 72, lawn, 30, 0.02, 0);
      flat(p, 28, 4, pave, 16, 0.04, 0); disc(p, 6.5, pave, 12, 0.05, 0);
      bx(p, 0.35, 0.7, 33.5, wh, 2.4, 0.35, -19.25); bx(p, 0.35, 0.7, 33.5, wh, 2.4, 0.35, 19.25);   /* low wall with railings */
      instX(p, h.boxG(0.08, 0.08, 33.5), dk, [[2.4, 1.55, -19.25], [2.4, 1.55, 19.25]]);
      var posts = []; for (var pz = -35; pz <= 35; pz += 2.5) if (Math.abs(pz) > 3) posts.push([2.4, 1.1, pz]);
      instX(p, h.boxG(0.07, 0.9, 0.07), dk, posts);
      instX(p, h.boxG(0.8, 2.6, 0.8), yel, [[2.4, 1.3, -2.9], [2.4, 1.3, 2.9]]);
      cy(p, 4.3, 4.4, 0.55, 28, std('#b5453a', { r: 0.8 }), 12, 0.28, 0);                  /* fountain */
      cy(p, 4.0, 4.0, 0.06, 28, std('#3d7486', { r: 0.05, m: 0.5 }), 12, 0.5, 0);
      cy(p, 0.25, 0.4, 1.4, 8, wh, 12, 1.2, 0);
      var aM = pmat('hala', 64, 512, function (g, W, H) {                              /* the patterned "A" sculpture */
        g.fillStyle = '#c8a66e'; g.fillRect(0, 0, W, H);
        for (var y = 0; y < H; y += 32) {
          g.fillStyle = (y / 32) % 2 ? '#8e3b2a' : '#e9d6a8'; g.beginPath(); g.moveTo(W / 2, y); g.lineTo(W, y + 16); g.lineTo(W / 2, y + 32); g.lineTo(0, y + 16); g.fill();
          g.fillStyle = '#3a2a22'; g.fillRect(W / 2 - 3, y + 12, 6, 8);
        }
        g.fillStyle = '#5b6c8a'; g.fillRect(0, 0, W, 6); g.fillRect(0, 0, 4, H); g.fillRect(W - 4, 0, 4, H);
      }, 0.7);
      [-1, 1].forEach(function (s) { var leg = bx(p, 0.9, 11.6, 0.7, aM, 20, 5.5, s * 1.6); leg.rotation.x = -s * 0.283; });
      bx(p, 0.6, 0.6, 4.2, aM, 20, 4.0, 0); bx(p, 2, 0.4, 8, con, 20, 0.2, 0);
      var hf = litMat('halfac', 512, 256, function (g, em, W, H) {
        var Q = rng(71), x, a;
        if (!em) {
          g.fillStyle = '#e8c440'; g.fillRect(0, 0, W, H);
          g.fillStyle = '#6b4a36'; g.fillRect(0, 0, W, 10);
          g.fillStyle = '#34444f'; g.fillRect(0, 12, W, 52);
          g.fillStyle = '#a8473a'; g.fillRect(330, 64, 150, 192);
          g.strokeStyle = 'rgba(60,20,15,.35)'; g.lineWidth = 1; for (x = 70; x < 256; x += 6) { g.beginPath(); g.moveTo(330, x); g.lineTo(480, x); g.stroke(); }
          g.fillStyle = '#9a9890'; g.fillRect(0, 118, 330, 14);
          g.fillStyle = '#2c3740'; g.fillRect(200, 170, 110, 86);
        }
        for (x = 0; x < W; x += 20) { a = Q(); if (em && a < 0.55) { g.fillStyle = '#ffe0a8'; g.fillRect(x + 2, 14, 16, 48); } }
        if (!em) { g.fillStyle = 'rgba(210,220,225,.8)'; for (x = 0; x < W; x += 20) g.fillRect(x, 12, 2, 52); }
        for (x = 22; x < 320; x += 58) {
          if (x > 180 && x < 320) continue;
          a = Q();
          g.fillStyle = em ? (a < 0.5 ? '#ffd89a' : '#000000') : '#34414c'; g.fillRect(x, 76, 34, 36); g.fillRect(x, 150, 34, 50);
        }
        if (em) { g.fillStyle = '#ffd89a'; g.fillRect(204, 174, 102, 80); }
      }, 0.75);
      blk(p, [yel, hf, roofM, roofM, yel, yel], 15, 12, 24, 31, 0, 0);                    /* heritage centre x 31..46 */
      bx(p, 16.4, 0.5, 25.4, roofM, 38.5, 12.25, 0);
      sign(p, txtTex('halsign', 1024, 128, '#1f3a6b', [['HAL HERITAGE CENTRE & AEROSPACE MUSEUM', 0.55, 0.5, '#ffffff', '700']]), 12, 1.5, 30.97, 6.6, 0, -PI / 2, true);
      /* barrel-vaulted exhibit hangar, its doors to the road */
      var roofC = pmat('halroof', 256, 128, function (g, W, H) { g.fillStyle = '#b9bec4'; g.fillRect(0, 0, W, H); for (var y = 0; y < H; y += 4) { g.fillStyle = (y / 4) % 2 ? 'rgba(255,255,255,.22)' : 'rgba(0,0,0,.14)'; g.fillRect(0, y, W, 2); } }, 0.45, 0.5);
      var gab = pmat('halgab', 256, 128, function (g, W, H) { g.fillStyle = '#c9cdd2'; g.fillRect(0, 0, W, H); for (var x = 0; x < W; x += 4) { g.fillStyle = (x / 4) % 2 ? 'rgba(255,255,255,.2)' : 'rgba(0,0,0,.12)'; g.fillRect(x, 0, 2, H); } }, 0.5, 0.4);
      h.mesh(geo('hvault', function () { var c = new T.CylinderGeometry(9, 9, 22, 18, 1, true, 0, PI); c.rotateZ(PI / 2); return c; }), roofC, 47, 1.6, 25, p);
      h.mesh(geo('hgable', function () { var c = new T.CircleGeometry(9, 18, 0, PI); c.rotateY(-PI / 2); return c; }), gab, 36, 1.6, 25, p);
      bx(p, 22, 1.6, 18, gab, 47, 0.8, 25);
      bx(p, 0.4, 7.4, 10, dk, 35.9, 3.7, 25);
      sign(p, txtTex('halhang', 1024, 150, '#1f3a6b', [['AEROSPACE MUSEUM', 0.55, 0.55, '#ffffff', '700']]), 8, 1.2, 35.93, 8.6, 25, -PI / 2, true);
      /* mock ATC tower */
      var atc = pmat('halatc', 128, 512, function (g, W, H) {
        g.fillStyle = '#f2f2ee'; g.fillRect(0, 0, W, H);
        for (var y = 30; y < H - 20; y += 64) { g.fillStyle = '#34414c'; g.fillRect(48, y, 32, 30); }
        for (var i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#d8452b' : '#ffffff'; g.fillRect(i * 16, 0, 16, 14); }
      }, 0.7);
      bx(p, 3.2, 12, 3.2, atc, 50, 6, -25);
      bx(p, 6.2, 0.35, 6.2, wh, 50, 12.15, -25);
      cy(p, 2.9, 2.5, 2.6, 8, std('#2f5d6a', { r: 0.1, m: 0.6 }), 50, 13.6, -25);
      cy(p, 3.3, 3.3, 0.45, 8, wh, 50, 15.1, -25);
      cy(p, 0.06, 0.06, 3.2, 6, dk, 50, 16.9, -25);
      /* aircraft on the lawns */
      marut(p, 12, -21, 0.5);
      kiran(p, 11, 22, -0.6);
      disc(p, 6, pmat('helipad', 128, 128, function (g, W, H) {
        g.fillStyle = '#8f8b84'; g.fillRect(0, 0, W, H); g.strokeStyle = '#f4f4f0'; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 52, 0, PI * 2); g.stroke();
        g.fillStyle = '#f4f4f0'; g.fillRect(40, 34, 12, 60); g.fillRect(76, 34, 12, 60); g.fillRect(40, 58, 48, 12);
      }, 0.9), 27, 0.05, -28);
      dhruv(p, 27, -28, 0.3);
      grove(p, [[6, -33, 1.1], [6.5, 32, 1.0], [56, 2, 1.0], [27, 34, 1.0], [57, -33, 1.1]], 6, '#d8452b',
        [[7.2, 0.4, -4.2, 0.9, 0.45, 0.9, '#d8452b'], [7.2, 0.4, 4.2, 0.9, 0.45, 0.9, '#f4c430'], [16.8, 0.4, -4.2, 0.9, 0.45, 0.9, '#e84393'], [16.8, 0.4, 4.2, 0.9, 0.45, 0.9, '#d8452b'],
          [12, 0.4, -6.9, 1.2, 0.45, 0.9, '#f4c430'], [12, 0.4, 6.9, 1.2, 0.45, 0.9, '#e84393']].concat(bushRow([[29, -10.5], [29, 10.5], [3.6, -14], [3.6, 14]])));
      conifers(p, [[27.5, -14.5, 14], [27.5, 14.5, 13]]);
      crowd(p, 12, 13, 5, 29, -6, 6);
      postBoard(p, [name || 'HAL Aerospace Museum', 'ಎಚ್‌ಎಎಲ್ ವೈಮಾಂತರಿಕ್ಷ ವಸ್ತುಸಂಗ್ರಹಾಲಯ'], '#1f3a6b', '#ffffff', 6.4, 1.4, 1.0, 1.4, -12);
      return 36;
    },

    /* IIM Bangalore, Bannerghatta Road (B. V. Doshi): rough grey granite blocks with white concrete slabs, a tall pergola
       street between them under creepers and bougainvillea, courtyards with big rain trees, and the granite gate with its
       white roof slab and trilingual name wall. */
    iimb: function (p, name) {
      var lawn = std('#4f8a43', { r: 1 }), wh = std('#e6e3da', { r: 0.85 }), pave = std('#a9a398', { r: 0.9 });
      var GR = '#8e8a83', grS = stoneMat('iims', 10, 11.5, GR), grP = stoneMat('iimp', 2, 11, GR, false, 14);
      flat(p, 60, 72, lawn, 30, 0.02, 0);
      bx(p, 0.5, 2.2, 16, stoneMat('iimw16', 16, 2.2, GR), 3, 1.1, -28); bx(p, 0.5, 2.2, 48, stoneMat('iimw48', 48, 2.2, GR), 3, 1.1, 12);
      var pier = stoneMat('iimpier', 4.5, 4.6, GR);
      bx(p, 4.5, 4.6, 2.2, pier, 5.0, 2.3, -21.1); bx(p, 4.5, 4.6, 2.2, pier, 5.0, 2.3, -10.9);
      bx(p, 6.4, 0.55, 14, wh, 5.2, 4.85, -16);                                         /* the gate's white roof slab */
      bx(p, 1.8, 2.4, 1.8, h.GLASS, 6.5, 1.2, -13.6);
      bx(p, 0.7, 2.8, 6.4, pier, 1.35, 1.4, -28);
      sign(p, TX('mx_iimsign', function () {
        return h.canvasTex(1024, 448, function (g, W, H) {
          paintStone(g, 0, 0, W, H, 40, '#9a958c', rng(9), false);
          g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#25282b';
          g.font = '800 104px ' + EN; g.fillText('IIMB', W / 2, 78);
          g.font = '700 50px ' + DV; g.fillText('भारतीय प्रबंध संस्थान बेंगलूर', W / 2, 190, W * 0.92);
          g.font = '700 50px ' + KN; g.fillText('ಭಾರತೀಯ ವ್ಯವಸ್ಥಾಪನಾ ಸಂಸ್ಥೆ ಬೆಂಗಳೂರು', W / 2, 280, W * 0.92);
          g.font = '700 46px ' + EN; g.fillText('Indian Institute of Management Bangalore', W / 2, 375, W * 0.92);
        });
      }), 6.2, 2.7, 0.98, 1.45, -28, -PI / 2, true);
      function iimPaint(nb, seed) {                                                    /* granite walls, white slabs, deep windows */
        return function (g, em, W, H) {
          var Q = rng(seed), fh = H / 3, f, b, bw = W / nb;
          if (!em) paintStone(g, 0, 0, W, H, Math.max(8, Math.round(H / 22)), GR, rng(seed + 1), false);
          for (f = 0; f < 3; f++) {
            var y = f * fh;
            if (!em) { g.fillStyle = '#e8e5dc'; g.fillRect(0, y + fh - fh * 0.09, W, fh * 0.09); }
            for (b = 0; b < nb; b++) {
              var x = b * bw, a = Q(), a2 = Q();
              if (f === 2) { g.fillStyle = em ? (a < 0.5 ? '#ffd89a' : '#000') : '#1f2326'; g.fillRect(x + bw * 0.22, y + fh * 0.16, bw * 0.56, fh * 0.75); continue; }
              if (!em) { g.fillStyle = '#6d6a64'; g.fillRect(x + bw * 0.16, y + fh * 0.14, bw * 0.68, fh * 0.66); g.fillStyle = '#e8e5dc'; g.fillRect(x + bw * 0.12, y + fh * 0.1, bw * 0.76, fh * 0.06); }
              g.fillStyle = em ? (a < 0.45 ? '#ffdca0' : '#000') : '#22272b'; g.fillRect(x + bw * 0.22, y + fh * 0.2, bw * 0.24, fh * 0.56);
              g.fillStyle = em ? (a2 < 0.45 ? '#ffdca0' : '#000') : '#22272b'; g.fillRect(x + bw * 0.54, y + fh * 0.2, bw * 0.24, fh * 0.56);
            }
          }
          if (!em) {
            g.fillStyle = '#e8e5dc'; g.fillRect(0, 0, W, Math.max(6, H * 0.03));
            var S = rng(seed + 2); g.fillStyle = 'rgba(63,122,50,.85)';
            for (b = 0; b < nb * 3; b++) { g.beginPath(); g.arc(S() * W, S() * H * 0.25, 6 + S() * 14, 0, PI * 2); g.fill(); }
          }
        };
      }
      var facL = litMat('iimfac', 1024, 320, iimPaint(10, 81), 0.9), facS = litMat('iimfacS', 320, 288, iimPaint(3, 82), 0.9);
      blk(p, [grS, facL, wh, wh, grS, grS], 10, 11.5, 38, 12, 0, -15);                   /* academic block A */
      bx(p, 10.6, 0.5, 38.6, wh, 17, 11.75, -15);
      blk(p, [grS, facL, wh, wh, grS, grS], 10, 11.5, 44, 28, 0, -12);                   /* block B, across the pergola street */
      bx(p, 10.6, 0.5, 44.6, wh, 33, 11.75, -12);
      blk(p, [grS, facS, wh, wh, grS, facL], 26, 9, 10, 14, 0, 29);                      /* library wing closing the courtyard */
      bx(p, 26.6, 0.5, 10.6, wh, 27, 9.25, 29);
      blk(p, [grS, facL, wh, wh, grS, grS], 14, 14, 34, 42, 0, -17);                    /* management development centre */
      /* the pergola street: granite piers, white beams, creepers */
      var pil = [], bm = [], z;
      for (z = -32; z <= 20; z += 4) { pil.push([22.6, 5.5, z]); pil.push([27.4, 5.5, z]); }
      for (z = -33.5; z <= 21.5; z += 1.25) bm.push([25, 11.75, z]);
      instX(p, h.boxG(0.85, 11, 0.85), grP, pil);
      instX(p, h.boxG(0.6, 0.6, 56), wh, [[22.6, 11.3, -6], [27.4, 11.3, -6]]);
      instX(p, h.boxG(5.6, 0.3, 0.22), wh, bm);
      flat(p, 6, 56, pave, 25, 0.04, -6); flat(p, 2.5, 20, pave, 20, 0.04, 14); flat(p, 16, 2.5, pave, 20, 0.045, 14);
      var BOUG = ['#c2185b', '#e04594', '#d81b60'], ex = [], k;
      for (k = 0; k < 8; k++) ex.push([25 + (k % 2 ? 1.2 : -1.2), 12.15, -30 + k * 6.5, 2.4, 0.5, 2.2, k % 3 ? '#3f7a32' : BOUG[k % 3]]);
      [-34, -30, -26, -6, 2, 10, 18, 26, 33].forEach(function (bz, j) { ex.push([3, 2.5, bz, 1.1, 0.7, 1.6, BOUG[j % 3]]); });
      ex.push([5.2, 5.4, -20.5, 1.4, 0.6, 1.6, BOUG[0]], [5.2, 5.4, -11.5, 1.4, 0.6, 1.6, '#3f7a32'], [11.6, 9.6, -30, 0.6, 1.6, 1.8, '#3f7a32'], [11.6, 9.2, -4, 0.6, 1.8, 2.2, '#3f7a32']);
      grove(p, [[8, -33, 1.2], [8, -4, 1.3], [8, 10, 1.1], [8, 22, 1.25], [18, 14, 1.5], [33, 17, 1.3], [50, 8, 1.4], [50, 22, 1.2], [5.5, 32, 1.1]], 8, null,
        ex.concat(bushRow([[1.4, -33], [1.4, -24], [1.4, -8], [1.4, 2], [1.4, 12], [1.4, 30], [1.4, 34]])));
      crowd(p, 6, 21, 23.2, 26.8, -30, 18); crowd(p, 6, 22, 13, 27, 7, 22);
      postBoard(p, [name || 'IIM Bangalore', 'ಐಐಎಂ ಬೆಂಗಳೂರು'], '#2f3b45', '#ffffff', 4.8, 1.2, 1.0, 1.3, 22);
      return 37;
    },

    /* Christ University, Hosur Road: the eleven-storey Central Block, a white slab banded in cream with window strips,
       closed by white end towers with full-height blue glass strips; the stone gatehouse with its white pediment and
       blue lettering, blue steel gates, tall araucarias, palms and students. */
    christ: function (p, name) {
      var lawn = std('#4f8a43', { r: 1 }), pave = std('#b5b0a6', { r: 0.9 }), wh = std('#f3f3f0', { r: 0.6 }), roof = std('#8a8d90', { r: 0.9 });
      flat(p, 60, 72, lawn, 30, 0.02, 0);
      flat(p, 20, 12, pave, 10, 0.04, 3);
      var fac = litMat('chrfac', 1024, 1024, function (g, em, W, H) {
        var Q = rng(91), fh = H / 11, f, x, y;
        if (!em) g.fillStyle = '#e6dbbf', g.fillRect(0, 0, W, H);
        for (f = 0; f < 11; f++) {
          y = H - (f + 1) * fh;
          if (f === 0) {
            if (!em) { g.fillStyle = '#3a3f44'; g.fillRect(0, y, W, fh); g.fillStyle = '#f3f3f0'; for (x = 20; x < W; x += 85) g.fillRect(x, y, 12, fh); }
            else { g.fillStyle = '#ffd89a'; for (x = 40; x < W; x += 85) g.fillRect(x, y + 20, 50, fh - 24); }
            continue;
          }
          if (!em) { g.fillStyle = '#f7f7f5'; g.fillRect(0, y + fh - 12, W, 12); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, y + fh - 14, W, 2); }
          for (x = 14; x < W; x += 102) {
            var a = Q(), b = Q();
            [0, 42].forEach(function (dx, k) {
              var lit = (k ? b : a) < 0.45;
              if (!em) { g.fillStyle = '#ffffff'; g.fillRect(x + dx - 3, y + 16, 40, 56); g.fillStyle = '#34465a'; g.fillRect(x + dx, y + 19, 34, 50); g.fillStyle = '#ffffff'; g.fillRect(x + dx + 15, y + 19, 4, 50); g.fillRect(x + dx, y + 40, 34, 3); }
              else if (lit) { g.fillStyle = '#ffe2ae'; g.fillRect(x + dx, y + 19, 34, 50); }
            });
          }
        }
      }, 0.7);
      var tw = litMat('chrtow', 256, 1024, function (g, em, W, H) {
        var Q = rng(92), y;
        if (!em) {
          g.fillStyle = '#f4f4f2'; g.fillRect(0, 0, W, H);
          var gr = g.createLinearGradient(0, H, 0, 0); gr.addColorStop(0, '#2c5aa8'); gr.addColorStop(1, '#5d8fd8'); g.fillStyle = gr; g.fillRect(88, 30, 80, H - 30);
          g.fillStyle = 'rgba(230,240,255,.7)'; for (y = 30; y < H; y += 23) g.fillRect(88, y, 80, 2); g.fillRect(127, 30, 2, H);
        }
        for (y = 30; y < H - 23; y += 23) { var a = Q(); if (em && a < 0.3) { g.fillStyle = '#bcd6ff'; g.fillRect(90, y + 2, 76, 19); } }
      }, 0.3, 0.2);
      blk(p, [wh, fac, roof, roof, wh, wh], 16, 41, 36, 20, 0, 0);                       /* Central Block slab, x 20..36 */
      blk(p, [wh, tw, roof, roof, tw, tw], 18, 43, 6, 19, 0, -21);                        /* end towers with blue glass strips */
      blk(p, [wh, tw, roof, roof, tw, tw], 18, 43, 6, 19, 0, 21);
      bx(p, 8, 3, 14, wh, 28, 42.5, 0);
      bx(p, 6, 0.6, 12, wh, 17, 5.6, 0);                                                  /* porch */
      instX(p, h.cylG(0.3, 0.3, 5.3, 10), wh, [[14.6, 2.65, -5.4], [14.6, 2.65, 5.4]]);
      /* older blocks behind */
      var old = litMat('chrold', 512, 256, function (g, em, W, H) {
        var Q = rng(93), fh = H / 4, f, x;
        if (!em) { g.fillStyle = '#eadfc4'; g.fillRect(0, 0, W, H); g.fillStyle = '#9b4f3a'; g.fillRect(0, H - 18, W, 18); }
        for (f = 0; f < 4; f++) for (x = 12; x < W; x += 42) {
          var a = Q(), y = f * fh;
          if (!em) { g.fillStyle = '#ffffff'; g.fillRect(x - 2, y + 14, 26, 38); g.fillStyle = '#3b4a58'; g.fillRect(x, y + 16, 22, 34); }
          else if (a < 0.4) { g.fillStyle = '#ffe2ae'; g.fillRect(x, y + 16, 22, 34); }
        }
      }, 0.8);
      blk(p, [wh, old, roof, roof, old, old], 16, 15, 12, 42, 0, -28);
      blk(p, [wh, old, roof, roof, old, old], 16, 12, 9, 42, 0, 30.5);
      /* the gate */
      var stoneG = stoneMat('chrgate', 6, 6.2, '#7d7a76');
      bx(p, 3.2, 6.2, 6, stoneG, 2.8, 3.1, 12.5);                                       /* gatehouse x 1.2..4.4, z 9.5..15.5 */
      h.mesh(prismX('chrped', [[-3.4, 0], [3.4, 0], [3.4, 0.6], [0, 2.0], [-3.4, 0.6]], 3.6), wh, 2.8, 6.2, 12.5, p);
      sign(p, txtTex('chrsign', 1024, 440, '#f6f6f2', [['ಕ್ರೈಸ್ಟ್ ಯೂನಿವರ್ಸಿಟಿ', 0.24, 0.19, '#1d2f6b', '700'], ['CHRIST UNIVERSITY', 0.55, 0.22, '#1d2f6b', '800'], ['DEEMED TO BE UNIVERSITY', 0.82, 0.12, '#1d2f6b', '700']], '#c9a227'), 5.6, 2.4, 1.17, 4.6, 12.5, -PI / 2, true);
      var emb = ptex('chremb', 128, 128, function (g) {
        g.fillStyle = '#f6f6f2'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#1d2f6b'; g.lineWidth = 10; g.beginPath(); g.arc(64, 64, 52, 0, PI * 2); g.stroke();
        g.fillStyle = '#c9a227'; g.beginPath(); g.arc(64, 64, 38, 0, PI * 2); g.fill(); g.fillStyle = '#1d2f6b'; g.fillRect(58, 34, 12, 60); g.fillRect(42, 50, 44, 12);
      });
      h.mesh(geo('chremb', function () { var c = new T.CylinderGeometry(0.55, 0.55, 0.08, 20); c.rotateZ(PI / 2); return c; }), std('#ffffff', { r: 0.5, map: emb }), 0.96, 7.0, 12.5, p, true);
      bx(p, 0.5, 1.4, 6.2, std('#3f7a3a', { r: 0.9, flat: true }), 1.05, 2.9, 12.5);      /* creepers over the stone */
      var gt = ptex('chrgatebars', 256, 128, function (g, W, H) {
        g.clearRect(0, 0, W, H); g.fillStyle = '#24489a';
        for (var x = 4; x < W; x += 14) { g.fillRect(x, 10, 5, H - 12); g.beginPath(); g.moveTo(x - 2, 12); g.lineTo(x + 2.5, 0); g.lineTo(x + 7, 12); g.fill(); }
        g.fillRect(0, 20, W, 8); g.fillRect(0, H - 14, W, 10); g.fillRect(0, H / 2, W, 6); g.fillRect(0, 0, 6, H); g.fillRect(W - 6, 0, 6, H);
      });
      var gm = std('#ffffff', { r: 0.5, m: 0.4, map: gt, side: true }); gm.alphaTest = 0.5;
      var leafG = geo('chgate', function () { return new T.PlaneGeometry(5.6, 2.4); });
      var l1 = h.mesh(leafG, gm, 3.2, 1.25, 0.3, p, true); l1.rotation.y = -PI / 2;
      var l2 = h.mesh(leafG, gm, 5.7, 1.25, 7.73, p, true); l2.rotation.y = 0.47;
      bx(p, 1.0, 2.8, 1.0, stoneG, 3.2, 1.4, -3.4);
      var cw = stoneMat('chrwall', 32, 1.6, '#7d7a76');
      bx(p, 0.4, 1.6, 32, cw, 1.6, 0.8, -20); bx(p, 0.4, 1.6, 20, cw, 1.6, 0.8, 26);
      conifers(p, [[14, -12, 20], [13, 21, 18], [40, -16, 17]]);
      palms(p, [[16, 30, 9], [10, -27, 8.5], [38, 27, 9]]);
      grove(p, [[6, -18, 1.2], [6, -31, 1.1], [7, 30, 1.15], [17, -31, 1.0], [52, -10, 1.2], [52, 14, 1.1]], 8, '#e46aa9',
        bushRow([[2.6, -14], [2.6, -9], [2.6, 18], [2.6, 23], [5, 9.2, 0.7, '#d8452b'], [5, 15.8, 0.7, '#f4c430']]));
      crowd(p, 24, 23, 0.5, 17, -8, 9);
      postBoard(p, [name || 'Christ University', 'ಕ್ರೈಸ್ಟ್ ವಿಶ್ವವಿದ್ಯಾಲಯ'], '#1d2f6b', '#ffffff', 4.8, 1.2, 0.9, 1.3, -24);
      return 36;
    },

    /* Jakkur Aerodrome beside Bellary Road (NH 44): runway 08/26 (900 x 20 m) runs east-west, away from the highway, with
       its 08 threshold at the road end; the Government Flying Training School hangar, apron with Cessnas, control hut and
       windsock, all behind a chain-link fence. */
    jakkur: function (p, name) {
      var grass = std('#8c9a5a', { r: 1 }), con = std('#a9a398', { r: 0.9 }), asph = std('#3b3c40', { r: 0.9 }), wh = std('#f0f0ec', { r: 0.6 }), dk = std('#2a2d31', { r: 0.6 });
      flat(p, 60, 72, grass, 30, 0.02, 0);
      var rw = pmat('jkrwy', 1024, 384, function (g, W, H) {
        var R = rng(101), i, x;
        g.fillStyle = '#3d3e42'; g.fillRect(0, 0, W, H);
        for (i = 0; i < 5000; i++) { g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.12)'; g.fillRect(R() * W, R() * H, 2, 2); }
        g.fillStyle = '#ecebe4'; g.fillRect(0, 12, W, 6); g.fillRect(0, H - 18, W, 6);
        for (i = 0; i < 8; i++) { var y = 40 + i * 40 + (i >= 4 ? 24 : 0); g.fillRect(20, y, 70, 22); }
        g.save(); g.translate(150, H / 2); g.rotate(PI / 2); g.font = '800 150px ' + EN; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('08', 0, 0); g.restore();
        for (x = 230; x < W - 40; x += 100) g.fillRect(x, H / 2 - 3, 60, 6);
        g.fillRect(380, H / 2 - 90, 100, 26); g.fillRect(380, H / 2 + 64, 100, 26);
        g.fillStyle = 'rgba(20,20,20,.35)'; for (x = 260; x < W; x += 37) g.fillRect(x, H / 2 - 40 + R() * 60, 30, 5);
      }, 0.85);
      flat(p, 54, 20, rw, 33, 0.04, -18);                                                /* runway x 6..60, z -28..-8 */
      flat(p, 6, 10, asph, 34, 0.035, -3); flat(p, 40, 26, con, 26, 0.04, 15);              /* taxiway link and apron */
      instX(p, h.boxG(0.3, 0.25, 0.3), LAMP, (function () { var a = [], x; for (x = 8; x <= 58; x += 6.25) a.push([x, 0.15, -28.4], [x, 0.15, -7.6]); return a; })(), null, true);
      /* chain-link fence on the road side with a service gate */
      var fm = chainM();
      h.mesh(fenceG(42, 2.4), fm, 1.6, 1.2, -15, p, true); h.mesh(fenceG(24, 2.4), fm, 1.6, 1.2, 24, p, true);
      var fp = []; for (var z = -36; z <= 36; z += 3) if (z < 6.5 || z > 11.5) fp.push([1.6, 1.25, z]);
      fp.push([1.6, 1.25, 6], [1.6, 1.25, 12]);
      instX(p, h.cylG(0.05, 0.05, 2.5, 6), std('#8a8f96', { r: 0.4, m: 0.7 }), fp);
      /* GFTS hangar: corrugated walls, sliding doors (one open), shallow barrel roof */
      var hf = litMat('jkhang', 512, 192, function (g, em, W, H) {
        var x;
        if (!em) {
          g.fillStyle = '#a9b8c4'; g.fillRect(0, 0, W, H);
          for (x = 0; x < W; x += 5) { g.fillStyle = (x / 5) % 2 ? 'rgba(255,255,255,.18)' : 'rgba(0,0,0,.08)'; g.fillRect(x, 0, 2.5, H); }
          g.fillStyle = '#1f4f8a'; g.fillRect(0, 0, W, 34);
          g.fillStyle = '#ffffff'; g.font = '700 22px ' + EN; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('GOVERNMENT FLYING TRAINING SCHOOL · JAKKUR', W / 2, 18, W * 0.94);
          g.fillStyle = '#8d9cab'; g.fillRect(40, 44, 210, H - 44);
          for (x = 40; x < 250; x += 6) { g.fillStyle = 'rgba(0,0,0,.1)'; g.fillRect(x, 44, 3, H - 44); }
          g.fillStyle = '#1b1f23'; g.fillRect(262, 44, 210, H - 44);
          g.fillStyle = '#f4f4f2'; g.beginPath(); g.moveTo(300, 150); g.lineTo(420, 140); g.lineTo(430, 150); g.lineTo(300, 160); g.fill();
        } else { g.fillStyle = '#6d5a3a'; g.fillRect(262, 44, 210, H - 44); }
      }, 0.5, 0.3);
      var hs = std('#a9b8c4', { r: 0.5, m: 0.3 });
      blk(p, [hs, hf, hs, hs, hs, hs], 20, 7, 22, 38, 0, 21);                            /* x 38..58, z 10..32 */
      var RR = 16, aa = Math.asin(11 / RR), c0 = RR * Math.cos(aa);
      h.mesh(geo('jkroof', function () { var c = new T.CylinderGeometry(RR, RR, 20, 16, 1, true, -aa, 2 * aa); c.rotateX(-PI / 2); c.rotateY(PI / 2); return c; }), std('#e8ebee', { r: 0.4, m: 0.5, side: true }), 48, 7 - c0, 21, p);
      h.mesh(geo('jkgable', function () {
        var s = new T.Shape(); s.moveTo(-11, 0); s.absarc(0, -c0, RR, PI / 2 + aa, PI / 2 - aa, true); s.lineTo(-11, 0);
        var g = new T.ShapeGeometry(s, 12); g.rotateY(-PI / 2); return g;
      }), hs, 38, 7, 21, p);
      /* control hut with a glass cab, the windsock */
      bx(p, 5, 5.6, 5, wh, 16, 2.8, -3);
      bx(p, 4.4, 2.2, 4.4, std('#2f5d6a', { r: 0.1, m: 0.6 }), 16, 6.7, -3);
      bx(p, 5.6, 0.3, 5.6, std('#d9d9d4', { r: 0.6 }), 16, 7.95, -3);
      cy(p, 0.05, 0.05, 2.6, 6, dk, 16.8, 9.4, -2.2);
      blk(p, [wh, litMat('jkoff', 256, 64, function (g, em, W, H) {
        var Q = rng(102), x;
        if (!em) { g.fillStyle = '#ece4cf'; g.fillRect(0, 0, W, H); g.fillStyle = '#1f4f8a'; g.fillRect(0, 0, W, 8); }
        for (x = 10; x < W; x += 40) { var a = Q(); g.fillStyle = em ? (a < 0.5 ? '#ffe0a8' : '#000') : '#34414c'; g.fillRect(x, 20, 26, 26); }
      }, 0.8), std('#8a8d90', { r: 0.9 }), wh, wh, wh], 10, 3.6, 5.5, 8, 0, 32.2);        /* flying club office */
      cy(p, 0.06, 0.08, 6, 6, dk, 10, 3, -4.5);
      var sock = h.mesh(geo('wsock', function () { var c = new T.ConeGeometry(0.45, 2.6, 10, 1, true); c.rotateX(PI / 2); return c; }),
        std('#ffffff', { r: 0.8, side: true, map: ptex('sock', 16, 128, function (g, W, H) { for (var i = 0; i < 5; i++) { g.fillStyle = i % 2 ? '#f4f4f0' : '#ff6a1a'; g.fillRect(0, i * H / 5, W, H / 5); } }) }), 10, 5.6, -3.1, p);
      sock.rotation.x = 0.15;
      /* three Cessna 152/172-style high-wing trainers on the apron (nose to local -X) */
      var cw = std('#f4f4f2', { r: 0.4, m: 0.2 }), cc = ['#1f4f9a', '#c0262d', '#1f7a4a'];
      kit(p, [
        [geo('cfus', function () { var c = new T.CylinderGeometry(0.58, 0.2, 7.0, 10); c.rotateZ(PI / 2); return c; }), cw, [[0.3, 1.25, 0, 0, 0, 0, 1, 1.25, 0.95]]],
        [sph(0.58, 10, 8), cw, [[-3.2, 1.2, 0, 0, 0, 0, 1.1, 1.15, 0.95]]],
        [h.boxG(1.5, 0.62, 1.12), h.GLASS, [[-1.6, 1.8, 0]]],
        [h.boxG(1.55, 0.13, 10.6), cw, [[-1.2, 2.2, 0]]],
        [h.boxG(5.2, 0.16, 1.16), iM(0.5, 0.1), [[0.2, 1.05, 0]], cc],
        [h.boxG(1.1, 0.08, 3.5), cw, [[3.4, 1.35, 0]]],
        [prismZ('cfin', [[2.8, 1.4], [3.9, 1.4], [3.9, 3.0], [3.4, 3.0]], 0.1), iM(0.5, 0.1), [[0, 0, 0]], cc],
        [h.boxG(0.07, 2.05, 0.12), dk, [[-1.2, 1.58, 1.35, 0.976], [-1.2, 1.58, -1.35, -0.976]], null, false],
        [h.boxG(0.08, 1.8, 0.16), dk, [[-3.85, 1.2, 0, 0.4]], null, false],
        [geo('cwhl', function () { var c = new T.CylinderGeometry(0.22, 0.22, 0.14, 10); c.rotateX(PI / 2); return c; }), h.BLACK, [[-2.6, 0.22, 0], [0, 0.22, 1.1], [0, 0.22, -1.1]], null, false],
        [h.boxG(0.07, 0.7, 0.07), dk, [[-2.6, 0.6, 0], [0, 0.6, 0.9], [0, 0.6, -0.9]], null, false]
      ], [[16, 0, 12, -0.4, 0], [24, 0, 19.5, -0.3, 1], [31.5, 0, 10.5, -0.55, 2]]);
      grove(p, [[58, 0, 1.2], [56, 33, 1.0], [58, -34, 1.1], [4.5, 33, 1.0], [4.5, -33, 1.0], [52, -2, 1.0]], 9);
      crowd(p, 6, 31, 14, 34, 6, 26);
      instX(p, h.cylG(0.12, 0.12, 2.6, 8), dk, [[1.6, 1.3, 6.2], [1.6, 1.3, 11.8]]);
      postBoard(p, [name || 'Jakkur Aerodrome', 'ಜಕ್ಕೂರು ವಿಮಾನ ನಿಲ್ದಾಣ'], '#1f4f8a', '#ffffff', 4.8, 1.2, 0.6, 1.3, 19);
      return 37;
    },

    /* M. Chinnaswamy Stadium (compressed): an elliptic bowl in off-white concrete. The road side is a low lower-tier stand
       with a ribbed wall and entry ramps, so the raked blue tiers of the main stands show above and behind it, stepping up
       away from the road under a row of low white tensile membranes on masts. Tall stair cores flank the low side; red and
       gold only on the gate, the flags and two big supporter panels; four floodlight towers. */
    chinnaswamy: function (p, name) {
      var cx = 33, sz = 35 / 27, A = 0.85, pave = std('#b5b0a6', { r: 0.9 }), red = std('#b3121f', { r: 0.5 }), gold = std('#d4af37', { r: 0.35, m: 0.7 }), dk = std('#2a2d31', { r: 0.6 });
      var conc = std('#d3d0c8', { r: 0.9, side: true }), conc2 = std('#c9c6bf', { r: 0.9 });
      flat(p, 60, 74, pave, 30, 0.03, 0);
      function seats(g, y0, y1, W, cols, sec, R) {     /* raked rows: seat strips over concrete risers, aisles between sections */
        var x, y, c;
        for (x = 0; x < W; x += sec) {
          c = cols[Math.floor(R() * cols.length)];
          for (y = y0; y < y1; y += 6) { g.fillStyle = c; g.fillRect(x + 2, y, sec - 4, 4); g.fillStyle = '#9d988f'; g.fillRect(x + 2, y + 4, sec - 4, 2); }
          g.fillStyle = '#c9c5bd'; g.fillRect(x, y0, 2, y1 - y0); g.fillRect(x + sec - 2, y0, 2, y1 - y0);
        }
      }
      function wall(g, y0, y1, W, R, o) {             /* off-white concrete: ribs, slab edges over open galleries, dark entries */
        var x, i;
        g.fillStyle = '#d3d0c8'; g.fillRect(0, y0, W, y1 - y0);
        for (i = 0; i < 1500; i++) { g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.07)'; g.fillRect(R() * W, y0 + R() * (y1 - y0), 2, 2); }
        o.gal.forEach(function (q) { g.fillStyle = '#34373b'; g.fillRect(0, q[0], W, q[1]); g.fillStyle = '#ebe8e1'; g.fillRect(0, q[0] - 5, W, 5); });
        for (x = 0; x < W; x += o.rib) { g.fillStyle = '#e9e6df'; g.fillRect(x + 1, y0, 8, y1 - y0); g.fillStyle = '#a9a59c'; g.fillRect(x + 9, y0, 3, y1 - y0); }
        for (x = o.rib / 2 - o.dw / 2 + 5; x < W; x += o.door) { g.fillStyle = '#26282b'; g.fillRect(x, y1 - o.dh, o.dw, o.dh); g.fillStyle = '#ebe8e1'; g.fillRect(x - 2, y1 - o.dh - 4, o.dw + 4, 4); }
      }
      /* texture rows follow the lathe profile, one 64 px band per segment (canvas top = last profile point) */
      var farT = ptex('csfar', 1024, 640, function (g, W, H) {
        var R = rng(111), x;
        g.fillStyle = '#1f6b3a'; g.fillRect(0, 0, W, 64);
        for (x = 0; x < W; x += 64) { g.fillStyle = ['#ffffff', '#1c3f94', '#e8e8e4', '#2f8f4a'][Math.floor(R() * 4)]; g.fillRect(x + 4, 16, 56, 32); }
        g.fillStyle = '#bdb9b0'; g.fillRect(0, 64, W, 64);
        seats(g, 128, 192, W, ['#1d4fa0', '#1d4fa0', '#b8232b', '#2a62b8'], 48, R);                 /* lower tier */
        g.fillStyle = '#ecebe6'; g.fillRect(0, 192, W, 64); g.fillStyle = '#1d4fa0'; g.fillRect(0, 238, W, 8);
        for (x = 8; x < W; x += 96) { g.fillStyle = ['#3a3d42', '#1c3f94', '#555a60'][Math.floor(R() * 3)]; g.fillRect(x, 200, 70, 30); }
        g.fillStyle = '#bdb9b0'; g.fillRect(0, 256, W, 64);
        seats(g, 320, 384, W, ['#1d4fa0', '#2a62b8', '#1d4fa0', '#c0262d'], 48, R);                 /* upper tier */
        g.fillStyle = '#c4c0b7'; g.fillRect(0, 384, W, 64);
        wall(g, 448, 640, W, R, { gal: [[470, 24], [532, 26]], rib: 26, door: 78, dw: 15, dh: 30 });
      });
      var nearT = ptex('csnear', 1024, 384, function (g, W, H) {
        var R = rng(112), x;
        g.fillStyle = '#1f6b3a'; g.fillRect(0, 0, W, 64);
        for (x = 0; x < W; x += 64) { g.fillStyle = ['#ffffff', '#1c3f94', '#2f8f4a'][Math.floor(R() * 3)]; g.fillRect(x + 4, 16, 56, 32); }
        g.fillStyle = '#bdb9b0'; g.fillRect(0, 64, W, 64);
        seats(g, 128, 192, W, ['#1d4fa0', '#b8232b', '#1d4fa0'], 48, R);
        g.fillStyle = '#e6e3dc'; g.fillRect(0, 192, W, 64);
        wall(g, 256, 384, W, R, { gal: [], rib: 64, door: 128, dw: 30, dh: 80 });
      });
      var farP = [[27, 0], [27, 6.2], [27, 12.4], [27, 18.5], [25.8, 18.5], [21, 11], [20.3, 11], [20.3, 8.8], [16, 2.6], [15.2, 2.6], [15.2, 0]];
      var nearP = [[26, 0], [26, 2.1], [26, 4.2], [25, 4.2], [16, 1.6], [15.2, 1.6], [15.2, 0]];
      function v2(a) { return a.map(function (q) { return new T.Vector2(q[0], q[1]); }); }
      var bw = grp(p, cx, 0, 0, 0); bw.scale.z = sz;                                        /* the bowl, squeezed into an ellipse */
      h.mesh(geo('csfarL', function () { return new T.LatheGeometry(v2(farP), 40, -PI / 2 + A, 2 * PI - 2 * A); }), std('#ffffff', { r: 0.85, map: farT, side: true }), 0, 0, 0, bw);
      h.mesh(geo('csnearL', function () { return new T.LatheGeometry(v2(nearP), 16, 1.5 * PI - A, 2 * A); }), std('#ffffff', { r: 0.85, map: nearT, side: true }), 0, 0, 0, bw);
      var capG = geo('cscap', function () { return new T.ShapeGeometry(shp(farP)); });       /* end walls of the main stands, in section */
      [-PI / 2 + A, 1.5 * PI - A].forEach(function (ph) { h.mesh(capG, conc, 0, 0, 0, bw).rotation.y = ph - PI / 2; });
      disc(p, 15.3, pmat('csfield', 256, 256, function (g, W, H) { for (var i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#3f8a3a' : '#4c9a44'; g.fillRect(0, i * 16, W, 16); } g.strokeStyle = '#f4f4f0'; g.lineWidth = 2; g.beginPath(); g.arc(128, 128, 120, 0, PI * 2); g.stroke(); }, 1), cx, 0.035, 0, sz);
      flat(p, 3.2, 20, std('#c8b07a', { r: 1 }), cx, 0.05, 0);
      /* white tensile membranes: a row of low concave cones over the upper tiers, each on a mast */
      var tents = [], masts = [], k, n = 14, f0 = -PI / 2 + A + 0.16, f1 = 1.5 * PI - A - 0.16;
      for (k = 0; k < n; k++) {
        var ph = f0 + (f1 - f0) * k / (n - 1), tx = cx + Math.sin(ph) * 23.4, tz = Math.cos(ph) * 23.4 * sz;
        tents.push([tx, 18.9, tz, ph, 1.1, 1, 0.75]); masts.push([tx, 20.1, tz]);
      }
      instX(p, geo('cstent2', function () { return new T.LatheGeometry(v2([[0.12, 2.3], [0.35, 1.9], [1.0, 1.2], [2.0, 0.65], [3.2, 0.25], [4.6, 0]]), 8); }), std('#f4f4f1', { r: 0.55, side: true }), tents);
      instX(p, h.cylG(0.1, 0.12, 6.2, 6), std('#d9dde2', { r: 0.4, m: 0.6 }), masts);
      /* stair cores beside the low side (two carry supporter panels) and entry ramps along the low wall */
      function E(r, psi, s) { return [cx - r * Math.cos(psi), s * r * sz * Math.sin(psi)]; }
      function N(psi, s) { var nx = -Math.cos(psi), nz = s * Math.sin(psi) / sz, l = Math.sqrt(nx * nx + nz * nz); return [nx / l, nz / l]; }
      var coreM = pmat('cscore', 64, 256, function (g, W, H) {
        g.fillStyle = '#d6d3cc'; g.fillRect(0, 0, W, H);
        for (var y = 0; y < H; y += 24) { g.fillStyle = '#b8b4ab'; g.fillRect(0, y, W, 2); g.fillStyle = '#2c2f33'; g.fillRect(28, y + 6, 8, 14); }
        g.fillStyle = '#a9a59c'; g.fillRect(0, 0, 3, H); g.fillRect(W - 3, 0, 3, H);
      }, 0.85);
      var fan = txtTex('csfan', 400, 1000, '#b3121f', [['ಈ ಸಲ', 0.15, 0.085, '#f2c94c', '800'], ['ಕಪ್ ನಮ್ದೆ', 0.27, 0.085, '#f2c94c', '800'], ['EE SALA', 0.56, 0.075, '#ffffff', '800'], ['CUP', 0.66, 0.075, '#ffffff', '800'], ['NAMDE', 0.76, 0.075, '#ffffff', '800']], '#d4af37');
      var cores = [], ramps = [], legs = [];
      [-1, 1].forEach(function (s) {
        [0.92, 1.18].forEach(function (psi, i) {
          var c = E(29, psi, s), nn = N(psi, s), ry = Math.atan2(nn[0], nn[1]);
          cores.push([c[0], 10.5, c[1], ry]);
          if (!i) sign(p, fan, 3.6, 9, c[0] + nn[0] * 2.03, 11, c[1] + nn[1] * 2.03, ry, true);
        });
        var a = E(27.6, 0.72, s), b = E(27.6, 0.3, s), dx = b[0] - a[0], dz = b[1] - a[1], L = Math.sqrt(dx * dx + dz * dz);
        ramps.push([(a[0] + b[0]) / 2, 2.1, (a[1] + b[1]) / 2, Math.atan2(-dz, dx), Math.sqrt(L * L + 4.2 * 4.2) / 10, 1, 1, 0, Math.atan2(4.2, L)]);
        [0.35, 0.7].forEach(function (t) { legs.push([a[0] + dx * t, 2.1 * t, a[1] + dz * t, 0, 1, 4.2 * t, 1]); });
      });
      instX(p, h.boxG(4.2, 21, 4), coreM, cores);
      instX(p, h.boxG(10, 0.45, 2.6), conc2, ramps);
      instX(p, h.cylG(0.25, 0.25, 1, 8), conc2, legs);
      /* floodlights: lattice masts and angled lamp banks (glow at night) */
      var lat = ptex('cslat', 256, 256, function (g, W, H) {
        g.clearRect(0, 0, W, H); g.strokeStyle = '#8a9096'; g.lineWidth = 4;
        for (var f = 0; f < 4; f++) {
          var x0 = f * 64; g.beginPath(); g.moveTo(x0 + 2, 0); g.lineTo(x0 + 2, H); g.moveTo(x0 + 62, 0); g.lineTo(x0 + 62, H);
          for (var y = 0; y < H; y += 32) { g.moveTo(x0, y); g.lineTo(x0 + 64, y + 32); g.moveTo(x0 + 64, y); g.lineTo(x0, y + 32); g.moveTo(x0, y); g.lineTo(x0 + 64, y); }
          g.stroke();
        }
      });
      var latM = std('#ffffff', { r: 0.45, m: 0.6, map: lat, side: true }); latM.alphaTest = 0.5;
      var lampT = ptex('cslamp', 256, 128, function (g, W, H) {
        g.fillStyle = '#2a2d31'; g.fillRect(0, 0, W, H);
        for (var r = 0; r < 3; r++) for (var c = 0; c < 6; c++) { g.fillStyle = '#f4f1e4'; g.beginPath(); g.arc(24 + c * 42, 24 + r * 40, 15, 0, PI * 2); g.fill(); }
      });
      var lampM = std('#ffffff', { r: 0.4, map: lampT, e: '#ffffff', ei: 0 }); lampM.emissiveMap = lampT; lampM.userData.sign = true;
      var towers = [], heads = [];
      [[7, -30.5], [7, 30.5], [58, -30.5], [58, 30.5]].forEach(function (q) {
        towers.push([q[0], 21, q[1], PI / 4]);
        heads.push([q[0], 43.4, q[1], Math.atan2(cx - q[0], -q[1]), 1, 1, 1, 0.35]);
        h.glow(p, 'lamp', 9, q[0] + (cx - q[0]) * 0.03, 43, q[1] * 0.97);
      });
      var tw = instX(p, geo('cstower', function () { return new T.CylinderGeometry(0.55, 1.7, 42, 4, 1, true); }), latM, towers);
      tw.customDepthMaterial = latDepth || (latDepth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: lat, alphaTest: 0.5 }));
      instX(p, h.boxG(7.5, 4.2, 1.0), lampM, heads);
      /* the gate on the road side, in the team colours */
      instX(p, h.boxG(1.6, 10, 1.6), red, [[3.2, 5, -5.6], [3.2, 5, 5.6]]);
      bx(p, 1.4, 2.4, 12.8, red, 3.2, 10.6, 0);
      instX(p, h.boxG(1.5, 0.3, 12.9), gold, [[3.2, 9.3, 0], [3.2, 11.9, 0]]);
      sign(p, txtTex('csgate', 1024, 190, '#b3121f', [['M. CHINNASWAMY STADIUM', 0.34, 0.3, '#ffd34d', '800'], ['ಎಂ. ಚಿನ್ನಸ್ವಾಮಿ ಕ್ರೀಡಾಂಗಣ', 0.73, 0.3, '#ffffff', '700']], '#d4af37'), 12.4, 2.3, 2.47, 10.6, 0, -PI / 2, true);
      instX(p, h.boxG(1.2, 2.4, 1.2), dk, [[4.2, 1.2, -2.6], [4.2, 1.2, 2.6]]);
      /* red, black and gold flags in front of the low stand */
      var fl = [], fpoles = [], fc = ['#c8102e', '#111111', '#d4af37'];
      [-1, 1].forEach(function (s) { [0.2, 0.42, 0.64].forEach(function (psi) { var q = E(30, psi, s); fl.push([q[0], 5.8, q[1] + 0.75]); fpoles.push([q[0], 4, q[1]]); }); });
      instX(p, geo('flagpl', function () { var q = new T.PlaneGeometry(1.4, 4.2); q.rotateY(-PI / 2); return q; }), iM(0.7, 0, false, true), fl, fc, true);
      instX(p, h.cylG(0.05, 0.06, 8, 6), std('#8a8f96', { r: 0.4, m: 0.7 }), fpoles);
      grove(p, [[2.6, -24, 1.0], [2.6, 24, 1.0], [2.5, -35, 0.9], [2.5, 35, 0.9]], 10);
      crowd(p, 22, 41, 0.5, 6, -12, 12);
      postBoard(p, [name || 'M. Chinnaswamy Stadium', 'ಎಂ. ಚಿನ್ನಸ್ವಾಮಿ ಕ್ರೀಡಾಂಗಣ'], '#b3121f', '#ffffff', 5.6, 1.3, 1.0, 1.4, -16);
      return 37;
    },

    /* Bannerghatta Biological Park: the green arched name board over the entrance road with the Kannada board beneath,
       rubble-stone pillars and boundary walls, an elephant and a tiger statue, ticket counters under a tiled roof,
       a green safari bus with grilled windows, and dense forest behind. */
    bannerghatta: function (p, name) {
      var soil = std('#6b6a45', { r: 1 }), asph = std('#3b3c40', { r: 0.9 }), pave = std('#a9a398', { r: 0.9 }), dk = std('#2a2d31', { r: 0.6 });
      var conc = std('#bdb7ab', { r: 0.9 }), stoneE = std('#8b8780', { r: 0.9 });
      flat(p, 60, 74, soil, 30, 0.02, 0);
      flat(p, 60, 8, asph, 30, 0.04, 0); flat(p, 8, 16, pave, 7, 0.05, 15.5);
      var wall = stoneMat('bgwall', 29, 1.8, '#8f8a80', true, 16);
      bx(p, 0.6, 1.8, 29, wall, 2, 0.9, -21.5); bx(p, 0.6, 1.8, 29, wall, 2, 0.9, 21.5);
      var pil = stoneMat('bgpil', 1.8, 6.4, '#8f8a80', true, 16);
      instX(p, h.boxG(1.8, 6.4, 1.8), pil, [[2, 3.2, -6.2], [2, 3.2, 6.2]]);
      instX(p, h.boxG(2.2, 0.4, 2.2), conc, [[2, 6.6, -6.2], [2, 6.6, 6.2]]);
      var arch = ptex('bgarch', 1024, 300, function (g, W, H) {
        var cx = W / 2, cyy = 1100, rm = 1010, a = 0.47, i;
        g.clearRect(0, 0, W, H);
        g.lineCap = 'butt'; g.strokeStyle = '#1f4d2b'; g.lineWidth = 100; g.beginPath(); g.arc(cx, cyy, rm, -PI / 2 - a, -PI / 2 + a); g.stroke();
        g.strokeStyle = '#f4f4ee'; g.lineWidth = 5;
        g.beginPath(); g.arc(cx, cyy, rm + 42, -PI / 2 - a + 0.01, -PI / 2 + a - 0.01); g.stroke();
        g.beginPath(); g.arc(cx, cyy, rm - 42, -PI / 2 - a + 0.01, -PI / 2 + a - 0.01); g.stroke();
        var txt = 'BANNERGHATTA BIOLOGICAL PARK', fs = 60, ws = [], tot, maxL = 2 * a * rm * 0.92;
        function measure() { ws = []; tot = 0; g.font = '800 ' + fs + 'px ' + EN; for (i = 0; i < txt.length; i++) { ws.push(g.measureText(txt[i]).width + fs * 0.06); tot += ws[i]; } }
        measure(); if (tot > maxL) { fs = Math.floor(fs * maxL / tot); measure(); }
        g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
        var ang = -tot / 2 / rm;
        for (i = 0; i < txt.length; i++) { g.save(); g.translate(cx, cyy); g.rotate(ang + ws[i] / 2 / rm); g.fillText(txt[i], 0, -rm); g.restore(); ang += ws[i] / rm; }
      });
      sign(p, arch, 11.6, 3.4, 1.0, 8.4, 0, -PI / 2, true, true);
      sign(p, txtTex('bgkan', 1024, 100, '#1f4d2b', [['ಬನ್ನೇರುಘಟ್ಟ ಜೈವಿಕ ಉದ್ಯಾನವನ', 0.54, 0.62, '#ffffff', '700']], '#f4f4ee'), 10.2, 1.0, 1.0, 5.9, 0, -PI / 2, true);
      instX(p, h.boxG(0.18, 5.4, 0.18), std('#1f4d2b', { r: 0.6, m: 0.3 }), [[1.15, 7.3, -5.2], [1.15, 7.3, 5.2]]);
      bx(p, 0.25, 1.1, 0.25, dk, 4.2, 0.55, -3.6);
      bx(p, 0.12, 0.12, 7.2, std('#f2c21c', { r: 0.6 }), 4.2, 1.05, 0);          /* boom barrier */
      /* ticket counters under a Mangalore-tiled roof */
      var tk = litMat('bgtkt', 512, 128, function (g, em, W, H) {
        var x, k;
        if (!em) { g.fillStyle = '#e8dcbf'; g.fillRect(0, 0, W, H); g.fillStyle = '#7a5a3a'; g.fillRect(0, H - 10, W, 10); }
        for (k = 0; k < 4; k++) {
          x = 40 + k * 120;
          if (!em) {
            g.fillStyle = '#b3262e'; g.fillRect(x - 6, 10, 92, 24); g.fillStyle = '#ffffff'; g.font = '700 15px ' + KN; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TICKETS · ಟಿಕೆಟ್', x + 40, 22, 86);
            g.fillStyle = '#2b3640'; g.fillRect(x, 44, 80, 52); g.strokeStyle = '#9aa0a6'; g.lineWidth = 2; for (var gx = x + 8; gx < x + 80; gx += 8) { g.beginPath(); g.moveTo(gx, 44); g.lineTo(gx, 96); g.stroke(); }
          } else { g.fillStyle = '#ffe0a8'; g.fillRect(x, 44, 80, 52); g.fillStyle = '#ff9a8a'; g.fillRect(x - 6, 10, 92, 24); }
        }
      }, 0.85);
      var wc = std('#e8dcbf', { r: 0.9 });
      blk(p, [wc, tk, wc, wc, wc, wc], 6, 3.2, 12, 6, 0, 15.5);
      h.mesh(prismZ('bgroof', [[5.3, 0], [12.7, 0], [9, 1.9]], 13), std('#a8452f', { r: 0.8, flat: true }), 0, 3.2, 15.5, p);
      instX(p, h.boxG(0.06, 0.06, 11), std('#9aa0a8', { r: 0.4, m: 0.7 }), [[4.6, 1.0, 15.5], [5.4, 1.0, 15.5]]);
      /* safari bus: green with grilled windows, parked inside the gate facing out */
      var busS = pmat('bgbus', 512, 128, function (g, W, H) {
        g.fillStyle = '#2f6b33'; g.fillRect(0, 0, W, H); g.fillStyle = '#f2c21c'; g.fillRect(0, H - 22, W, 8);
        g.fillStyle = '#f4f0d8'; g.font = '800 44px ' + EN; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BBP SAFARI', W / 2, 52, W * 0.8);
        g.fillStyle = '#e0a020'; for (var i = 0; i < 6; i++) { g.beginPath(); g.ellipse(40 + i * 86, 98, 22, 9, 0.4, 0, PI * 2); g.fill(); }
      }, 0.6);
      var busG = std('#2f6b33', { r: 0.6 });
      blk(p, [busG, busG, busG, busG, busS, busS], 9.2, 1.4, 2.5, 15.4, 0.5, -2);
      blk(p, pmat('bggrille', 256, 64, function (g, W, H) {
        g.fillStyle = '#1e2a30'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(200,205,210,.75)'; g.lineWidth = 1.5;
        for (var x = -H; x < W + H; x += 8) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + H, H); g.moveTo(x + H, 0); g.lineTo(x, H); g.stroke(); }
        g.fillStyle = '#2f6b33'; for (x = 0; x < W; x += 42) g.fillRect(x, 0, 5, H);
      }, 0.5, 0.3), 9.0, 1.0, 2.52, 15.5, 1.9, -2);
      bx(p, 9.2, 0.35, 2.5, std('#d7dccf', { r: 0.6 }), 20, 3.07, -2);
      instX(p, geo('bwhl', function () { var c = new T.CylinderGeometry(0.5, 0.5, 0.3, 12); c.rotateX(PI / 2); return c; }), h.BLACK, [[17, 0.5, -3.2], [17, 0.5, -0.8], [23, 0.5, -3.2], [23, 0.5, -0.8]]);
      /* elephant statue on a plinth, left of the gate */
      bx(p, 6, 0.8, 3.6, conc, 6, 0.4, -14);
      var el = grp(p, 6, 0.8, -14, 0.4);
      h.mesh(sph(1, 14, 10), stoneE, 0.4, 2.3, 0, el).scale.set(2.1, 1.45, 1.3);
      h.mesh(sph(1, 14, 10), stoneE, -1.9, 2.9, 0, el).scale.set(0.95, 1.0, 0.9);
      instX(el, geo('eear', function () { var c = new T.CylinderGeometry(1.0, 1.0, 0.12, 14); c.rotateX(PI / 2); return c; }), stoneE, [[-1.6, 2.9, 0.95, 0.35], [-1.6, 2.9, -0.95, -0.35]]);
      h.mesh(h.cylG(0.42, 0.2, 2.4, 10), stoneE, -2.7, 1.5, 0, el).rotation.z = -0.2;
      instX(el, h.cylG(0.02, 0.1, 1.1, 6), std('#efe8d6', { r: 0.6 }), [[-2.55, 2.0, 0.35, 0, 1, 1, 1, 0, 1.0], [-2.55, 2.0, -0.35, 0, 1, 1, 1, 0, 1.0]]);
      instX(el, h.cylG(0.42, 0.45, 1.6, 10), stoneE, [[-0.9, 0.8, 0.6], [-0.9, 0.8, -0.6], [1.5, 0.8, 0.6], [1.5, 0.8, -0.6]]);
      /* tiger statue on a rock, beyond the ticket counters */
      h.mesh(sph(1, 10, 8), std('#7d776c', { r: 0.95, flat: true }), 5.5, 0.4, 27, p).scale.set(2.6, 1.1, 1.8);
      var tg = grp(p, 5.5, 1.2, 27, 0.5), tigM = pmat('tiger', 128, 64, function (g, W, H) {
        g.fillStyle = '#e0822a'; g.fillRect(0, 0, W, H); g.fillStyle = '#1b1612';
        for (var x = 4; x < W; x += 12) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 5, 0); g.lineTo(x + 2, H * 0.7); g.fill(); }
      }, 0.8);
      h.mesh(h.rboxG(2.3, 0.85, 0.8, 0.2), tigM, 0, 0.95, 0, tg);
      h.mesh(h.rboxG(0.75, 0.7, 0.75, 0.2), tigM, -1.35, 1.35, 0, tg);
      instX(tg, h.boxG(0.22, 0.75, 0.22), tigM, [[-0.8, 0.38, 0.25], [-0.8, 0.38, -0.25], [0.8, 0.38, 0.25], [0.8, 0.38, -0.25]]);
      h.mesh(h.cylG(0.05, 0.08, 1.2, 6), tigM, 1.5, 1.1, 0, tg).rotation.z = 0.9;
      /* forest */
      var R = rng(121), trees = [], i;
      for (i = 0; i < 34; i++) trees.push([14 + R() * 45, (R() < 0.5 ? -1 : 1) * (6 + R() * 29.5), 1.0 + R() * 0.55]);
      trees.push([6, -27, 1.1], [7, -33, 1.2], [9, 25.5, 1.0], [6, 33.5, 1.1], [11, -5.5, 0.9]);
      grove(p, trees, 12, null, bushRow([[3.4, -31], [3.4, -26], [3.4, -19], [3.4, -9], [3.4, 31], [3.4, 34], [13, 6, 1.3], [13, -6, 1.3], [16, 7, 1.2], [22, -7, 1.2]]));
      crowd(p, 16, 33, 2.8, 5.8, 8, 23);
      postBoard(p, [name || 'Bannerghatta Biological Park', 'ಬನ್ನೇರುಘಟ್ಟ ಜೈವಿಕ ಉದ್ಯಾನವನ'], '#1f4d2b', '#ffffff', 6.4, 1.4, 0.8, 1.4, -27);
      return 37;
    }
  };

  window.R3X = window.R3X || {};
  window.R3X.lm = Object.assign(window.R3X.lm || {}, lm);
})();
