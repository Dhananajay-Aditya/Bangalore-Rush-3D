/* Bangalore Rush 3D: heritage landmarks of Bengaluru (Three.js r149 classic build).
   Needs models.js first (window.R3M) and loads after models-landmarks.js; merges its builders into window.R3X.lm.
   Every builder is function (p, name): the road is on -X with the pavement edge near x=0, buildings extend toward +x,
   y is up from the ground (y=0) and z runs along the road. Each returns its half-length along z in metres.
   Geometry and texture cache keys here all start with 'hz' so they never collide with the other model files. */
(function () {
  'use strict';
  var T = THREE, M = window.R3M;
  if (!M || !M.h) return;
  var h = M.h, std = M.std, G = h.G, TX = h.TX, hsh = M.hsh, PI = Math.PI, LAMP = M.LM.lamp;
  var KN = '"Noto Sans Kannada", "Kannada Sangam MN", "Nirmala UI", sans-serif', SERIF = 'Georgia, "Times New Roman", serif';
  var CLOTH = ['#c0392b', '#e67e22', '#f1c40f', '#16a085', '#2980b9', '#8e44ad', '#d35400', '#e84393', '#2c3e50', '#ecf0f1', '#27ae60', '#b03060'];
  var LAWN = '#4f8a43';

  /* ---------- small helpers (copied from models-landmarks.js, cache keys renamed) ---------- */
  function bx(p, w, ht, d, mat, x, y, z) { return h.box(p, w, ht, d, mat, x, y, z); }
  function blk(p, mats, sx, sy, sz, x, y, z) { return h.block(p, mats, sx, sy, sz, x, y, z); }   /* spans x..x+sx, y..y+sy, centred on z */
  function cy(p, rt, rb, ht, seg, mat, x, y, z) { return h.mesh(h.cylG(rt, rb, ht, seg), mat, x, y, z, p); }
  function cone(p, r, ht, seg, mat, x, y, z) {   /* y = base of the cone */
    return h.mesh(G('hzcone' + r + ',' + ht + ',' + seg, function () { return new T.ConeGeometry(r, ht, seg); }), mat, x, y + ht / 2, z, p);
  }
  function flat(p, w, d, mat, x, y, z) {          /* horizontal plane, w along x, d along z */
    var m = h.mesh(G('hzpl' + w + ',' + d, function () { var q = new T.PlaneGeometry(w, d); q.rotateX(-PI / 2); return q; }), mat, x, y, z, p, true);
    m.receiveShadow = true; return m;
  }
  function disc(p, r, mat, x, y, z) {
    var m = h.mesh(G('hzdisc' + r, function () { var q = new T.CircleGeometry(r, 40); q.rotateX(-PI / 2); return q; }), mat, x, y, z, p, true);
    m.receiveShadow = true; return m;
  }
  function xplane(p, w, ht, mat, x, y, z) {       /* vertical plane facing the road (-X), w along z */
    return h.mesh(G('hzxp' + w + ',' + ht, function () { var q = new T.PlaneGeometry(w, ht); q.rotateY(-PI / 2); return q; }), mat, x, y, z, p);
  }
  function inst(p, geo, mat, pts) {
    var im = new T.InstancedMesh(geo, mat, pts.length), d = new T.Object3D(), i, q;
    for (i = 0; i < pts.length; i++) {
      q = pts[i]; d.position.set(q[0], q[1], q[2]); d.rotation.set(0, q[3] || 0, 0); d.updateMatrix(); im.setMatrixAt(i, d.matrix);
    }
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; p.add(im); return im;
  }
  function pips(p, n, seed, x0, x1, z0, z1, y0) {  /* cheap two-mesh people; y0 lifts them onto a floor */
    y0 = y0 || 0;
    for (var i = 0; i < n; i++) {
      var r = function (k) { return hsh(seed * 977 + i * 131 + k * 17); };
      var x = x0 + (x1 - x0) * r(1), z = z0 + (z1 - z0) * r(2);
      h.mesh(G('hzpb', function () { return new T.CylinderGeometry(0.17, 0.23, 1.25, 8); }), std(h.pick(CLOTH, r(3)), { r: 0.85 }), x, y0 + 0.63, z, p);
      h.mesh(h.sphereG(0.12, 8, 6), std(h.pick(h.SKIN, r(4)), { r: 0.8 }), x, y0 + 1.38, z, p, true);
    }
  }
  /* bilingual sign. face 'x' looks toward -X (the road), 'z' looks toward +Z */
  function bboard(p, lines, bg, fg, w, ht, x, y, z, face, lit) {
    var key = 'hzbb' + lines.join('|') + bg + fg + w + 'x' + ht;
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
    var q = new T.Mesh(G('hzbp' + face + w + 'x' + ht, function () { var pl = new T.PlaneGeometry(w, ht); if (face === 'x') pl.rotateY(-PI / 2); return pl; }), m);
    q.position.set(x, y, z); p.add(q); return q;
  }
  function postBoard(p, lines, bg, fg, w, ht, x, y, z) {   /* sign on two posts, faces the road */
    var pole = std('#6f747b', { r: 0.45, m: 0.6 });
    bx(p, 0.12, y + ht / 2, 0.12, pole, x + 0.1, (y + ht / 2) / 2, z - w / 2 + 0.3);
    bx(p, 0.12, y + ht / 2, 0.12, pole, x + 0.1, (y + ht / 2) / 2, z + w / 2 - 0.3);
    return bboard(p, lines, bg, fg, w, ht, x - 0.02, y, z, 'x', false);
  }

  /* ---------- merged models: many primitives in one geometry, coloured per vertex (one draw call) ---------- */
  var vcCache = {}, cutCache = {};
  function vcM(r, side) {
    var k = r + '|' + !!side;
    return vcCache[k] || (vcCache[k] = new T.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: r, side: side ? T.DoubleSide : T.FrontSide }));
  }
  /* cut-out material for railings, arcades and screens drawn on transparent canvases */
  function cutM(tex, r) {
    var k = tex.uuid + '|' + (r || 0.8);
    return cutCache[k] || (cutCache[k] = new T.MeshStandardMaterial({ color: '#ffffff', map: tex, alphaTest: 0.5, side: T.DoubleSide, roughness: r || 0.8 }));
  }
  function mergeG(key, build) {
    return G(key, function () {
      var parts = build(), pos = [], nor = [], uv = [], col = [], c = new T.Color(), i, j;
      for (j = 0; j < parts.length; j++) {
        var g0 = parts[j][0], g = g0.index ? g0.toNonIndexed() : g0, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
        c.set(parts[j][1]);
        for (i = 0; i < P.count; i++) {
          pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i));
          uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); col.push(c.r, c.g, c.b);
        }
        if (g !== g0) g.dispose(); g0.dispose();
      }
      var out = new T.BufferGeometry();
      out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      out.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      out.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      out.computeBoundingSphere();
      return out;
    });
  }
  /* one part of a merged model: scale, turn about y, then move */
  function pt(g, col, x, y, z, sx, sy, sz, ry) {
    if (sx != null) g.scale(sx, sy == null ? sx : sy, sz == null ? sx : sz);
    if (ry) g.rotateY(ry);
    g.translate(x || 0, y || 0, z || 0);
    return [g, col];
  }
  function B(w, ht, d) { return new T.BoxGeometry(w, ht, d); }
  function C(rt, rb, ht, seg, open) { return new T.CylinderGeometry(rt, rb, ht, seg || 10, 1, !!open); }
  function S(r, ws, hs) { return new T.SphereGeometry(r, ws || 10, hs || 8); }
  function K(r, ht, seg) { return new T.ConeGeometry(r, ht, seg || 8); }

  /* ---------- architectural geometry ---------- */
  function mkTri(w, ht, d) {   /* triangle w wide (x) and ht high, extruded d along z and centred on it */
    var s = new T.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, ht);
    var g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return g;
  }
  function pedG(w, ht, d) { return G('hzped' + w + ',' + ht + ',' + d, function () { var g = mkTri(w, ht, d); g.rotateY(PI / 2); return g; }); }   /* pediment: w along z, d deep along x */
  function gabG(w, ht, d) { return G('hzgab' + w + ',' + ht + ',' + d, function () { return mkTri(w, ht, d); }); }                              /* gable roof: w across x, ridge along z */
  function hipG(w, d, ht) {    /* hipped roof on a w (x) by d (z) rectangle with d >= w, base at y=0, centred */
    return G('hzhip' + w + ',' + d + ',' + ht, function () {
      var a = w / 2, b = d / 2, r = Math.max(0, b - a), A = [-a, 0, -b], B2 = [a, 0, -b], Cc = [a, 0, b], D = [-a, 0, b], R1 = [0, ht, -r], R2 = [0, ht, r], v = [];
      [[A, D, R2], [A, R2, R1], [Cc, B2, R1], [Cc, R1, R2], [B2, A, R1], [D, Cc, R2]].forEach(function (t) {
        v.push(t[0][0], t[0][1], t[0][2], t[1][0], t[1][1], t[1][2], t[2][0], t[2][1], t[2][2]);
      });
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
      g.setAttribute('uv', new T.BufferAttribute(new Float32Array(v.length / 3 * 2), 2));
      g.computeVertexNormals(); return g;
    });
  }
  function stairsG(n, run, rise, wd) {   /* flight of n steps climbing toward +x from x=0, wd wide along z */
    return G('hzst' + n + ',' + run + ',' + rise + ',' + wd, function () {
      var s = new T.Shape(), i; s.moveTo(0, 0);
      for (i = 0; i < n; i++) { s.lineTo(i * run, (i + 1) * rise); s.lineTo((i + 1) * run, (i + 1) * rise); }
      s.lineTo(n * run, 0);
      var g = new T.ExtrudeGeometry(s, { depth: wd, bevelEnabled: false }); g.translate(0, 0, -wd / 2); return g;
    });
  }
  /* two-centred (pointed) arch of half-span a springing at ys; R = a gives a round arch. Points run left to right over the apex. */
  function archPts(a, ys, R, n) {
    var c = R - a, top = Math.atan2(Math.sqrt(R * R - c * c), -c), q = [], i, t;
    for (i = 0; i <= n; i++) { t = PI + (top - PI) * i / n; q.push([c + R * Math.cos(t), ys + R * Math.sin(t)]); }
    for (i = 1; i <= n; i++) { t = (PI - top) * (1 - i / n); q.push([-c + R * Math.cos(t), ys + R * Math.sin(t)]); }
    return q;
  }
  /* classical column with its base at y=0: 'ionic' or 'tuscan'; c is the shaft colour, t the base and capital */
  function colG(kind, ht, r, c, t) {
    return mergeG('hzcol' + kind + ht + ',' + r + c + t, function () {
      var e = Math.max(1, r / 0.4), q = [];
      if (kind === 'ionic') {
        q.push(pt(B(2.4 * r, 0.25 * e, 2.4 * r), t, 0, 0.125 * e, 0));
        q.push(pt(C(1.15 * r, 1.2 * r, 0.2 * e, 10), t, 0, 0.35 * e, 0));
        q.push(pt(C(0.86 * r, r, ht - 1.0 * e, 10, true), c, 0, 0.45 * e + (ht - 1.0 * e) / 2, 0));
        q.push(pt(C(1.05 * r, 0.9 * r, 0.16 * e, 10), t, 0, ht - 0.47 * e, 0));
        q.push(pt(B(2.0 * r, 0.2 * e, 1.9 * r), t, 0, ht - 0.26 * e, 0));
        [-1, 1].forEach(function (s) { var v = C(0.34 * r, 0.34 * r, 2.0 * r, 8); v.rotateZ(PI / 2); q.push(pt(v, t, 0, ht - 0.3 * e, s * 0.95 * r)); });
        q.push(pt(B(2.4 * r, 0.14 * e, 2.4 * r), t, 0, ht - 0.07 * e, 0));
      } else {
        q.push(pt(B(2.3 * r, 0.3 * e, 2.3 * r), t, 0, 0.15 * e, 0));
        q.push(pt(C(1.1 * r, 1.15 * r, 0.22 * e, 10), t, 0, 0.41 * e, 0));
        q.push(pt(C(0.86 * r, r, ht - 1.02 * e, 10, true), c, 0, 0.52 * e + (ht - 1.02 * e) / 2, 0));
        q.push(pt(C(1.12 * r, 0.88 * r, 0.25 * e, 10), t, 0, ht - 0.375 * e, 0));
        q.push(pt(B(2.3 * r, 0.25 * e, 2.3 * r), t, 0, ht - 0.125 * e, 0));
      }
      return q;
    });
  }

  /* ---------- canvas drawing helpers ---------- */
  function rng(seed) { var s = (Math.abs(seed | 0) * 7919 + 12345) % 2147483647 || 1; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
  function grain(g, W, H, n, a, seed) {
    var r = rng(seed || 3), i;
    for (i = 0; i < n; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,' + (a * r()).toFixed(3) + ')' : 'rgba(0,0,0,' + (a * r()).toFixed(3) + ')'; g.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2); }
  }
  function mix(a, b, t) { return '#' + new T.Color(a).lerp(new T.Color(b), t).getHexString(); }
  /* coursed stone blocks that tile seamlessly; bh is the course height in pixels */
  function masonry(g, W, H, bh, seed, c0, c1, mortar) {
    var r = rng(seed), y = 0, x, end, bw, rh;
    g.fillStyle = mortar; g.fillRect(0, 0, W, H);
    while (y < H - 1) {
      rh = bh * (0.75 + r() * 0.5); if (H - (y + rh) < bh * 0.5) rh = H - y;
      x = r() * bh * 1.5; end = x + W;
      while (x < end - 1) {
        bw = Math.min(end - x, bh * (1.2 + r() * 1.6)); if (end - x - bw < bh * 0.6) bw = end - x;
        g.fillStyle = mix(c0, c1, r());
        g.fillRect(x + 1.5, y + 1.5, bw - 3, rh - 3); g.fillRect(x + 1.5 - W, y + 1.5, bw - 3, rh - 3);
        x += bw;
      }
      y += rh;
    }
  }
  /* framed rectangular window: x,y top-left of the glass; lv > 0 draws louvres */
  function winR(g, x, y, w, ht, f, fc, gc, lv) {
    g.fillStyle = fc; g.fillRect(x - f, y - f, w + 2 * f, ht + 2 * f);
    g.fillStyle = gc; g.fillRect(x, y, w, ht);
    if (lv) {
      g.fillStyle = 'rgba(0,0,0,.28)'; for (var yy = y + lv; yy < y + ht; yy += lv) g.fillRect(x, yy, w, Math.max(1, lv * 0.35));
      g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x + w / 2 - 1, y, 2, ht);
    } else { g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x + w * 0.1, y + ht * 0.05, w * 0.22, ht * 0.85); }
  }
  function archP(g, cx, ys, yb, w) { g.beginPath(); g.moveTo(cx - w / 2, yb); g.lineTo(cx - w / 2, ys); g.arc(cx, ys, w / 2, PI, 2 * PI); g.lineTo(cx + w / 2, yb); g.closePath(); }
  /* round-arched window or door springing at ys (canvas y) with its sill at yb; key adds a keystone */
  function winA(g, cx, ys, yb, w, f, fc, gc, key) {
    var i, a;
    g.fillStyle = fc; archP(g, cx, ys, yb + f, w + 2 * f); g.fill();
    g.fillStyle = gc; archP(g, cx, ys, yb, w); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = Math.max(1, w * 0.04);
    g.beginPath(); for (i = 1; i < 4; i++) { a = PI + PI * i / 4; g.moveTo(cx, ys); g.lineTo(cx + Math.cos(a) * w / 2, ys + Math.sin(a) * w / 2); }
    g.moveTo(cx - w / 2, ys); g.lineTo(cx + w / 2, ys); g.stroke();
    if (key) {
      g.fillStyle = fc; g.beginPath();
      g.moveTo(cx - w * 0.13, ys - w / 2 - f * 1.7); g.lineTo(cx + w * 0.13, ys - w / 2 - f * 1.7);
      g.lineTo(cx + w * 0.08, ys - w / 2 + f * 0.5); g.lineTo(cx - w * 0.08, ys - w / 2 + f * 0.5); g.closePath(); g.fill();
    }
  }
  /* pointed arch filled in metre coordinates through the X(z), Y(y) mappers */
  function archFill(g, X, Y, a, ys, R) {
    var q = archPts(a, ys, R, 12), i;
    g.beginPath(); g.moveTo(X(-a), Y(0));
    for (i = 0; i < q.length; i++) g.lineTo(X(q[i][0]), Y(q[i][1]));
    g.lineTo(X(a), Y(0)); g.closePath(); g.fill();
  }
  /* cusped niche: canvas bottom yb, width w, height ht */
  function niche(g, cx, yb, w, ht, dark, rim) {
    var ys = yb - ht + w * 0.5, i, a;
    g.fillStyle = rim; archP(g, cx, ys - w * 0.08, yb + w * 0.06, w * 1.16); g.fill();
    g.fillStyle = dark; archP(g, cx, ys, yb, w); g.fill();
    g.fillStyle = rim;
    for (i = 1; i < 6; i++) { a = PI + PI * i / 6; g.beginPath(); g.arc(cx + Math.cos(a) * w * 0.5, ys + Math.sin(a) * w * 0.5, w * 0.09, 0, 2 * PI); g.fill(); }
  }
  function rosette(g, cx, cy0, r, c1, c2) {
    var i, a;
    g.fillStyle = c1;
    for (i = 0; i < 8; i++) { a = i * PI / 4; g.beginPath(); g.ellipse(cx + Math.cos(a) * r * 0.55, cy0 + Math.sin(a) * r * 0.55, r * 0.42, r * 0.2, a, 0, 2 * PI); g.fill(); }
    g.fillStyle = c2; g.beginPath(); g.arc(cx, cy0, r * 0.28, 0, 2 * PI); g.fill();
  }
  /* multifoil (cusped) arch opening rising from the baseline by */
  function lobed(g, cx, by, rx, ry, grow) {
    var n = 7, i, a, er = 0.76, lr = 0.24;
    g.beginPath(); g.ellipse(cx, by, rx * er + grow, ry * er + grow, 0, PI, 2 * PI); g.closePath(); g.fill();
    for (i = 0; i < n; i++) {
      a = PI + PI * (i + 0.5) / n;
      g.beginPath(); g.arc(cx + Math.cos(a) * rx * er, by + Math.sin(a) * ry * er, rx * lr * (i === 3 ? 0.8 : 1) + grow, 0, 2 * PI); g.fill();
    }
    g.beginPath(); g.moveTo(cx - 10 - grow, by - ry * er - rx * lr * 0.5); g.lineTo(cx, by - ry - grow - 4); g.lineTo(cx + 10 + grow, by - ry * er - rx * lr * 0.5); g.closePath(); g.fill();
  }

  /* ---------- shared textures ---------- */
  function balTex(rep, col) {                     /* balustrade: rails and vase balusters on a clear background */
    return TX('hzbal' + rep + (col || ''), function () {
      var t = h.canvasTex(256, 64, function (g, W, H) {
        var i, cx;
        g.fillStyle = col || '#f1ece0'; g.fillRect(0, 0, W, 10); g.fillRect(0, H - 9, W, 9);
        for (i = 0; i < 4; i++) {
          cx = 32 + i * 64;
          g.beginPath(); g.ellipse(cx, 36, 11, 13, 0, 0, 2 * PI); g.fill();
          g.fillRect(cx - 5, 10, 10, 46); g.fillRect(cx - 8, 10, 16, 6); g.fillRect(cx - 9, 48, 18, 8);
        }
      }, true);
      t.repeat.set(rep, 1); return t;
    });
  }
  function railTex(rep) {                         /* iron railing with spear tips */
    return TX('hzrail' + rep, function () {
      var t = h.canvasTex(128, 128, function (g, W) {
        var i, x;
        g.fillStyle = '#23262a'; g.fillRect(0, 14, W, 7); g.fillRect(0, 108, W, 8);
        for (i = 0; i < 4; i++) { x = 16 + i * 32; g.fillRect(x - 3, 6, 6, 116); g.beginPath(); g.moveTo(x - 6, 8); g.lineTo(x, 0); g.lineTo(x + 6, 8); g.closePath(); g.fill(); }
      }, true);
      t.repeat.set(rep, 1); return t;
    });
  }
  function jaliTex(rep) {                         /* teak lattice railing */
    return TX('hzjali' + rep, function () {
      var t = h.canvasTex(128, 64, function (g, W, H) {
        var i;
        g.strokeStyle = '#6b4429'; g.lineWidth = 5; g.beginPath();
        for (i = -2; i <= 4; i++) { g.moveTo(i * 32, 0); g.lineTo(i * 32 + 64, H); g.moveTo(i * 32 + 64, 0); g.lineTo(i * 32, H); }
        g.stroke();
        g.fillStyle = '#5a3620'; g.fillRect(0, 0, W, 9); g.fillRect(0, H - 8, W, 8);
      }, true);
      t.repeat.set(rep, 1); return t;
    });
  }
  function emblemTex(bg) {                        /* round crest for a tympanum */
    return TX('hzemb' + bg, function () {
      return h.canvasTex(256, 160, function (g, W, H) {
        var i, a;
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        g.fillStyle = '#efe8da'; g.beginPath(); g.ellipse(W / 2, H / 2, 72, 64, 0, 0, 2 * PI); g.fill();
        g.strokeStyle = '#c9a54a'; g.lineWidth = 6; g.beginPath(); g.ellipse(W / 2, H / 2, 62, 54, 0, 0, 2 * PI); g.stroke();
        g.fillStyle = '#7c8a3a'; for (i = 0; i < 18; i++) { a = PI * 0.15 + i / 17 * PI * 0.7; g.beginPath(); g.ellipse(W / 2 + Math.cos(a) * 50, H / 2 + Math.sin(a) * 42, 7, 3, a + PI / 2, 0, 2 * PI); g.fill(); g.beginPath(); g.ellipse(W / 2 - Math.cos(a) * 50, H / 2 + Math.sin(a) * 42, 7, 3, -a - PI / 2, 0, 2 * PI); g.fill(); }
        g.fillStyle = '#9a7a34'; g.fillRect(W / 2 - 30, 96, 60, 10); g.fillRect(W / 2 - 22, 88, 44, 8);
        g.beginPath(); g.arc(W / 2 - 20, 80, 12, PI, 0); g.arc(W / 2, 70, 15, PI, 0); g.arc(W / 2 + 20, 80, 12, PI, 0); g.lineTo(W / 2 + 32, 88); g.lineTo(W / 2 - 32, 88); g.closePath(); g.fill();
      });
    });
  }
  function stoneBase() {                          /* rough coursed granite, about 3.5 m per tile */
    return TX('hzstone', function () {
      return h.canvasTex(512, 512, function (g, W, H) {
        var r = rng(17), i;
        masonry(g, W, H, 52, 7, '#7a7265', '#a59c8b', '#5a5248'); grain(g, W, H, 9000, 0.09, 8);
        for (i = 0; i < 14; i++) { g.fillStyle = 'rgba(40,34,26,' + (0.05 + r() * 0.07).toFixed(3) + ')'; g.fillRect(r() * W, r() * H * 0.4, 6 + r() * 20, 80 + r() * 200); }
      }, true);
    });
  }
  function stoneM(rx, ry) {
    var t = TX('hzstone' + rx + 'x' + ry, function () { var c = stoneBase().clone(); c.repeat.set(rx, ry); c.needsUpdate = true; return c; });
    return std('#ffffff', { r: 0.95, map: t });
  }

  /* ---------- High Court (Attara Kacheri) textures: red ochre walls, white trim ---------- */
  var HC_RED = '#9a3b26', HC_WH = '#ede5d6', HC_SH = '#2f3833';
  function hcWallTex() {                          /* wing wall behind the verandas: 58 m by 12 m (y 0.8..12.8) */
    return TX('hzhcw', function () {
      return h.canvasTex(2048, 424, function (g, W, H) {
        var k = W / 58, s, j, cx;
        function Y(y) { return H - (y - 0.8) * k; }
        g.fillStyle = HC_RED; g.fillRect(0, 0, W, H); grain(g, W, H, 5000, 0.08, 11);
        g.fillStyle = HC_WH; g.fillRect(0, Y(1.15), W, 0.35 * k); g.fillRect(0, Y(7.4), W, 0.3 * k);
        for (s = -1; s <= 1; s += 2) for (j = 0; j < 6; j++) {
          cx = (s * (10.42 + j * 2.833) + 29) * k;
          winA(g, cx, Y(3.9), Y(1.5), 1.3 * k, 0.2 * k, HC_WH, HC_SH, false);
          winR(g, cx - 0.62 * k, Y(10.8), 1.24 * k, 2.6 * k, 0.18 * k, HC_WH, HC_SH, 0.25 * k);
          g.fillStyle = HC_WH; g.fillRect(cx - 0.95 * k, Y(11.2), 1.9 * k, 0.22 * k);
        }
        g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 0, W, 3);
      });
    });
  }
  function hcCenTex() {                           /* central block behind the portico: 16 m by 14.8 m */
    return TX('hzhcc', function () {
      return h.canvasTex(1024, 948, function (g, W, H) {
        var k = W / 16, i, w;
        function Y(y) { return H - (y - 0.8) * k; }
        function X(z) { return (z + 8) * k; }
        g.fillStyle = HC_RED; g.fillRect(0, 0, W, H); grain(g, W, H, 3000, 0.08, 12);
        g.fillStyle = HC_WH; g.fillRect(0, Y(1.15), W, 0.35 * k); g.fillRect(0, Y(7.4), W, 0.3 * k); g.fillRect(0, Y(13.4), W, 0.3 * k);
        winA(g, X(0), Y(4.4), Y(0.8), 2.2 * k, 0.25 * k, HC_WH, '#3a2c22', true);
        [-5.6, -2.8, 2.8, 5.6].forEach(function (z) { winA(g, X(z), Y(3.9), Y(1.5), 1.3 * k, 0.2 * k, HC_WH, HC_SH, false); });
        [-5.6, -2.8, 0, 2.8, 5.6].forEach(function (z) {
          winR(g, X(z) - 0.62 * k, Y(10.8), 1.24 * k, 2.6 * k, 0.18 * k, HC_WH, HC_SH, 0.25 * k);
          g.fillStyle = HC_WH; g.fillRect(X(z) - 0.95 * k, Y(11.2), 1.9 * k, 0.22 * k);
        });
        g.fillStyle = HC_WH;
        for (i = 0; i < 14; i++) { w = (i % 2 ? 0.5 : 0.8) * k; g.fillRect(0, Y(1.6 + i), w, 0.5 * k); g.fillRect(W - w, Y(1.6 + i), w, 0.5 * k); }
      });
    });
  }
  function hcPavTex() {                           /* end pavilions: 5 m by 13 m with white quoins */
    return TX('hzhcp', function () {
      return h.canvasTex(256, 666, function (g, W, H) {
        var k = W / 5, i, w;
        function Y(y) { return H - (y - 0.8) * k; }
        g.fillStyle = HC_RED; g.fillRect(0, 0, W, H); grain(g, W, H, 1500, 0.08, 13);
        g.fillStyle = HC_WH; g.fillRect(0, Y(1.15), W, 0.35 * k); g.fillRect(0, Y(7.2), W, 0.5 * k); g.fillRect(0, Y(13.8), W, 0.5 * k);
        for (i = 0; i < 12; i++) { w = (i % 2 ? 0.45 : 0.75) * k; g.fillRect(0, Y(1.6 + i), w, 0.5 * k); g.fillRect(W - w, Y(1.6 + i), w, 0.5 * k); }
        winA(g, W / 2, Y(4.2), Y(1.5), 1.5 * k, 0.22 * k, HC_WH, HC_SH, true);
        winR(g, W / 2 - 0.7 * k, Y(11.2), 1.4 * k, 2.9 * k, 0.2 * k, HC_WH, HC_SH, 0.25 * k);
        g.fillStyle = HC_WH; g.fillRect(W / 2 - 1.0 * k, Y(11.6), 2.0 * k, 0.24 * k);
      });
    });
  }

  /* ---------- Town Hall textures: off-white neoclassical ---------- */
  var TH_OFF = '#e9e3d5', TH_TR = '#d4ccbb', TH_GL = '#2d3640';
  function thFriezeTex() {                        /* portico frieze, 22 m by 2 m, with the building's name */
    return TX('hzthf', function () {
      return h.canvasTex(2048, 186, function (g, W, H) {
        g.fillStyle = '#ebe5d7'; g.fillRect(0, 0, W, H); grain(g, W, H, 2500, 0.05, 41);
        g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(0, 0, W, 8); g.fillRect(0, H - 22, W, 4); g.fillRect(0, H - 8, W, 8);
        g.fillStyle = '#3d3a34'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = '700 70px ' + SERIF; g.fillText('SIR  PUTTANNA  CHETTY  TOWN  HALL', W / 2, 58, W - 160);
        g.font = '700 50px ' + KN; g.fillText('ಸರ್ ಪುಟ್ಟಣ್ಣ ಚೆಟ್ಟಿ ಪುರಭವನ', W / 2, 128, W - 400);
      });
    });
  }
  function rustic(g, W, Y, y0, y1) { g.fillStyle = 'rgba(0,0,0,.12)'; for (var y = y0; y < y1; y += 0.6) g.fillRect(0, Y(y), W, 2); }
  function thMainTex() {                          /* main hall front behind the portico: 28 m by 16.6 m (y 2.4..19) */
    return TX('hzthm', function () {
      return h.canvasTex(1024, 607, function (g, W, H) {
        var k = W / 28;
        function X(z) { return (z + 14) * k; }
        function Y(y) { return H - (y - 2.4) * k; }
        g.fillStyle = TH_OFF; g.fillRect(0, 0, W, H); grain(g, W, H, 3000, 0.05, 42); rustic(g, W, Y, 3.0, 6.2);
        g.fillStyle = TH_TR; g.fillRect(0, Y(13.6), W, 0.5 * k); g.fillRect(0, Y(8.6), W, 0.3 * k);
        [-7.2, -3.6, 0, 3.6, 7.2].forEach(function (z) {
          winR(g, X(z) - 0.9 * k, Y(8.0), 1.8 * k, 5.6 * k, 0.2 * k, TH_TR, '#3b2f25', 0);
          g.fillStyle = TH_TR; g.fillRect(X(z) - 0.9 * k, Y(6.6), 1.8 * k, 0.12 * k);
          winR(g, X(z) - 0.8 * k, Y(12.4), 1.6 * k, 2.6 * k, 0.18 * k, TH_TR, TH_GL, 0);
        });
        [-11.5, 11.5].forEach(function (z) {
          winR(g, X(z) - 0.75 * k, Y(7.8), 1.5 * k, 4.2 * k, 0.18 * k, TH_TR, TH_GL, 0);
          winR(g, X(z) - 0.7 * k, Y(12.4), 1.4 * k, 2.4 * k, 0.16 * k, TH_TR, TH_GL, 0);
        });
      });
    });
  }
  function thWingTex() {                          /* wing front: 15 m by 12 m (y 2.4..14.4); bays sit between the wing columns */
    return TX('hzthw', function () {
      return h.canvasTex(512, 410, function (g, W, H) {
        var k = W / 15;
        function Y(y) { return H - (y - 2.4) * k; }
        g.fillStyle = TH_OFF; g.fillRect(0, 0, W, H); grain(g, W, H, 1800, 0.05, 43); rustic(g, W, Y, 3.0, 3.6);
        g.fillStyle = TH_TR; g.fillRect(0, Y(9.0), W, 0.3 * k);
        [3, 6, 9, 12].forEach(function (u) {
          var cx = u * k;
          winR(g, cx - 0.75 * k, Y(7.8), 1.5 * k, 4.2 * k, 0.18 * k, TH_TR, TH_GL, 0);
          g.fillStyle = TH_TR; g.beginPath(); g.moveTo(cx - 1.05 * k, Y(8.05)); g.lineTo(cx + 1.05 * k, Y(8.05)); g.lineTo(cx, Y(8.7)); g.closePath(); g.fill();
          winR(g, cx - 0.7 * k, Y(13.3), 1.4 * k, 2.2 * k, 0.16 * k, TH_TR, TH_GL, 0);
        });
      });
    });
  }

  /* ---------- Mayo Hall textures: Pompeian red with white arches, keystones and pilasters ---------- */
  var MY_RED = '#a5432f', MY_WH = '#f2ede2', MY_GL = '#2c2a28';
  function myPilasters(g, cx, k, Y, d) {
    [-1, 1].forEach(function (e) {
      g.fillStyle = MY_WH; g.fillRect(cx + e * d * k - 0.17 * k, Y(10.9), 0.34 * k, 4.9 * k); g.fillRect(cx + e * d * k - 0.26 * k, Y(10.95), 0.52 * k, 0.25 * k);
    });
  }
  function myWallTex() {                          /* main front: 44 m by 11.4 m (y 0.6..12) */
    return TX('hzmyw', function () {
      return h.canvasTex(2048, 531, function (g, W, H) {
        var k = W / 44, s, j, cx;
        function Y(y) { return H - (y - 0.6) * k; }
        g.fillStyle = MY_RED; g.fillRect(0, 0, W, H); grain(g, W, H, 5000, 0.08, 51);
        g.fillStyle = 'rgba(242,237,226,.5)'; for (j = 0; j < 8; j++) g.fillRect(0, Y(1.2 + j * 0.55), W, 2.5);
        g.fillStyle = MY_WH; g.fillRect(0, Y(6.0), W, 0.4 * k); g.fillRect(0, Y(11.6), W, 0.55 * k);
        for (s = -1; s <= 1; s += 2) for (j = 0; j < 4; j++) {
          cx = (s * (7.94 + j * 2.875) + 22) * k;
          winA(g, cx, Y(3.9), Y(1.0), 1.6 * k, 0.22 * k, MY_WH, MY_GL, true);
          myPilasters(g, cx, k, Y, 1.25);
          winA(g, cx, Y(9.3), Y(6.8), 1.25 * k, 0.18 * k, MY_WH, MY_GL, true);
          g.fillStyle = MY_WH; g.fillRect(cx - 0.85 * k, Y(6.8), 1.7 * k, 0.2 * k);
        }
      });
    });
  }
  function myCenTex() {                           /* projecting centre bay: 13 m by 12.8 m (y 0.6..13.4) */
    return TX('hzmyc', function () {
      return h.canvasTex(1024, 1008, function (g, W, H) {
        var k = W / 13, i, w;
        function X(z) { return (z + 6.5) * k; }
        function Y(y) { return H - (y - 0.6) * k; }
        g.fillStyle = MY_RED; g.fillRect(0, 0, W, H); grain(g, W, H, 3000, 0.08, 52);
        g.fillStyle = 'rgba(242,237,226,.5)'; for (i = 0; i < 8; i++) g.fillRect(0, Y(1.2 + i * 0.55), W, 3);
        g.fillStyle = MY_WH; g.fillRect(0, Y(6.0), W, 0.4 * k); g.fillRect(0, Y(11.6), W, 0.55 * k); g.fillRect(0, Y(13.4), W, 0.6 * k);
        for (i = 0; i < 12; i++) { w = (i % 2 ? 0.4 : 0.7) * k; g.fillRect(0, Y(1.5 + i), w, 0.5 * k); g.fillRect(W - w, Y(1.5 + i), w, 0.5 * k); }
        winA(g, X(0), Y(3.6), Y(0.6), 2.4 * k, 0.28 * k, MY_WH, '#3a2a20', true);
        [-3.9, 3.9].forEach(function (z) { winA(g, X(z), Y(3.9), Y(1.0), 1.6 * k, 0.22 * k, MY_WH, MY_GL, true); winA(g, X(z), Y(9.3), Y(6.8), 1.25 * k, 0.18 * k, MY_WH, MY_GL, true); });
        winA(g, X(0), Y(9.4), Y(6.6), 1.9 * k, 0.24 * k, MY_WH, MY_GL, true);
        myPilasters(g, X(0), k, Y, 2.2); myPilasters(g, X(0), k, Y, 2.6); myPilasters(g, X(0), k, Y, 5.4); myPilasters(g, X(0), k, Y, 5.8);
      });
    });
  }
  function myEndTex() {                           /* end bays: 4.4 m by 11.8 m (y 0.6..12.4) */
    return TX('hzmye', function () {
      return h.canvasTex(256, 687, function (g, W, H) {
        var k = W / 4.4, i, w;
        function Y(y) { return H - (y - 0.6) * k; }
        g.fillStyle = MY_RED; g.fillRect(0, 0, W, H); grain(g, W, H, 1500, 0.08, 53);
        g.fillStyle = 'rgba(242,237,226,.5)'; for (i = 0; i < 8; i++) g.fillRect(0, Y(1.2 + i * 0.55), W, 2);
        g.fillStyle = MY_WH; g.fillRect(0, Y(6.0), W, 0.4 * k); g.fillRect(0, Y(12.4), W, 0.8 * k);
        for (i = 0; i < 11; i++) { w = (i % 2 ? 0.4 : 0.7) * k; g.fillRect(0, Y(1.5 + i), w, 0.5 * k); g.fillRect(W - w, Y(1.5 + i), w, 0.5 * k); }
        winA(g, W / 2, Y(3.9), Y(1.0), 1.5 * k, 0.22 * k, MY_WH, MY_GL, true);
        winA(g, W / 2, Y(9.3), Y(6.8), 1.2 * k, 0.18 * k, MY_WH, MY_GL, true);
      });
    });
  }
  function oculusTex() {
    return TX('hzocul', function () {
      return h.canvasTex(128, 128, function (g) {
        g.fillStyle = MY_WH; g.beginPath(); g.arc(64, 64, 62, 0, 2 * PI); g.fill();
        g.fillStyle = MY_GL; g.beginPath(); g.arc(64, 64, 46, 0, 2 * PI); g.fill();
        g.strokeStyle = MY_WH; g.lineWidth = 4; g.beginPath(); g.moveTo(18, 64); g.lineTo(110, 64); g.moveTo(64, 18); g.lineTo(64, 110); g.stroke();
      });
    });
  }

  /* ---------- Bangalore Fort: carved granite face of the Delhi Gate, 13 m by 11 m, with the pointed arch cut out ---------- */
  function fortGateTex() {
    return TX('hzfgate', function () {
      return h.canvasTex(1024, 866, function (g, W, H) {
        var k = W / 13, s, j, y;
        function X(z) { return (z + 6.5) * k; }
        function Y(yy) { return H - yy * k; }
        masonry(g, W, H, 0.6 * k, 31, '#80786b', '#a1988a', '#625a50'); grain(g, W, H, 6000, 0.07, 32);
        g.fillStyle = '#a69d8c'; g.fillRect(X(-3.8), Y(9.5), 7.6 * k, 9.5 * k);
        g.fillStyle = '#958c7c'; g.fillRect(X(-3.5), Y(9.2), 7.0 * k, 9.2 * k);
        g.fillStyle = '#b3aa98'; archFill(g, X, Y, 3.1, 4.6, 4.06);
        g.fillStyle = '#7d7466';
        for (y = 0.4; y < 9; y += 0.55) [-3.65, 3.65].forEach(function (z) { g.beginPath(); g.arc(X(z), Y(y), 0.1 * k, 0, 2 * PI); g.fill(); });
        rosette(g, X(-2.75), Y(8.55), 0.42 * k, '#b9b09e', '#6f675b'); rosette(g, X(2.75), Y(8.55), 0.42 * k, '#b9b09e', '#6f675b');
        for (s = -1; s <= 1; s += 2) {
          niche(g, X(s * 5.1), Y(0.9), 1.6 * k, 2.7 * k, '#4b443b', '#a69d8c');
          niche(g, X(s * 5.1), Y(4.5), 1.6 * k, 2.7 * k, '#4b443b', '#a69d8c');
          niche(g, X(s * 5.1), Y(7.9), 1.2 * k, 1.5 * k, '#4b443b', '#a69d8c');
          rosette(g, X(s * 5.1), Y(4.0), 0.25 * k, '#b9b09e', '#6f675b');
        }
        g.fillStyle = '#8e8575'; g.fillRect(0, Y(10.3), W, 0.8 * k);
        g.fillStyle = '#5a5249'; for (j = 0; j < 26; j++) { archP(g, (j + 0.5) * W / 26, Y(9.95), Y(9.6), 0.26 * k); g.fill(); }
        g.fillStyle = '#b1a897'; g.fillRect(0, Y(11), W, 0.7 * k);
        g.fillStyle = 'rgba(0,0,0,.25)'; for (j = 0; j < 52; j++) g.fillRect(j * W / 52, Y(10.45), W / 104, 0.15 * k);
        g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; archFill(g, X, Y, 2.4, 4.6, 3.36); g.globalCompositeOperation = 'source-over';
      });
    });
  }
  function fortBandG() {                          /* raised pointed-arch moulding round the gateway */
    return G('hzfband', function () {
      var o = archPts(3.0, 4.6, 3.96, 10), n = archPts(2.4, 4.6, 3.36, 10).reverse(), s = new T.Shape(), i;
      s.moveTo(-3.0, 0);
      for (i = 0; i < o.length; i++) s.lineTo(o[i][0], o[i][1]);
      s.lineTo(3.0, 0); s.lineTo(2.4, 0);
      for (i = 0; i < n.length; i++) s.lineTo(n[i][0], n[i][1]);
      s.lineTo(-2.4, 0);
      var g = new T.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: false }); g.rotateY(PI / 2); return g;
    });
  }
  function shrineG() {                            /* small whitewashed Ganapathi shrine with a gabled tile roof */
    return mergeG('hzshrine', function () {
      var wh = '#efe6d2', och = '#b8452c', st = '#b7ad9c', tile = '#9a4a30', gold = '#d9b04a', q = [], s;
      q.push(pt(B(4.6, 0.6, 4.6), st, 0, 0.3, 0));
      q.push(pt(B(3.2, 2.6, 3.2), wh, 0.2, 1.9, 0));
      q.push(pt(B(3.26, 0.35, 3.26), och, 0.2, 2.9, 0));
      q.push(pt(B(0.06, 1.7, 1.1), '#3a2a1e', -1.43, 1.45, 0));
      q.push(pt(mkTri(4.0, 1.5, 4.2), tile, 0.2, 3.07, 0, null, null, null, PI / 2));
      [-1.2, 0.2, 1.6].forEach(function (x) { q.push(pt(K(0.16, 0.55, 8), gold, x, 4.85, 0)); });
      for (s = -1; s <= 1; s += 2) q.push(pt(B(0.22, 2.2, 0.22), st, -2.0, 1.7, s * 0.9));
      q.push(pt(B(1.5, 0.18, 2.4), tile, -1.9, 2.85, 0));
      q.push(pt(C(0.16, 0.22, 3.2, 8), st, -3.6, 1.6, -2.2)); q.push(pt(B(0.5, 0.2, 0.5), st, -3.6, 3.3, -2.2));
      q.push(pt(B(0.04, 2.6, 0.04), '#6b6b6b', 1.6, 4.4, 1.6)); q.push(pt(B(0.02, 0.5, 0.8), '#ff8a1f', 1.6, 5.4, 2.0));
      return q;
    });
  }

  /* ---------- Tipu Sultan's Summer Palace: teak arcades, ochre walls ---------- */
  function tpArchTex(rep) {                       /* one bay (2.75 m by 1.2 m) of cusped arch above the springing, tiled along the facade */
    return TX('hztparch' + rep, function () {
      var t = h.canvasTex(256, 112, function (g, W, H) {
        var cx = W / 2, i, sx;
        g.fillStyle = '#c99a5b'; g.fillRect(0, 0, W, H);
        g.fillStyle = '#6b4226'; g.fillRect(0, 0, W, 14);
        g.fillStyle = 'rgba(0,0,0,.2)'; for (i = 0; i < 16; i++) g.fillRect(i * 16 + 4, 14, 8, 4);
        for (i = 0; i < 2; i++) {
          sx = i ? W - 20 : 20;
          g.fillStyle = '#5d7a3a'; g.beginPath(); g.arc(sx, 42, 9, 0, 2 * PI); g.fill();
          g.fillStyle = '#b5452c'; g.beginPath(); g.arc(sx, 42, 4, 0, 2 * PI); g.fill();
        }
        g.fillStyle = '#5a3620'; lobed(g, cx, H, 106, 88, 6);
        g.fillStyle = '#e3c58e'; lobed(g, cx, H, 106, 88, 3);
        g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; lobed(g, cx, H, 106, 88, 0); g.globalCompositeOperation = 'source-over';
      }, true);
      t.repeat.set(rep, 1); return t;
    });
  }
  function tpWallTex() {                          /* inner wall: 34 m by 9.1 m (y 1.2..10.3), teak doors below and green shutters above */
    return TX('hztpw', function () {
      return h.canvasTex(2048, 548, function (g, W, H) {
        var k = W / 34, j, cx;
        function Y(y) { return H - (y - 1.2) * k; }
        g.fillStyle = '#c08b52'; g.fillRect(0, 0, W, H); grain(g, W, H, 4000, 0.07, 21);
        g.fillStyle = '#7a4a2a'; g.fillRect(0, Y(6.5), W, 0.5 * k);
        g.fillStyle = '#5d7a3a'; g.fillRect(0, Y(10.3), W, 0.2 * k);
        for (j = 0; j < 12; j++) {
          cx = (-15.125 + 2.75 * j + 17) * k;
          g.fillStyle = '#e3c58e'; archP(g, cx, Y(3.6), Y(1.2), 1.6 * k); g.fill();
          g.fillStyle = '#5a3a22'; archP(g, cx, Y(3.5), Y(1.2), 1.3 * k); g.fill();
          g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(cx - 1, Y(3.5), 2, 2.3 * k);
          g.fillStyle = '#5d7a3a'; g.fillRect(cx - 0.5 * k, Y(5.4), 1.0 * k, 0.5 * k);
          g.fillStyle = '#b5452c'; g.beginPath(); g.arc(cx, Y(5.15), 0.14 * k, 0, 2 * PI); g.fill();
          winR(g, cx - 0.55 * k, Y(9.4), 1.1 * k, 1.9 * k, 0.15 * k, '#e3c58e', '#3f5a3a', 0.2 * k);
        }
      });
    });
  }
  function tpPillarG(ht) {                        /* carved teak pillar on a stone base, with a bracket under the arches */
    return mergeG('hztpp' + ht, function () {
      var L = ht - 1.15;
      return [
        pt(B(0.55, 0.45, 0.55), '#b5a68c', 0, 0.225, 0),
        pt(C(0.22, 0.28, 0.25, 8), '#7a4e2e', 0, 0.575, 0),
        pt(C(0.15, 0.17, L, 8, true), '#6b4429', 0, 0.7 + L / 2, 0),
        pt(C(0.2, 0.2, 0.1, 8), '#b8893c', 0, 0.7 + L * 0.55, 0),
        pt(C(0.3, 0.16, 0.3, 8), '#8a5a32', 0, ht - 0.3, 0),
        pt(B(0.42, 0.15, 1.0), '#6b4429', 0, ht - 0.075, 0)
      ];
    });
  }
  function tpMinaretG() {
    return mergeG('hztpmin', function () {
      var och = '#c08b52', cr = '#e8d6b0', br = '#6b4429', gold = '#c9a35a';
      return [
        pt(B(0.7, 0.5, 0.7), och, 0, 0.25, 0), pt(C(0.2, 0.26, 1.6, 8), cr, 0, 1.3, 0), pt(C(0.36, 0.36, 0.12, 8), br, 0, 2.16, 0),
        pt(C(0.18, 0.2, 0.5, 8), cr, 0, 2.47, 0), pt(S(0.28, 8, 6), gold, 0, 2.9, 0, 1, 1.25, 1), pt(K(0.05, 0.5, 6), gold, 0, 3.4, 0)
      ];
    });
  }
  function tpFinialG() {
    return mergeG('hztpfin', function () {
      return [pt(B(0.3, 0.3, 0.3), '#c08b52', 0, 0.15, 0), pt(S(0.17, 8, 6), '#c9a35a', 0, 0.45, 0), pt(K(0.04, 0.3, 6), '#c9a35a', 0, 0.75, 0)];
    });
  }

  /* ---------- Freedom Park (old Central Jail) ---------- */
  function fpGateTex() {                          /* old jail entrance block: 9 m by 7.6 m */
    return TX('hzfpg', function () {
      return h.canvasTex(512, 432, function (g, W, H) {
        var k = W / 9, i;
        function X(z) { return (z + 4.5) * k; }
        function Y(y) { return H - y * k; }
        masonry(g, W, H, 0.5 * k, 61, '#8f877a', '#aca392', '#6a6257'); grain(g, W, H, 2000, 0.06, 62);
        winA(g, X(0), Y(3.2), Y(0), 3.2 * k, 0.4 * k, '#b9ae98', '#1d1b19', true);
        g.save(); archP(g, X(0), Y(3.2), Y(0), 3.2 * k); g.clip();
        g.fillStyle = '#5b5f63'; for (i = -5; i <= 5; i++) g.fillRect(X(i * 0.28) - 2, Y(4.8), 4, 4.8 * k);
        g.fillRect(X(-1.6), Y(2.3), 3.2 * k, 5); g.fillRect(X(-1.6), Y(1.1), 3.2 * k, 5);
        g.restore();
        g.fillStyle = '#c9bfa8'; g.fillRect(X(-1.8), Y(6.9), 3.6 * k, 1.0 * k);
        g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, Y(7.6), W, 0.25 * k);
      });
    });
  }
  function fpBarTex() {                           /* barrack wall: 22 m by 4.4 m, barred arched windows */
    return TX('hzfpb', function () {
      return h.canvasTex(1024, 205, function (g, W, H) {
        var k = W / 22, j, i, cx;
        function Y(y) { return H - y * k; }
        masonry(g, W, H, 0.42 * k, 63, '#9b9282', '#b8ae9b', '#71695d'); grain(g, W, H, 2500, 0.06, 64);
        for (j = 0; j < 8; j++) {
          cx = (1.375 + j * 2.75) * k;
          winA(g, cx, Y(2.4), Y(0.9), 1.1 * k, 0.18 * k, '#c2b8a4', '#22211f', false);
          g.fillStyle = '#55595d'; for (i = -2; i <= 2; i++) g.fillRect(cx + i * 0.2 * k - 1.5, Y(2.65), 3, 1.75 * k);
        }
      });
    });
  }
  function fpRoomTex() {                          /* watch room at the top of the tower, wrapped round an octagon */
    return TX('hzfpr', function () {
      return h.canvasTex(512, 128, function (g, W, H) {
        g.fillStyle = '#cfc2a4'; g.fillRect(0, 0, W, H); grain(g, W, H, 800, 0.06, 65);
        g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, 0, W, 6);
        for (var i = 0; i < 8; i++) winA(g, (i + 0.5) * W / 8, 54, 112, 30, 4, '#e6dcc4', '#1f1e1c', false);
      });
    });
  }
  function fpAmphG() {                            /* stepped half-round amphitheatre with a stage and its steel canopy */
    return mergeG('hzamph', function () {
      var pts = [], r = 4.5, y = 0, i, st = '#b9b2a6', q = [], ca, cb, s;
      pts.push(new T.Vector2(r, 0));
      for (i = 0; i < 5; i++) { y += 0.45; pts.push(new T.Vector2(r, y)); r += 0.9; pts.push(new T.Vector2(r, y)); }
      pts.push(new T.Vector2(r, 0));
      q.push([new T.LatheGeometry(pts, 14, 0, PI), st]);
      ca = new T.ShapeGeometry(new T.Shape(pts)); ca.rotateY(-PI / 2); q.push([ca, st]);
      cb = new T.ShapeGeometry(new T.Shape(pts)); cb.rotateY(PI / 2); q.push([cb, st]);
      q.push(pt(B(3.6, 0.8, 7.2), '#8d8478', -1.3, 0.4, 0));
      for (s = -1; s <= 1; s += 2) { q.push(pt(B(0.14, 4.2, 0.14), '#5f6670', -2.9, 2.1, s * 3.7)); q.push(pt(B(0.14, 4.2, 0.14), '#5f6670', 0.4, 2.1, s * 3.7)); }
      q.push(pt(B(3.8, 0.12, 7.8), '#e8e4dc', -1.25, 4.25, 0));
      return q;
    });
  }
  function fpTentG() {                            /* striped shamiana over the protest area, with placards */
    return mergeG('hzfptent', function () {
      var q = [], i, cols = ['#c0392b', '#f3e7c9'];
      for (i = 0; i < 5; i++) q.push(pt(B(7.2, 0.12, 1.24), cols[i % 2], 0, 3.3, -2.48 + i * 1.24));
      q.push(pt(B(0.06, 0.5, 6.2), '#c0392b', -3.6, 3.0, 0), pt(B(0.06, 0.5, 6.2), '#c0392b', 3.6, 3.0, 0));
      [[-3.5, -3], [-3.5, 3], [3.5, -3], [3.5, 3]].forEach(function (c) { q.push(pt(C(0.05, 0.05, 3.3, 6), '#8a8f96', c[0], 1.65, c[1])); });
      for (i = 0; i < 5; i++) { q.push(pt(B(0.04, 0.6, 0.9), i % 2 ? '#f6f3ea' : '#f1c40f', -4.1, 1.9, -2 + i)); q.push(pt(B(0.04, 1.6, 0.04), '#6b5238', -4.1, 0.8, -2 + i)); }
      return q;
    });
  }

  /* ---------- Ashoka Pillar ---------- */
  function apPillarG() {                          /* stepped base, pedestal, shaft and inverted-lotus bell; origin on the circle's lawn */
    return mergeG('hzappil', function () {
      var c = '#e8dfc8', c2 = '#d9ceb4';
      return [
        pt(B(4.6, 0.4, 4.6), c2, 0, 0.2, 0), pt(B(3.8, 0.4, 3.8), c, 0, 0.6, 0), pt(B(3.0, 0.4, 3.0), c2, 0, 1.0, 0),
        pt(B(1.7, 1.8, 1.7), c, 0, 2.1, 0), pt(B(1.95, 0.25, 1.95), c2, 0, 3.125, 0), pt(B(0.04, 0.8, 1.1), '#5a4a3a', -0.87, 2.2, 0),
        pt(C(0.36, 0.46, 7.0, 16, true), c, 0, 6.75, 0), pt(C(0.42, 0.78, 0.9, 16), c2, 0, 10.7, 0), pt(C(0.47, 0.47, 0.15, 16), c, 0, 11.225, 0)
      ];
    });
  }
  function apLionG() {                            /* one seated lion facing +x; four of them sit back to back */
    return mergeG('hzaplion', function () {
      var c = '#e0d4b9', d = '#d2c5a8';
      return [
        pt(S(0.3, 10, 8), c, 0.12, 0.32, 0, 1.15, 0.95, 1.0), pt(S(0.34, 10, 8), d, 0.4, 0.66, 0, 0.9, 1.15, 1.05),
        pt(S(0.19, 10, 8), c, 0.6, 0.98, 0), pt(B(0.2, 0.14, 0.18), c, 0.77, 0.92, 0),
        pt(B(0.12, 0.62, 0.12), c, 0.6, 0.31, -0.13), pt(B(0.12, 0.62, 0.12), c, 0.6, 0.31, 0.13),
        pt(B(0.22, 0.08, 0.15), c, 0.66, 0.04, -0.13), pt(B(0.22, 0.08, 0.15), c, 0.66, 0.04, 0.13)
      ];
    });
  }
  function animal(g, cx, by, kind) {              /* relief silhouettes on the abacus: elephant, bull, horse, lion */
    g.fillStyle = '#9a8a68';
    g.beginPath(); g.ellipse(cx, by - 14, 18, 8, 0, 0, 2 * PI); g.fill();
    g.fillRect(cx - 14, by - 9, 4, 9); g.fillRect(cx - 6, by - 9, 4, 9); g.fillRect(cx + 4, by - 9, 4, 9); g.fillRect(cx + 11, by - 9, 4, 9);
    g.beginPath();
    if (kind === 0) { g.arc(cx + 20, by - 17, 8, 0, 2 * PI); g.fill(); g.fillRect(cx + 24, by - 14, 4, 12); }
    else if (kind === 1) { g.arc(cx + 20, by - 18, 6, 0, 2 * PI); g.fill(); g.fillRect(cx + 16, by - 28, 2, 6); g.fillRect(cx + 23, by - 28, 2, 6); }
    else if (kind === 2) { g.moveTo(cx + 12, by - 18); g.lineTo(cx + 20, by - 32); g.lineTo(cx + 27, by - 28); g.lineTo(cx + 18, by - 14); g.closePath(); g.fill(); }
    else { g.arc(cx + 18, by - 20, 9, 0, 2 * PI); g.fill(); }
  }
  function apFriezeTex() {                        /* abacus band: four Dharma wheels with animals between */
    return TX('hzapfr', function () {
      return h.canvasTex(512, 64, function (g, W, H) {
        var i, j, cx, a;
        g.fillStyle = '#e2d7bd'; g.fillRect(0, 0, W, H);
        g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 0, W, 4); g.fillRect(0, H - 4, W, 4);
        for (i = 0; i < 4; i++) {
          cx = (i + 0.25) * W / 4;
          g.strokeStyle = '#8a7a5a'; g.lineWidth = 3; g.beginPath(); g.arc(cx, H / 2, 20, 0, 2 * PI); g.stroke();
          g.lineWidth = 1.5; g.beginPath();
          for (j = 0; j < 24; j++) { a = j * PI / 12; g.moveTo(cx, H / 2); g.lineTo(cx + Math.cos(a) * 20, H / 2 + Math.sin(a) * 20); }
          g.stroke();
          animal(g, (i + 0.72) * W / 4, H / 2 + 16, i);
        }
      });
    });
  }
  function benchG() {
    return mergeG('hzbench', function () {
      var w = '#7a5236', m = '#3a3d42';
      return [pt(B(0.5, 0.08, 1.8), w, 0, 0.45, 0), pt(B(0.08, 0.45, 1.8), w, 0.22, 0.75, 0), pt(B(0.45, 0.45, 0.08), m, 0, 0.22, -0.8), pt(B(0.45, 0.45, 0.08), m, 0, 0.22, 0.8)];
    });
  }

  /* ---------- Lalbagh gate ---------- */
  function lbGateG() {                            /* gate body: 18 m wide, 9.5 m high, a central arch and two side arches, 2.4 m deep */
    return G('hzlbgate', function () {
      var s = new T.Shape(), n = 12;
      function arc(cx, ys, r) { for (var i = 1; i <= n; i++) { var a = PI - PI * i / n; s.lineTo(cx + Math.cos(a) * r, ys + Math.sin(a) * r); } }
      s.moveTo(-9, 0); s.lineTo(-7.2, 0); s.lineTo(-7.2, 2.8); arc(-6.1, 2.8, 1.1); s.lineTo(-5.0, 0);
      s.lineTo(-3.0, 0); s.lineTo(-3.0, 4.6); arc(0, 4.6, 3.0); s.lineTo(3.0, 0);
      s.lineTo(5.0, 0); s.lineTo(5.0, 2.8); arc(6.1, 2.8, 1.1); s.lineTo(7.2, 0);
      s.lineTo(9, 0); s.lineTo(9, 9.5); s.lineTo(-9, 9.5);
      var g = new T.ExtrudeGeometry(s, { depth: 2.4, bevelEnabled: false }); g.rotateY(PI / 2); return g;
    });
  }
  function lbPierG() {                            /* gate pier crowned by a small domed chhatri */
    return mergeG('hzlbpier', function () {
      var cr = '#e8dcbf', gr = '#9c968b', tr = '#c9b48a', q = [], s, t;
      q.push(pt(B(1.9, 0.8, 1.9), gr, 0, 0.4, 0), pt(B(1.5, 9.2, 1.5), cr, 0, 5.4, 0), pt(B(1.66, 0.3, 1.66), tr, 0, 4.6, 0), pt(B(1.66, 0.3, 1.66), tr, 0, 8.6, 0), pt(B(1.9, 0.45, 1.9), tr, 0, 10.225, 0));
      for (s = -1; s <= 1; s += 2) for (t = -1; t <= 1; t += 2) q.push(pt(B(0.14, 1.1, 0.14), cr, s * 0.55, 11.0, t * 0.55));
      q.push(pt(B(1.5, 0.15, 1.5), tr, 0, 11.62, 0), pt(new T.SphereGeometry(0.62, 12, 6, 0, PI * 2, 0, PI / 2), cr, 0, 11.7, 0), pt(K(0.08, 0.6, 6), '#c9a24a', 0, 12.6, 0));
      return q;
    });
  }
  function lbWallPierG() {
    return mergeG('hzlbwp', function () { return [pt(B(0.8, 2.6, 0.8), '#9c968b', 0, 1.3, 0), pt(B(0.95, 0.2, 0.95), '#c9b48a', 0, 2.7, 0), pt(S(0.22, 8, 6), '#e8dcbf', 0, 3.0, 0)]; });
  }
  function ironTex() {                            /* wrought-iron gate leaf, 2.9 m by 4.4 m, gilt spear tips */
    return TX('hziron', function () {
      return h.canvasTex(256, 388, function (g, W, H) {
        var i, x;
        g.fillStyle = '#1f3b2a'; g.fillRect(0, 12, W, 10); g.fillRect(0, H - 14, W, 14); g.fillRect(0, 12, 10, H); g.fillRect(W - 10, 12, 10, H);
        g.fillRect(0, H * 0.55, W, 8);
        for (i = 1; i < 12; i++) { x = i * W / 12; g.fillRect(x - 2.5, 8, 5, H); }
        g.strokeStyle = '#1f3b2a'; g.lineWidth = 7; g.beginPath(); g.arc(W / 2, H * 0.36, 52, 0, 2 * PI); g.stroke();
        g.beginPath(); g.arc(W / 2, H * 0.36, 26, 0, 2 * PI); g.stroke();
        g.fillStyle = '#c9a24a'; for (i = 1; i < 12; i++) { x = i * W / 12; g.beginPath(); g.moveTo(x - 6, 14); g.lineTo(x, 0); g.lineTo(x + 6, 14); g.closePath(); g.fill(); }
      });
    });
  }
  var LB_ZS = [-15, -6.5, 6.5, 15];               /* flower stalls on the pavement outside the gate */
  function lbFlowersG() {
    return mergeG('hzlbflw', function () {
      var cols = ['#ff9d1c', '#f6f3ea', '#d61f3a', '#ff7a18', '#ffd21a', '#e84393'], q = [], j, k, m, tg;
      for (j = 0; j < LB_ZS.length; j++) {
        for (k = 0; k < 3; k++) q.push(pt(S(0.42, 10, 7), cols[(j * 2 + k) % 6], 1.0 + (k % 2) * 0.7, 0.18, LB_ZS[j] - 0.45 + k * 0.45, 1.0, 0.5, 0.9));
        for (m = 0; m < 2; m++) { tg = new T.TorusGeometry(0.22, 0.07, 6, 14); tg.rotateX(PI / 2); q.push(pt(tg, cols[(j + m * 3 + 1) % 6], 1.95, 0.2 + m * 0.13, LB_ZS[j] + 0.45)); }
      }
      return q;
    });
  }
  function lbUmbrellaG() {
    return mergeG('hzlbumb', function () {
      var cols = ['#2f6f9f', '#c0392b', '#2d8a5b', '#f2f0ea'], q = [];
      LB_ZS.forEach(function (z, j) { q.push(pt(K(1.3, 0.55, 10), cols[j], 1.6, 2.5, z), pt(C(0.03, 0.03, 2.3, 5), '#6f747b', 1.6, 1.15, z)); });
      return q;
    });
  }

  /* ---------- Planetarium ---------- */
  function plBaseTex() {                          /* circular base: a tenth of its circumference (8.8 m) by 4.5 m, tiled ten times */
    return TX('hzplbase', function () {
      var t = h.canvasTex(512, 256, function (g, W, H) {
        var k = H / 4.5, i, x;
        g.fillStyle = '#e2dbc9'; g.fillRect(0, 0, W, H); grain(g, W, H, 1500, 0.05, 81);
        g.fillStyle = '#9d988e'; g.fillRect(0, H - 0.5 * k, W, 0.5 * k);
        g.fillStyle = '#c9b79a'; g.fillRect(0, 0, W, 0.35 * k);
        for (i = 0; i < 8; i++) { x = (i + 0.5) * W / 8; g.fillStyle = '#d0c7b2'; g.fillRect(x - 0.32 * k, H - 3.7 * k, 0.64 * k, 2.8 * k); g.fillStyle = '#2b3540'; g.fillRect(x - 0.22 * k, H - 3.6 * k, 0.44 * k, 2.6 * k); }
      }, true);
      t.repeat.set(10, 1); return t;
    });
  }
  function earthTex() {
    return TX('hzearth', function () {
      return h.canvasTex(256, 128, function (g, W, H) {
        var r = rng(77), i;
        g.fillStyle = '#2b6ca3'; g.fillRect(0, 0, W, H);
        for (i = 0; i < 26; i++) { g.fillStyle = r() < 0.7 ? '#5f8f3e' : '#b89a62'; g.beginPath(); g.ellipse(r() * W, 20 + r() * (H - 40), 8 + r() * 22, 5 + r() * 14, r() * PI, 0, 2 * PI); g.fill(); }
        g.fillStyle = '#eef3f6'; g.fillRect(0, 0, W, 8); g.fillRect(0, H - 8, W, 8);
      });
    });
  }
  function plRocketG() {                          /* science-park rocket model on its launch pad, about 10 m tall */
    return mergeG('hzrocket', function () {
      var w = '#f2f2f0', r = '#c8352b', q = [], s;
      q.push(pt(B(3, 0.4, 3), '#9a9890', 0, 0.2, 0), pt(C(0.55, 0.55, 7.6, 14), w, 0, 4.2, 0));
      q.push(pt(C(0.565, 0.565, 0.35, 14, true), '#ff9933', 0, 6.9, 0), pt(C(0.565, 0.565, 0.35, 14, true), '#138808', 0, 6.2, 0));
      q.push(pt(K(0.55, 1.9, 14), w, 0, 8.95, 0), pt(K(0.16, 0.5, 10), r, 0, 9.65, 0));
      for (s = -1; s <= 1; s += 2) { q.push(pt(B(1.0, 1.8, 0.08), r, s * 0.95, 1.3, 0)); q.push(pt(B(0.08, 1.8, 1.0), r, 0, 1.3, s * 0.95)); }
      return q;
    });
  }
  function plSundialG() {
    return mergeG('hzsundial', function () {
      var q = [pt(C(2.5, 2.7, 0.5, 24), '#a8a296', 0, 0.25, 0), pt(C(2.3, 2.3, 0.06, 24), '#e6dcc4', 0, 0.53, 0)], i, a, s, gn;
      for (i = 0; i < 12; i++) { a = i * PI / 6; q.push(pt(B(0.08, 0.04, 0.4), '#4a4642', 1.9 * Math.cos(a), 0.57, 1.9 * Math.sin(a), null, null, null, PI / 2 - a)); }
      s = new T.Shape(); s.moveTo(-1.1, 0); s.lineTo(1.1, 0); s.lineTo(-1.1, 1.5);
      gn = new T.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: false }); gn.translate(0, 0, -0.07);
      q.push(pt(gn, '#3d3d3d', 0, 0.56, 0, null, null, null, PI / 2));
      return q;
    });
  }
  function plDishG() {                            /* whispering dish facing the road */
    return mergeG('hzdish', function () {
      var d = new T.SphereGeometry(1.9, 18, 6, 0, PI * 2, 0, 0.85);
      d.rotateZ(-PI / 2); d.translate(-1.6, 2.6, 0);
      return [[d, '#d7dce0'], pt(C(0.1, 0.25, 2.6, 8), '#5f6670', 0.4, 1.3, 0)];
    });
  }

  /* ======================================================================== LANDMARKS */
  var lm = {
    /* Attara Kacheri, High Court of Karnataka (1868): two-storey neoclassical block in red ochre with white trim, verandas of
       Ionic columns on both floors, a pedimented central portico with twelve Ionic columns, end pavilions, tiled hipped roofs.
       The real front is about 150 m long; here it is compressed to 64 m. */
    highcourt: function (p) {
      var red = std(HC_RED, { r: 0.85 }), wh = std(HC_WH, { r: 0.7 }), stone = std('#a39d92', { r: 0.9 }), tile = std('#8b4a33', { r: 0.85, flat: true });
      var wall = std('#ffffff', { r: 0.85, map: hcWallTex() }), cen = std('#ffffff', { r: 0.85, map: hcCenTex() }), pav = std('#ffffff', { r: 0.85, map: hcPavTex() });
      var balW = cutM(balTex(21, HC_WH), 0.7), balP = cutM(balTex(17, HC_WH), 0.7), lo = [], up = [], k, s;
      flat(p, 9.2, 68, std(LAWN, { r: 1 }), 4.6, 0.03, 0);
      flat(p, 3.0, 10, std('#cfc4a8', { r: 0.95 }), 1.5, 0.05, 0);
      blk(p, stone, 22.6, 0.8, 60, 9.2, 0, 0);                                     /* plinth */
      blk(p, stone, 7.4, 0.8, 17, 4.6, 0, 0);                                      /* portico platform */
      h.mesh(stairsG(4, 0.4, 0.2, 10), stone, 3.0, 0, 0, p);
      blk(p, [red, wall, red, red, red, red], 18, 12, 58, 12, 0.8, 0);             /* wings, x 12..30 */
      blk(p, [red, cen, red, red, red, red], 12.2, 14.8, 16, 11.8, 0.8, 0);        /* taller central block */
      h.mesh(hipG(18, 54, 3.2), tile, 21, 12.8, 0, p);
      bx(p, 12.6, 0.5, 16.4, wh, 17.9, 15.85, 0);
      h.mesh(hipG(12.2, 16, 2.6), tile, 17.9, 16.1, 0, p);
      for (s = -1; s <= 1; s += 2) {
        blk(p, [red, pav, red, red, red, red], 21.2, 13, 5, 9.4, 0.8, s * 29.5);  /* end pavilions */
        bx(p, 21.6, 0.4, 5.4, wh, 20, 14.0, s * 29.5);
        h.mesh(pedG(5.4, 1.4, 1.6), red, 10.2, 14.2, s * 29.5, p);
        h.mesh(hipG(5, 21, 1.8), tile, 20, 14.2, s * 29.5, p).rotation.y = PI / 2;
        bx(p, 2.3, 0.6, 18.8, wh, 10.95, 6.9, s * 17.6);                           /* first-floor entablature */
        xplane(p, 18.8, 0.9, balW, 10.1, 7.65, s * 17.6);                          /* upper veranda balustrade */
        bx(p, 2.5, 0.6, 18.8, wh, 10.95, 12.6, s * 17.6);                          /* cornice */
        bx(p, 0.5, 0.7, 18.8, red, 10.0, 13.25, s * 17.6);                         /* parapet */
        bx(p, 0.6, 0.12, 18.8, wh, 10.0, 13.66, s * 17.6);
        for (k = 0; k < 7; k++) { lo.push([10.4, 0.8, s * (9 + k * 2.833)]); up.push([10.4, 7.2, s * (9 + k * 2.833)]); }
        lo.push([8.6, 0.8, s * 7]); up.push([8.6, 7.25, s * 7]);
      }
      for (k = 0; k < 6; k++) { lo.push([5.4, 0.8, -7 + k * 2.8]); up.push([5.4, 7.25, -7 + k * 2.8]); }
      inst(p, colG('ionic', 5.8, 0.34, HC_RED, HC_WH), vcM(0.8), lo);
      inst(p, colG('ionic', 5.1, 0.32, HC_RED, HC_WH), vcM(0.8), up);
      bx(p, 7.2, 0.7, 16.4, wh, 8.3, 6.9, 0);                                      /* portico floors and pediment */
      xplane(p, 15.4, 0.9, balP, 5.0, 7.7, 0);
      bx(p, 7.3, 0.9, 16.6, wh, 8.25, 12.7, 0);
      h.mesh(pedG(16.6, 3.0, 7.2), red, 8.25, 13.15, 0, p);
      for (s = -1; s <= 1; s += 2) { var rk = bx(p, 7.5, 0.3, 8.9, wh, 8.25, 14.8, s * 4.15); rk.rotation.x = s * 0.347; }
      xplane(p, 3.2, 1.9, std('#ffffff', { r: 0.7, map: emblemTex(HC_RED) }), 4.62, 14.1, 0);
      [-14, -21, 14, 21].forEach(function (z, i) { M.scene.bush(p, 8.1, z, 0.2 + i * 0.2); });
      h.tree(p, 2.6, -26, 0.4, false); h.tree(p, 2.6, 26, 0.7, true); h.tree(p, 35, -20, 0.2, false); h.tree(p, 35, 20, 0.6, false); h.tree(p, 36, 0, 0.9, false);
      pips(p, 8, 41, 0.6, 8, -20, 20);
      postBoard(p, ['High Court of Karnataka', 'ಕರ್ನಾಟಕ ಉಚ್ಚ ನ್ಯಾಯಾಲಯ'], '#5a1e14', '#f6ead2', 6, 1.4, 1.0, 1.9, -12);
      return 34;
    },

    /* Sir Puttanna Chetty Town Hall (1935): neoclassical, on a high plinth reached by a broad flight of steps; a portico of six
       massive Tuscan columns carries a frieze with the name and a triangular pediment; colonnaded side wings. */
    townhall: function (p) {
      var off = std(TH_OFF, { r: 0.8 }), wh = std('#f3efe4', { r: 0.7 }), stone = std('#a8a296', { r: 0.9 }), step = std('#9d988e', { r: 0.9 }), roofc = std('#8f8c86', { r: 0.9 });
      var main = std('#ffffff', { r: 0.8, map: thMainTex() }), wing = std('#ffffff', { r: 0.8, map: thWingTex() }), frz = std('#ffffff', { r: 0.7, map: thFriezeTex() });
      var COL = '#f3efe4', cols = [], wc = [], i, s;
      blk(p, stone, 37, 2.4, 60, 7, 0, 0);
      h.mesh(stairsG(8, 0.725, 0.3, 24), step, 1.2, 0, 0, p);
      for (s = -1; s <= 1; s += 2) {
        flat(p, 7, 17, std(LAWN, { r: 1 }), 3.5, 0.03, s * 21.5);
        blk(p, stone, 5.8, 2.9, 1.4, 1.2, 0, s * 12.7);                            /* cheek walls with lamps */
        cy(p, 0.1, 0.14, 2.6, 8, std('#2f3236', { r: 0.5, m: 0.6 }), 1.9, 4.2, s * 12.7);
        h.mesh(h.sphereG(0.3, 12, 9), LAMP, 1.9, 5.8, s * 12.7, p, true);
        blk(p, [off, wing, roofc, off, off, off], 27, 12, 15, 13, 2.4, s * 21.5);  /* wings */
        bx(p, 2.6, 0.9, 15, wh, 12.0, 11.05, s * 21.5);
        bx(p, 27.6, 0.5, 15.4, wh, 26.6, 14.65, s * 21.5);
        for (i = 0; i < 5; i++) wc.push([11.3, 2.4, s * (15.5 + 3 * i)]);
        cols.push([12.6, 2.4, s * 9]);
      }
      blk(p, [off, main, roofc, off, off, off], 29, 16.6, 28, 15, 2.4, 0);         /* main hall */
      bx(p, 29.6, 0.6, 28.6, wh, 29.5, 19.3, 0);
      blk(p, [off, off, roofc, off, off, off], 22, 2.2, 22, 20, 19.6, 0);
      [-9, -5.4, -1.8, 1.8, 5.4, 9].forEach(function (z) { cols.push([8.6, 2.4, z]); });
      inst(p, colG('tuscan', 10.8, 0.72, COL, COL), vcM(0.7), cols);
      inst(p, colG('tuscan', 8.2, 0.42, COL, COL), vcM(0.7), wc);
      blk(p, [off, frz, off, off, off, off], 7.2, 2.0, 22, 7.8, 13.2, 0);         /* frieze with the name */
      bx(p, 7.8, 0.35, 22.6, wh, 11.4, 15.375, 0);
      h.mesh(pedG(22.4, 4.4, 7.6), off, 11.4, 15.55, 0, p);
      for (s = -1; s <= 1; s += 2) { var rk = bx(p, 8.0, 0.35, 12.1, wh, 11.4, 17.92, s * 5.6); rk.rotation.x = s * 0.3747; }
      xplane(p, 3.6, 2.2, std('#ffffff', { r: 0.7, map: emblemTex(TH_OFF) }), 7.57, 16.9, 0);
      [-25, -16, 16, 25].forEach(function (z, k) { M.scene.bush(p, 5.6, z, 0.3 + k * 0.15); });
      h.tree(p, 3.2, -28.5, 0.3, false); h.tree(p, 3.2, 28.5, 0.6, true);
      pips(p, 6, 52, 0.2, 1.1, -11, 11); pips(p, 4, 53, 9.8, 12, -7, 7, 2.4);
      postBoard(p, ['Town Hall', 'ಪುರಭವನ'], '#3b3f46', '#ffffff', 4.0, 1.2, 0.9, 1.8, -19);
      return 32;
    },

    /* Mayo Hall (1883), MG Road: two-storey Greco-Roman hall, Pompeian red with white trim since its restoration; arched windows
       with keystones, Tuscan pilasters, a balustraded roofline with urns, a pedimented centre bay over a columned porch. */
    mayohall: function (p) {
      var red = std(MY_RED, { r: 0.85 }), wh = std(MY_WH, { r: 0.7 }), roofc = std('#8c8780', { r: 0.9 }), base = std('#b9b2a4', { r: 0.9 });
      var wall = std('#ffffff', { r: 0.85, map: myWallTex() }), cen = std('#ffffff', { r: 0.85, map: myCenTex() }), endm = std('#ffffff', { r: 0.85, map: myEndTex() });
      var s, U = 13.05;
      flat(p, 6.1, 46, std(LAWN, { r: 1 }), 4.85, 0.03, 0);
      flat(p, 4.4, 6, std('#cfc4a8', { r: 0.95 }), 2.2, 0.05, 0);
      blk(p, base, 18.6, 0.6, 44.6, 7.7, 0, 0);
      blk(p, [red, wall, roofc, red, red, red], 18, 11.4, 44, 8, 0.6, 0);
      for (s = -1; s <= 1; s += 2) {
        blk(p, [red, endm, roofc, red, red, red], 18.8, 11.8, 4.4, 7.6, 0.6, s * 20.2);
        bx(p, 1.0, 0.6, 4.8, wh, 7.9, 12.7, s * 20.2);
        blk(p, base, 0.4, 0.7, 19.4, 1.4, 0, s * 13.3);                           /* compound wall and railing */
        xplane(p, 19.4, 1.1, cutM(railTex(17)), 1.6, 1.25, s * 13.3);
      }
      blk(p, [red, cen, roofc, red, red, red], 4, 12.8, 13, 6.6, 0.6, 0);
      bx(p, 0.9, 0.45, 44, wh, 7.85, 11.825, 0);
      xplane(p, 44, 0.9, cutM(balTex(50, MY_WH), 0.7), 8.15, 12.5, 0);
      bx(p, 0.4, 0.1, 44, wh, 8.15, 13.0, 0);
      inst(p, mergeG('hzmyurn', function () { return [pt(B(0.36, 0.3, 0.36), MY_WH, 0, 0.15, 0), pt(S(0.22, 10, 8), MY_WH, 0, 0.52, 0, 1, 1.2, 1), pt(K(0.1, 0.25, 8), MY_WH, 0, 0.85, 0)]; }), vcM(0.7),
        [[8.15, U, -15.5], [8.15, U, -11.5], [8.15, U, -7.5], [8.15, U, 7.5], [8.15, U, 11.5], [8.15, U, 15.5]]);
      bx(p, 4.6, 0.4, 13.8, wh, 8.6, 13.4, 0);                                     /* centre pediment */
      h.mesh(pedG(13.4, 2.8, 4.4), red, 8.6, 13.6, 0, p);
      for (s = -1; s <= 1; s += 2) { var rk = bx(p, 4.7, 0.3, 7.3, wh, 8.6, 15.15, s * 3.35); rk.rotation.x = s * 0.396; }
      xplane(p, 1.6, 1.6, cutM(oculusTex(), 0.6), 6.37, 14.5, 0);
      blk(p, base, 3.9, 0.6, 9, 3.8, 0, 0);                                        /* porch */
      h.mesh(stairsG(3, 0.35, 0.2, 6), base, 2.75, 0, 0, p);
      inst(p, colG('tuscan', 4.4, 0.28, MY_WH, MY_WH), vcM(0.7), [[4.3, 0.6, -3.9], [4.3, 0.6, -1.3], [4.3, 0.6, 1.3], [4.3, 0.6, 3.9], [6.2, 0.6, -3.9], [6.2, 0.6, 3.9]]);
      bx(p, 3.0, 0.5, 9, wh, 5.2, 5.25, 0);
      xplane(p, 9, 0.85, cutM(balTex(10, MY_WH), 0.7), 3.8, 5.93, 0);
      inst(p, mergeG('hzmygp', function () { return [pt(B(0.7, 2.2, 0.7), '#b9b2a4', 0, 1.1, 0), pt(B(0.85, 0.2, 0.85), MY_WH, 0, 2.3, 0), pt(S(0.22, 8, 6), MY_WH, 0, 2.62, 0)]; }), vcM(0.8),
        [[1.6, 0, -3.3], [1.6, 0, 3.3], [1.6, 0, -23.2], [1.6, 0, 23.2]]);
      [-14, -9.5, 9.5, 14].forEach(function (z, k) { M.scene.bush(p, 6.4, z, 0.2 + k * 0.2); });
      h.tree(p, 3.2, -25.5, 0.5, false); h.tree(p, 3.2, 25.5, 0.2, false); h.tree(p, 12, -26.5, 0.8, true); h.tree(p, 12, 26.5, 0.4, false);
      pips(p, 8, 51, 0.3, 1.2, -20, 20); pips(p, 3, 52, 4.6, 6.0, -2.5, 2.5, 0.6);
      postBoard(p, ['Mayo Hall', 'ಮೇಯೊ ಹಾಲ್'], '#5c2418', '#f6ead2', 4.2, 1.1, 0.9, 1.7, -9);
      return 29;
    },

    /* Bangalore Fort, KR Market: what survives is a stretch of granite wall with round bastions and the Delhi Gate, an ornate
       pointed-arch gateway with carved niches and rosettes; inside the premises stands a small Ganapathi shrine. */
    fort: function (p) {
      var stW = stoneM(7, 2), stB = stoneM(7, 2.5), stG = stoneM(1.2, 3.2), stL = stoneM(1.4, 1), top = std('#7d766a', { r: 0.95 });
      var mp = [], i, s, a, z;
      flat(p, 25, 62, std(LAWN, { r: 1 }), 21.5, 0.03, 0);
      flat(p, 9, 66, std('#b9a888', { r: 1 }), 4.5, 0.02, 0);
      for (s = -1; s <= 1; s += 2) {
        blk(p, [stW, stW, top, stW, stW, stW], 3, 7, 24.5, 6, 0, s * 18.75);     /* curtain wall */
        blk(p, stL, 3, 3.6, 2.4, 6, 0, s * 32.2);                                 /* broken end */
        blk(p, [stG, stG, top, stG, stG, stG], 7, 11, 4.1, 3.5, 0, s * 4.45);     /* gate piers */
        cy(p, 4.0, 4.3, 8.5, 18, stB, 6.5, 4.25, s * 14);                          /* round bastion */
        cy(p, 4.25, 4.25, 0.4, 18, top, 6.5, 8.7, s * 14);
        for (a = 0; a < 12; a++) mp.push([6.5 + Math.cos(a / 12 * PI * 2) * 3.9, 9.4, s * 14 + Math.sin(a / 12 * PI * 2) * 3.9, -a / 12 * PI * 2]);
        for (i = 0; i < 15; i++) { z = 7.2 + i * 1.6; if (Math.abs(z - 14) > 4.6) mp.push([6.4, 7.5, s * z]); }
      }
      blk(p, [stG, stG, top, stG, stG, stG], 7, 3.18, 4.8, 3.5, 7.82, 0);       /* over the passage */
      for (i = 0; i < 10; i++) mp.push([3.9, 11.5, -6 + i * 1.333]);
      inst(p, h.boxG(0.8, 1, 0.9), std('#8c8476', { r: 0.95 }), mp);              /* merlons */
      xplane(p, 13, 11, cutM(fortGateTex(), 0.9), 3.46, 5.5, 0);
      h.mesh(fortBandG(), std('#b3aa98', { r: 0.85 }), 3.1, 0, 0, p);
      flat(p, 7, 4.8, std('#6f685d', { r: 1 }), 7, 0.05, 0);
      h.mesh(shrineG(), vcM(0.85), 18, 0, 0, p);
      M.scene.bush(p, 13, -5, 0.3); M.scene.bush(p, 13, 5, 0.7);
      h.tree(p, 25, -9, 0.3, false); h.tree(p, 27, 10, 0.6, false); h.tree(p, 31, -24, 0.8, true); h.tree(p, 30, 24, 0.2, false);
      pips(p, 6, 71, 0.4, 2.8, -9, 9); pips(p, 3, 72, 12, 15.5, -6, 6);
      postBoard(p, ['Bangalore Fort', 'ಬೆಂಗಳೂರು ಕೋಟೆ'], '#4a3b2a', '#f4e8cf', 4.6, 1.2, 0.9, 1.8, -24);
      return 34;
    },

    /* Tipu Sultan's Summer Palace (1791): two-storey Indo-Islamic palace of teak on a stone plinth; each floor is a veranda of
       carved pillars carrying cusped arches, with the durbar balcony at the centre of the upper floor, a parapet with small corner
       minarets and finials, and a lawn with a path in front. */
    tipupalace: function (p) {
      var och = std('#c08b52', { r: 0.9 }), teak = std('#6b4429', { r: 0.8 }), plin = std('#a99f8d', { r: 0.9 }), wallm = std('#ffffff', { r: 0.9, map: tpWallTex() });
      var arch = cutM(tpArchTex(12), 0.85), lo = [], up = [], i, z, s;
      flat(p, 13.5, 46, std(LAWN, { r: 1 }), 6.75, 0.03, 0);
      flat(p, 13.5, 3.2, std('#b98a5c', { r: 0.95 }), 6.75, 0.05, 0);
      blk(p, plin, 22, 1.2, 36, 14, 0, 0);
      h.mesh(stairsG(4, 0.35, 0.3, 6), plin, 12.6, 0, 0, p);
      blk(p, [och, wallm, och, och, och, och], 17, 9.1, 34, 17.5, 1.2, 0);
      for (i = 0; i <= 12; i++) { z = -16.5 + i * 2.75; lo.push([15, 1.2, z]); up.push([15, 6.5, z]); }
      up.push([13.3, 6.5, -3.4], [13.3, 6.5, 3.4]);
      inst(p, tpPillarG(3.6), vcM(0.8), lo); inst(p, tpPillarG(2.6), vcM(0.8), up);
      xplane(p, 33, 1.2, arch, 15, 5.4, 0); xplane(p, 33, 1.2, arch, 15, 9.7, 0);   /* cusped arcades of both floors */
      bx(p, 3.4, 0.5, 34.4, teak, 15.9, 6.25, 0);
      xplane(p, 33, 0.8, cutM(jaliTex(36), 0.85), 14.85, 6.9, 0);
      bx(p, 21, 0.45, 35.2, teak, 24.6, 10.525, 0);
      bx(p, 0.4, 0.8, 35.2, och, 14.3, 11.15, 0);
      for (s = -1; s <= 1; s += 2) bx(p, 21, 0.8, 0.4, och, 24.6, 11.15, s * 17.4);
      bx(p, 0.55, 0.14, 35.4, teak, 14.3, 11.62, 0);
      blk(p, [och, och, teak, och, och, och], 9, 1.5, 12, 21, 10.75, 0);
      inst(p, tpMinaretG(), vcM(0.75), [[14.3, 11.55, -17.4], [14.3, 11.55, 17.4], [34.9, 11.55, -17.4], [34.9, 11.55, 17.4]]);
      inst(p, tpFinialG(), vcM(0.6), [[14.3, 11.69, -11], [14.3, 11.69, -5.5], [14.3, 11.69, 0], [14.3, 11.69, 5.5], [14.3, 11.69, 11]]);
      bx(p, 1.9, 0.3, 7.6, teak, 13.95, 6.35, 0);                                  /* durbar balcony */
      xplane(p, 7.4, 0.9, cutM(jaliTex(8), 0.85), 13.05, 6.95, 0);
      var can = h.mesh(G('hztpcan', function () { var c = new T.CylinderGeometry(1.15, 1.15, 7.8, 12, 1, false, PI / 2, PI); c.rotateX(PI / 2); return c; }), teak, 14.0, 9.1, 0, p);
      can.scale.y = 0.5;
      [[4, -5.5], [4, 5.5], [10, -5.5], [10, 5.5]].forEach(function (q, k) { M.scene.bush(p, q[0], q[1], 0.25 * k); });
      h.tree(p, 2.5, -19, 0.4, true); h.tree(p, 2.5, 19, 0.7, false); h.tree(p, 10.5, -21.5, 0.2, false); h.tree(p, 10.5, 21.5, 0.9, false);
      pips(p, 8, 61, 1.5, 12, -15, 15);
      postBoard(p, ["Tipu Sultan's Summer Palace", 'ಟಿಪ್ಪು ಸುಲ್ತಾನ್ ಬೇಸಿಗೆ ಅರಮನೆ'], '#5a3c26', '#f6ecd3', 6.6, 1.4, 0.9, 1.9, -9);
      return 24;
    },

    /* Freedom Park: the 1860s Central Jail turned into a park (2008). Granite jail walls, the old entrance block, a barrack and
       the central watchtower are kept; in front are lawns, an amphitheatre with a stage and the protest area under a shamiana. */
    freedompark: function (p) {
      var stn = stoneM(8, 1.7), stn2 = stoneM(2.5, 2.2), stn3 = stoneM(5, 1.3), top = std('#7d766a', { r: 0.95 }), tile = std('#8b4a33', { r: 0.85, flat: true });
      var lawn = std(LAWN, { r: 1 }), tx = 33, tz = -8, s;
      flat(p, 18, 68, lawn, 9, 0.03, 0); flat(p, 30, 66, lawn, 34.2, 0.03, 0);
      flat(p, 10, 16, std('#c8bfae', { r: 0.95 }), 6, 0.05, 10);
      h.mesh(fpAmphG(), vcM(0.9, true), 7.5, 0, -15, p);
      h.mesh(fpTentG(), vcM(0.85, true), 6, 0, 10, p);
      for (s = -1; s <= 1; s += 2) blk(p, [stn, stn, top, stn, stn, stn], 1.2, 6, 28.5, 18, 0, s * 18.75);   /* jail walls */
      blk(p, [stn2, std('#ffffff', { r: 0.95, map: fpGateTex() }), top, stn2, stn2, stn2], 4, 7.6, 9, 16.6, 0, 0);
      h.mesh(gabG(4.6, 1.6, 9.6), tile, 18.6, 7.6, 0, p);
      cy(p, 2.6, 3.0, 13, 8, stoneM(5, 4), tx, 6.5, tz);                           /* watchtower */
      cy(p, 3.5, 3.5, 0.5, 8, top, tx, 13.25, tz);
      h.mesh(G('hzfprail', function () { return new T.CylinderGeometry(3.4, 3.4, 0.9, 16, 1, true); }), cutM(railTex(24)), tx, 13.95, tz, p);
      cy(p, 2.3, 2.3, 2.6, 8, std('#ffffff', { r: 0.9, map: fpRoomTex() }), tx, 14.8, tz);
      cone(p, 3.1, 2.6, 8, tile, tx, 16.1, tz);
      blk(p, [stn3, std('#ffffff', { r: 0.95, map: fpBarTex() }), stn3, stn3, stn3, stn3], 8, 4.4, 22, 24, 0, 17);   /* barrack */
      h.mesh(gabG(8.8, 2.4, 22.6), tile, 28, 4.4, 17, p);
      M.scene.bush(p, 16.2, 7.5, 0.3); M.scene.bush(p, 16.2, -5, 0.7);
      h.tree(p, 3, -30, 0.3, false); h.tree(p, 3, 30, 0.6, true); h.tree(p, 13, 25, 0.8, false); h.tree(p, 14, -29, 0.1, false); h.tree(p, 42, 4, 0.5, false); h.tree(p, 40, -22, 0.9, false);
      pips(p, 10, 33, 3, 9.5, 7.5, 13.5); pips(p, 4, 34, 1, 5, -11, -3);
      postBoard(p, ['Freedom Park', 'ಸ್ವಾತಂತ್ರ್ಯ ಉದ್ಯಾನ'], '#2f5d3a', '#f4f0e0', 4.6, 1.2, 0.9, 1.8, 0);
      return 35;
    },

    /* Ashoka Pillar, Jayanagar (1948): a cream stone pillar with the four-lion capital on a stepped base, standing in a small
       circle shaded by trees with the Lalbagh wall on one side. */
    ashokapillar: function (p) {
      var cx = 10, s;
      cy(p, 7.6, 7.6, 0.36, 40, std('#d5d0c4', { r: 0.9 }), cx, 0.18, 0);
      disc(p, 7.3, std(LAWN, { r: 1 }), cx, 0.37, 0);
      disc(p, 3.3, std('#c9bfa8', { r: 0.95 }), cx, 0.38, 0);
      h.mesh(G('hzapf', function () { return new T.CylinderGeometry(7.25, 7.25, 0.9, 40, 1, true); }), cutM(railTex(50)), cx, 0.81, 0, p);
      h.mesh(apPillarG(), vcM(0.8), cx, 0.36, 0, p);
      h.mesh(h.cylG(0.78, 0.78, 0.55, 24), std('#ffffff', { r: 0.8, map: apFriezeTex() }), cx, 11.935, 0, p);
      inst(p, apLionG(), vcM(0.75), [[cx, 12.21, 0, 0], [cx, 12.21, 0, PI / 2], [cx, 12.21, 0, PI], [cx, 12.21, 0, -PI / 2]]);
      blk(p, std('#9c968b', { r: 0.9 }), 0.6, 1.0, 34, 21, 0, 0);                 /* Lalbagh boundary wall */
      xplane(p, 34, 1.4, cutM(railTex(24)), 21.3, 1.7, 0);
      inst(p, benchG(), vcM(0.8), [[19.8, 0, -6], [19.8, 0, 6]]);
      [[15, 3], [15, -3], [5, 3], [5, -3]].forEach(function (q, k) { M.scene.bush(p, q[0], q[1], 0.2 + k * 0.2); });
      for (s = -1; s <= 1; s += 2) { h.tree(p, 3, s * 11, 0.3 + s * 0.1, false); h.tree(p, 17, s * 11, 0.6, s > 0); h.tree(p, 25, s * 8, 0.8, false); }
      pips(p, 6, 81, 0.6, 2.2, -12, 12);
      postBoard(p, ['Ashoka Pillar', 'ಅಶೋಕ ಸ್ತಂಭ'], '#2f4a6b', '#ffffff', 4.2, 1.1, 0.9, 1.7, -9);
      return 17;
    },

    /* Lalbagh West Gate: an arched gateway with chhatri-topped piers and iron gates in the garden's railing wall, big trees
       behind and flower sellers on the pavement outside. */
    lalbaghgate: function (p) {
      var cr = std('#e8dcbf', { r: 0.85 }), gr = std('#9c968b', { r: 0.9 }), trim = std('#c9b48a', { r: 0.8 }), wp = [], i, s;
      flat(p, 34, 62, std(LAWN, { r: 1 }), 22.9, 0.03, 0);
      flat(p, 24, 6.4, std('#c9b48e', { r: 0.95 }), 17.9, 0.05, 0);
      flat(p, 3.4, 62, std('#b9b2a4', { r: 0.95 }), 1.7, 0.02, 0);
      h.mesh(lbGateG(), cr, 3.4, 0, 0, p);
      bx(p, 2.9, 0.5, 18.6, trim, 4.6, 9.75, 0);
      h.mesh(G('hzlbcrest', function () { var c = new T.CylinderGeometry(3.2, 3.2, 0.6, 20, 1, false, 0, PI); c.rotateZ(PI / 2); return c; }), cr, 4.2, 10.0, 0, p);
      bboard(p, ['LALBAGH', 'ಲಾಲ್‌ಬಾಗ್'], '#e8dcbf', '#2e4a2a', 4.2, 1.5, 3.86, 11.05, 0, 'x', false);
      h.mesh(G('hzlbring', function () { var t = new T.TorusGeometry(3.15, 0.2, 6, 18, PI); t.rotateY(PI / 2); return t; }), trim, 3.4, 4.6, 0, p);
      bx(p, 0.5, 0.9, 0.7, trim, 3.25, 7.75, 0);                                   /* keystone */
      inst(p, lbPierG(), vcM(0.85), [[3.4, 0, -8.4], [3.4, 0, -3.95], [3.4, 0, 3.95], [3.4, 0, 8.4]]);
      inst(p, G('hzlbleaf', function () { return new T.PlaneGeometry(2.9, 4.4); }), cutM(ironTex(), 0.5), [[7.25, 2.2, -2.85], [7.25, 2.2, 2.85]]);
      for (s = -1; s <= 1; s += 2) {
        blk(p, gr, 0.6, 0.9, 20.6, 3.7, 0, s * 19.3);
        xplane(p, 20.6, 1.5, cutM(railTex(14)), 4.0, 1.65, s * 19.3);
        for (i = 0; i < 5; i++) wp.push([4.0, 0, s * (13.1 + i * 4.1)]);
      }
      inst(p, lbWallPierG(), vcM(0.85), wp);
      blk(p, cr, 2.4, 2.6, 2.4, 7, 0, 6.5);                                        /* ticket booth */
      h.mesh(G('hzpyr4', function () { var c = new T.ConeGeometry(0.7071, 1, 4); c.rotateY(PI / 4); return c; }), std('#8b4a33', { r: 0.85, flat: true }), 8.2, 3.05, 6.5, p).scale.set(3.2, 0.9, 3.2);
      inst(p, h.boxG(1.7, 0.12, 1.5), std('#7d5a3b', { r: 0.95 }), LB_ZS.map(function (z) { return [1.4, 0.06, z]; }));
      h.mesh(lbFlowersG(), vcM(0.95), 0, 0, 0, p);
      h.mesh(lbUmbrellaG(), vcM(0.8), 0, 0, 0, p);
      [[8.5, -4.6], [8.5, 4.6], [15, -4.6], [15, 4.6]].forEach(function (q, k) { M.scene.bush(p, q[0], q[1], 0.15 + k * 0.2); });
      [[11, -13], [11, 13], [19, -24], [19, 24], [27, -10], [27, 10], [35, 0]].forEach(function (q, k) { h.tree(p, q[0], q[1], hsh(k * 7 + 3), k === 2); });
      LB_ZS.forEach(function (z, k) { pips(p, 1, 101 + k, 2.2, 2.4, z - 0.2, z + 0.2); });
      pips(p, 6, 111, 0.2, 3.2, -10, 10);
      return 31;
    },

    /* Jawaharlal Nehru Planetarium (1989), T. Chowdaiah Road: a white hemispherical dome (15 m projection dome inside) on a
       circular building, with a science park in front. */
    planetarium: function (p) {
      var wh = std('#f2f1ec', { r: 0.6 }), pave = std('#c9c2b2', { r: 0.95 });
      flat(p, 44, 56, std(LAWN, { r: 1 }), 22, 0.02, 0);
      disc(p, 17, pave, 30, 0.04, 0);
      flat(p, 14, 4, pave, 7, 0.05, 0);
      cy(p, 14, 14, 4.5, 40, std('#ffffff', { r: 0.85, map: plBaseTex() }), 30, 2.25, 0);
      cy(p, 14.6, 14.6, 0.45, 40, wh, 30, 4.725, 0);
      cy(p, 10, 10, 2.6, 36, wh, 30, 6.25, 0);
      cy(p, 10.35, 10.35, 0.3, 36, std('#d9d6cc', { r: 0.6 }), 30, 7.7, 0);
      h.mesh(G('hzpldome', function () { return new T.SphereGeometry(10, 40, 14, 0, PI * 2, 0, PI / 2); }), std('#f5f5f0', { r: 0.42 }), 30, 7.85, 0, p);
      cy(p, 0.5, 0.7, 0.5, 12, std('#b9bcbf', { r: 0.4, m: 0.6 }), 30, 18.05, 0);
      blk(p, [wh, h.GLASS, wh, wh, wh, wh], 4.5, 4.2, 9, 13, 0, 0);               /* entrance porch */
      bx(p, 6, 0.4, 11, wh, 14.5, 4.4, 0);
      inst(p, h.cylG(0.22, 0.22, 4.2, 10), wh, [[12, 2.1, -4.8], [12, 2.1, 4.8]]);
      bboard(p, ['JAWAHARLAL NEHRU PLANETARIUM', 'ಜವಾಹರಲಾಲ್ ನೆಹರು ತಾರಾಲಯ'], '#f2f1ec', '#1d3557', 9, 1.3, 11.45, 5.3, 0, 'x', true);
      h.mesh(plRocketG(), vcM(0.5), 6, 0, -12, p);                                 /* science park */
      h.mesh(plSundialG(), vcM(0.8), 6.5, 0, 9, p);
      h.mesh(h.sphereG(1.1, 20, 14), std('#ffffff', { r: 0.5, map: earthTex() }), 10.5, 2.7, -5, p);
      cy(p, 0.08, 0.3, 1.6, 8, std('#6f747b', { r: 0.4, m: 0.6 }), 10.5, 0.8, -5);
      h.mesh(plDishG(), vcM(0.35, true), 11, 0, 13, p);
      [[2.5, -4], [2.5, 4], [13, -8], [13, 8]].forEach(function (q, k) { M.scene.bush(p, q[0], q[1], 0.2 + k * 0.2); });
      h.tree(p, 3, -25, 0.4, false); h.tree(p, 3, 25, 0.7, true); h.tree(p, 40, -21, 0.2, false); h.tree(p, 40, 21, 0.6, false);
      pips(p, 10, 91, 2, 13, -16, 16);
      postBoard(p, ['Jawaharlal Nehru Planetarium', 'ಜವಾಹರಲಾಲ್ ನೆಹರು ತಾರಾಲಯ'], '#1d3557', '#ffffff', 6.4, 1.4, 0.9, 1.9, 6);
      return 28;
    }
  };

  window.R3X = window.R3X || {};
  window.R3X.lm = Object.assign(window.R3X.lm || {}, lm);
})();
