/* Bangalore Rush 3D: famous landmarks and structures (Three.js r149 classic build).
   Needs models.js first (window.R3M). Exports window.R3X.lm and window.R3X.struct (merged, never overwritten). */
(function () {
  'use strict';
  var T = THREE, M = window.R3M;
  if (!M || !M.h) return;
  var h = M.h, std = M.std, G = h.G, TX = h.TX, hsh = M.hsh, LAMP = M.LM.lamp, PI = Math.PI;
  var KN = '"Noto Sans Kannada", "Kannada Sangam MN", "Nirmala UI", sans-serif';
  var CLOTH = ['#c0392b', '#e67e22', '#f1c40f', '#16a085', '#2980b9', '#8e44ad', '#d35400', '#e84393', '#2c3e50', '#ecf0f1', '#27ae60', '#b03060'];
  var CONC = '#b5b0a6';

  /* ---------- small helpers ---------- */
  function bx(p, w, ht, d, mat, x, y, z) { return h.box(p, w, ht, d, mat, x, y, z); }
  function cy(p, rt, rb, ht, seg, mat, x, y, z) { return h.mesh(h.cylG(rt, rb, ht, seg), mat, x, y, z, p); }
  function dome(p, r, mat, x, y, z) {
    return h.mesh(G('xdome' + r, function () { return new T.SphereGeometry(r, 18, 10, 0, PI * 2, 0, PI / 2); }), mat, x, y, z, p);
  }
  function cone(p, r, ht, seg, mat, x, y, z) {   /* y = base of the cone */
    return h.mesh(G('xcone' + r + ',' + ht + ',' + seg, function () { return new T.ConeGeometry(r, ht, seg); }), mat, x, y + ht / 2, z, p);
  }
  function flat(p, w, d, mat, x, y, z) {          /* horizontal plane, w along x, d along z */
    var m = h.mesh(G('xpl' + w + ',' + d, function () { var q = new T.PlaneGeometry(w, d); q.rotateX(-PI / 2); return q; }), mat, x, y, z, p, true);
    m.receiveShadow = true; return m;
  }
  function inst(p, geo, mat, pts) {
    var im = new T.InstancedMesh(geo, mat, pts.length), d = new T.Object3D(), i, q;
    for (i = 0; i < pts.length; i++) {
      q = pts[i]; d.position.set(q[0], q[1], q[2]); d.rotation.set(0, q[3] || 0, 0); d.updateMatrix(); im.setMatrixAt(i, d.matrix);
    }
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; p.add(im); return im;
  }
  function pips(p, n, seed, x0, x1, z0, z1) {      /* cheap two-mesh people */
    for (var i = 0; i < n; i++) {
      var r = function (k) { return hsh(seed * 977 + i * 131 + k * 17); };
      var x = x0 + (x1 - x0) * r(1), z = z0 + (z1 - z0) * r(2);
      h.mesh(G('xpb', function () { return new T.CylinderGeometry(0.17, 0.23, 1.25, 8); }), std(h.pick(CLOTH, r(3)), { r: 0.85 }), x, 0.63, z, p);
      h.mesh(h.sphereG(0.12, 8, 6), std(h.pick(h.SKIN, r(4)), { r: 0.8 }), x, 1.38, z, p, true);
    }
  }
  var glassCache;
  function glassM() {
    return glassCache || (glassCache = new T.MeshStandardMaterial({ color: '#bfe6ef', roughness: 0.08, metalness: 0.25, transparent: true, opacity: 0.3, side: T.DoubleSide, depthWrite: false }));
  }
  /* bilingual / multi-line sign. face 'x' looks toward -X (the road in scenery frames), 'z' looks toward +Z. */
  function bboard(p, lines, bg, fg, w, ht, x, y, z, face, lit) {
    var key = 'xbb' + lines.join('|') + bg + fg + w + 'x' + ht;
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
    var q = new T.Mesh(G('xbp' + face + w + 'x' + ht, function () { var pl = new T.PlaneGeometry(w, ht); if (face === 'x') pl.rotateY(-PI / 2); return pl; }), m);
    q.position.set(x, y, z); p.add(q); return q;
  }
  function postBoard(p, lines, bg, fg, w, ht, x, y, z) {   /* sign on two posts, faces the road */
    var pole = std('#6f747b', { r: 0.45, m: 0.6 });
    bx(p, 0.12, y + ht / 2, 0.12, pole, x + 0.1, (y + ht / 2) / 2, z - w / 2 + 0.3);
    bx(p, 0.12, y + ht / 2, 0.12, pole, x + 0.1, (y + ht / 2) / 2, z + w / 2 - 0.3);
    return bboard(p, lines, bg, fg, w, ht, x - 0.02, y, z, 'x', false);
  }

  /* ---------- textures ---------- */
  function vidTex() {
    return TX('xvid', function () {
      return h.canvasTex(1024, 256, function (g, w, ht) {
        var i, x, r;
        g.fillStyle = '#9d978d'; g.fillRect(0, 0, w, ht);
        for (i = 0; i < 4000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.08)'; g.fillRect(Math.random() * w, Math.random() * ht, 2, 2); }
        g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, w, 6); g.fillRect(0, 118, w, 4); g.fillRect(0, 232, w, 5);
        g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 122, w, 3);
        for (r = 0; r < 2; r++) {
          var y = r ? 22 : 140;
          for (x = 30; x < w - 30; x += 46) {
            if (x > 360 && x < 660 && r === 1) continue;
            g.fillStyle = '#e3dccb'; g.fillRect(x - 3, y - 3, 30, 64);
            g.fillStyle = '#2d3943'; g.beginPath(); g.moveTo(x, y + 56); g.lineTo(x, y + 14); g.arc(x + 12, y + 14, 12, PI, 0); g.lineTo(x + 24, y + 56); g.fill();
            g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(x + 3, y + 16, 7, 38);
          }
        }
        g.fillStyle = 'rgba(214,186,110,.9)'; g.fillRect(0, 124, w, 4);
      });
    });
  }
  function palTex() {
    return TX('xpal', function () {
      return h.canvasTex(1024, 256, function (g, w, ht) {
        var i, x;
        g.fillStyle = '#a39c8c'; g.fillRect(0, 0, w, ht);
        g.strokeStyle = 'rgba(40,35,28,.28)'; g.lineWidth = 1.5;
        for (i = 0; i < 8; i++) { g.beginPath(); g.moveTo(0, 140 + i * 15); g.lineTo(w, 140 + i * 15); g.stroke(); }
        for (x = 0; x < w; x += 28) for (i = 0; i < 8; i++) { g.beginPath(); g.moveTo(x + (i % 2) * 14, 140 + i * 15); g.lineTo(x + (i % 2) * 14, 155 + i * 15); g.stroke(); }
        g.fillStyle = '#eadfc6'; g.fillRect(0, 0, w, 130);
        g.strokeStyle = '#4b3526'; g.lineWidth = 7;
        g.beginPath(); g.moveTo(0, 4); g.lineTo(w, 4); g.moveTo(0, 66); g.lineTo(w, 66); g.moveTo(0, 128); g.lineTo(w, 128); g.stroke();
        g.lineWidth = 5;
        for (x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x, 4); g.lineTo(x, 128); g.stroke(); }
        for (x = 0; x < w; x += 128) { g.beginPath(); g.moveTo(x, 66); g.lineTo(x + 64, 4); g.moveTo(x + 64, 66); g.lineTo(x + 128, 128); g.stroke(); }
        for (x = 96; x < w; x += 128) { g.fillStyle = '#2b3944'; g.fillRect(x - 15, 80, 30, 40); g.fillStyle = '#eadfc6'; g.fillRect(x - 1, 80, 2, 40); }
        for (x = 96; x < w; x += 128) {
          g.fillStyle = '#2d3943'; g.beginPath(); g.moveTo(x - 14, 232); g.lineTo(x - 14, 190); g.arc(x, 190, 14, PI, 0); g.lineTo(x + 14, 232); g.fill();
        }
      });
    });
  }

  /* ======================================================================== LANDMARKS */
  var lm = {
    vidhana: function (p, name) {
      var gr = std('#9b958b', { r: 0.9 }), gr2 = std('#b0a99d', { r: 0.85 }), roof = std('#8a847a', { r: 0.95 }), gold = std('#d9b04a', { r: 0.35, m: 0.8 });
      var fm = std('#ffffff', { r: 0.88, map: vidTex() }), i;
      h.block(p, gr2, 25, 1.2, 60, 4.2, 0, 0);
      h.block(p, [gr, fm, roof, gr, gr, gr], 22, 13, 56, 6, 1.2, 0);
      h.block(p, gr, 14, 2.2, 30, 10, 14.2, 0);
      h.block(p, gr2, 1.8, 2.4, 22, 4.4, 0, 0);                                       /* portico platform */
      for (i = 0; i < 6; i++) h.block(p, gr2, 4.4 - (0.4 + i * 0.67), 0.4 * (i + 1), 22, 0.4 + i * 0.67, 0, 0);   /* broad staircase */
      for (i = 0; i < 8; i++) cy(p, 0.5, 0.55, 8.6, 14, gr2, 5.1, 6.7, -9 + i * 2.571);
      h.block(p, gr, 2.6, 1.6, 23, 3.6, 11, 0); h.block(p, gr2, 2.2, 1.2, 19, 3.8, 12.6, 0); h.block(p, gr2, 2, 1, 13, 3.9, 13.8, 0);
      cy(p, 6.4, 6.4, 3.4, 20, gr2, 17, 18.1, 0);                                     /* drum */
      cy(p, 5.5, 5.8, 0.5, 20, gold, 17, 19.9, 0);
      dome(p, 5.2, std('#a5a095', { r: 0.7, m: 0.1 }), 17, 20.2, 0);
      cy(p, 0.9, 1.0, 3.2, 10, gr2, 17, 27, 0); cone(p, 1.0, 3.2, 10, gold, 17, 28.6, 0);
      cy(p, 0.05, 0.05, 4, 6, std('#cfcfcf', { r: 0.4, m: 0.7 }), 17, 33, 0);
      [-24, -12, 12, 24].forEach(function (z) {                                      /* pavilions with small domes */
        h.block(p, gr, 9, 16.2, 8.5, 5.8, 1.2, z); h.block(p, gold, 9.4, 0.4, 8.9, 5.6, 16.9, z);
        cy(p, 2.2, 2.3, 1.4, 12, gr2, 10.3, 18.3, z); dome(p, 2.5, gr2, 10.3, 19, z); cone(p, 0.25, 1.4, 6, gold, 10.3, 21.5, z);
      });
      flat(p, 4.4, 20, std('#4f8a43', { r: 1 }), 2.2, 0.04, 21); flat(p, 4.4, 20, std('#4f8a43', { r: 1 }), 2.2, 0.04, -21);
      M.scene.bush(p, 2.4, 14, 0.2); M.scene.bush(p, 2.4, -14, 0.6); h.tree(p, 3, 27, 0.4, false); h.tree(p, 3, -27, 0.7, true);
      postBoard(p, [name, 'ವಿಧಾನ ಸೌಧ'], '#4a3b2a', '#f4e8cf', 5, 1.3, 1.0, 1.9, -17);
      return 34;
    },

    glasshouse: function (p, name) {
      var wh = std('#f4f4ef', { r: 0.5, m: 0.2 }), gl = glassM(), i, cx = 17, R = 6;
      var barrel = G('xgbarrel', function () { var c = new T.CylinderGeometry(R, R, 26, 20, 1, true, PI / 2, PI); c.rotateX(PI / 2); return c; });
      var gable = G('xggable', function () { return new T.CircleGeometry(R, 20, 0, PI); });
      var rib = G('xgrib', function () { return new T.TorusGeometry(R, 0.09, 5, 20, PI); });
      var m1 = h.mesh(barrel, gl, cx, 3, 0, p, true);                                 /* main hall, along z */
      var m2 = h.mesh(barrel, gl, cx, 3, 0, p, true); m2.rotation.y = PI / 2;         /* cross arm, along x */
      [13, -13].forEach(function (z) { var g1 = h.mesh(gable, gl, cx, 3, z, p, true); });
      [13, -13].forEach(function (d) { var g2 = h.mesh(gable, gl, cx + d, 3, 0, p, true); g2.rotation.y = PI / 2; });
      bx(p, 12, 3, 26, gl, cx, 1.5, 0).castShadow = false; bx(p, 26, 3, 12, gl, cx, 1.5, 0).castShadow = false;
      bx(p, 12.4, 0.5, 26.4, wh, cx, 0.25, 0); bx(p, 26.4, 0.5, 12.4, wh, cx, 0.25, 0);
      for (i = -3; i <= 3; i++) { h.mesh(rib, wh, cx, 3, i * 4, p, true); var r2 = h.mesh(rib, wh, cx + i * 4, 3, 0, p, true); r2.rotation.y = PI / 2; }
      bx(p, 0.2, 0.2, 26, wh, cx, 9, 0); bx(p, 26, 0.2, 0.2, wh, cx, 9, 0);
      var posts = [];
      for (i = -12; i <= 12; i += 3) {
        if (Math.abs(i) > 6) { posts.push([cx - 6, 1.5, i]); posts.push([cx + 6, 1.5, i]); posts.push([cx + i, 1.5, -6]); posts.push([cx + i, 1.5, 6]); }
        else { posts.push([cx + i, 1.5, -13]); posts.push([cx + i, 1.5, 13]); posts.push([cx - 13, 1.5, i]); posts.push([cx + 13, 1.5, i]); }
      }
      inst(p, h.boxG(0.2, 3, 0.2), wh, posts);
      cy(p, 3.2, 3.4, 2.2, 8, gl, cx, 10.1, 0); cone(p, 3.8, 2.2, 8, wh, cx, 11.2, 0);   /* central lantern */
      cy(p, 0.06, 0.06, 1.6, 6, wh, cx, 14, 0);
      flat(p, 14, 40, std('#4f8a43', { r: 1 }), 5.5, 0.03, 0);
      flat(p, 14, 3, std('#cfc4a8', { r: 0.95 }), 5.5, 0.05, 0);
      var cols = ['#d8452b', '#f4c430', '#e84393', '#8e44ad', '#ff8a1f', '#f2f0ea'];
      for (i = 0; i < 6; i++) {
        var bz = (i < 3 ? -1 : 1) * (5.5 + (i % 3) * 5.5);
        cy(p, 1.5, 1.6, 0.25, 12, std('#7d5a3b', { r: 0.95 }), 3.5 + (i % 2) * 3.4, 0.13, bz);
        h.mesh(h.sphereG(1.25, 10, 6), std(cols[i], { r: 0.9 }), 3.5 + (i % 2) * 3.4, 0.2, bz, p, true).scale.y = 0.35;
      }
      h.tree(p, 5, -22, 0.2, false); h.tree(p, 5, 22, 0.5, true); h.tree(p, 32, -25, 0.8, false); h.tree(p, 32, 25, 0.3, true); h.tree(p, 38, 0, 0.6, false);
      M.scene.palm(p, 3, -17, 0.4); M.scene.palm(p, 3, 17, 0.7);
      postBoard(p, [name, 'ಲಾಲ್‌ಬಾಗ್ ಗಾಜಿನ ಮನೆ'], '#1e5a3c', '#ffffff', 5, 1.2, 1.0, 1.3, 11);
      return 24;
    },

    palace: function (p, name) {
      var st = std('#a39c8c', { r: 0.95 }), st2 = std('#8f8878', { r: 0.95 }), roofc = std('#5b4a3f', { r: 0.8, flat: true }), fl = std('#8c8576', { r: 0.95 });
      var fm = std('#ffffff', { r: 0.9, map: palTex() }), i, mer = [], a;
      h.block(p, [st, fm, fl, st, st, st], 12, 10, 44, 10, 0, 0);
      for (i = -21.65; i <= 21.7; i += 1.55) { mer.push([10.35, 10.4, i]); mer.push([21.65, 10.4, i]); }
      for (i = 11.9; i <= 20.2; i += 1.55) { mer.push([i, 10.4, -21.65]); mer.push([i, 10.4, 21.65]); }
      inst(p, h.boxG(0.7, 0.8, 0.7), st, mer);
      [-22, 22].forEach(function (z) {                                                /* crenellated round towers */
        cy(p, 3.2, 3.4, 15, 14, st2, 11, 7.5, z); cy(p, 3.5, 3.4, 0.6, 14, st2, 11, 15.2, z);
        var ring = []; for (a = 0; a < 12; a++) ring.push([11 + Math.cos(a / 12 * PI * 2) * 3.2, 16, z + Math.sin(a / 12 * PI * 2) * 3.2]);
        inst(p, h.boxG(0.7, 0.8, 0.7), st2, ring);
      });
      h.block(p, [st2, st2, fl, st2, st2, st2], 7, 20, 7, 9.5, 0, 9);                 /* tall square tower */
      var tm = []; for (i = 0; i < 5; i++) { tm.push([9.8 + i * 1.5, 20.4, 5.7]); tm.push([9.8 + i * 1.5, 20.4, 12.3]); if (i > 0 && i < 4) { tm.push([9.8, 20.4, 5.7 + i * 1.6]); tm.push([16.2, 20.4, 5.7 + i * 1.6]); } }
      inst(p, h.boxG(0.7, 0.8, 0.7), st2, tm);
      [[10, 5.7], [16, 12.3]].forEach(function (q) { cy(p, 0.9, 0.9, 5, 8, st2, q[0], 22.5, q[1]); cone(p, 1.3, 3, 8, roofc, q[0], 25, q[1]); });
      [-16, -4, 4, 16].forEach(function (z) { cy(p, 1.1, 1.1, 14, 8, st2, 10.3, 7, z); cone(p, 1.7, 4.5, 8, roofc, 10.3, 14, z); });
      h.block(p, [st, fm, fl, st, st, st], 4, 7.5, 9, 6.2, 0, 0);                     /* entrance porch */
      bx(p, 0.1, 3.6, 2.6, std('#1e2428', { r: 0.7 }), 6.15, 1.8, 0);
      var arch = cy(p, 1.3, 1.3, 0.1, 12, std('#1e2428', { r: 0.7 }), 6.15, 3.6, 0); arch.rotation.z = PI / 2;
      var py = h.mesh(G('xpyr', function () { var c = new T.ConeGeometry(0.7071, 1, 4); c.rotateY(PI / 4); return c; }), roofc, 8.2, 9.0, 0, p); py.scale.set(4.4, 3, 9.4);
      flat(p, 10, 52, std('#4f8a43', { r: 1 }), 5.3, 0.03, 0); flat(p, 8, 5.4, std('#c9bfa8', { r: 0.95 }), 4.3, 0.05, 0);
      cy(p, 2.2, 2.3, 0.5, 16, st, 4.5, 0.25, 0); cy(p, 1.9, 1.9, 0.08, 14, std('#3a7f94', { r: 0.1, m: 0.5 }), 4.5, 0.52, 0); cy(p, 0.25, 0.3, 1.6, 8, st, 4.5, 1.1, 0);
      h.tree(p, 3, -17, 0.3, false); h.tree(p, 3, 17, 0.6, true); h.tree(p, 6, -26, 0.8, false); h.tree(p, 6, 26, 0.1, false);
      postBoard(p, [name, 'ಬೆಂಗಳೂರು ಅರಮನೆ'], '#5a3c26', '#f6ecd3', 4.8, 1.2, 1.0, 1.3, 12);
      return 27;
    },

    ubcity: function (p, name) {
      var f = h.facadeMat('tech', 0, 10, 1), f2 = h.facadeMat('tech', 0, 10, 2), c = std('#d6d2ca', { r: 0.7 }), roof = std('#5f6670', { r: 0.8 });
      var gold = std('#e0b04a', { r: 0.3, m: 0.9 }), i;
      h.block(p, [c, f2, c, c, f2, f2], 22, 12, 40, 3, 0, 0); h.block(p, c, 23, 0.8, 41, 2.7, 12, 0);   /* podium */
      bx(p, 5, 0.3, 14, std('#2a2c30', { r: 0.4, m: 0.6 }), 5.6, 4.6, 0);
      [-6.5, 6.5].forEach(function (z) { cy(p, 0.3, 0.3, 4.6, 8, h.CHROME, 3.3, 2.3, z); });
      h.block(p, [f, f, roof, roof, f, f], 16, 52, 18, 8, 12.8, -4);                  /* main tower */
      h.block(p, [f2, f2, roof, roof, f2, f2], 12, 40, 12, 14, 12.8, 14);             /* second tower */
      h.block(p, [f, f, gold, roof, f, f], 12, 7, 14, 10, 64.8, -4);                  /* crown: stepped top */
      h.block(p, gold, 12.6, 0.5, 14.6, 9.7, 71.8, -4);
      for (i = 0; i < 4; i++) {
        var fin = bx(p, 0.5, 9, 3, gold, 12.5 + (i % 2) * 5, 77, -4 + (i < 2 ? -3 : 3)); fin.rotation.z = (i % 2 ? -1 : 1) * 0.12;
      }
      bx(p, 6, 0.5, 8, LAMP, 16, 72.3, -4); cy(p, 0.12, 0.2, 9, 6, gold, 16, 77.3, -4);
      h.block(p, [f2, f2, gold, roof, f2, f2], 12.6, 1, 12.6, 13.7, 52.8, 14); bx(p, 7, 0.4, 7, LAMP, 20, 54, 14);
      h.board(p, name, '#111418', '#e8c773', 12, 1.6, 2.86, 9.3, 0, null, true);
      M.scene.palm(p, 1.6, -15, 0.3); M.scene.palm(p, 1.6, 15, 0.8);
      return 22;
    },

    krmarket: function (p, name) {
      var wood = std('#6b5238', { r: 0.9 }), tarps = ['#2f6f9f', '#d8742a', '#2d8a5b', '#e5484d', '#f2f0ea', '#2f6f9f'];
      var fcol = ['#ff9d1c', '#d61f3a', '#f6f3ea', '#ffd21a', '#ff7a18', '#e84393'], si = 0, row, k, j;
      var poleP = [];
      h.block(p, [std('#c9b79c', { r: 0.9 }), h.facadeMat('shop', 1, 2, 3), std('#7d7a72', { r: 0.95 }), std('#c9b79c', { r: 0.9 }), std('#c9b79c', { r: 0.9 }), std('#c9b79c', { r: 0.9 })], 10, 7, 38, 18, 0, 0);
      for (row = 0; row < 2; row++) for (k = 0; k < 3; k++) {
        var sx = 4 + row * 6.5, sz = -10 + k * 10 + row * 2, tc = std(tarps[si % tarps.length], { r: 0.85, side: true });
        bx(p, 2.4, 0.9, 5.2, wood, sx, 0.45, sz);
        var cn = bx(p, 3.8, 0.08, 6, tc, sx + 0.1, 2.75, sz); cn.rotation.z = 0.17; cn.castShadow = false;
        poleP.push([sx - 1.7, 1.3, sz - 2.8], [sx - 1.7, 1.3, sz + 2.8], [sx + 1.6, 1.4, sz - 2.8], [sx + 1.6, 1.4, sz + 2.8]);
        for (j = 0; j < 3; j++) {
          var hp = h.mesh(h.sphereG(0.62, 10, 7), std(fcol[(si * 2 + j) % 6], { r: 0.95 }), sx, 0.95, sz - 1.7 + j * 1.7, p, true); hp.scale.set(1.1, 0.55, 1.05);
        }
        var gar = cy(p, 0.07, 0.07, 5.4, 6, std(fcol[(si + 1) % 6], { r: 0.9 }), sx - 1.5, 2.15, sz); gar.rotation.x = PI / 2;
        si++;
      }
      inst(p, h.cylG(0.05, 0.05, 2.6, 6), std('#8a8f96', { r: 0.5, m: 0.6 }), poleP).scale.set(1, 1.1, 1);
      for (j = 0; j < 3; j++) {                                                       /* loose heaps on the ground */
        var gh = h.mesh(h.sphereG(0.9, 10, 7), std(fcol[(j * 2) % 6], { r: 0.95 }), 1.8, 0.3, -15 + j * 14, p, true); gh.scale.set(1.2, 0.5, 1.4);
      }
      pips(p, 15, 7, 1.5, 12, -17, 17);
      h.board(p, name, '#6b2d2d', '#ffe9b0', 8, 1.2, 17.9, 6, 0, null, true);
      bboard(p, ['ಕೆ.ಆರ್. ಮಾರುಕಟ್ಟೆ'], '#6b2d2d', '#ffe9b0', 8, 1.2, 17.9, 4.6, 0, 'x', true);
      return 21;
    },

    busstand: function (p, name) {
      var cc = std('#9a9a98', { r: 0.95 }), roofm = std('#58626e', { r: 0.6, m: 0.3 }), yel = std('#f2c21c', { r: 0.6 }), i;
      var cols = ['#b3262c', '#1f5fa8', '#c9ced6', '#b3262c', '#1f5fa8', '#c9ced6', '#b3262c'], lbl = ['KBS-335E', 'G-4', 'KIA-7', 'MF-1', 'V-500K', '201-R', 'S-9'];
      var axle = G('xaxle', function () { var c = new T.CylinderGeometry(0.5, 0.5, 2.7, 14); c.rotateX(PI / 2); return c; }), tire = std('#18191b', { r: 0.92 });
      bx(p, 22, 0.25, 62, cc, 13, 0.125, 0);
      bx(p, 20, 0.35, 62, roofm, 14, 5.9, 0); bx(p, 0.4, 0.6, 62, yel, 4.05, 5.7, 0); bx(p, 0.4, 0.6, 62, yel, 23.95, 5.7, 0);
      var colP = []; for (i = 0; i < 9; i++) { colP.push([3.4, 3, -28 + i * 7], [24, 3, -28 + i * 7]); }
      inst(p, h.boxG(0.35, 5.7, 0.35), std('#7c838c', { r: 0.5, m: 0.6 }), colP);
      for (i = 0; i < 7; i++) {
        var z = -21 + i * 7, bc = std(cols[i], { r: 0.55, m: 0.2 });
        bx(p, 10.5, 2.7, 2.6, bc, 14.2, 1.85, z);
        bx(p, 10.56, 0.95, 2.64, h.GLASS, 14.2, 2.45, z);
        h.mesh(G('xbusb', function () { var q = new T.PlaneGeometry(1.6, 0.34); q.rotateY(-PI / 2); return q; }), std('#ffffff', { r: 0.6, map: M.tex.busBoard(lbl[i]), e: '#ffffff', ei: 0.35 }), 8.93, 3.45, z, p, true);
        h.mesh(axle, tire, 11.2, 0.5, z, p); h.mesh(axle, tire, 17.4, 0.5, z, p);
      }
      pips(p, 12, 3, 3.8, 7.6, -27, 27);
      var lamps = []; for (i = 0; i < 6; i++) lamps.push([8, 5.65, -25 + i * 10]);
      inst(p, h.boxG(1.2, 0.1, 0.3), LAMP, lamps);
      bboard(p, [name, 'ಕೆಂಪೇಗೌಡ ಬಸ್ ನಿಲ್ದಾಣ'], '#1a3a6b', '#ffffff', 16, 2, 3.9, 7.4, 0, 'x', true);
      bx(p, 0.3, 1.2, 0.3, std('#7c838c', { r: 0.5, m: 0.6 }), 4.0, 6.5, -6); bx(p, 0.3, 1.2, 0.3, std('#7c838c', { r: 0.5, m: 0.6 }), 4.0, 6.5, 6);
      return 31;
    },

    techpark: function (p, name) {
      var wh = std('#e8eaee', { r: 0.4, m: 0.3 }), asph = std('#3b3c40', { r: 0.9 }), lawn = std('#4f8a43', { r: 1 }), i;
      var f = h.facadeMat('tech', 0, 10, 0), f2 = h.facadeMat('tech', 0, 10, 1), roof = std('#5f6670', { r: 0.8 });
      flat(p, 40, 11, asph, 22, 0.02, 0);
      [-6, 6].forEach(function (z) { bx(p, 1.6, 6.5, 1.6, wh, 4, 3.25, z); });
      bx(p, 1.6, 1.8, 14, wh, 4, 6.7, 0); bx(p, 1.9, 0.3, 14.6, std('#2f6f9f', { r: 0.5 }), 4, 7.75, 0);
      bboard(p, [name, 'ಐಟಿ ಪಾರ್ಕ್'], '#12315a', '#ffffff', 12, 1.5, 3.14, 6.7, 0, 'x', true);
      bx(p, 2.6, 2.6, 2.6, wh, 6, 1.3, 8.5); bx(p, 0.05, 1.1, 2.0, h.GLASS, 4.68, 1.7, 8.5); bx(p, 3.4, 0.2, 3.4, std('#2f6f9f', { r: 0.5 }), 6, 2.7, 8.5);
      bx(p, 0.3, 1, 0.3, std('#2a2c30', { r: 0.6 }), 6, 0.5, -3.6);
      var boom = bx(p, 0.12, 0.12, 4, std('#d83a2f', { r: 0.6 }), 6, 1.1, -1.6); boom.rotation.x = 0;
      flat(p, 34, 2.6, lawn, 21, 0.12, 0); bx(p, 34, 0.2, 0.25, std('#bdb7ab', { r: 0.9 }), 21, 0.1, -1.4); bx(p, 34, 0.2, 0.25, std('#bdb7ab', { r: 0.9 }), 21, 0.1, 1.4);
      for (i = 0; i < 5; i++) { M.scene.palm(p, 8 + i * 6.5, (i % 2 ? 0.6 : -0.6), hsh(i + 3)); }
      for (i = 0; i < 4; i++) M.scene.bush(p, 11 + i * 6.5, 0, hsh(i * 2 + 1));
      h.block(p, [f, f, roof, roof, f, f], 16, 40, 16, 18, 0, -17);
      h.block(p, [f2, f2, roof, roof, f2, f2], 14, 52, 16, 18, 0, 17);
      h.block(p, [f2, f2, roof, roof, f2, f2], 14, 30, 14, 38, 0, -15);
      h.block(p, [h.GLASS, h.GLASS, roof, roof, h.GLASS, h.GLASS], 5, 3, 16, 21, 22, 0);   /* sky bridge over the entrance road */
      bx(p, 0.4, 0.4, 6, LAMP, 22, 25.2, -19); bx(p, 0.4, 0.4, 6, LAMP, 22, 25.2, 19);
      h.tree(p, 3, -18, 0.4, false); h.tree(p, 3, 18, 0.7, true); h.tree(p, 3, -28, 0.2, false);
      return 26;
    },

    airport: function (p, name) {
      var gr = '#1e6b3c', steel = std('#8a8f96', { r: 0.4, m: 0.7 }), wh = std('#e6e6e0', { r: 0.6 }), i;
      [-10.8, 10.8].forEach(function (z) { bx(p, 0.8, 9, 0.8, steel, 1.0, 4.5, z); bx(p, 1.4, 0.4, 1.4, std(CONC, { r: 0.9 }), 1.0, 0.2, z); });
      bx(p, 0.35, 0.35, 22, steel, 0.55, 9.1, 0); bx(p, 0.35, 0.35, 22, steel, 0.55, 5.8, 0);
      bboard(p, ['KEMPEGOWDA INTERNATIONAL AIRPORT ✈', 'ಕೆಂಪೇಗೌಡ ಅಂತರರಾಷ್ಟ್ರೀಯ ವಿಮಾನ ನಿಲ್ದಾಣ'], gr, '#ffffff', 20, 3.4, 0.35, 7.5, 0, 'x', true);
      var lp = []; for (i = -2; i <= 2; i++) lp.push([0.0, 9.5, i * 4.5]);
      inst(p, h.boxG(0.5, 0.18, 0.7), LAMP, lp);
      for (i = 0; i < 6; i++) { var z = -30 + i * 12; if (Math.abs(z) < 14) z += z < 0 ? -7 : 7; M.scene.palm(p, 3.6, z, hsh(i + 9)); }
      var rd = std('#e5484d', { r: 0.5 });                                            /* parked-plane tail sculpture */
      var tail = h.mesh(G('xtail', function () {
        var s = new T.Shape(); s.moveTo(0, 0); s.lineTo(7, 0); s.lineTo(4.2, 11); s.lineTo(1.8, 11); s.lineTo(0, 0);
        var g = new T.ExtrudeGeometry(s, { depth: 0.8, bevelEnabled: false }); g.translate(-3.5, 0, -0.4); g.rotateY(PI / 2); return g;
      }), wh, 26, 3, -21, p);
      var sw = h.mesh(G('xtail2', function () {
        var s = new T.Shape(); s.moveTo(0.8, 5.2); s.lineTo(5.6, 5.2); s.lineTo(4.9, 8.2); s.lineTo(1.9, 8.2); s.lineTo(0.8, 5.2);
        var g = new T.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: false }); g.translate(-3.5, 0, -0.45); g.rotateY(PI / 2); return g;
      }), rd, 26, 3, -21, p);
      var fus = h.mesh(G('xfus', function () { var c = new T.CylinderGeometry(0.9, 2.1, 12, 14); c.rotateX(PI / 2); return c; }), wh, 26, 3.4, -21, p); fus.rotation.x = 0.06;
      bx(p, 3, 3, 1.2, std(CONC, { r: 0.9 }), 26, 1.5, -24); bx(p, 3, 3, 1.2, std(CONC, { r: 0.9 }), 26, 1.5, -18);
      cy(p, 1.6, 2.2, 34, 12, wh, 54, 17, 16); cy(p, 4.4, 3.2, 3.4, 12, h.GLASS, 54, 35.7, 16); cy(p, 4.8, 4.8, 0.5, 12, wh, 54, 37.6, 16);
      cy(p, 0.1, 0.1, 6, 6, steel, 54, 41, 16); bx(p, 0.5, 0.5, 0.5, LAMP, 54, 44.2, 16);
      return 28;
    }
  };

  /* ======================================================================== STRUCTURES */
  function ramp(p, cx, cz, R, s, arc, ht, conc) {
    var deck = G('xrampd' + R + ',' + arc, function () { var g = new T.TorusGeometry(R, 3.5, 8, Math.ceil(arc * 14) + 6, arc); g.rotateX(PI / 2); g.scale(1, 0.22, 1); return g; });
    var m = h.mesh(deck, conc, cx, ht, cz, p); m.rotation.y = -s;
    [R + 3.3, R - 3.3].forEach(function (rr) {
      var g = G('xrampr' + rr + ',' + arc, function () { var q = new T.TorusGeometry(rr, 0.2, 5, Math.ceil(arc * 14) + 6, arc); q.rotateX(PI / 2); return q; });
      var r2 = h.mesh(g, conc, cx, ht + 1.3, cz, p, true); r2.rotation.y = -s;
    });
    var n = 5, i, a;
    for (i = 0; i < n; i++) {
      a = s + arc * (i + 0.5) / n;
      h.mesh(h.cylG(0.8, 0.95, ht - 0.8, 10), conc, cx + Math.cos(a) * R, (ht - 0.8) / 2, cz + Math.sin(a) * R, p);
    }
  }
  function miniCar(p, x, y, z, col, ry) {
    var g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry || 0; p.add(g);
    bx(g, 1.8, 0.7, 4.2, std(col, { r: 0.4, m: 0.3 }), 0, 0.55, 0); bx(g, 1.55, 0.6, 2.2, h.GLASS, 0, 1.15, -0.1);
    bx(g, 1.84, 0.2, 4.2, h.BLACK, 0, 0.2, 0);
  }
  var purple = null;
  function pur() { return purple || (purple = std('#6b2d7a', { r: 0.5 })); }

  var struct = {
    countdown: function () {
      var g = new T.Group();
      h.box(g, 0.5, 0.35, 0.14, h.BLACK, 0, 0, 0); h.box(g, 0.56, 0.04, 0.22, h.BLACK, 0, 0.2, 0.05);
      var cv = document.createElement('canvas'); cv.width = 160; cv.height = 112;
      var ctx = cv.getContext('2d'), tex = new T.CanvasTexture(cv); tex.encoding = T.sRGBEncoding;
      var face = new T.Mesh(new T.PlaneGeometry(0.45, 0.315), new T.MeshBasicMaterial({ map: tex, toneMapped: false }));
      face.position.z = 0.072; g.add(face);
      var SEG = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
      function digit(x, y, w, ht, d, col) {
        var t = 10, mid = ht / 2, S = {
          a: [x + t, y, w - 2 * t, t], d: [x + t, y + ht - t, w - 2 * t, t], g: [x + t, y + mid - t / 2, w - 2 * t, t],
          f: [x, y + 3, t, mid - 3], b: [x + w - t, y + 3, t, mid - 3], e: [x, y + mid, t, mid - 3], c: [x + w - t, y + mid, t, mid - 3]
        }, k, on = d == null ? '' : SEG[d];
        for (k in S) {
          ctx.globalAlpha = on.indexOf(k) >= 0 ? 1 : 0.07; ctx.fillStyle = col; ctx.fillRect(S[k][0], S[k][1], S[k][2], S[k][3]);
        }
        ctx.globalAlpha = 1;
      }
      g.userData.tex = tex;
      g.set = function (n, color) {
        var col = color || '#ff2a1a';
        ctx.fillStyle = '#050505'; ctx.fillRect(0, 0, 160, 112);
        if (n == null || n < 0) { digit(20, 12, 56, 88, null, col); digit(84, 12, 56, 88, null, col); }
        else {
          n = Math.min(99, Math.floor(n));
          digit(20, 12, 56, 88, n >= 10 ? Math.floor(n / 10) : null, col); digit(84, 12, 56, 88, n % 10, col);
        }
        tex.needsUpdate = true;
      };
      g.set(-1);
      return { group: g, set: g.set };
    },

    metroSpan: function (lenM) {
      var g = new T.Group(), con = std('#bdb7ab', { r: 0.9 });
      cy(g, 0.85, 0.95, 9.2, 14, con, 0.8, 4.6, 0);                                     /* pillar */
      bx(g, 5.6, 1.1, 2.4, con, -1.0, 9.75, 0); bx(g, 5.6, 0.5, 2.6, con, -1.0, 9.35, 0);   /* pier cap */
      bx(g, 8.5, 1.4, lenM, con, -2.75, 10.8, 0);                                       /* deck: x -7 .. 1.5, top at 11.5 */
      bx(g, 0.1, 0.4, lenM, pur(), -7.03, 10.9, 0); bx(g, 0.1, 0.4, lenM, pur(), 1.53, 10.9, 0);
      bx(g, 0.25, 1.1, lenM, con, -6.85, 12.05, 0); bx(g, 0.25, 1.1, lenM, con, 1.35, 12.05, 0);
      bx(g, 3.6, 0.12, lenM, std('#4a4a4c', { r: 0.95 }), -2.75, 11.55, 0);
      bx(g, 0.1, 0.12, lenM, std('#9aa0a8', { r: 0.4, m: 0.7 }), -3.5, 11.67, 0); bx(g, 0.1, 0.12, lenM, std('#9aa0a8', { r: 0.4, m: 0.7 }), -2.0, 11.67, 0);
      h.mesh(G('xml', function () { var q = new T.PlaneGeometry(0.9, 0.3); q.rotateX(PI / 2); return q; }), LAMP, -4.5, 9.98, 0, g, true);
      h.glow(g, 'lamp', 1.8, -4.5, 9.7, 0);
      g.userData.deckTop = 11.55;
      return g;
    },

    train: function () {
      var g = new T.Group(), body = std('#d5d9de', { r: 0.35, m: 0.55 }), win = std('#1f2c38', { r: 0.1, m: 0.5 }), skirt = std('#3a3d44', { r: 0.6 });
      var bd = h.rboxG(2.9, 3.2, 19.4, 0.3), i, z, cz;
      for (i = 0; i < 3; i++) {
        cz = (i - 1) * 19.8;
        h.mesh(bd, body, 0, 2.05, cz, g);
        [-1, 1].forEach(function (s) {
          bx(g, 0.05, 0.5, 19.1, pur(), s * 1.47, 1.2, cz); bx(g, 0.05, 1.0, 17.4, win, s * 1.47, 2.5, cz);
        });
        bx(g, 2.2, 0.4, 14, std('#c3c8ce', { r: 0.5, m: 0.4 }), 0, 3.8, cz); bx(g, 2.6, 0.5, 18, skirt, 0, 0.5, cz);
      }
      [-1, 1].forEach(function (s) {
        z = s * 29.75;
        bx(g, 2.2, 1.1, 0.06, win, 0, 2.7, z); bx(g, 2.9, 0.5, 0.05, pur(), 0, 1.2, z);
        bx(g, 0.4, 0.2, 0.08, s < 0 ? LAMP : M.LM.tail, -0.8, 1.7, z); bx(g, 0.4, 0.2, 0.08, s < 0 ? LAMP : M.LM.tail, 0.8, 1.7, z);
      });
      g.position.y = 0;
      return g;
    },

    underpass: function (roadWidthM) {
      var g = new T.Group(), hw = roadWidthM / 2, wx = hw + 2.8, con = std('#8d8b86', { r: 0.95 }), con2 = std('#a7a49d', { r: 0.9 }), i, s;
      [-1, 1].forEach(function (sg) {
        bx(g, 0.6, 4.5, 70, con, sg * wx, 2.25, 0); bx(g, 0.9, 0.3, 70, con2, sg * wx, 4.65, 0); bx(g, 0.12, 0.9, 70, std('#6f747b', { r: 0.4, m: 0.7 }), sg * (wx + 0.2), 5.3, 0);
        for (i = 0; i < 4; i++) {
          var z = -24 + i * 16;
          h.mesh(G('xwl', function () { var q = new T.BoxGeometry(0.15, 0.2, 0.9); return q; }), LAMP, sg * (wx - 0.38), 3.4, z, g, true);
          h.glow(g, 'lamp', 1.4, sg * (wx - 0.55), 3.3, z);
          bx(g, 0.5, 4.2, 0.4, con2, sg * (wx - 0.5), 2.1, z + 8);
        }
      });
      var bw = wx + 5;
      bx(g, bw * 2, 1, 10, con2, 0, 5, 0);                                               /* overhead road bridge */
      bx(g, bw * 2, 0.15, 10, std('#3b3c40', { r: 0.9 }), 0, 5.55, 0);
      bx(g, bw * 2, 0.9, 0.3, con2, 0, 6, -4.85); bx(g, bw * 2, 0.9, 0.3, con2, 0, 6, 4.85);
      bx(g, 0.5, 0.5, 10, con, wx, 4.4, 0); bx(g, 0.5, 0.5, 10, con, -wx, 4.4, 0);
      miniCar(g, -wx + 1, 5.6, 2.2, '#c0392b', PI / 2); miniCar(g, wx - 2, 5.6, -2.2, '#2f6f9f', -PI / 2);
      var wm = new T.MeshStandardMaterial({ color: '#16303a', roughness: 0.04, metalness: 0.7, transparent: true, opacity: 0.88 });
      var water = new T.Mesh(G('xuw' + roadWidthM, function () { var q = new T.PlaneGeometry(roadWidthM, 60); q.rotateX(-PI / 2); return q; }), wm);
      water.position.set(0, 0.05, 0); water.receiveShadow = true; water.visible = false; g.add(water);
      g.userData.water = water;
      return g;
    },

    silkboard: function (roadWidthM) {
      var g = new T.Group(), hw = roadWidthM / 2, px = hw + 2.6, con = std('#bdb7ab', { r: 0.9 }), con2 = std('#a9a398', { r: 0.9 });
      [-1, 1].forEach(function (sg) {
        [-2.8, 2.8].forEach(function (z) { bx(g, 1.9, 15.2, 1.9, con, sg * px, 7.6, z); });
        bx(g, 3.2, 1.3, 8.8, con, sg * px, 15.5, 0);
      });
      var ex = hw + 12;
      bx(g, ex * 2, 1.2, 10, con, 0, 8, 0); bx(g, ex * 2, 0.08, 9.8, std('#3b3c40', { r: 0.9 }), 0, 8.64, 0);
      bx(g, ex * 2, 1.0, 0.3, con2, 0, 9.2, -4.85); bx(g, ex * 2, 1.0, 0.3, con2, 0, 9.2, 4.85);
      [-1, 1].forEach(function (sg) {
        var r = bx(g, 22, 1.2, 10, con, sg * (ex + 10.4), 4, 0); r.rotation.z = -sg * 0.364;
      });
      var ux = hw + 22;
      bx(g, ux * 2, 1.4, 7, con, 0, 16.4, 0);                                            /* metro deck */
      bx(g, ux * 2, 0.4, 0.1, pur(), 0, 16.3, 3.53); bx(g, ux * 2, 0.4, 0.1, pur(), 0, 16.3, -3.53);
      bx(g, ux * 2, 1.0, 0.25, con2, 0, 17.6, 3.2); bx(g, ux * 2, 1.0, 0.25, con2, 0, 17.6, -3.2);
      bx(g, ux * 2, 0.12, 3.2, std('#4a4a4c', { r: 0.95 }), 0, 17.16, 0);
      [-1, 1].forEach(function (sg) { cy(g, 1.1, 1.3, 15.6, 14, con, sg * (ux - 1), 7.8, 0); });
      bboard(g, ['SILK BOARD JUNCTION · ಸಿಲ್ಕ್ ಬೋರ್ಡ್'], '#1e6b3c', '#ffffff', 14, 1.7, 0, 9.0, 5.1, 'z', true);
      var lp = []; for (var i = -2; i <= 2; i++) lp.push([i * 5, 7.3, 4.5]);
      inst(g, h.boxG(0.9, 0.1, 0.4), LAMP, lp);
      return g;
    },

    hebbal: function () {
      var g = new T.Group(), conc = std(CONC, { r: 0.9 });
      ramp(g, 32, -26, 24, PI, 1.3, 8, conc);
      ramp(g, 32, 26, 24, PI - 1.3, 1.3, 9, conc);
      ramp(g, 22, 0, 12, -1.0, 2.0, 10, conc);
      postBoard(g, ['HEBBAL FLYOVER · ಹೆಬ್ಬಾಳ ಮೇಲ್ಸೇತುವೆ'], '#1e6b3c', '#ffffff', 9, 1.3, 2.4, 1.6, 0);
      return g;
    }
  };

  /* hebbal is a scenery piece: also usable as a landmark-style builder (p, name) -> span */
  var hebbalGroup = struct.hebbal;
  struct.hebbal = function (p) {
    var g = hebbalGroup();
    if (p && p.add) { while (g.children.length) p.add(g.children[0]); return 48; }
    g.userData.span = 48; return g;
  };

  window.R3X = window.R3X || {};
  window.R3X.lm = Object.assign(window.R3X.lm || {}, lm);
  window.R3X.struct = Object.assign(window.R3X.struct || {}, struct);
})();
