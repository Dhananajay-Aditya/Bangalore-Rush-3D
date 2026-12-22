/* Bangalore Rush 3D: city traffic and roadside props (window.R3X.v and window.R3X.street).
   Needs models.js (window.R3M) loaded first. Meters, +Y up, vehicles face -Z with origin at ground centre. */
(function () {
  'use strict';
  var T = THREE, M = window.R3M, H = M.h, std = M.std, paint = M.paint, LM = M.LM, hsh = M.hsh;
  var G = H.G, TX = H.TX, mesh = H.mesh, box = H.box, rboxG = H.rboxG, profG = H.profG, cylG = H.cylG, sphereG = H.sphereG, wheel = H.wheel,
    glow = H.glow, person = H.person, contact = H.contact, canvasTex = H.canvasTex, pick = H.pick;
  var SKIN = H.SKIN, SHIRTS = H.SHIRTS, AWN = H.AWN, GLASS = H.GLASS, BLACK = H.BLACK, CHROME = H.CHROME;
  var KF = '"Noto Sans Kannada", "Kannada Sangam MN", "Nirmala UI", sans-serif';
  var X = window.R3X = window.R3X || {};
  X.v = X.v || {}; X.street = X.street || {};

  /* ---------- helpers ---------- */
  function sv(seed, k) { return hsh(Math.floor((seed || 0) * 9973) + k * 131 + 7); }
  function tx(key, w, h, fn) { return TX(key, function () { return canvasTex(w, h, fn); }); }
  function txt(g, s, x, y, size, col, maxW, wt) {
    g.font = (wt || '700') + ' ' + size + 'px ' + KF; g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y, maxW);
  }
  function txtO(g, s, x, y, size, col, out, maxW) {
    g.font = '700 ' + size + 'px ' + KF; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = size * 0.18; g.strokeStyle = out; g.strokeText(s, x, y, maxW); g.fillStyle = col; g.fillText(s, x, y, maxW);
  }
  function planeG(w, h, ry) { return G('cp' + w + ',' + h + ',' + ry, function () { var p = new T.PlaneGeometry(w, h); if (ry) p.rotateY(ry); return p; }); }
  function decal(p, tex, w, h, x, y, z, ry, lit, dbl) {
    var m = std('#ffffff', { r: 0.6, map: tex, e: lit ? '#ffffff' : null, ei: 0, side: dbl });
    if (lit) { m.emissiveMap = tex; m.userData.sign = true; }
    return mesh(planeG(w, h, ry || 0), m, x, y, z, p, true);
  }
  function sides(p, tex, w, h, x, y, z) { decal(p, tex, w, h, x, y, z, Math.PI / 2); decal(p, tex, w, h, -x, y, z, -Math.PI / 2); }
  var bmats = {};
  function basicMat(tex) { return bmats[tex.uuid] || (bmats[tex.uuid] = new T.MeshBasicMaterial({ map: tex, toneMapped: false })); }
  /* two-line sign: Kannada on top, English below */
  function signTex(key, w, h, bg, fg, kn, en, border) {
    return tx(key, w, h, function (g) {
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      if (border) { g.strokeStyle = border; g.lineWidth = Math.max(3, h * 0.04); g.strokeRect(g.lineWidth * 1.5, g.lineWidth * 1.5, w - g.lineWidth * 3, h - g.lineWidth * 3); }
      if (kn && en) { txt(g, kn, w / 2, h * 0.34, h * 0.36, fg, w * 0.9); txt(g, en, w / 2, h * 0.73, h * 0.3, fg, w * 0.9); }
      else txt(g, kn || en, w / 2, h / 2, h * 0.4, fg, w * 0.9);
    });
  }
  function tails(g, x, y, z, w, h) { [-1, 1].forEach(function (s) { box(g, w || 0.16, h || 0.14, 0.04, LM.tail, s * x, y, z); glow(g, 'tail', 0.65, s * x, y, z + 0.07); }); }
  function heads(g, x, y, z, w, h) { [-1, 1].forEach(function (s) { box(g, w || 0.22, h || 0.14, 0.04, LM.head, s * x, y, z); glow(g, 'head', 0.9, s * x, y, z - 0.08); }); }
  /* cab block for lorry-type vehicles: front face at zc - len/2 */
  function cabUnit(g, W, zc, len, mat) {
    mesh(rboxG(W, 1.9, len, 0.1), mat, 0, 1.55, zc, g);
    box(g, W - 0.25, 0.8, 0.04, GLASS, 0, 2.05, zc - len / 2 - 0.01);
    box(g, W + 0.01, 0.7, len * 0.5, GLASS, 0, 2.0, zc - len * 0.15);
    box(g, W + 0.02, 0.25, 0.16, BLACK, 0, 0.55, zc - len / 2 - 0.04);
    heads(g, W / 2 - 0.3, 0.95, zc - len / 2 - 0.02);
  }

  /* ============================== TRAFFIC ============================== */
  var V = {};

  V.volvo = function () {
    var g = new T.Group(), W = 2.5, L = 12, hw = W / 2;
    var sil = paint('#c6d1db', 0.55), blue = paint('#1c4f9c', 0.4), org = paint('#ee5a24', 0.3), white = paint('#eef2f5', 0.2);
    mesh(rboxG(W, 1.0, L, 0.1), sil, 0, 0.95, 0, g);
    box(g, W - 0.04, 1.15, L - 0.3, GLASS, 0, 2.05, 0);
    mesh(rboxG(W, 0.3, L, 0.1), white, 0, 2.72, 0, g);
    box(g, W + 0.02, 0.22, L - 0.1, blue, 0, 1.25, 0);
    box(g, W + 0.02, 0.08, L - 0.1, org, 0, 1.06, 0);
    [-4.6, -2.3, 0, 2.3, 4.6].forEach(function (z) { box(g, W + 0.01, 1.15, 0.1, sil, 0, 2.05, z); });
    box(g, 1.6, 0.25, 3.4, white, 0, 3.0, 1.0);                                          /* roof AC unit */
    box(g, W - 0.1, 0.22, 0.16, BLACK, 0, 0.5, -L / 2 - 0.03); box(g, W - 0.1, 0.22, 0.16, BLACK, 0, 0.5, L / 2 + 0.03);
    var rb = tx('x_volvo_rear', 512, 64, function (c) { c.fillStyle = '#0c0c0d'; c.fillRect(0, 0, 512, 64); txt(c, 'KIA-5 ವಿಮಾನ ನಿಲ್ದಾಣ AIRPORT', 256, 34, 30, '#ff9a1f', 496); });
    var fb = tx('x_volvo_front', 512, 64, function (c) { c.fillStyle = '#0c0c0d'; c.fillRect(0, 0, 512, 64); txt(c, 'KIA-5  AIRPORT', 256, 34, 38, '#ff9a1f', 496); });
    mesh(planeG(1.8, 0.24, 0), basicMat(rb), 0, 2.25, L / 2 - 0.14, g, true);
    mesh(planeG(1.7, 0.22, Math.PI), basicMat(fb), 0, 2.5, -L / 2 + 0.14, g, true);
    [-1, 1].forEach(function (s) { wheel(g, 0.5, 0.3, s * (hw - 0.18), 0.5, -L / 2 + 2.3); wheel(g, 0.5, 0.3, s * (hw - 0.18), 0.5, L / 2 - 2.3); });
    tails(g, hw - 0.18, 1.0, L / 2 + 0.02, 0.14, 0.4); heads(g, hw - 0.3, 0.85, -L / 2 - 0.03, 0.3, 0.14);
    contact(g, W, L, 0.7); g.userData.len = L;
    return g;
  };

  var plateN = 0;
  V.cab = function (width) {
    var w = width || 1.75, g = M.v.car(w, '#f3f3ef'), k = (plateN++) % 6;
    var plate = tx('x_plate' + k, 256, 64, function (c) {
      c.fillStyle = '#f2c21c'; c.fillRect(0, 0, 256, 64); c.strokeStyle = '#111'; c.lineWidth = 3; c.strokeRect(3, 3, 250, 58);
      txt(c, 'KA 01 ' + ['AB', 'MC', 'TX', 'HG', 'PZ', 'NK'][k] + ' ' + (1000 + k * 1733 % 8999), 128, 34, 34, '#111', 238, '700');
    });
    box(g, w + 0.012, 0.1, 3.2, paint('#f2c21c', 0.2), 0, 0.62, 0.0);
    mesh(rboxG(0.52, 0.16, 0.22, 0.04), std('#ffd23a', { r: 0.4, e: '#ffb300', ei: 0.5 }), 0, 1.57, 0.5, g);
    decal(g, plate, 0.46, 0.115, 0, 0.5, 2.112, 0); decal(g, plate, 0.46, 0.115, 0, 0.4, -2.112, Math.PI);
    return g;
  };

  V.tempo = function (width) {
    var g = new T.Group(), w = width || 2.0, hw = w / 2, L = 5.8, hl = L / 2, body = paint('#f2f3f1', 0.25);
    mesh(profG('x_tpbody' + w, [[-hl, 0.38], [hl, 0.38], [hl + 0.05, 0.85], [hl - 0.1, 1.35], [hl - 0.9, 1.75], [hl - 1.6, 2.45], [hl - 1.9, 2.5], [-hl + 0.05, 2.5], [-hl, 2.35]], w, 0.05), body, 0, 0, 0, g);
    var ws = box(g, w * 0.88, 0.85, 0.03, GLASS, 0, 2.1, -(hl - 1.25)); ws.rotation.x = 0.78;
    box(g, w + 0.012, 0.5, 1.1, GLASS, 0, 1.85, -1.5); box(g, w + 0.012, 0.6, 3.2, GLASS, 0, 1.95, 0.9);
    box(g, w + 0.012, 0.16, L - 0.2, paint('#2f6f9f', 0.3), 0, 1.25, 0);
    [-1, 1].forEach(function (s) { box(g, 0.04, 0.05, 3.6, CHROME, s * (hw - 0.1), 2.6, 0.9); });
    [-0.8, 0.8, 2.4].forEach(function (z) { box(g, w - 0.16, 0.04, 0.05, CHROME, 0, 2.6, z); });
    mesh(rboxG(1.3, 0.42, 1.5, 0.06), std('#3d5a80', { r: 0.8 }), 0, 2.83, 1.2, g);
    box(g, w * 0.96, 0.18, 0.14, BLACK, 0, 0.5, -hl - 0.05); box(g, w * 0.96, 0.18, 0.14, BLACK, 0, 0.5, hl + 0.05);
    [-1, 1].forEach(function (s) { wheel(g, 0.36, 0.22, s * (hw - 0.1), 0.36, -1.9); wheel(g, 0.36, 0.22, s * (hw - 0.1), 0.36, 1.75); });
    heads(g, hw - 0.3, 0.85, -hl - 0.04); tails(g, hw - 0.14, 1.05, hl + 0.01, 0.12, 0.34);
    contact(g, w, L); g.userData.len = L;
    return g;
  };

  V.schoolbus = function () {
    var g = new T.Group(), W = 2.4, hw = W / 2, yel = paint('#f7c312', 0.2);
    mesh(rboxG(W, 1.9, 7.5, 0.1), yel, 0, 1.55, 0.75, g);
    mesh(rboxG(W - 0.1, 1.0, 1.6, 0.08), yel, 0, 1.0, -3.7, g);
    box(g, W - 0.3, 0.8, 0.04, GLASS, 0, 2.0, -3.01);
    box(g, W + 0.012, 0.65, 6.8, GLASS, 0, 2.05, 0.85);
    [-2.4, -0.4, 1.6, 3.6].forEach(function (z) { box(g, W + 0.014, 0.66, 0.08, yel, 0, 2.05, z); });
    box(g, W + 0.012, 0.07, 7.5, BLACK, 0, 1.42, 0.75); box(g, W + 0.012, 0.07, 7.5, BLACK, 0, 0.78, 0.75);
    var tex = signTex('x_school', 512, 128, '#f7c312', '#141414', 'ಶಾಲಾ ವಾಹನ', 'SCHOOL BUS', '#141414');
    sides(g, tex, 1.8, 0.45, hw + 0.012, 1.1, 1.0); decal(g, tex, 1.9, 0.48, 0, 1.55, 4.512, 0);
    box(g, W, 0.2, 0.14, BLACK, 0, 0.45, -4.55); box(g, W, 0.2, 0.14, BLACK, 0, 0.45, 4.52);
    box(g, 0.3, 0.1, 0.12, std('#ff2a1a', { r: 0.4, e: '#ff2a1a', ei: 0.4 }), -0.7, 2.55, -2.8); box(g, 0.3, 0.1, 0.12, std('#ff2a1a', { r: 0.4, e: '#ff2a1a', ei: 0.4 }), 0.7, 2.55, -2.8);
    [-1, 1].forEach(function (s) { wheel(g, 0.5, 0.3, s * (hw - 0.18), 0.5, -3.3); wheel(g, 0.5, 0.3, s * (hw - 0.18), 0.5, 2.7); });
    heads(g, 0.8, 0.95, -4.53, 0.26, 0.16); tails(g, hw - 0.2, 1.0, 4.51, 0.14, 0.3);
    contact(g, W, 9.0, 0.7); g.userData.len = 9.0;
    return g;
  };

  V.garbage = function () {
    var g = new T.Group(), W = 2.45, hw = W / 2, green = paint('#2f8a4e', 0.2), dark = paint('#1f6a3a', 0.2), yellow = std('#f4c430', { r: 0.5 });
    box(g, W - 0.5, 0.28, 8.0, BLACK, 0, 0.72, 0.1);
    cabUnit(g, W, -3.1, 1.9, green);
    mesh(rboxG(W, 2.0, 4.5, 0.12), green, 0, 2.0, 0.95, g);
    mesh(profG('x_hopper', [[-3.2, 0.7], [-4.3, 0.7], [-4.3, 1.7], [-3.9, 2.2], [-3.2, 2.2]], W - 0.1, 0.05), dark, 0, 0, 0, g);
    box(g, W + 0.012, 0.18, 4.5, yellow, 0, 1.4, 0.95); box(g, W + 0.012, 0.12, 4.5, yellow, 0, 2.7, 0.95);
    var st = tx('x_hazard', 128, 32, function (c) {
      c.fillStyle = '#f4c430'; c.fillRect(0, 0, 128, 32); c.fillStyle = '#18181a';
      for (var i = -2; i < 10; i++) { c.beginPath(); c.moveTo(i * 16, 32); c.lineTo(i * 16 + 8, 32); c.lineTo(i * 16 + 24, 0); c.lineTo(i * 16 + 16, 0); c.fill(); }
    });
    var tex = signTex('x_waste', 512, 128, '#1f6a3a', '#ffffff', 'ಕಸ ವಿಲೇವಾರಿ', 'WASTE', '#f4c430');
    sides(g, tex, 2.6, 0.65, hw + 0.012, 1.95, 0.95); decal(g, tex, 1.9, 0.5, 0, 1.35, 4.312, 0);
    decal(g, st, 2.1, 0.22, 0, 0.85, 4.312, 0);
    box(g, 2.0, 0.12, 0.3, BLACK, 0, 0.62, 4.4);
    [-1, 1].forEach(function (s) { wheel(g, 0.5, 0.3, s * (hw - 0.18), 0.5, -3.1); wheel(g, 0.5, 0.3, s * (hw - 0.18), 0.5, 1.2); wheel(g, 0.5, 0.3, s * (hw - 0.18), 0.5, 2.3); });
    tails(g, hw - 0.14, 1.55, 4.31, 0.14, 0.22);
    contact(g, W, 8.8, 0.7); g.userData.len = 8.8;
    return g;
  };

  function curvedG(key, r, len, h, side) {
    return G(key, function () {
      var nj = 6, pos = [], uv = [], idx = [], ph = Math.asin(h / 2 / r), j, k, i0;
      for (j = 0; j <= nj; j++) {
        var f = j / nj, a = (f - 0.5) * 2 * ph;
        for (k = 0; k <= 1; k++) { pos.push(side * r * Math.cos(a), r * Math.sin(a), (k - 0.5) * len); uv.push(side > 0 ? 1 - k : k, f); }
      }
      for (j = 0; j < nj; j++) { i0 = j * 2; idx.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2); }
      var geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeVertexNormals(); return geo;
    });
  }

  V.tanker = function () {
    var g = new T.Group(), W = 2.4, hw = W / 2, cabM = paint('#f1f4f6', 0.2), blue = paint('#1d6fc4', 0.4), tr = 0.95;
    box(g, W - 0.5, 0.25, 8.4, BLACK, 0, 0.7, 0.0);
    cabUnit(g, W, -3.2, 1.9, cabM);
    box(g, W + 0.012, 0.18, 1.9, blue, 0, 1.25, -3.2);
    mesh(G('x_tank', function () { var c = new T.CylinderGeometry(tr, tr, 5.2, 22); c.rotateX(Math.PI / 2); return c; }), blue, 0, 1.9, 1.2, g);
    [-0.9, 1.2, 3.3].forEach(function (z) { mesh(G('x_tband', function () { var c = new T.CylinderGeometry(tr + 0.02, tr + 0.02, 0.1, 22); c.rotateX(Math.PI / 2); return c; }), BLACK, 0, 1.9, z, g, true); });
    mesh(cylG(0.25, 0.25, 0.2, 10), CHROME, 0, 2.9, 0.4, g);
    box(g, 0.08, 1.4, 0.4, CHROME, 0.6, 1.5, 3.9);
    var tex = signTex('x_water', 768, 192, '#ffffff', '#0e4a96', 'ಕುಡಿಯುವ ನೀರು', 'DRINKING WATER', '#0e4a96');
    var sm = std('#ffffff', { r: 0.5, map: tex, side: true });
    mesh(curvedG('x_tankpR', tr + 0.012, 3.4, 0.85, 1), sm, 0, 1.9, 1.2, g, true); mesh(curvedG('x_tankpL', tr + 0.012, 3.4, 0.85, -1), sm, 0, 1.9, 1.2, g, true);
    decal(g, signTex('x_water_r', 512, 160, '#ffffff', '#0e4a96', 'ಕುಡಿಯುವ ನೀರು', 'DRINKING WATER', '#0e4a96'), 1.5, 0.47, 0, 1.9, 3.815, 0);
    [-1, 1].forEach(function (s) { wheel(g, 0.5, 0.3, s * (hw - 0.18), 0.5, -3.2); wheel(g, 0.5, 0.3, s * (hw - 0.18), 0.5, 2.0); wheel(g, 0.5, 0.3, s * (hw - 0.18), 0.5, 3.1); });
    tails(g, hw - 0.2, 0.85, 4.22, 0.14, 0.2);
    contact(g, W, 8.8, 0.7); g.userData.len = 8.8;
    return g;
  };

  V.milkvan = function () {
    var g = new T.Group(), W = 2.15, hw = W / 2, white = paint('#f3f5f7', 0.15), blue = paint('#1e63b5', 0.3);
    box(g, W - 0.4, 0.22, 7.2, BLACK, 0, 0.62, -0.2);
    cabUnit(g, W, -2.9, 1.7, blue);
    mesh(rboxG(W, 2.2, 4.4, 0.1), white, 0, 1.75, 1.2, g);
    box(g, W + 0.012, 0.22, 4.4, blue, 0, 0.98, 1.2);
    var tex = signTex('x_milk', 512, 192, '#1e63b5', '#ffffff', 'ಹಾಲು', 'MILK', '#ffffff');
    sides(g, tex, 2.2, 0.82, hw + 0.012, 1.95, 1.2); decal(g, tex, 1.7, 0.64, 0, 2.0, 3.412, 0);
    box(g, 0.04, 1.8, 0.03, BLACK, 0, 1.75, 3.405); box(g, W - 0.1, 0.3, 0.12, BLACK, 0, 0.55, 3.45);
    [-1, 1].forEach(function (s) { wheel(g, 0.42, 0.26, s * (hw - 0.14), 0.42, -2.9); wheel(g, 0.42, 0.26, s * (hw - 0.14), 0.42, 2.3); });
    tails(g, hw - 0.15, 1.05, 3.42, 0.12, 0.3);
    contact(g, W, 7.4, 0.6); g.userData.len = 7.4;
    return g;
  };

  /* truck art */
  var LPAL = [['#d32f2f', '#ffd600', '#1565c0'], ['#1976d2', '#ff9800', '#e91e63'], ['#2e7d32', '#ffeb3b', '#d84315'], ['#7b1fa2', '#ffc107', '#00acc1'], ['#e65100', '#00897b', '#fdd835'], ['#c2185b', '#fff176', '#0277bd']];
  function lorryWall(vi) {
    var c = LPAL[vi];
    return tx('x_lw' + vi, 512, 128, function (g) {
      g.fillStyle = c[0]; g.fillRect(0, 0, 512, 128);
      g.fillStyle = c[1]; g.fillRect(0, 8, 512, 12); g.fillRect(0, 108, 512, 12); g.fillStyle = c[2]; g.fillRect(0, 24, 512, 6); g.fillRect(0, 98, 512, 6);
      for (var i = 0; i < 8; i++) {
        var x = 32 + i * 64; g.fillStyle = c[1]; g.beginPath(); g.arc(x, 64, 24, 0, 7); g.fill();
        g.fillStyle = c[2]; g.beginPath(); g.arc(x, 64, 15, 0, 7); g.fill(); g.fillStyle = c[0]; g.beginPath(); g.arc(x, 64, 6, 0, 7); g.fill();
        g.fillStyle = c[1]; g.beginPath(); g.moveTo(x + 32, 38); g.lineTo(x + 40, 64); g.lineTo(x + 32, 90); g.lineTo(x + 24, 64); g.fill();
      }
    });
  }
  function lorryFront(vi) {
    var c = LPAL[vi];
    return tx('x_lf' + vi, 512, 256, function (g) {
      g.fillStyle = c[0]; g.fillRect(0, 0, 512, 256); g.fillStyle = c[1]; g.fillRect(0, 0, 512, 22); g.fillRect(0, 234, 512, 22);
      for (var i = 0; i < 16; i++) { g.fillStyle = i % 2 ? c[2] : c[1]; g.beginPath(); g.moveTo(i * 32, 22); g.lineTo(i * 32 + 32, 22); g.lineTo(i * 32 + 16, 50); g.fill(); }
      g.fillStyle = '#1b1b1d'; g.fillRect(180, 80, 152, 120); g.strokeStyle = '#d7dbe0'; g.lineWidth = 5;
      for (i = 0; i < 6; i++) { g.beginPath(); g.moveTo(184, 92 + i * 20); g.lineTo(328, 92 + i * 20); g.stroke(); }
      [70, 442].forEach(function (x) {
        g.fillStyle = c[1]; g.beginPath(); g.arc(x, 140, 46, 0, 7); g.fill(); g.fillStyle = c[2]; g.beginPath(); g.arc(x, 140, 34, 0, 7); g.fill(); g.fillStyle = '#fff6d0'; g.beginPath(); g.arc(x, 140, 20, 0, 7); g.fill();
      });
      for (i = 0; i < 12; i++) { g.fillStyle = i % 2 ? c[1] : '#fff'; g.beginPath(); g.arc(30 + i * 40, 222, 7, 0, 7); g.fill(); }
    });
  }
  function lorryTail(vi) {
    var c = LPAL[vi];
    return tx('x_lt' + vi, 512, 256, function (g) {
      g.fillStyle = c[0]; g.fillRect(0, 0, 512, 256);
      g.strokeStyle = c[1]; g.lineWidth = 10; g.strokeRect(10, 10, 492, 236); g.strokeStyle = c[2]; g.lineWidth = 4; g.strokeRect(24, 24, 464, 208);
      [[40, 40], [472, 40], [40, 216], [472, 216]].forEach(function (p) { g.fillStyle = c[1]; g.beginPath(); g.arc(p[0], p[1], 14, 0, 7); g.fill(); g.fillStyle = c[2]; g.beginPath(); g.arc(p[0], p[1], 7, 0, 7); g.fill(); });
      txtO(g, 'HORN OK PLEASE', 256, 70, 56, '#ffffff', '#111', 410);
      txtO(g, 'ಸ್ವಲ್ಪ ದೂರ ಇರಿ', 256, 130, 52, c[1], '#111', 410);
      txtO(g, 'USE DIPPER AT NIGHT', 256, 194, 42, '#ffffff', '#111', 420);
    });
  }

  V.lorry = function (seed) {
    var g = new T.Group(), W = 2.5, hw = W / 2, vi = Math.floor(sv(seed, 0) * 6) % 6, pal = LPAL[vi];
    var cabM = paint(pal[0], 0.2), trim = paint(pal[1], 0.2), wood = std('#9a6a3a', { r: 0.85 }), wallM = std('#ffffff', { r: 0.7, map: lorryWall(vi) });
    box(g, W - 0.5, 0.28, 8.8, BLACK, 0, 0.66, 0);
    cabUnit(g, W, -3.7, 2.0, cabM);
    decal(g, lorryFront(vi), W - 0.2, 0.95, 0, 1.12, -4.72, Math.PI);
    box(g, W + 0.1, 0.12, 0.55, trim, 0, 2.55, -4.5);
    box(g, W + 0.012, 0.14, 2.0, trim, 0, 1.0, -3.7);
    box(g, W + 0.2, 0.2, 0.25, trim, 0, 0.5, -4.75);
    box(g, W, 0.14, 6.9, wood, 0, 0.88, 1.0);
    box(g, 0.1, 1.15, 6.9, wallM, hw - 0.05, 1.53, 1.0); box(g, 0.1, 1.15, 6.9, wallM, -hw + 0.05, 1.53, 1.0);
    box(g, W, 1.7, 0.12, wallM, 0, 1.75, -2.4);
    box(g, W, 1.15, 0.1, wood, 0, 1.53, 4.45);
    [-1, 1].forEach(function (s) { box(g, 0.06, 0.07, 6.9, wood, s * (hw - 0.05), 2.3, 1.0); box(g, 0.08, 0.7, 0.08, wood, s * (hw - 0.05), 2.0, 0.0); box(g, 0.08, 0.7, 0.08, wood, s * (hw - 0.05), 2.0, 3.0); });
    if (sv(seed, 5) > 0.45) mesh(rboxG(2.2, 0.8, 3.4, 0.25), std(pick(['#3b6ea5', '#7a8a3a', '#a04030'], sv(seed, 6)), { r: 0.9 }), 0, 2.45, 1.7, g);
    decal(g, lorryTail(vi), 2.3, 1.1, 0, 1.53, 4.512, 0);
    [-1, 1].forEach(function (s) {
      wheel(g, 0.5, 0.3, s * (hw - 0.18), 0.5, -3.7); wheel(g, 0.5, 0.4, s * (hw - 0.18), 0.5, 2.2); wheel(g, 0.5, 0.4, s * (hw - 0.18), 0.5, 3.4);
    });
    tails(g, hw - 0.16, 0.8, 4.52, 0.16, 0.16);
    contact(g, W, 9.4, 0.7); g.userData.len = 9.4;
    return g;
  };

  /* ---------- Ganesha festival procession ---------- */
  function marigoldMat(rep) {
    return TX('x_mg' + rep, function () {
      var t = canvasTex(64, 16, function (c) {
        c.fillStyle = '#e8821a'; c.fillRect(0, 0, 64, 16);
        for (var i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#ffc01e' : '#f2701a'; c.beginPath(); c.arc(4 + i * 8, 8, 5.2, 0, 7); c.fill(); }
      }, true);
      t.repeat.set(rep, 1); return std('#ffffff', { r: 0.8, map: t });
    });
  }
  V.procession = function () {
    var g = new T.Group(), steel = std('#6a6f76', { r: 0.5, m: 0.6 }), wood = std('#8a5a32', { r: 0.85 }), org = std('#ee7d1a', { r: 0.7 }), gold = std('#e8b830', { r: 0.3, m: 0.7 });
    var red = paint('#c23b22', 0.3), mgL = marigoldMat(14), mgS = marigoldMat(3);
    /* tractor */
    mesh(rboxG(1.0, 0.8, 1.7, 0.08), red, 0, 1.0, -3.2, g); box(g, 1.2, 0.25, 1.4, BLACK, 0, 0.7, -2.4); box(g, 1.1, 0.12, 0.8, BLACK, 0, 1.55, -2.0);
    box(g, 0.5, 0.5, 0.12, BLACK, 0, 1.75, -1.6); mesh(cylG(0.04, 0.04, 1.0, 6), BLACK, 0.35, 1.7, -3.7, g);
    [-1, 1].forEach(function (s) { wheel(g, 0.7, 0.4, s * 0.95, 0.7, -2.2); wheel(g, 0.35, 0.22, s * 0.6, 0.35, -3.8); box(g, 0.45, 0.06, 1.2, red, s * 0.95, 1.5, -2.2); });
    box(g, 1.02, 0.1, 1.72, mgS, 0, 1.43, -3.2); heads(g, 0.3, 1.0, -4.07, 0.2, 0.2);
    /* trailer */
    box(g, 0.15, 0.15, 1.4, steel, 0, 0.6, -1.3);
    box(g, 2.4, 0.2, 5.1, wood, 0, 0.9, 1.55); [-1, 1].forEach(function (s) { wheel(g, 0.5, 0.3, s * 1.1, 0.5, 3.0); box(g, 0.1, 0.5, 5.1, mgL, s * 1.2, 0.72, 1.55); box(g, 0.12, 0.12, 5.1, mgL, s * 1.15, 1.5, 1.55); });
    [-1, 1].forEach(function (s) { [-0.9, 4.0].forEach(function (z) { box(g, 0.08, 0.5, 0.08, steel, s * 1.15, 1.25, z); }); });
    for (var i = 0; i < 6; i++) {
      var bz = -0.9 + i * 1.0;
      [-1, 1].forEach(function (s) { mesh(sphereG(0.07, 6, 4), LM.lamp, s * 1.15, 1.62, bz, g, true); });
    }
    glow(g, 'bulb', 1.2, -1.15, 1.65, -0.8); glow(g, 'bulb', 1.2, 1.15, 1.65, -0.8); glow(g, 'bulb', 1.2, -1.15, 1.65, 3.9); glow(g, 'bulb', 1.2, 1.15, 1.65, 3.9);
    tails(g, 1.0, 1.0, 4.12, 0.16, 0.16);
    /* idol: faces +Z */
    var iz = 1.7;
    mesh(cylG(0.85, 0.95, 0.4, 14), std('#e8508a', { r: 0.6 }), 0, 1.2, iz, g); mesh(cylG(0.65, 0.75, 0.2, 14), std('#ffd23a', { r: 0.5 }), 0, 1.5, iz, g);
    mesh(cylG(0.7, 0.85, 0.6, 12), std('#f5c518', { r: 0.7 }), 0, 1.9, iz, g);
    var body = mesh(sphereG(0.75, 14, 10), org, 0, 2.55, iz, g); body.scale.set(1, 1.15, 0.95);
    var belly = mesh(sphereG(0.6, 12, 8), org, 0, 2.2, iz + 0.3, g); belly.scale.set(1, 0.9, 0.8);
    var head = mesh(sphereG(0.5, 14, 10), org, 0, 3.55, iz + 0.1, g); head.scale.set(1.05, 1, 1);
    [-1, 1].forEach(function (s) {
      var ear = mesh(sphereG(0.38, 10, 8), org, s * 0.58, 3.55, iz + 0.05, g); ear.scale.set(0.25, 1, 0.9);
      var arm = mesh(cylG(0.12, 0.14, 0.9, 8), org, s * 0.8, 2.6, iz + 0.1, g); arm.rotation.z = s * 0.5;
      mesh(sphereG(0.15, 8, 6), org, s * 1.0, 2.15, iz + 0.15, g);
      mesh(sphereG(0.06, 6, 5), BLACK, s * 0.18, 3.65, iz + 0.54, g, true);
    });
    mesh(G('x_trunk', function () {
      var c = new T.CatmullRomCurve3([new T.Vector3(0, 3.6, 0.5), new T.Vector3(0, 3.2, 0.75), new T.Vector3(0, 2.8, 0.82), new T.Vector3(0.18, 2.5, 0.78), new T.Vector3(0.32, 2.4, 0.62)]);
      return new T.TubeGeometry(c, 12, 0.13, 8, false);
    }), org, 0, 0, iz, g);
    var tusk = mesh(G('x_tusk', function () { return new T.ConeGeometry(0.05, 0.3, 6); }), std('#f6f1e0', { r: 0.4 }), -0.2, 3.25, iz + 0.5, g, true); tusk.rotation.x = Math.PI;
    mesh(cylG(0.42, 0.45, 0.15, 12), gold, 0, 4.05, iz + 0.1, g); mesh(G('x_crown', function () { return new T.ConeGeometry(0.4, 0.75, 10); }), gold, 0, 4.5, iz + 0.1, g);
    var neck = mesh(G('x_neckg', function () { var t = new T.TorusGeometry(0.62, 0.1, 6, 16); t.rotateX(Math.PI / 2); return t; }), mgS, 0, 3.15, iz + 0.05, g);
    var halo = mesh(G('x_halo', function () { return new T.CircleGeometry(1.15, 20); }), std('#ffcf40', { r: 0.5, e: '#ffb020', ei: 0.35, side: true }), 0, 3.4, iz - 0.4, g, true);
    neck.castShadow = false;
    /* people around the float */
    var dancers = [], pl = [[-1.75, 0.6, 2.6, 1.2], [1.75, 1.9, -2.6, -1.2], [-1.7, 3.3, 0.5, 2.2], [1.65, 4.9, 2.7, -2.0]];
    pl.forEach(function (q, k) {
      dancers.push(person(g, { x: q[0], z: q[1], ry: q[3] * 0.4, shirt: pick(['#e8453c', '#f4c430', '#ffffff', '#2f9e6b', '#3c6e9e'], k / 5 + 0.05), pants: k % 2 ? '#e9e4d6' : '#2c2f36', skin: pick(SKIN, k / 4), armX: q[2] }));
    });
    g.userData.dancers = dancers;
    contact(g, 3.4, 8.4, 0.6); g.userData.len = 8.4;
    return g;
  };

  /* ============================== STREET PROPS ============================== */
  var S = {};
  function pav(g) { var b = new T.Group(); b.position.y = 0.16; g.add(b); return b; }
  var cocoMats = [std('#69a84e', { r: 0.7, flat: true }), std('#86c25e', { r: 0.7, flat: true })];

  S.coconut = function (seed) {
    var g = new T.Group(), b = pav(g), wood = std('#8a5a32', { r: 0.85 }), cx = -1.4;
    box(b, 1.1, 0.1, 1.9, wood, cx, 0.82, 0); box(b, 1.1, 0.16, 0.06, wood, cx, 0.92, -0.95); box(b, 1.1, 0.16, 0.06, wood, cx, 0.92, 0.95);
    box(b, 0.06, 0.16, 1.9, wood, cx - 0.55, 0.92, 0); box(b, 0.06, 0.16, 1.9, wood, cx + 0.55, 0.92, 0);
    wheel(b, 0.4, 0.07, cx - 0.62, 0.4, 0.2); wheel(b, 0.4, 0.07, cx + 0.62, 0.4, 0.2); box(b, 0.08, 0.8, 0.08, wood, cx, 0.4, -0.85);
    box(b, 0.05, 0.05, 0.7, wood, cx - 0.45, 0.95, 1.25); box(b, 0.05, 0.05, 0.7, wood, cx + 0.45, 0.95, 1.25);
    for (var i = 0; i < 13; i++) {
      var r1 = sv(seed, i + 10), r2 = sv(seed, i + 40), a = r1 * 6.28, d = Math.sqrt(r2) * 0.42, c = mesh(sphereG(0.13, 7, 5), cocoMats[i % 2], cx + Math.cos(a) * d * 0.9, 1.0 + (1 - d / 0.42) * 0.25 + 0.04, Math.sin(a) * d * 1.9 * 0.55 - 0.25, b);
      c.scale.set(1, 1.15, 1);
    }
    mesh(cylG(0.025, 0.025, 1.6, 6), BLACK, cx, 1.7, 0.6, b);
    mesh(G('x_cumb', function () { return new T.ConeGeometry(1.15, 0.4, 8, 1, true); }), std(pick(AWN, sv(seed, 1)), { r: 0.8, side: true, flat: true }), cx, 2.45, 0.6, b);
    var v = person(b, { x: cx, z: 1.75, shirt: pick(SHIRTS, sv(seed, 2)), pants: '#e8e4d8', skin: pick(SKIN, sv(seed, 3)), armX: 0.9 });
    g.userData.vendor = v;
    return g;
  };

  S.flowers = function (seed) {
    var g = new T.Group(), b = pav(g), wick = std('#b88a4a', { r: 0.9 });
    box(b, 2.0, 0.03, 2.8, std(pick(['#b0413e', '#3c6e9e', '#d9a441'], sv(seed, 0)), { r: 0.95 }), -1.3, 0.015, 0.2);
    box(b, 0.4, 0.4, 0.4, wick, -0.7, 0.2, 0);
    person(b, { x: -0.7, y: 0.4, z: 0, ry: Math.PI / 2, seated: true, shirt: pick(['#e84393', '#2f9e6b', '#e67e22', '#8e44ad'], sv(seed, 1)), pants: '#7a3a5a', skin: pick(SKIN, sv(seed, 2)), armX: 0.9 });
    var kinds = [['#f8f6ee', 0.32], ['#f08a1c', 0.3], ['#d62839', 0.28], ['#ffc41e', 0.3]];
    kinds.forEach(function (k, i) {
      var z = -0.9 + i * 0.75;
      mesh(cylG(0.34, 0.26, 0.26, 12), wick, -1.5, 0.13, z, b);
      var h = mesh(sphereG(0.33, 9, 5), std(k[0], { r: 0.9, flat: true }), -1.5, 0.28, z, b); h.scale.set(1, 0.55, 1);
    });
    [-0.2, 2.0].forEach(function (z) { box(b, 0.05, 2.4, 0.05, wick, -0.25, 1.2, z - 0.1); }); box(b, 0.05, 0.05, 2.3, wick, -0.25, 2.4, 0.9);
    for (var i = 0; i < 9; i++) {
      var len = 0.8 + sv(seed, i + 5) * 0.5, col = i % 3 === 0 ? '#f8f6ee' : i % 3 === 1 ? '#f08a1c' : '#ffc41e';
      mesh(cylG(0.045, 0.045, len, 6), std(col, { r: 0.9 }), -0.25, 2.4 - len / 2, -0.15 + i * 0.26, b);
    }
    return g;
  };

  S.tea = function (seed) {
    var g = new T.Group(), b = pav(g), wood = std('#8a5a32', { r: 0.85 }), steel = std('#d7dbe0', { r: 0.2, m: 1 }), cx = -0.7;
    box(b, 0.7, 1.0, 2.0, std('#7d8a96', { r: 0.6 }), cx, 0.5, 0); box(b, 0.8, 0.06, 2.1, wood, cx, 1.03, 0);
    [-1, 1].forEach(function (s) { box(b, 0.06, 2.3, 0.06, wood, -1.3, 1.15, s * 0.98); box(b, 0.06, 2.3, 0.06, wood, 0, 1.15, s * 0.98); });
    var rf = box(b, 1.5, 0.06, 2.3, std(pick(AWN, sv(seed, 0)), { r: 0.8 }), -0.65, 2.4, 0); rf.rotation.z = 0.12;
    decal(b, signTex('x_tea', 384, 128, '#1e7b4f', '#fff7e0', 'ಟೀ', 'TEA', '#fff7e0'), 1.4, 0.42, -1.34, 2.0, 0, -Math.PI / 2, true);
    box(b, 0.3, 0.2, 0.3, BLACK, cx, 1.16, -0.5);
    mesh(cylG(0.16, 0.14, 0.28, 12), steel, cx, 1.33, -0.5, b); mesh(cylG(0.1, 0.1, 0.05, 10), steel, cx, 1.49, -0.5, b);
    var sp = mesh(cylG(0.02, 0.03, 0.22, 6), steel, cx - 0.2, 1.38, -0.5, b); sp.rotation.z = 0.8;
    mesh(cylG(0.09, 0.09, 0.4, 10), steel, cx, 1.26, 0.2, b);
    for (var i = 0; i < 5; i++) mesh(cylG(0.035, 0.03, 0.09, 8), std('#eaf3f2', { r: 0.2, m: 0.1 }), cx - 0.15 + (i % 2) * 0.12, 1.11, 0.55 + i * 0.12, b, true);
    person(b, { x: -0.15, z: -0.3, ry: Math.PI / 2, shirt: '#d9d4c7', pants: '#4a463e', skin: pick(SKIN, sv(seed, 1)), armX: 0.8 });
    var n = 2 + Math.floor(sv(seed, 2) * 2);
    for (i = 0; i < n; i++) person(b, { x: -1.7 + (i % 2) * 0.15, z: -0.7 + i * 0.85, ry: -Math.PI / 2 + (sv(seed, i + 3) - 0.5) * 0.5, shirt: pick(SHIRTS, sv(seed, i + 7)), pants: pick(['#2c2f36', '#4a4f5a', '#3a4a60'], sv(seed, i + 9)), skin: pick(SKIN, sv(seed, i + 11)), armX: i === 1 ? 1.1 : 0.2 });
    return g;
  };

  S.dog = function (seed) {
    var g = new T.Group(), b = new T.Group(), lying = sv(seed, 1) < 0.5, M1 = std(pick(['#8b5a2b', '#b98b4f', '#c9a36b', '#6e4a2a'], sv(seed, 2)), { r: 0.95 }), dk = std('#3a2a1c', { r: 0.95 });
    b.position.set(-0.8 - sv(seed, 4) * 1.4, 0.16, (sv(seed, 5) - 0.5) * 1.5); b.rotation.y = sv(seed, 3) * 6.28; g.add(b);
    var bodyG = G('x_dogbody', function () { var c = new T.CapsuleGeometry(0.14, 0.42, 3, 8); c.rotateX(Math.PI / 2); return c; });
    var tail = new T.Group(), by = lying ? 0.17 : 0.5, hy = lying ? 0.2 : 0.68;
    mesh(bodyG, M1, 0, by, 0, b).scale.set(1, lying ? 0.8 : 1, 1);
    var hd = mesh(sphereG(0.12, 9, 7), M1, 0, hy, -0.4, b); mesh(rboxG(0.1, 0.09, 0.16, 0.025), dk, 0, hy - 0.03, -0.53, b);
    box(b, 0.06, 0.1, 0.04, dk, -0.09, hy + 0.1, -0.38); box(b, 0.06, 0.1, 0.04, dk, 0.09, hy + 0.1, -0.38);
    if (lying) { box(b, 0.07, 0.07, 0.2, M1, -0.1, 0.05, -0.5); box(b, 0.07, 0.07, 0.2, M1, 0.1, 0.05, -0.5); mesh(sphereG(0.13, 8, 6), M1, 0.15, 0.13, 0.15, b).scale.set(0.8, 1, 1.2); tail.position.set(0, 0.14, 0.34); tail.rotation.x = 1.3; }
    else {
      [[-0.09, -0.22], [0.09, -0.22], [-0.09, 0.22], [0.09, 0.22]].forEach(function (q) { mesh(cylG(0.035, 0.03, 0.36, 6), M1, q[0], 0.18, q[1], b); });
      tail.position.set(0, 0.56, 0.34); tail.rotation.x = 0.7;
    }
    mesh(cylG(0.025, 0.015, 0.3, 6), M1, 0, -0.15, 0, tail); b.add(tail);
    g.userData.tail = tail; g.userData.lying = lying;
    return g;
  };

  S.eatery = function (seed) {
    var g = new T.Group(), b = pav(g), steel = std('#d7dbe0', { r: 0.2, m: 1 }), vr = sv(seed, 0) < 0.5;
    var sign = vr ? signTex('x_udupi', 768, 192, '#7a1d12', '#ffe9a8', 'ಉಡುಪಿ ಉಪಾಹಾರ', 'UDUPI UPAHARA', '#ffcf40') : signTex('x_darshini', 768, 192, '#1e5a3a', '#fff7e0', 'ದರ್ಶಿನಿ', 'DARSHINI', '#ffcf40');
    decal(g, sign, 3.6, 0.9, -0.06, 3.5, 0, -Math.PI / 2, true);
    var aw = box(b, 1.5, 0.06, 3.6, std(pick(AWN, sv(seed, 1)), { r: 0.8, side: true }), -0.7, 2.7, 0); aw.rotation.z = 0.25;
    box(b, 0.7, 0.95, 3.0, steel, -1.0, 0.48, 0); box(b, 0.8, 0.05, 3.1, std('#8d9196', { r: 0.4, m: 0.6 }), -1.0, 0.98, 0);
    box(b, 0.5, 0.45, 1.6, GLASS, -0.85, 1.25, -0.5); mesh(cylG(0.28, 0.28, 0.3, 14), steel, -0.9, 1.15, 1.0, b); mesh(cylG(0.2, 0.2, 0.25, 12), steel, -0.9, 1.4, 1.0, b);
    box(b, 0.3, 0.3, 0.3, std('#e8d9b5', { r: 0.8 }), -1.2, 1.15, 0.9);
    person(b, { x: -0.3, z: 0.4, ry: -Math.PI / 2, shirt: '#f4f0e6', pants: '#2c2f36', skin: pick(SKIN, sv(seed, 2)), armX: 0.9 });
    var n = 3 + Math.floor(sv(seed, 3) * 3);
    for (var i = 0; i < n; i++) person(b, { x: -1.75 + (i % 2) * 0.12, z: -1.1 + i * 0.8, ry: -Math.PI / 2 + (sv(seed, i + 4) - 0.5) * 0.4, shirt: pick(SHIRTS, sv(seed, i + 8)), pants: pick(['#2c2f36', '#4a4f5a', '#3a4a60', '#5a4a3a'], sv(seed, i + 12)), skin: pick(SKIN, sv(seed, i + 16)), armX: 0.15 });
    return g;
  };

  S.police = function () {
    var g = new T.Group(), b = pav(g), cx = -1.3, khaki = '#b9a56a';
    mesh(cylG(0.65, 0.7, 0.3, 16), std('#e8e8e2', { r: 0.7 }), cx, 0.15, 0, b); mesh(G('x_ring', function () { return new T.TorusGeometry(0.64, 0.025, 5, 18); }), std('#d12b2b', { r: 0.5 }), cx, 0.31, 0, b).rotation.x = Math.PI / 2;
    var p = person(b, { x: cx, y: 0.3, ry: Math.PI / 2, shirt: khaki, pants: '#a99660', skin: pick(SKIN, 0.4), armX: 0.1 }), tor = p.userData.torso;
    tor.remove(tor.children[2]);
    mesh(cylG(0.14, 0.13, 0.08, 12), std('#f4f4f0', { r: 0.7 }), 0, 1.7, 0, p); box(p, 0.2, 0.02, 0.1, BLACK, 0, 1.65, -0.12);
    box(p, 0.4, 0.06, 0.26, std('#4a3b2a', { r: 0.6 }), 0, 0.84, 0);
    var arm = new T.Group(); arm.position.set(0.26, 0.54, 0); arm.rotation.z = 1.57; tor.add(arm);
    box(arm, 0.1, 0.5, 0.12, std(khaki, { r: 0.85 }), 0, -0.25, 0); box(arm, 0.11, 0.14, 0.13, std('#f4f4f0', { r: 0.7 }), 0, -0.57, 0);
    mesh(cylG(0.03, 0.03, 2.7, 6), BLACK, cx + 0.62, 1.65, 0, b); box(b, 0.7, 0.05, 0.05, BLACK, cx + 0.3, 2.9, 0);
    mesh(G('x_pumb', function () { return new T.ConeGeometry(1.45, 0.45, 12, 1, true); }), std('#f2efe6', { r: 0.8, side: true }), cx, 3.05, 0, b);
    mesh(cylG(0.05, 0.05, 0.12, 6), std('#d12b2b', { r: 0.5 }), cx, 3.3, 0, b, true);
    g.userData.arm = arm;
    return g;
  };

  /* ---------- lane closure ---------- */
  S.barricade = function (lenM, widthM) {
    var g = new T.Group(), len = lenM || 12, w = widthM || 3.4, hw = w / 2, d = new T.Object3D(), i, im;
    var stripe = tx('x_bstripe', 128, 64, function (c) {
      c.fillStyle = '#f2c21c'; c.fillRect(0, 0, 128, 64); c.fillStyle = '#18181a';
      for (var k = -2; k < 8; k++) { c.beginPath(); c.moveTo(k * 24, 64); c.lineTo(k * 24 + 12, 64); c.lineTo(k * 24 + 36, 0); c.lineTo(k * 24 + 24, 0); c.fill(); }
    });
    var cp = []; for (var z = -len / 2; z <= len / 2 + 0.01; z += 1.6) { cp.push([-hw + 0.1, z]); cp.push([hw - 0.1, z]); }
    for (var x = -hw + 0.9; x < hw - 0.5; x += 0.9) cp.push([x, len / 2 - 0.1]);
    var cones = new T.InstancedMesh(G('x_cone', function () { return new T.ConeGeometry(0.15, 0.7, 10).translate(0, 0.35, 0); }), std('#ff6a1a', { r: 0.6 }), cp.length);
    var bands = new T.InstancedMesh(G('x_cband', function () { return new T.CylinderGeometry(0.068, 0.095, 0.12, 10).translate(0, 0.36, 0); }), std('#f4f4f0', { r: 0.6 }), cp.length);
    var bases = new T.InstancedMesh(G('x_cbase', function () { return new T.BoxGeometry(0.4, 0.03, 0.4).translate(0, 0.015, 0); }), std('#ff6a1a', { r: 0.7 }), cp.length);
    cp.forEach(function (q, k) { d.position.set(q[0], 0, q[1]); d.updateMatrix(); cones.setMatrixAt(k, d.matrix); bands.setMatrixAt(k, d.matrix); bases.setMatrixAt(k, d.matrix); });
    [cones, bands, bases].forEach(function (m) { m.frustumCulled = false; m.castShadow = true; g.add(m); });
    var n = Math.max(1, Math.floor(len / 2.3)), pm = [], step = len / n;
    for (i = 0; i < n; i++) { pm.push([-hw + 0.45, -len / 2 + step * (i + 0.5)]); pm.push([hw - 0.45, -len / 2 + step * (i + 0.5)]); }
    var pm2 = std('#ffffff', { r: 0.6, map: stripe });
    var panels = new T.InstancedMesh(G('x_bpanel', function () { return new T.BoxGeometry(0.05, 0.4, step > 2.2 ? 2.0 : step * 0.88).translate(0, 0.75, 0); }), pm2, pm.length);
    var posts = new T.InstancedMesh(G('x_bpost', function () { return new T.BoxGeometry(0.06, 0.55, 0.06).translate(0, 0.28, 0); }), std('#5f656c', { r: 0.5, m: 0.6 }), pm.length * 2);
    pm.forEach(function (q, k) {
      d.position.set(q[0], 0, q[1]); d.updateMatrix(); panels.setMatrixAt(k, d.matrix);
      d.position.set(q[0], 0, q[1] - 0.8); d.updateMatrix(); posts.setMatrixAt(k * 2, d.matrix);
      d.position.set(q[0], 0, q[1] + 0.8); d.updateMatrix(); posts.setMatrixAt(k * 2 + 1, d.matrix);
    });
    [panels, posts].forEach(function (m) { m.frustumCulled = false; m.castShadow = true; g.add(m); });
    /* trench and earth */
    mesh(G('x_trench', function () { var p = new T.PlaneGeometry(1, 1); p.rotateX(-Math.PI / 2); return p; }), std('#1b1713', { r: 1 }), 0, 0.025, -len * 0.12, g, true).scale.set(w * 0.55, 1, len * 0.4);
    [[-0.4, -len * 0.3, 1.0], [0.5, -len * 0.02, 0.8], [-0.2, len * 0.22, 0.6]].forEach(function (q, k) {
      var m = mesh(G('x_dirt', function () { return new T.IcosahedronGeometry(1, 1); }), std(k % 2 ? '#7a5a3a' : '#8a6a46', { r: 1, flat: true }), q[0] * w * 0.3, 0.2 * q[2], q[1], g);
      m.scale.set(w * 0.2 * q[2], 0.5 * q[2], len * 0.07 * q[2]);
    });
    /* sign with lamp at the near (+Z) end */
    var sz = len / 2 + 0.5, sg = tx('x_wip', 768, 512, function (c) {
      c.fillStyle = '#ffb81c'; c.fillRect(0, 0, 768, 512); c.strokeStyle = '#111'; c.lineWidth = 14; c.strokeRect(14, 14, 740, 484);
      txt(c, 'WORK IN PROGRESS', 384, 100, 78, '#111', 700); txt(c, 'ಕಾಮಗಾರಿ ಪ್ರಗತಿಯಲ್ಲಿದೆ', 384, 220, 80, '#111', 700); txt(c, 'DIVERT', 270, 380, 100, '#c0150c', 400);
      c.fillStyle = '#111'; c.beginPath(); c.moveTo(500, 350); c.lineTo(600, 350); c.lineTo(600, 310); c.lineTo(690, 390); c.lineTo(600, 470); c.lineTo(600, 430); c.lineTo(500, 430); c.fill();
    });
    [-0.75, 0.75].forEach(function (s) { mesh(cylG(0.035, 0.035, 1.9, 6), std('#5f656c', { r: 0.5, m: 0.6 }), s, 0.95, sz, g); });
    box(g, 1.8, 1.2, 0.04, std('#2a2c30', { r: 0.6 }), 0, 1.4, sz - 0.03); decal(g, sg, 1.74, 1.16, 0, 1.4, sz, 0);
    var amber = std('#ffb020', { r: 0.3, e: '#ffa010', ei: 1.0 }); amber.userData.noFade = true;
    var lm = mesh(sphereG(0.12, 8, 6), amber, 0, 2.15, sz, g, true), gl = glow(g, 'lamp', 1.3, 0, 2.15, sz + 0.05);
    g.userData.blink = [lm, gl]; g.userData.len = len;
    return g;
  };

  /* ---------- hoardings ---------- */
  var FILMS = [['ಮಹಾ ಸಂಗ್ರಾಮ', 'MAHA SANGRAMA'], ['ಗಂಡುಗಲಿ ಗರುಡ', 'GANDUGALI GARUDA'], ['ಹುಲಿ ಹೆಜ್ಜೆ', 'HULI HEJJE'], ['ಪ್ರೇಮದ ಪಯಣ', 'PREMADA PAYANA']];
  var FPAL = [['#7a1020', '#ff7a18', '#ffd23a'], ['#0b2a5a', '#38c6ff', '#e8f6ff'], ['#2a0b4a', '#ff4fa0', '#ffe0f0'], ['#0c3b2a', '#ffd23a', '#fff3b0']];
  function silhouette(c, x, y, r, col) {
    c.fillStyle = col; c.beginPath(); c.arc(x, y - r * 1.5, r * 0.62, 0, 7); c.fill();
    c.beginPath(); c.moveTo(x - r * 1.6, y + r * 1.6); c.quadraticCurveTo(x - r * 1.5, y - r * 0.5, x, y - r * 0.7); c.quadraticCurveTo(x + r * 1.5, y - r * 0.5, x + r * 1.6, y + r * 1.6); c.fill();
  }
  function filmTex(v) {
    return tx('x_film' + v, 1024, 512, function (c, w, h) {
      var p = FPAL[v], gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, p[0]); gr.addColorStop(1, '#0a0a10'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,.09)'; for (var i = 0; i < 12; i++) { c.beginPath(); c.moveTo(w / 2, h * 1.1); c.lineTo(i * w / 11 - 60, 0); c.lineTo(i * w / 11 + 20, 0); c.fill(); }
      var rg = c.createRadialGradient(w / 2, h * 0.5, 10, w / 2, h * 0.5, 360); rg.addColorStop(0, p[1]); rg.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = rg; c.fillRect(0, 0, w, h);
      silhouette(c, 240, 330, 120, 'rgba(10,8,12,.88)'); silhouette(c, 780, 340, 110, 'rgba(25,12,20,.82)'); silhouette(c, 512, 400, 70, 'rgba(10,8,12,.7)');
      txtO(c, FILMS[v][0], 512, 90, 110, p[2], '#000', 940); txtO(c, FILMS[v][1], 512, 190, 66, '#ffffff', '#000', 940);
      c.fillStyle = 'rgba(0,0,0,.65)'; c.fillRect(0, 440, w, 72); txt(c, 'ಈ ಶುಕ್ರವಾರ · THIS FRIDAY', 512, 478, 44, p[2], 900);
    });
  }
  function flexTex(v) {
    return tx('x_flex' + v, 1024, 512, function (c, w, h) {
      var cols = [['#ff9933', '#1e8a4c', '#1f5fa8'], ['#1f5fa8', '#ff9933', '#1e8a4c'], ['#1e8a4c', '#1f5fa8', '#ff9933']][v], name = ['ANNA', 'BOSS', 'DADA'][v];
      c.fillStyle = cols[0]; c.fillRect(0, 0, w, h); c.fillStyle = cols[1]; c.fillRect(0, 380, w, 132); c.fillStyle = cols[2]; c.fillRect(600, 0, 424, 380);
      c.fillStyle = 'rgba(255,255,255,.15)'; for (var i = 0; i < 9; i++) { c.beginPath(); c.arc(60 + i * 120, 450, 40, 0, 7); c.fill(); }
      txtO(c, 'ಹುಟ್ಟುಹಬ್ಬದ ಶುಭಾಶಯಗಳು', 300, 110, 62, '#ffffff', '#111', 560); txtO(c, 'HAPPY BIRTHDAY ' + name, 300, 215, 58, '#fff2a0', '#111', 560);
      txt(c, 'ಅಭಿಮಾನಿಗಳ ಬಳಗ · FANS ASSOCIATION', 512, 450, 46, '#ffffff', 960);
      [[810, 190, 130, '#f6e3c4'], [680, 80, 56, '#e8f0ff'], [940, 80, 56, '#ffe8e0'], [680, 300, 56, '#e8ffe8'], [940, 300, 56, '#fff6d0']].forEach(function (q, k) {
        c.save(); c.beginPath(); c.arc(q[0], q[1], q[2], 0, 7); c.clip(); c.fillStyle = q[3]; c.fillRect(q[0] - q[2], q[1] - q[2], q[2] * 2, q[2] * 2);
        silhouette(c, q[0], q[1] + q[2] * 0.45, q[2] * 0.42, ['#3a2a22', '#2a2a3a', '#3a2230', '#22332a', '#3a3322'][k]); c.restore();
        c.strokeStyle = '#fff'; c.lineWidth = 7; c.beginPath(); c.arc(q[0], q[1], q[2], 0, 7); c.stroke();
      });
      c.fillStyle = '#fff'; c.fillRect(0, 372, w, 8);
    });
  }
  var SHOPADS = [
    ['#8e1a4a', '#ffd9a8', 'ರೇಷ್ಮೆ ಸೀರೆ', 'SILK SAREES 50% OFF', '#ffcf40'],
    ['#14213d', '#ffd23a', 'ಚಿನ್ನಾಭರಣ', 'GOLD JEWELLERS', '#ffffff'],
    ['#4a2a14', '#fff0d0', 'ಫಿಲ್ಟರ್ ಕಾಫಿ', 'FILTER COFFEE', '#e8a050'],
    ['#0b5a6a', '#ffffff', 'ಮೊಬೈಲ್ ಮೇಳ', 'MOBILE MELA  SALE', '#ffe14a']
  ];
  function shopTex(v) {
    return tx('x_shop' + v, 1024, 512, function (c, w, h) {
      var a = SHOPADS[v], gr = c.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, a[0]); gr.addColorStop(1, '#000000'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.strokeStyle = a[4]; c.lineWidth = 12; c.strokeRect(16, 16, w - 32, h - 32);
      for (var i = 0; i < 14; i++) { c.fillStyle = 'rgba(255,255,255,.07)'; c.beginPath(); c.arc(80 + i * 70, 60 + (i % 3) * 20, 30, 0, 7); c.fill(); }
      txtO(c, a[2], 512, 190, 150, a[1], '#000', 920); txtO(c, a[3], 512, 340, 80, a[4], '#000', 920);
      c.fillStyle = a[4]; c.fillRect(120, 420, 784, 8);
    });
  }
  S.hoarding = function (kind, seed) {
    var g = new T.Group(), steel = std('#6c727a', { r: 0.45, m: 0.7 }), dark = std('#2d3036', { r: 0.6 }), tex;
    if (kind === 'film') tex = filmTex(Math.floor(sv(seed, 0) * 4) % 4); else if (kind === 'flex') tex = flexTex(Math.floor(sv(seed, 0) * 3) % 3); else tex = shopTex(Math.floor(sv(seed, 0) * 4) % 4);
    [-2.6, 2.6].forEach(function (z) { mesh(cylG(0.12, 0.14, 9.2, 10), steel, -0.4, 4.6, z, g); });
    box(g, 0.18, 4.3, 8.3, dark, -0.42, 7.0, 0);
    decal(g, tex, 8, 4, -0.525, 7.0, 0, -Math.PI / 2, false);
    box(g, 0.9, 0.08, 8.2, steel, -0.15, 4.9, 0); box(g, 0.05, 0.5, 8.2, steel, -0.6, 5.2, 0);
    [-2.8, 0, 2.8].forEach(function (z) { box(g, 0.9, 0.06, 0.06, steel, -0.85, 9.15, z); box(g, 0.28, 0.14, 0.2, LM.lamp, -1.3, 9.08, z); });
    return g;
  };

  /* ---------- festive ---------- */
  var flagMat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), ropeMat = new T.LineBasicMaterial({ color: '#3a2a1c' });
  S.bunting = function (spanM) {
    var span = spanM || 14, key = 'x_bunt' + span.toFixed(1), ys = [6.5, 6.65, 6.4], zs = [0, 1.8, 3.6];
    var fg = G(key + 'f', function () {
      var pos = [], col = [], n = Math.max(6, Math.round(span / 0.4)), sag = 0.5 + span * 0.02, s, i, c1 = new T.Color('#d62828'), c2 = new T.Color('#f4c430');
      function pt(t, s2) { return [-t * span, ys[s2] - sag * 4 * t * (1 - t)]; }
      for (s = 0; s < 3; s++) for (i = 0; i < n; i++) {
        var a = pt((i + 0.12) / n, s), b = pt((i + 0.88) / n, s), m = pt((i + 0.5) / n, s), c = i % 2 ? c1 : c2;
        pos.push(a[0], a[1], zs[s], b[0], b[1], zs[s], m[0], m[1] - 0.45, zs[s]); for (var k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
      }
      var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(col, 3)); geo.computeVertexNormals(); return geo;
    });
    var rg = G(key + 'r', function () {
      var pos = [], sag = 0.5 + span * 0.02, s, i, n = 14;
      for (s = 0; s < 3; s++) for (i = 0; i < n; i++) { var t0 = i / n, t1 = (i + 1) / n; pos.push(-t0 * span, ys[s] - sag * 4 * t0 * (1 - t0), zs[s], -t1 * span, ys[s] - sag * 4 * t1 * (1 - t1), zs[s]); }
      var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); return geo;
    });
    var g = new T.Group(), fm = new T.Mesh(fg, flagMat), ln = new T.LineSegments(rg, ropeMat);
    fm.frustumCulled = false; ln.frustumCulled = false; g.add(fm); g.add(ln);
    return g;
  };

  X.lightsMat = X.lightsMat || new T.MeshStandardMaterial({ color: '#ffe2a0', emissive: '#ffb347', emissiveIntensity: 1, roughness: 0.4 });
  X.lightsMat.userData.noFade = true;
  var wireMat = new T.LineBasicMaterial({ color: '#2a2622' });
  S.lights = function (widthM, heightM) {
    var w = widthM || 10, h = heightM || 9, g = new T.Group(), pts = [], wire = [], d = new T.Object3D();
    function seg(z0, y0, z1, y1) {
      var n = Math.max(1, Math.round(Math.hypot(z1 - z0, y1 - y0) / 0.45)), i;
      wire.push(0.25, y0, z0, 0.25, y1, z1);
      for (i = 0; i < n; i++) pts.push([z0 + (z1 - z0) * i / n, y0 + (y1 - y0) * i / n]);
    }
    var y0 = 0.5, hw = w / 2;
    seg(-hw, y0, -hw, h); seg(-hw, h, hw, h); seg(hw, h, hw, y0); seg(hw, y0, -hw, y0);
    if (h > 5) seg(-hw, 3.6, hw, 3.6);
    for (var z = -hw + 2.5; z < hw - 1; z += 2.5) seg(z, h, z, h * 0.45);
    var im = new T.InstancedMesh(G('x_bulb', function () { return new T.SphereGeometry(0.07, 6, 4); }), X.lightsMat, pts.length);
    pts.forEach(function (q, k) { d.position.set(0.25, q[1], q[0]); d.updateMatrix(); im.setMatrixAt(k, d.matrix); });
    im.frustumCulled = false; g.add(im);
    /* cached: blocks are dropped without dispose(), so a fresh geometry per block would never be freed */
    var geo = G('x_lwire' + w + ',' + h, function () { var q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(wire, 3)); return q; });
    var ln = new T.LineSegments(geo, wireMat); ln.frustumCulled = false; g.add(ln);
    [[-hw, h], [hw, h]].forEach(function (q) { glow(g, 'bulb', 1.1, 0.2, q[1], q[0]); });
    return g;
  };

  var petalMat = null;
  S.tabebuia = function (seed) {
    var g = new T.Group(), s = 0.85 + sv(seed, 0) * 0.5, bark = std('#6a5240', { r: 0.95, flat: true });
    g.scale.setScalar(s); g.rotation.y = sv(seed, 1) * 6.28;
    mesh(cylG(0.2, 0.32, 3.6, 8), bark, 0, 1.8, 0, g);
    [0, 2.1, 4.2].forEach(function (a) { var br = mesh(cylG(0.08, 0.14, 1.8, 6), bark, Math.cos(a) * 0.5, 3.9, Math.sin(a) * 0.5, g); br.rotation.z = Math.cos(a) * 0.6; br.rotation.x = -Math.sin(a) * 0.6; });
    var pinks = ['#f4a6c6', '#ee86b0', '#f7c0d6', '#e87aa6'];
    for (var k = 0; k < 6; k++) {
      var a2 = k * 1.1 + sv(seed, 2) * 3, r = k ? 1.5 : 2.2, m = mesh(G('x_tcanopy', function () { return new T.IcosahedronGeometry(1, 1); }), std(pinks[k % 4], { r: 0.9, flat: true }), Math.cos(a2) * (k ? 1.5 : 0), 4.5 + (k % 3) * 0.45, Math.sin(a2) * (k ? 1.5 : 0), g);
      m.scale.set(r, r * 0.7, r);
    }
    mesh(G('x_petals', function () { var c = new T.CircleGeometry(2.4, 14); c.rotateX(-Math.PI / 2); return c; }), petalMat || (petalMat = new T.MeshBasicMaterial({ color: '#f0a6c0', transparent: true, opacity: 0.55, depthWrite: false })), 0, 0.03, 0, g, true);
    return g;
  };

  Object.keys(V).forEach(function (k) { X.v[k] = V[k]; });
  Object.keys(S).forEach(function (k) { X.street[k] = S[k]; });
})();
