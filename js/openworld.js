/* Bangalore Rush 3D: open-world Freestyle. Drive anywhere in Bangalore on the real road network.
   Data: js/ow-data.js (window.BLR_OW, from OpenStreetMap via tools/build_openworld.py). Models: js/models*.js (R3M, R3X).
   Coordinates: x metres east, y metres north of 12.97 N, 77.60 E; in three.js X = x, Z = -y, heading 0 = north.
   The city streams in 200 m chunks around the player: roads (with real widths, flyovers and markings), pavements,
   ground coloured by land use, lakes, roadside buildings by zone, trees, street lamps and the landmark models.
   window.OW.start({ veh: 'auto'|'bike', at: [x, y] | placeName, onExit: fn }) shows it; OW.stop() hides it. */
(function () {
  'use strict';
  var T = window.THREE, M = window.R3M, D = window.BLR_OW;
  var OW = window.OW = { available: !!(T && M && D && D.roads), active: false };
  if (!OW.available) return;

  /* ---------------- helpers ---------------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hsh(n) { n |= 0; n = (n ^ 61) ^ (n >>> 16); n = (n + (n << 3)) | 0; n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); n = n ^ (n >>> 15); return (n >>> 0) / 4294967296; }
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function canvasTex(w, h, paint, repeat) {
    var c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
    var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4;
    if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  }

  /* ---------------- road network ---------------- */
  var CLASS_HALF = [7.5, 7.0, 6.0, 5.0, 4.0, 3.4, 3.0, 2.6, 2.5];   /* motorway .. service, half width in metres */
  var WAYS = [], CELL = 200, GRID = new Map(), ENDS = new Map();
  function ckey(ix, iy) { return (ix + 2000) * 8192 + (iy + 2000); }
  (function decode() {
    D.roads.forEach(function (r, wi) {
      var c = r[0], x = 0, y = 0, p = [];
      for (var k = 4; k < r.length; k += 2) { x += r[k]; y += r[k + 1]; p.push(x, y); }
      var n = p.length / 2, cum = new Float32Array(n), L = 0, i;
      for (i = 1; i < n; i++) { L += Math.hypot(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1]); cum[i] = L; }
      var one = !!(r[3] & 1), link = !!(r[3] & 4), half = Math.max(CLASS_HALF[c] || 3, r[2] ? r[2] * 1.65 : 0);
      if (one && !r[2]) half = Math.max(2.8, CLASS_HALF[c] * 0.62);
      if (link) half = Math.min(half, 4.2);
      var h = new Float32Array(n), bridge = !!(r[3] & 2) && L >= 120 && c <= 4;
      if (bridge) { var H = c <= 2 ? 7 : 6, R = Math.min(110, L * 0.38); for (i = 0; i < n; i++) h[i] = H * smooth(Math.min(cum[i], L - cum[i]) / R); }
      var w = { i: wi, c: c, name: r[1] >= 0 ? D.names[r[1]] : '', one: one, half: half, p: p, n: n, cum: cum, len: L, h: h, bridge: bridge };
      /* miter offsets: unit left normals at each vertex, scaled so both edges stay parallel */
      var ox = new Float32Array(n), oy = new Float32Array(n);
      for (i = 0; i < n; i++) {
        var ax = 0, ay = 0, bx = 0, by = 0, d;
        if (i > 0) { ax = p[2 * i] - p[2 * i - 2]; ay = p[2 * i + 1] - p[2 * i - 1]; d = Math.hypot(ax, ay) || 1; ax /= d; ay /= d; }
        if (i < n - 1) { bx = p[2 * i + 2] - p[2 * i]; by = p[2 * i + 3] - p[2 * i + 1]; d = Math.hypot(bx, by) || 1; bx /= d; by /= d; }
        if (i === 0) { ax = bx; ay = by; } if (i === n - 1) { bx = ax; by = ay; }
        var tx = ax + bx, ty = ay + by, tl = Math.hypot(tx, ty); if (tl < 1e-6) { tx = bx; ty = by; tl = 1; } tx /= tl; ty /= tl;
        var mx = -ty, my = tx, dot = mx * -by + my * bx, s = 1 / Math.max(0.5, Math.abs(dot) || 1);
        ox[i] = mx * s; oy[i] = my * s;
      }
      w.ox = ox; w.oy = oy;
      WAYS.push(w);
      for (i = 0; i < n - 1; i++) {
        var x0 = Math.min(p[2 * i], p[2 * i + 2]) - half - 3, x1 = Math.max(p[2 * i], p[2 * i + 2]) + half + 3;
        var y0 = Math.min(p[2 * i + 1], p[2 * i + 3]) - half - 3, y1 = Math.max(p[2 * i + 1], p[2 * i + 3]) + half + 3;
        for (var gx = Math.floor(x0 / CELL); gx <= Math.floor(x1 / CELL); gx++) for (var gy = Math.floor(y0 / CELL); gy <= Math.floor(y1 / CELL); gy++) {
          var k2 = ckey(gx, gy), a = GRID.get(k2); if (!a) GRID.set(k2, a = []); a.push(wi, i);
        }
      }
      [0, n - 1].forEach(function (e) { var ek = Math.round(p[2 * e]) + ',' + Math.round(p[2 * e + 1]), l = ENDS.get(ek); if (!l) ENDS.set(ek, l = []); l.push(wi, e === 0 ? 0 : 1); });
    });
  })();
  /* nearest road to (x, y) within maxD: way, segment, t, distance, height there */
  var NR = { w: null, s: 0, t: 0, d: 1e9, h: 0, px: 0, py: 0 };
  function nearestRoad(x, y, maxD, filter) {
    var best = 1e9, bw = null, bs = 0, bt = 0, cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), r = maxD > CELL ? 2 : 1;
    for (var gx = cx - r; gx <= cx + r; gx++) for (var gy = cy - r; gy <= cy + r; gy++) {
      var a = GRID.get(ckey(gx, gy)); if (!a) continue;
      for (var k = 0; k < a.length; k += 2) {
        var w = WAYS[a[k]], i = a[k + 1]; if (filter && !filter(w)) continue;
        var p = w.p, ax = p[2 * i], ay = p[2 * i + 1], dx = p[2 * i + 2] - ax, dy = p[2 * i + 3] - ay, L2 = dx * dx + dy * dy || 1;
        var t = clamp(((x - ax) * dx + (y - ay) * dy) / L2, 0, 1), qx = ax + dx * t - x, qy = ay + dy * t - y, d = Math.sqrt(qx * qx + qy * qy) - w.half;
        if (d < best) { best = d; bw = w; bs = i; bt = t; }
      }
    }
    if (!bw || best > maxD) return null;
    var p2 = bw.p;
    NR.w = bw; NR.s = bs; NR.t = bt; NR.d = best; NR.h = bw.h[bs] + (bw.h[bs + 1] - bw.h[bs]) * bt;
    NR.px = p2[2 * bs] + (p2[2 * bs + 2] - p2[2 * bs]) * bt; NR.py = p2[2 * bs + 1] + (p2[2 * bs + 3] - p2[2 * bs + 1]) * bt;
    return NR;
  }
  function wayPoint(w, s, out) {
    s = clamp(s, 0, w.len); var i = 0, lo = 0, hi = w.n - 1;
    while (hi - lo > 1) { var m = (lo + hi) >> 1; if (w.cum[m] <= s) lo = m; else hi = m; } i = lo;
    var sl = (w.cum[i + 1] - w.cum[i]) || 1, t = (s - w.cum[i]) / sl, p = w.p;
    out.x = p[2 * i] + (p[2 * i + 2] - p[2 * i]) * t; out.y = p[2 * i + 1] + (p[2 * i + 3] - p[2 * i + 1]) * t;
    out.dx = (p[2 * i + 2] - p[2 * i]) / sl; out.dy = (p[2 * i + 3] - p[2 * i + 1]) / sl; out.h = w.h[i] + (w.h[i + 1] - w.h[i]) * t;
    return out;
  }

  /* land use grid: '.' unknown, R houses, C shops, I industrial, S campus, G green, W water */
  var GD = D.grid, ZR = [];
  (function () { GD.rows.forEach(function (row) { var out = '', m = row.match(/[A-Z.]\d*/g) || []; m.forEach(function (q) { out += q.charAt(0).repeat(q.length > 1 ? +q.slice(1) : 1); }); ZR.push(out); }); })();
  function zoneAt(x, y) { var c = Math.floor((x - GD.x0) / GD.cell), r = Math.floor((y - GD.y0) / GD.cell); return r >= 0 && r < ZR.length && c >= 0 && c < GD.w ? ZR[r].charAt(c) || '.' : '.'; }

  /* old core to new areas (same idea as the race routes): 0 faded and streaked, 1 fresh and bright */
  var AREA_TONE = [[12.9767, 77.5713, 0.05], [12.9650, 77.5770, 0], [12.9690, 77.5680, 0.05], [12.9857, 77.6050, 0.12], [13.0031, 77.5643, 0.3], [12.9420, 77.5750, 0.3],
    [12.9900, 77.5530, 0.3], [13.0280, 77.5400, 0.2], [13.0300, 77.5200, 0.1], [12.9308, 77.5838, 0.45], [13.0070, 77.6960, 0.2], [13.0358, 77.5970, 0.5],
    [13.1007, 77.5963, 0.5], [12.9250, 77.5460, 0.4], [12.9166, 77.6101, 0.55], [12.9063, 77.5857, 0.55], [12.9750, 77.6070, 0.75], [12.9784, 77.6408, 0.8],
    [12.9352, 77.6245, 0.8], [12.9116, 77.6389, 0.85], [12.9260, 77.6762, 0.9], [12.9569, 77.7011, 0.7], [12.9698, 77.7500, 0.95], [12.8456, 77.6603, 0.9]];
  var KX = Math.cos(12.97 * Math.PI / 180) * 111320, KY = 110574;
  function toXY(lat, lon) { return [(lon - 77.6) * KX, (lat - 12.97) * KY]; }
  var TONES = AREA_TONE.map(function (a) { var q = toXY(a[0], a[1]); return [q[0], q[1], a[2]]; });
  function toneAt(x, y) { var sw = 0, st = 0; TONES.forEach(function (z) { var dx = (x - z[0]) / 1000, dy = (y - z[1]) / 1000, w = 1 / (dx * dx + dy * dy + 0.64); sw += w; st += w * z[2]; }); return st / sw; }

  /* places for the HUD and the teleport list */
  var PLACES = (D.places || []).map(function (q) { return { name: q[0], x: q[1], y: q[2], major: !!q[3] }; });
  function placeNear(x, y) { var b = null, bd = 1e12; for (var i = 0; i < PLACES.length; i++) { var d = (PLACES[i].x - x) * (PLACES[i].x - x) + (PLACES[i].y - y) * (PLACES[i].y - y); if (d < bd) { bd = d; b = PLACES[i]; } } return b; }

  /* ---------------- materials and textures ---------------- */
  var MAT = null;
  function makeMaterials() {
    var PH = window.BLR_TEX, loader = new T.TextureLoader();
    function po(m, f) { m.polygonOffset = true; m.polygonOffsetFactor = -f; m.polygonOffsetUnits = -f * 4; return m; }
    var asphalt = null;
    if (PH && PH.asphalt) { asphalt = loader.load(PH.asphalt.diff); asphalt.wrapS = asphalt.wrapT = T.RepeatWrapping; asphalt.encoding = T.sRGBEncoding; asphalt.anisotropy = 8; }
    function lin(name, key) { if (!PH || !PH[name] || !PH[name][key]) return null; var t = loader.load(PH[name][key]); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t; }
    var aN = lin('asphalt', 'nor'), aR = lin('asphalt', 'rough'), pN = lin('paving', 'nor'), cD = null;
    if (PH && PH.concrete) { cD = loader.load(PH.concrete.diff); cD.wrapS = cD.wrapT = T.RepeatWrapping; cD.encoding = T.sRGBEncoding; }
    var paving = null;
    if (PH && PH.paving) { paving = loader.load(PH.paving.diff); paving.wrapS = paving.wrapT = T.RepeatWrapping; paving.encoding = T.sRGBEncoding; paving.anisotropy = 4; }
    var mark = canvasTex(16, 64, function (g) { g.clearRect(0, 0, 16, 64); g.fillStyle = '#f4f1e6'; g.fillRect(0, 0, 16, 34); }, true);
    var groundT = M.tex.ground(); groundT.wrapS = groundT.wrapT = T.RepeatWrapping;
    MAT = {
      major: po(new T.MeshStandardMaterial({ color: '#7d7f84', map: asphalt, normalMap: aN, roughnessMap: aR, roughness: 1, normalScale: new T.Vector2(1.2, 1.2) }), 3),
      minor: po(new T.MeshStandardMaterial({ color: '#8e8c88', map: asphalt, normalMap: aN, roughnessMap: aR, roughness: 1, normalScale: new T.Vector2(1.4, 1.4) }), 2),
      pave: po(new T.MeshStandardMaterial({ color: '#b9b3a6', map: paving, normalMap: pN, roughness: 0.95 }), 1),
      mark: po(new T.MeshStandardMaterial({ color: '#ffffff', map: mark, transparent: true, roughness: 0.7, depthWrite: false }), 4),
      yellow: po(new T.MeshStandardMaterial({ color: '#f2c21c', map: mark, transparent: true, roughness: 0.7, depthWrite: false }), 4),
      ground: new T.MeshStandardMaterial({ map: groundT, vertexColors: true, roughness: 1 }),
      water: po(new T.MeshStandardMaterial({ color: '#2f5560', roughness: 0.08, metalness: 0.6 }), 0.5),
      concrete: new T.MeshStandardMaterial({ color: '#b9b5ad', roughness: 0.9, side: T.DoubleSide }),
      plain: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: T.DoubleSide }),
      roof: new T.MeshStandardMaterial({ color: '#a29d94', map: cD, roughness: 0.95 }),
      sign: null, facade: {}
    };
    MAT.water.userData.water = true;
    ['shop', 'house', 'apt', 'tech', 'shed'].forEach(function (k) { [0, 1].forEach(function (g) { MAT.facade[k + g] = new T.MeshStandardMaterial({ map: facadeTex(k, g), vertexColors: true, roughness: k === 'tech' ? 0.25 : 0.88, metalness: k === 'tech' ? 0.45 : 0 }); }); });
    MAT.sign = new T.MeshStandardMaterial({ map: signAtlas(), roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.05 });
    MAT.sign.emissiveMap = MAT.sign.map;
  }
  /* facades: one texture is 2 bays (7 m) wide and 4 floors (12.8 m) tall; walls are white so vertex colours paint them */
  var PHOTO = {};
  function photoImg(name, cb) {
    var PH = window.BLR_TEX; if (!PH || !PH[name]) return;
    var P = PHOTO[name] || (PHOTO[name] = { img: null, cbs: [] });
    if (P.img) { cb(P.img); return; }
    P.cbs.push(cb);
    if (P.cbs.length === 1) { var im = new Image(); im.onload = function () { P.img = im; P.cbs.forEach(function (f) { try { f(im); } catch (e) {} }); P.cbs = []; }; im.src = PH[name].diff; }
  }
  function facadeTex(kind, grimy) {
    var t = canvasTex(256, 512, function (g, W, H) { paintFacade(g, W, H, kind, grimy, null); }, true);
    if (kind !== 'tech') photoImg(kind === 'shed' ? 'concrete' : 'plaster', function (im) { paintFacade(t.image.getContext('2d'), 256, 512, kind, grimy, im); t.needsUpdate = true; });
    return t;
  }
  /* walls: the plaster photo, greyed and lifted so the building's paint colour (vertex colour) tints it like real emulsion */
  function paintFacade(g, W, H, kind, grimy, photo) {
    (function () {
      var F = 128, b, f, x;
      g.fillStyle = kind === 'tech' ? '#9fb4c4' : kind === 'shed' ? '#d8dde2' : '#f2f0ea'; g.fillRect(0, 0, W, H);
      if (photo) {
        g.save(); try { g.filter = 'grayscale(1) contrast(1.15) brightness(1.25)'; } catch (e) {}
        for (var py = 0; py < H; py += 146) for (var px = 0; px < W; px += 146) g.drawImage(photo, px, py, 146, 146);   /* 146 px = 2 m of plaster */
        g.restore(); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 0, W, H);
      }
      if (kind === 'shed') { for (x = 0; x < W; x += 8) { g.fillStyle = x % 16 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.2)'; g.fillRect(x, 0, 4, H); } g.fillStyle = 'rgba(60,40,20,.25)'; g.fillRect(0, H - 40, W, 40); }
      else if (kind === 'tech') {
        for (f = 0; f < 4; f++) for (b = 0; b < 4; b++) { g.fillStyle = (b + f) % 3 ? '#2f4a63' : '#3d5e7a'; g.fillRect(b * 64 + 3, f * F + 6, 58, F - 22); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(b * 64 + 6, f * F + 8, 14, F - 28); }
      } else for (f = 0; f < 4; f++) {
        var y = H - F * (f + 1);
        for (b = 0; b < 2; b++) {
          x = b * 128;
          if (f === 0 && kind === 'shop') {
            if ((b + (grimy ? 1 : 0)) % 2) { g.fillStyle = '#7f858c'; g.fillRect(x + 8, y + 22, 112, 106); g.fillStyle = 'rgba(0,0,0,.28)'; for (var i = 0; i < 26; i++) g.fillRect(x + 8, y + 24 + i * 4, 112, 1.5); }
            else { g.fillStyle = '#2a2420'; g.fillRect(x + 8, y + 22, 112, 106); for (var j = 0; j < 12; j++) { g.fillStyle = ['#e5484d', '#f4c430', '#2f6f9f', '#2d8a5b', '#f2f0ea', '#d8742a'][(j * 7 + b * 3) % 6]; g.fillRect(x + 14 + (j % 6) * 18, y + 40 + Math.floor(j / 6) * 30, 14, 20); } }
            continue;
          }
          if (f === 0 && kind === 'house') {
            if (b === 0) { g.fillStyle = '#5b3d26'; g.fillRect(x + 40, y + 40, 46, 88); } else { g.fillStyle = '#e9e2d0'; g.fillRect(x + 24, y + 44, 80, 50); g.fillStyle = '#34414c'; g.fillRect(x + 28, y + 48, 72, 42); }
            continue;
          }
          g.fillStyle = '#e3ddd0'; g.fillRect(x + 20, y + 26, 88, 70); g.fillStyle = '#34414c'; g.fillRect(x + 25, y + 31, 78, 60);
          g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(x + 28, y + 33, 18, 56);
          g.strokeStyle = 'rgba(25,25,25,.75)'; g.lineWidth = 2; for (var q = 1; q < 6; q++) { g.beginPath(); g.moveTo(x + 25 + q * 13, y + 31); g.lineTo(x + 25 + q * 13, y + 91); g.stroke(); }
          if (kind === 'apt') { g.fillStyle = '#d8d3c6'; g.fillRect(x + 10, y + 96, 108, 8); g.fillStyle = '#3a3d42'; for (q = 0; q < 12; q++) g.fillRect(x + 12 + q * 9, y + 104, 2, 20); g.fillRect(x + 10, y + 104, 108, 3); }
        }
        g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, y + F - 8, W, 6); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(0, y + F - 9, W, 1.5);
      }
      if (grimy) {
        for (var s = 0; s < 22; s++) { var sx = hsh(s * 13 + 7) * W, sy = hsh(s * 7 + 3) < 0.4 ? 0 : Math.floor(hsh(s * 31) * 4) * F + F - 8, sl = 20 + hsh(s * 3) * 60, gr = g.createLinearGradient(0, sy, 0, sy + sl); gr.addColorStop(0, 'rgba(30,28,24,.4)'); gr.addColorStop(1, 'rgba(30,28,24,0)'); g.fillStyle = gr; g.fillRect(sx, sy, 3 + hsh(s) * 8, sl); }
        g.fillStyle = 'rgba(120,110,90,.16)'; g.fillRect(0, 0, W, H);
        var sp = g.createLinearGradient(0, H - 40, 0, H); sp.addColorStop(0, 'rgba(70,58,44,0)'); sp.addColorStop(1, 'rgba(70,58,44,.5)'); g.fillStyle = sp; g.fillRect(0, H - 40, W, 40);
      }
      /* every wall: a little dust at the base and soft dark under each slab, like real weathering */
      var dg = g.createLinearGradient(0, H - 26, 0, H); dg.addColorStop(0, 'rgba(90,75,55,0)'); dg.addColorStop(1, 'rgba(90,75,55,.28)'); g.fillStyle = dg; g.fillRect(0, H - 26, W, 26);
    })();
  }
  var SHOPS = [['ಶ್ರೀ ಲಕ್ಷ್ಮಿ ದರ್ಶಿನಿ', 'SRI LAKSHMI DARSHINI', '#f2b705', '#1b1b1d'], ['ಭಾರತ್ ಮೊಬೈಲ್ಸ್', 'BHARATH MOBILES', '#1f5fa8', '#fff'], ['ಐಯ್ಯಂಗಾರ್ ಬೇಕರಿ', 'IYENGAR BAKERY', '#c0392b', '#fff3d6'],
    ['ಶ್ರೀ ಸಾಯಿ ಮೆಡಿಕಲ್ಸ್', 'SRI SAI MEDICALS', '#1e7b4f', '#fff'], ['ನಂದಿನಿ ಹಾಲಿನ ಅಂಗಡಿ', 'NANDINI MILK PARLOUR', '#2f6f9f', '#fff'], ['ಜೆರಾಕ್ಸ್ ಸೆಂಟರ್', 'XEROX CENTRE', '#e8742a', '#fff'],
    ['ಮೈಸೂರು ಸಿಲ್ಕ್ಸ್', 'MYSORE SILKS', '#6b2d7a', '#ffd56b'], ['ಶ್ರೀ ಗಣೇಶ್ ಪ್ರಾವಿಷನ್ ಸ್ಟೋರ್ಸ್', 'SRI GANESH PROVISIONS', '#8a1f1f', '#fff'], ['ರೂಪಾ ಫ್ಯಾನ್ಸಿ ಸ್ಟೋರ್', 'ROOPA FANCY STORE', '#d6336c', '#fff'],
    ['ಹೋಟೆಲ್ ಅನ್ನಪೂರ್ಣ', 'HOTEL ANNAPOORNA', '#7b1d1d', '#ffe08a'], ['ವಿಷನ್ ಆಪ್ಟಿಕಲ್ಸ್', 'VISION OPTICALS', '#0f6b8f', '#fff'], ['ಶ್ರೀ ದುರ್ಗಾ ಹಾರ್ಡ್‌ವೇರ್', 'SRI DURGA HARDWARE', '#2c3e50', '#ffd23f'],
    ['ಶ್ರೀ ರಾಘವೇಂದ್ರ ಉಪಾಹಾರ', 'SRI RAGHAVENDRA TIFFINS', '#f4c430', '#7b1d1d'], ['ಮಲ್ಲಿಗೆ ಹೂವಿನ ಅಂಗಡಿ', 'MALLIGE FLOWERS', '#2d8a5b', '#fff'], ['ಉಡುಪಿ ಉಪಾಹಾರ', 'UDUPI UPAHARA', '#c83a2a', '#fff'],
    ['ಮಿಲಿಟರಿ ಹೋಟೆಲ್', 'MILITARY HOTEL', '#3b2a1f', '#f2e2c4'], ['ಲಕ್ಷ್ಮಿ ವೈನ್ಸ್', 'LAKSHMI WINES', '#5a1a2b', '#fff'], ['ಶ್ರೀ ವೆಂಕಟೇಶ್ವರ ಟೆಕ್ಸ್‌ಟೈಲ್ಸ್', 'SRI VENKATESHWARA TEXTILES', '#6b4a12', '#ffd56b'],
    ['ಸ್ಟೈಲ್ ಝೋನ್ ಸಲೂನ್', 'STYLE ZONE SALON', '#d6336c', '#fff'], ['ಜನತಾ ಮೆಡಿಕಲ್ಸ್', 'JANATHA MEDICALS', '#1e7b4f', '#fff'], ['ಡೈಲಿ ಫ್ರೆಶ್ ಮಾರ್ಟ್', 'DAILY FRESH MART', '#e8742a', '#fff'],
    ['ಫಿಲ್ಟರ್ ಕಾಫಿ', 'FILTER KAAPI CORNER', '#3b2a1f', '#f2e2c4'], ['ಹಾಟ್ ಬೇಕ್ ಐಯ್ಯಂಗಾರ್ಸ್', 'HOT BAKE IYENGARS', '#c0392b', '#fff'], ['ಲಲಿತಾ ಜ್ಯುವೆಲ್ಲರ್ಸ್', 'LALITHA JEWELLERS', '#6b4a12', '#ffd56b']];
  var KNF = '"Noto Sans Kannada", "Kannada Sangam MN", "Nirmala UI", sans-serif';
  function signAtlas() {
    return canvasTex(2048, 1024, function (g) {
      for (var i = 0; i < 32; i++) {
        var s = SHOPS[i % SHOPS.length], x = (i % 4) * 512, y = Math.floor(i / 4) * 128;
        g.fillStyle = s[2]; g.fillRect(x, y, 512, 128); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x, y + 4, 512, 3); g.fillRect(x, y + 121, 512, 3);
        g.fillStyle = s[3]; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = '700 42px ' + KNF; g.fillText(s[0], x + 256, y + 44, 490);
        g.font = '800 36px "DM Sans", Arial, sans-serif'; g.fillText(s[1], x + 256, y + 94, 490);
      }
    });
  }

  /* ---------------- geometry builder: plain arrays, one BufferGeometry per material ---------------- */
  function GB() { this.p = []; this.n = []; this.u = []; this.c = []; }
  GB.prototype.quad = function (a, b, c, d, uv, col) {          /* a b c d counter-clockwise seen from the front; points are [X, Y, Z] */
    var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    var P = [a, b, c, a, c, d], U = [0, 1, 2, 0, 2, 3];
    for (var i = 0; i < 6; i++) {
      this.p.push(P[i][0], P[i][1], P[i][2]); this.n.push(nx, ny, nz); this.u.push(uv[U[i] * 2], uv[U[i] * 2 + 1]);
      if (col) this.c.push(col.r, col.g, col.b);
    }
  };
  GB.prototype.mesh = function (mat, shadow) {
    if (!this.p.length) return null;
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2)); if (this.c.length) g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    var m = new T.Mesh(g, mat); m.receiveShadow = true; m.castShadow = !!shadow; m.matrixAutoUpdate = false; m.updateMatrix();
    return m;
  };
  function V3(x, h, y) { return [x, h, -y]; }

  /* ---------------- chunks ---------------- */
  var CHUNKS = new Map(), OCC = new Map(), scene = null, LMK = [];
  var tmpC = null;
  function occKey(x, y) { return Math.floor(x / 4) * 65536 + Math.floor(y / 4); }
  function treeGeo() {
    /* a Bangalore rain tree: tall trunk, three spreading limbs, a wide umbrella of lumpy leaf clumps (darker underneath) */
    var parts = [], R = function (k) { return hsh(k * 7.31 + 2.9); };
    function add(geo, col, leaf) { var q = geo.index ? geo.toNonIndexed() : geo; q.userData = { col: col, leaf: leaf }; parts.push(q); }
    var tr = new T.CylinderGeometry(0.2, 0.34, 3.6, 7); tr.translate(0, 1.8, 0); add(tr, [0.33, 0.25, 0.19], false);
    for (var l = 0; l < 3; l++) {
      var lb = new T.CylinderGeometry(0.09, 0.16, 2.6, 5); lb.translate(0, 1.3, 0); lb.rotateZ(0.75); lb.rotateY(l * 2.1 + 0.4); lb.translate(0, 3.3, 0);
      add(lb, [0.31, 0.24, 0.18], false);
    }
    var clumps = [[0, 5.6, 0, 2.3], [2.3, 5.1, 0.6, 1.8], [-2.1, 5.2, 0.9, 1.9], [0.7, 5.0, -2.3, 1.8], [-1.0, 5.0, -1.9, 1.7], [1.4, 5.3, 2.0, 1.7], [-0.6, 6.1, 1.0, 1.6]];
    clumps.forEach(function (c, k) {
      var g = new T.IcosahedronGeometry(c[3], 1), p = g.attributes.position;
      for (var i = 0; i < p.count; i++) { var j = 0.82 + 0.3 * R(k * 97 + Math.round(p.getX(i) * 13 + p.getY(i) * 7 + p.getZ(i) * 5)); p.setXYZ(i, p.getX(i) * j, p.getY(i) * j * 0.62, p.getZ(i) * j); }
      g.computeVertexNormals(); g.translate(c[0], c[1], c[2]);
      var sh = 0.88 + 0.22 * R(k + 40); add(g, [0.27 * sh, 0.5 * sh, 0.2 * sh], true);
    });
    var n = 0; parts.forEach(function (q) { n += q.attributes.position.count; });
    var pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2), o = 0;
    parts.forEach(function (q) {
      var c = q.userData.col, m = q.attributes.position.count, qu = q.attributes.uv;
      pos.set(q.attributes.position.array, o * 3); nor.set(q.attributes.normal.array, o * 3);
      for (var i = 0; i < m; i++) {
        var under = q.userData.leaf ? 0.62 + 0.38 * clamp(q.attributes.normal.getY(i) * 0.5 + 0.5, 0, 1) : 1;
        col[(o + i) * 3] = c[0] * under; col[(o + i) * 3 + 1] = c[1] * under; col[(o + i) * 3 + 2] = c[2] * under;
        if (q.userData.leaf && qu) { uv[(o + i) * 2] = 0.08 + qu.getX(i) * 0.92; uv[(o + i) * 2 + 1] = 0.08 + qu.getY(i) * 0.92; } else { uv[(o + i) * 2] = 0.03; uv[(o + i) * 2 + 1] = 0.03; }
      }
      o += m;
    });
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3));
    g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.scale(0.85, 0.85, 0.85);
    return g;
  }
  function lampGeo() {
    var a = new T.CylinderGeometry(0.07, 0.1, 8, 6); a.translate(0, 4, 0);
    var b = new T.BoxGeometry(0.12, 0.12, 2.2); b.translate(0, 7.9, -1.0);
    var c = new T.BoxGeometry(0.5, 0.12, 0.3); c.translate(0, 7.85, -2.0);
    var parts = [a, b, c].map(function (q) { return q.index ? q.toNonIndexed() : q; }), n = 0; parts.forEach(function (q) { n += q.attributes.position.count; });
    var pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), o = 0;
    parts.forEach(function (q) { pos.set(q.attributes.position.array, o * 3); nor.set(q.attributes.normal.array, o * 3); o += q.attributes.position.count; });
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); return g;
  }
  /* a canopy texture of overlapping leaves with gaps (alpha-tested), and a solid corner for the trunk */
  function leafTex() {
    return canvasTex(256, 256, function (g) {
      g.clearRect(0, 0, 256, 256); g.fillStyle = '#8a7a66'; g.fillRect(0, 0, 18, 18);
      for (var i = 0; i < 900; i++) {
        var x = 20 + hsh(i * 3 + 1) * 236, y = 20 + hsh(i * 7 + 2) * 236, r = 3 + hsh(i * 11) * 6, a = hsh(i * 13) * 6.283, v = hsh(i * 17);
        g.fillStyle = 'rgb(' + Math.round(150 + v * 90) + ',' + Math.round(190 + v * 60) + ',' + Math.round(130 + v * 70) + ')';
        g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.ellipse(0, 0, r * 1.7, r, 0, 0, 6.283); g.fill(); g.restore();
      }
    });
  }
  /* the Blender palm as one geometry with its material groups, for instancing */
  var PALM = null;
  function grabPalm() {
    var P = window.R3P; if (PALM || !P || !P.ready || !P.has('palm')) return;
    var g = new T.Group(); P.place(g, 'palm', 0, 0, 0, 0, 1); g.updateMatrixWorld(true);
    var parts = []; g.traverse(function (o) { if (o.isMesh) { var geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); geo.userData.keep = true; parts.push({ geo: geo, mat: o.material }); } }); PALM = parts.length ? parts : null; if (PALM && running) CHUNKS.forEach(function (ch) { if (ch.detail) dropChunk(ch); });   /* rebuild nearby streets with palms */
  }
  /* Blender buildings as instancing parts: geometry per material, with the Wall part tinted per building */
  var BLD = null, BLD_D = { bldg_shop: [10, 10.6], bldg_stilt: [11, 14.1], bldg_tiled: [10, 5.4], bldg_glass: [12, 16.5] };
  function grabBuildings() {
    var P = window.R3P; if (BLD || !P || !P.ready || !P.has('bldg_shop')) return;
    BLD = {};
    Object.keys(BLD_D).forEach(function (n) {
      if (!P.has(n)) return; var g = new T.Group(); P.place(g, n, 0, 0, 0, 0, 1); g.updateMatrixWorld(true); var parts = [];
      g.traverse(function (o) { if (!o.isMesh) return; var geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); geo.userData.keep = true;
        [].concat(o.material).forEach(function (mt, mi) { parts.push({ geo: geo, mat: mt.name === 'Wall' ? wallMat() : mt, wall: mt.name === 'Wall', group: Array.isArray(o.material) ? mi : -1 }); }); });
      BLD[n] = parts;
    });
    if (running) CHUNKS.forEach(function (ch) { if (ch.detail) dropChunk(ch); });
  }
  var WALLM = null;
  function wallMat() { if (WALLM) return WALLM; WALLM = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }); var PH = window.BLR_TEX; if (PH && PH.plaster) { var t = new T.TextureLoader().load(PH.plaster.diff); t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding; t.repeat.set(1, 1); WALLM.map = t; } return WALLM; }
  var TREE_G = null, LAMP_G = null, TANK_G = null, TREE_M = null, LAMP_M = null, TANK_M = null;

  var BCOL = [['#a89e8a', '#9c8676', '#8e9693', '#aea377', '#8d9579', '#a48680', '#80909a'], ['#c8b08a', '#b98a73', '#a9b8c4', '#d6c27a', '#9fb08a', '#c98a96', '#86aab8'],
    ['#f2c94c', '#ef8f6a', '#7cc9a6', '#f4a3b6', '#8fcbea', '#f4eee0', '#c4a3e0']];
  var AWN = ['#e5484d', '#f4c430', '#2d8a5b', '#2f6f9f', '#d8742a'];

  function buildChunk(cx, cy, detail) {
    var key = ckey(cx, cy), ch = { cx: cx, cy: cy, g: new T.Group(), col: [], occ: [], detail: detail };
    var road = { major: new GB(), minor: new GB(), pave: new GB(), mark: new GB(), yellow: new GB(), conc: new GB() }, i, k;
    var X0 = cx * CELL, Y0 = cy * CELL;
    /* ground with land-use colours, 5 x 5 cells of 40 m */
    var gb = new GB(), wb = new GB(), n = 5, s = CELL / n;
    var ZC = { '.': '#8b8566', R: '#8d8669', C: '#8a8576', I: '#857e6a', S: '#7c8a5c', G: '#5d8a3a', W: '#3e4a40' };
    for (i = 0; i < n; i++) for (k = 0; k < n; k++) {
      var x0 = X0 + i * s, y0 = Y0 + k * s, z = zoneAt(x0 + s / 2, y0 + s / 2);
      tmpC.set(ZC[z] || ZC['.']); var j2 = 0.92 + hsh(Math.floor(x0) * 3 + Math.floor(y0)) * 0.16; tmpC.multiplyScalar(j2);
      gb.quad(V3(x0, 0, y0), V3(x0 + s, 0, y0), V3(x0 + s, 0, y0 + s), V3(x0, 0, y0 + s), [x0 / 12, y0 / 12, (x0 + s) / 12, y0 / 12, (x0 + s) / 12, (y0 + s) / 12, x0 / 12, (y0 + s) / 12], tmpC.clone());
      if (z === 'W') wb.quad(V3(x0, 0.03, y0), V3(x0 + s, 0.03, y0), V3(x0 + s, 0.03, y0 + s), V3(x0, 0.03, y0 + s), [0, 0, 1, 0, 1, 1, 0, 1]);
    }
    /* roads owned by this chunk: segments whose midpoint lies in it */
    var a = GRID.get(key) || [], lamps = [], trees = [], tanks = [], palms = [];
    for (k = 0; k < a.length; k += 2) {
      var w = WAYS[a[k]], si = a[k + 1], p = w.p;
      var mx = (p[2 * si] + p[2 * si + 2]) / 2, my = (p[2 * si + 1] + p[2 * si + 3]) / 2;
      if (Math.floor(mx / CELL) !== cx || Math.floor(my / CELL) !== cy) continue;
      var hw = w.half, ax = p[2 * si], ay = p[2 * si + 1], bx = p[2 * si + 2], by = p[2 * si + 3], h0 = w.h[si], h1 = w.h[si + 1];
      var oxa = w.ox[si], oya = w.oy[si], oxb = w.ox[si + 1], oyb = w.oy[si + 1], s0 = w.cum[si], s1 = w.cum[si + 1];
      var tgt = w.c <= 4 ? road.major : road.minor, uv = function (off) { return [-off / 7, s0 / 7, -off / 7, s1 / 7, off / 7, s1 / 7, off / 7, s0 / 7]; };
      function strip(gbx, l, r, ha, hb, u) {       /* from left offset l to right offset r (positive = left) */
        gbx.quad(V3(ax + oxa * r, ha, ay + oya * r), V3(bx + oxb * r, hb, by + oyb * r), V3(bx + oxb * l, hb, by + oyb * l), V3(ax + oxa * l, ha, ay + oya * l), u);
      }
      /* winding: we go along the segment on the right edge then back on the left; quad(a,b,c,d) is CCW seen from above */
      strip(tgt, hw, -hw, h0 + 0.02, h1 + 0.02, uv(hw));
      if (!w.bridge && w.c >= 1 && w.c <= 6 && h0 < 0.1) { strip(road.pave, hw + 2.4, hw, 0.012, 0.012, uv(hw + 2.4)); strip(road.pave, -hw, -hw - 2.4, 0.012, 0.012, uv(hw + 2.4)); }
      if (w.c <= 4) {
        var mu = [0, s0 / 6, 0, s1 / 6, 1, s1 / 6, 1, s0 / 6], so = [0, 0.9, 0, 0.9, 1, 0.9, 1, 0.9];
        if (!w.one) strip(w.c <= 2 ? road.yellow : road.mark, 0.09, -0.09, h0 + 0.03, h1 + 0.03, w.c <= 2 ? so : mu);
        if (w.c <= 3) { strip(road.mark, hw - 0.35, hw - 0.5, h0 + 0.03, h1 + 0.03, so); strip(road.mark, -hw + 0.5, -hw + 0.35, h0 + 0.03, h1 + 0.03, so); }
      }
      if (w.bridge && (h0 > 0.3 || h1 > 0.3)) {           /* flyover: parapets, deck sides and pillars */
        [hw, -hw].forEach(function (e) {
          var sg = e > 0 ? 1 : -1, A0 = V3(ax + oxa * e, h0 - 0.9, ay + oya * e), B0 = V3(bx + oxb * e, h1 - 0.9, by + oyb * e), A1 = V3(ax + oxa * e, h0 + 1.0, ay + oya * e), B1 = V3(bx + oxb * e, h1 + 1.0, by + oyb * e);
          if (sg > 0) road.conc.quad(B0, A0, A1, B1, [0, 0, 1, 0, 1, 1, 0, 1]); else road.conc.quad(A0, B0, B1, A1, [0, 0, 1, 0, 1, 1, 0, 1]);
        });
        road.conc.quad(V3(ax + oxa * -hw, h0 - 0.9, ay + oya * -hw), V3(ax + oxa * hw, h0 - 0.9, ay + oya * hw), V3(bx + oxb * hw, h1 - 0.9, by + oyb * hw), V3(bx + oxb * -hw, h1 - 0.9, by + oyb * -hw), [0, 0, 1, 0, 1, 1, 0, 1]);
        for (var ps = Math.ceil(s0 / 28) * 28; ps < s1; ps += 28) {
          var tt = (ps - s0) / ((s1 - s0) || 1), hp = h0 + (h1 - h0) * tt; if (hp < 2.5) continue;
          var qx = ax + (bx - ax) * tt, qy = ay + (by - ay) * tt, pw = 0.8;
          [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(function (f, fi) {
            var l = [[pw, -pw], [pw, pw], [-pw, pw], [-pw, -pw]][fi], r = [[pw, pw], [-pw, pw], [-pw, -pw], [pw, -pw]][fi];
            road.conc.quad(V3(qx + l[0], 0, qy + l[1]), V3(qx + r[0], 0, qy + r[1]), V3(qx + r[0], hp - 0.9, qy + r[1]), V3(qx + l[0], hp - 0.9, qy + l[1]), [0, 0, 1, 0, 1, 1, 0, 1]);
          });
          ch.col.push({ t: 'c', x: qx, y: qy, r: 1.0, h: hp - 1 });
        }
      }
      /* street lamps on the main roads, trees on others */
      if (detail && !w.bridge && h0 < 0.1) {
        var segL = s1 - s0, dx = (bx - ax) / (segL || 1), dy = (by - ay) / (segL || 1);
        for (var ls = Math.ceil(s0 / 38) * 38; ls < s1; ls += 38) {
          var lt = (ls - s0), lx = ax + dx * lt, ly = ay + dy * lt;
          if (w.c <= 3) [1, -1].forEach(function (sd) { var off = (hw + 1.9) * sd, px = lx - dy * off, py = ly + dx * off; if (!roadAt(px, py, 0.2)) lamps.push([px, py, Math.atan2(-sd * dy, -sd * dx)]); });
        }
        if (w.c >= 2 && w.c <= 6) for (var ts = Math.ceil(s0 / 13) * 13; ts < s1; ts += 13) {
          if (hsh(w.i * 131 + ts) > 0.7) continue;
          var sd2 = hsh(w.i * 7 + ts) < 0.5 ? 1 : -1, off2 = (hw + 3.0) * sd2, tx2 = ax + dx * (ts - s0) - dy * off2, ty2 = ay + dy * (ts - s0) + dx * off2;
          if (!roadAt(tx2, ty2, 0.8)) (PALM && w.c <= 3 && hsh(w.i * 17 + ts) < 0.6 ? palms : trees).push([tx2, ty2, 0.75 + hsh(ts * 3 + w.i) * 0.5]);
        }
      }
    }
    /* trees filling parks */
    if (detail) for (i = 0; i < 40; i++) {
      var rx = X0 + hsh(key * 7 + i * 13) * CELL, ry = Y0 + hsh(key * 11 + i * 17) * CELL;
      if (zoneAt(rx, ry) === 'G' && !roadAt(rx, ry, 1.5)) trees.push([rx, ry, 0.9 + hsh(i * 5 + key) * 0.6]);
    }
    var roadsMesh = [road.pave.mesh(MAT.pave), road.minor.mesh(MAT.minor), road.major.mesh(MAT.major), road.mark.mesh(MAT.mark), road.yellow.mesh(MAT.yellow), road.conc.mesh(MAT.concrete, true), gb.mesh(MAT.ground), wb.mesh(MAT.water)];
    roadsMesh.forEach(function (m) { if (m) ch.g.add(m); });
    if (detail) buildBuildings(ch, X0, Y0, key, tanks);
    function inst(geo, mat, list, sc, shadow) {
      if (!list.length) return;
      var im = new T.InstancedMesh(geo, mat, list.length), m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), sv = new T.Vector3(), pv = new T.Vector3();
      list.forEach(function (it, ii) { e.set(0, it[2] != null && sc ? 0 : it[2] || 0, 0); q.setFromEuler(e); var s2 = sc ? it[2] : 1; sv.set(s2, s2, s2); pv.set(it[0], it[3] || 0, -it[1]); m4.compose(pv, q, sv); im.setMatrixAt(ii, m4); });
      im.castShadow = !!shadow; im.receiveShadow = true; ch.g.add(im);
    }
    if (PALM && palms.length) PALM.forEach(function (q) { inst(q.geo, q.mat, palms, true, true); });
    inst(TREE_G, TREE_M, trees, true, true); inst(LAMP_G, LAMP_M, lamps, false, false); inst(TANK_G, TANK_M, tanks, false, true);
    trees.concat(palms).forEach(function (t) { ch.col.push({ t: 'c', x: t[0], y: t[1], r: 0.35 * t[2] + 0.1 }); });
    scene.add(ch.g); CHUNKS.set(key, ch);
    return ch;
  }
  function roadAt(x, y, pad) {
    var a = GRID.get(ckey(Math.floor(x / CELL), Math.floor(y / CELL))); if (!a) return false;
    for (var k = 0; k < a.length; k += 2) {
      var w = WAYS[a[k]], i = a[k + 1], p = w.p, ax = p[2 * i], ay = p[2 * i + 1], dx = p[2 * i + 2] - ax, dy = p[2 * i + 3] - ay, L2 = dx * dx + dy * dy || 1;
      var t = clamp(((x - ax) * dx + (y - ay) * dy) / L2, 0, 1), qx = ax + dx * t - x, qy = ay + dy * t - y, lim = w.half + pad;
      if (qx * qx + qy * qy < lim * lim) return true;
    }
    return false;
  }

  /* roadside buildings: walk each segment owned by the chunk and fill both sides by zone */
  function buildBuildings(ch, X0, Y0, key, tanks) {
    var fac = {}, plain = new GB(), roof = new GB(), sign = new GB(), a = GRID.get(key) || [], inst = {};
    function F(k) { return fac[k] || (fac[k] = new GB()); }
    for (var k = 0; k < a.length; k += 2) {
      var w = WAYS[a[k]], si = a[k + 1], p = w.p;
      if (w.c === 0 || w.c === 8 || w.bridge || w.h[si] > 0.1) continue;
      var ax = p[2 * si], ay = p[2 * si + 1], bx = p[2 * si + 2], by = p[2 * si + 3], L = Math.hypot(bx - ax, by - ay);
      var mx = (ax + bx) / 2, my = (ay + by) / 2; if (Math.floor(mx / CELL) !== ch.cx || Math.floor(my / CELL) !== ch.cy || L < 12) continue;
      var tx = (bx - ax) / L, ty = (by - ay) / L;
      for (var side = -1; side <= 1; side += 2) {
        var ox = -ty * side, oy = tx * side, s = 4 + hsh(w.i * 3 + si + side) * 4;
        while (s < L - 6) {
          var seed = w.i * 977 + si * 131 + Math.floor(s) * 7 + (side > 0 ? 1 : 0), r1 = hsh(seed), r2 = hsh(seed + 1), r3 = hsh(seed + 2);
          var cx = ax + tx * s, cy = ay + ty * s, z = zoneAt(cx + ox * (w.half + 10), cy + oy * (w.half + 10));
          var kind = z === 'C' ? 'shop' : z === 'I' ? 'shed' : z === 'S' ? (r1 < 0.5 ? 'tech' : 'apt') : z === 'G' || z === 'W' ? null : (w.c <= 3 ? (r1 < 0.6 ? 'shop' : 'apt') : r1 < 0.2 ? 'shop' : r1 < 0.35 ? 'apt' : 'house');
          var mod = null;
          if (BLD && (kind === 'shop' || kind === 'house' || kind === 'apt')) {        /* a Blender building that suits the area */
            var tn = toneAt(cx, cy) + (r3 - 0.5) * 0.35;
            mod = kind === 'shop' ? (tn < 0.36 ? (r1 < 0.75 ? 'bldg_shop' : 'bldg_tiled') : tn < 0.68 ? (r1 < 0.6 ? 'bldg_shop' : 'bldg_stilt') : (r1 < 0.5 ? 'bldg_glass' : 'bldg_shop'))
              : kind === 'apt' ? (tn > 0.68 && r2 < 0.4 ? 'bldg_glass' : 'bldg_stilt') : (tn < 0.4 && r2 < 0.6 ? 'bldg_tiled' : 'bldg_stilt');
            if (!BLD[mod]) mod = null;
          }
          var fw = mod ? 6.1 * (0.95 + r2 * 0.12) : kind === 'shop' ? 6 + r2 * 5 : kind === 'house' ? 8 + r2 * 4 : kind === 'apt' ? 12 + r2 * 8 : kind === 'tech' ? 24 + r2 * 16 : 14 + r2 * 12;
          if (!kind || s + fw > L - 3) { s += 9; continue; }
          var setb = w.half + 2.6 + (mod ? (kind === 'shop' ? 0.2 : 1.5 + r3 * 2) : kind === 'house' ? 2 + r3 * 2.5 : kind === 'shop' ? r3 * 0.6 : 2 + r3 * 4), dp = mod ? BLD_D[mod][0] : kind === 'shop' ? 9 + r3 * 5 : kind === 'house' ? 9 + r3 * 4 : kind === 'apt' ? 12 + r3 * 6 : kind === 'tech' ? 22 + r3 * 12 : 12 + r3 * 10;
          var c0x = cx + tx * (fw / 2) + ox * setb, c0y = cy + ty * (fw / 2) + oy * setb, ccx = c0x + ox * dp / 2, ccy = c0y + oy * dp / 2;
          if (!fits(ccx, ccy, tx, ty, fw / 2, dp / 2)) { s += 4; continue; }
          var fl = kind === 'shop' ? 2 + Math.floor(r2 * 3) : kind === 'house' ? 1 + Math.floor(r3 * 2.4) : kind === 'apt' ? 3 + Math.floor(r2 * 4) : kind === 'tech' ? 6 + Math.floor(r3 * 9) : 1;
          var H = kind === 'shed' ? 5.5 : fl * 3.2 + 0.4, tone = toneAt(ccx, ccy), lv = tone + (r3 - 0.5) * 0.35 < 0.36 ? 0 : tone + (r3 - 0.5) * 0.35 < 0.68 ? 1 : 2;
          tmpC.set(kind === 'tech' ? '#ffffff' : BCOL[lv][Math.floor(r1 * 7) % 7]); var col = tmpC.clone();
          var fk = kind + (lv === 0 && kind !== 'tech' ? 1 : 0);
          if (mod) { H = BLD_D[mod][1]; (inst[mod] || (inst[mod] = [])).push({ x: c0x, y: c0y, ox: ox, oy: oy, s: fw / 6.1, c: col }); }
          else box(F(fk), roof, ccx, ccy, tx, ty, fw / 2, dp / 2, H, col);
          mark(ch, ccx, ccy, tx, ty, fw / 2, dp / 2);
          ch.col.push({ t: 'b', x: ccx, y: ccy, ax: tx, ay: ty, hx: fw / 2, hy: dp / 2, h: H });
          if (kind === 'shop' && mod !== 'bldg_tiled' && mod !== 'bldg_stilt') {                         /* name board and awning over the shop front */
            var si2 = Math.floor(r2 * 32), u0 = (si2 % 4) / 4, v1 = 1 - Math.floor(si2 / 4) / 8, v0 = v1 - 1 / 8, fx0 = c0x - tx * fw * 0.42 - ox * 0.06, fy0 = c0y - ty * fw * 0.42 - oy * 0.06, fx1 = c0x + tx * fw * 0.42 - ox * 0.06, fy1 = c0y + ty * fw * 0.42 - oy * 0.06;
            var A = side > 0 ? [fx0, fy0] : [fx1, fy1], B = side > 0 ? [fx1, fy1] : [fx0, fy0];
            sign.quad(V3(A[0], 3.05, A[1]), V3(B[0], 3.05, B[1]), V3(B[0], 3.95, B[1]), V3(A[0], 3.95, A[1]), [u0, v0, u0 + 0.25, v0, u0 + 0.25, v1, u0, v1]);
            tmpC.set(AWN[Math.floor(r3 * 5)]);
            var e0 = [A[0] - ox * 1.3, A[1] - oy * 1.3], e1 = [B[0] - ox * 1.3, B[1] - oy * 1.3];
            plain.quad(V3(e0[0], 2.45, e0[1]), V3(e1[0], 2.45, e1[1]), V3(B[0], 2.85, B[1]), V3(A[0], 2.85, A[1]), [0, 0, 1, 0, 1, 1, 0, 1], tmpC.clone());
          }
          if (kind === 'house' || mod === 'bldg_stilt' || mod === 'bldg_tiled') {                        /* compound wall in front with a gate gap */
            tmpC.set('#cfc8b8'); var wc = tmpC.clone(), wx = cx + ox * (w.half + 2.7), wy = cy + oy * (w.half + 2.7);
            [[-fw / 2, -1.2], [1.2, fw / 2]].forEach(function (q) {
              var p0 = [wx + tx * q[0] + tx * fw / 2, wy + ty * q[0] + ty * fw / 2], p1 = [wx + tx * q[1] + tx * fw / 2, wy + ty * q[1] + ty * fw / 2];
              var P0 = side > 0 ? p1 : p0, P1 = side > 0 ? p0 : p1;
              plain.quad(V3(P0[0], 0, P0[1]), V3(P1[0], 0, P1[1]), V3(P1[0], 1.3, P1[1]), V3(P0[0], 1.3, P0[1]), [0, 0, 1, 0, 1, 1, 0, 1], wc);
            });
          }
          if (!mod && kind !== 'tech' && kind !== 'shed' && r2 < 0.6) tanks.push([ccx + tx * fw * 0.2, ccy + ty * fw * 0.2, 0, H]);
          s += fw + (kind === 'shop' ? 0.2 : 1.5 + r1 * 3);
        }
      }
    }
    Object.keys(fac).forEach(function (fk) { var m = fac[fk].mesh(MAT.facade[fk], true); if (m) ch.g.add(m); });
    /* instanced Blender buildings: front at the plot line, facing the road, width scaled to the plot */
    Object.keys(inst).forEach(function (n) {
      var L = inst[n], m4 = new T.Matrix4(), q = new T.Quaternion(), pv = new T.Vector3(), sv = new T.Vector3(), up = new T.Vector3(0, 1, 0);
      BLD[n].forEach(function (part) {
        var geo = part.geo;
        if (part.group >= 0) { var gr = geo.groups[part.group]; geo = part.sub || (part.sub = sub(geo, gr)); }
        var im = new T.InstancedMesh(geo, part.mat, L.length);
        L.forEach(function (b, i) { q.setFromAxisAngle(up, Math.atan2(b.oy, b.ox)); pv.set(b.x, 0, -b.y); sv.set(1, 1, b.s); m4.compose(pv, q, sv); im.setMatrixAt(i, m4); if (part.wall) im.setColorAt(i, b.c); });
        im.castShadow = true; im.receiveShadow = true; ch.g.add(im);
      });
    });
    [roof.mesh(MAT.roof, false), plain.mesh(MAT.plain, true), sign.mesh(MAT.sign, false)].forEach(function (m) { if (m) ch.g.add(m); });
  }
  function sub(geo, gr) {   /* one material group of a geometry as its own geometry */
    var g = new T.BufferGeometry(), idx = geo.index;
    Object.keys(geo.attributes).forEach(function (k) { g.setAttribute(k, geo.attributes[k]); });
    if (idx) g.setIndex(new T.BufferAttribute(idx.array.slice(gr.start, gr.start + gr.count), 1)); else g.setDrawRange(gr.start, gr.count);
    g.userData.keep = true; return g;
  }
  function fits(cx, cy, tx, ty, hx, hy) {
    var ox = -ty, oy = tx, pts = [[0, 0], [hx, hy], [-hx, hy], [hx, -hy], [-hx, -hy], [hx, 0], [-hx, 0], [0, hy], [0, -hy]];
    for (var i = 0; i < pts.length; i++) {
      var px = cx + tx * pts[i][0] + ox * pts[i][1], py = cy + ty * pts[i][0] + oy * pts[i][1];
      if (roadAt(px, py, 2.4)) return false;
      if (zoneAt(px, py) === 'W') return false;
    }
    for (var gx = -hx; gx <= hx; gx += 3.5) for (var gy = -hy; gy <= hy; gy += 3.5) if (OCC.has(occKey(cx + tx * gx + ox * gy, cy + ty * gx + oy * gy))) return false;
    for (var l = 0; l < LMK.length; l++) { var L = LMK[l]; if (Math.hypot(L.x - cx, L.y - cy) < L.r + Math.max(hx, hy)) return false; }
    return true;
  }
  function mark(ch, cx, cy, tx, ty, hx, hy) {
    var ox = -ty, oy = tx;
    for (var gx = -hx; gx <= hx + 0.01; gx += 2) for (var gy = -hy; gy <= hy + 0.01; gy += 2) { var k = occKey(cx + tx * gx + ox * gy, cy + ty * gx + oy * gy); if (!OCC.has(k)) { OCC.set(k, 1); ch.occ.push(k); } }
  }
  /* an oriented box building: walls with world-scaled facade UVs (2 bays = 7 m, 4 floors = 12.8 m) and a roof */
  function box(fb, rb, cx, cy, tx, ty, hx, hy, H, col) {
    var ox = -ty, oy = tx, C = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(function (q) { return [cx + tx * q[0] + ox * q[1], cy + ty * q[0] + oy * q[1]]; });
    var vH = H / 12.8;
    for (var i = 0; i < 4; i++) {
      var a = C[i], b = C[(i + 1) % 4], len = Math.hypot(b[0] - a[0], b[1] - a[1]), u = len / 7;
      fb.quad(V3(a[0], 0, a[1]), V3(b[0], 0, b[1]), V3(b[0], H, b[1]), V3(a[0], H, a[1]), [0, 0, u, 0, u, vH, 0, vH], col);
    }
    rb.quad(V3(C[0][0], H, C[0][1]), V3(C[1][0], H, C[1][1]), V3(C[2][0], H, C[2][1]), V3(C[3][0], H, C[3][1]), [0, 0, hx / 2, 0, hx / 2, hy / 2, 0, hy / 2]);
  }
  function dropChunk(ch) {
    scene.remove(ch.g);
    ch.g.traverse(function (o) { if (o.geometry && o.geometry !== TREE_G && o.geometry !== LAMP_G && o.geometry !== TANK_G && !o.geometry.userData.keep) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
    ch.occ.forEach(function (k) { OCC.delete(k); });
    CHUNKS.delete(ckey(ch.cx, ch.cy));
  }

  /* ---------------- landmarks: the race game's detailed models, at their real places ---------------- */
  function placeLandmarks() {
    LMK = (D.marks || []).map(function (m) {
      var r = nearestRoad(m[3], m[4], 400); if (!r) return null;
      var dx = m[3] - r.px, dy = m[4] - r.py, d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      if (d < 0.5) { var q = wayPoint(r.w, r.w.cum[r.s] + (r.w.cum[r.s + 1] - r.w.cum[r.s]) * r.t, {}); dx = -q.dy; dy = q.dx; }
      var off = r.w.half + 3, x = r.px + dx * off, y = r.py + dy * off;
      return { kind: m[0], name: m[1], kn: m[2], x: x, y: y, dx: dx, dy: dy, r: m[0] === 'eatery' ? 9 : 20, g: null };
    }).filter(Boolean);
  }
  function streamLandmarks(px, py) {
    LMK.forEach(function (L) {
      var d = Math.hypot(L.x - px, L.y - py);
      if (d < 650 && !L.g) {
        try {
          var g = M.scene.landmark(L.kind, L.name, 1, L.kn);
          /* local frame: x = 0 is the pavement edge, -x points at the road; turn -x toward the road */
          g.position.set(L.x, 0, -L.y); g.rotation.y = Math.atan2(L.dy, L.dx);
          g.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
          if (g.userData.span) L.r = Math.max(L.r, g.userData.span * 0.6);
          scene.add(g); L.g = g;
        } catch (e) { L.g = new T.Group(); if (window.console) console.warn('landmark ' + L.kind, e); }
      }
      if (L.g) L.g.visible = d < 900;
    });
  }

  /* ---------------- traffic: cars, autos, buses and two-wheelers that keep left ---------------- */
  var AI = [], AI_N = 56, wp = {};
  function aiModel(r) {
    var V = M.v, XV = window.R3X && window.R3X.v;
    if (r < 0.3) return { o: V.car(1.7, ['#c9d0d8', '#f2f0e8', '#2b2d31', '#b3392f', '#3c6e9e', '#8c8f94'][Math.floor(r * 20) % 6]), len: 4.2, r: 1.1, sp: 13 };
    if (r < 0.52) return { o: V.auto(1.36, '#e6a700', '#1d1d1d'), len: 2.7, r: 0.9, sp: 10 };
    if (r < 0.62) return { o: V.bus(['500D', '335E', 'G-4', 'KIA-8'][Math.floor(r * 40) % 4]), len: 10, r: 1.6, sp: 10 };
    if (r < 0.66 && XV && XV.cab) return { o: XV.cab(1.7), len: 4.2, r: 1.1, sp: 13 };
    return { o: V.scooter(['#e5484d', '#2f6f9f', '#efe6d2', '#2b2d31'][Math.floor(r * 30) % 4], null, r), len: 1.9, r: 0.6, sp: 12 };
  }
  function aiSpawn(a, px, py) {
    for (var tries = 0; tries < 12; tries++) {
      var ang = Math.random() * 6.283, dist = 120 + Math.random() * 300, x = px + Math.cos(ang) * dist, y = py + Math.sin(ang) * dist;
      var r = nearestRoad(x, y, 60, function (w) { return w.c <= 6 && !w.bridge; }); if (!r) continue;
      a.w = r.w; a.s = r.w.cum[r.s] + (r.w.cum[r.s + 1] - r.w.cum[r.s]) * r.t; a.dir = r.w.one ? 1 : Math.random() < 0.5 ? 1 : -1;
      a.v = a.sp * (0.6 + Math.random() * 0.4); a.wait = 0; a.o.visible = true; return true;
    }
    a.o.visible = false; return false;
  }
  function aiTurn(a) {
    var end = a.dir > 0 ? a.w.n - 1 : 0, p = a.w.p, ek = Math.round(p[2 * end]) + ',' + Math.round(p[2 * end + 1]), L = ENDS.get(ek) || [], opts = [];
    for (var i = 0; i < L.length; i += 2) {
      var w = WAYS[L[i]]; if (w === a.w || w.c > 6) continue;
      var atStart = L[i + 1] === 0; if (w.one && !atStart) continue;
      opts.push(w, atStart ? 1 : -1);
    }
    if (!opts.length) { if (a.w.one) return false; a.dir = -a.dir; return true; }
    var k = Math.floor(Math.random() * opts.length / 2) * 2; a.w = opts[k]; a.dir = opts[k + 1]; a.s = a.dir > 0 ? 0 : a.w.len; return true;
  }
  function aiTick(dt, px, py) {
    AI.forEach(function (a) {
      if (!a.w || !a.o.visible || Math.hypot(a.x - px, a.y - py) > 520) { if (!aiSpawn(a, px, py)) return; }
      var dx = player.x - a.x, dy = player.y - a.y, ahead = dx * a.fx + dy * a.fy, lat = Math.abs(dx * a.fy - dy * a.fx);
      var want = (ahead > 0 && ahead < 10 + a.len && lat < 2.5) ? 0 : a.sp * (a.w.c <= 3 ? 1.1 : 0.8);
      for (var bi = 0; bi < AI.length && want > 0; bi++) {             /* queue behind the vehicle ahead instead of driving through it */
        var b = AI[bi]; if (b === a || !b.o.visible) continue;
        var bx = b.x - a.x, by = b.y - a.y, ah = bx * a.fx + by * a.fy, la = Math.abs(bx * a.fy - by * a.fx);
        if (ah > 0 && la < 1.8 && Math.abs(b.h - a.h) < 2) { var gap = ah - (a.len + b.len) / 2; if (gap < 9) want = Math.min(want, Math.max(0, (gap - 2) * 1.2), b.v); }
      }
      if (a.wait > 0) { a.wait -= dt; want = 0; }
      a.v += (want - a.v) * Math.min(1, dt * (want < a.v ? 4 : 1.2));
      a.s += a.v * a.dir * dt;
      if (a.s < 0 || a.s > a.w.len) { if (!aiTurn(a)) { a.o.visible = false; return; } }
      wayPoint(a.w, a.s, wp);
      var fx = wp.dx * a.dir, fy = wp.dy * a.dir, lane = a.w.one ? (a.w.half > 4 ? -1.6 : 0) : a.w.half * 0.5;
      a.x = wp.x - fy * lane; a.y = wp.y + fx * lane; a.fx = fx; a.fy = fy;          /* keep left: offset to the left of travel */
      a.h += (wp.h - a.h) * Math.min(1, dt * 8);
      a.o.position.set(a.x, a.h, -a.y); a.o.rotation.y = -Math.atan2(fx, fy);
    });
  }

  /* ---------------- pedestrians on the pavements; some cross the road. Hit one and they're knocked down (dazed, with
     stars), then get up; every knock-down raises your wanted level, which fades after 25 s of clean driving ---------------- */
  var PEDS = [], PED_N = 44, wanted = 0, wantedT = 0, pp = {};
  function pedSpawn(q) {
    for (var t = 0; t < 10; t++) {
      var a = Math.random() * 6.283, d = 30 + Math.random() * 160, r = nearestRoad(player.x + Math.cos(a) * d, player.y + Math.sin(a) * d, 50, function (w) { return w.c >= 2 && w.c <= 7 && !w.bridge; });
      if (!r) continue;
      q.w = r.w; q.s = r.w.cum[r.s] + (r.w.cum[r.s + 1] - r.w.cum[r.s]) * r.t; q.dir = Math.random() < 0.5 ? 1 : -1; q.side = Math.random() < 0.5 ? 1 : -1;
      q.off = q.side * (r.w.half + 1.4); q.cross = 0; q.sp = 1.1 + Math.random() * 0.5; q.down = 0; q.o.visible = true; return true;
    }
    q.o.visible = false; return false;
  }
  function pedTick(dt) {
    var spd = Math.hypot(player.vx, player.vy), el = performance.now() / 1000;
    PEDS.forEach(function (q, i) {
      if (!q.w || !q.o.visible || Math.hypot(q.x - player.x, q.y - player.y) > 240) { if (!pedSpawn(q)) return; q.x = 1e9; }
      var ud = q.o.userData;
      if (q.down > 0) {                                           /* knocked down */
        q.down -= dt; if (q.fly > 0) { q.fly -= dt; q.x += q.fvx * dt; q.y += q.fvy * dt; q.fvx *= 0.9; q.fvy *= 0.9; }
        var k = Math.min(1, (3.5 - q.down) / 0.3), up = q.down < 0.5 ? q.down / 0.5 : 1;
        q.o.position.set(q.x, q.h + Math.sin(k * Math.PI) * 0.7, -q.y); q.o.rotation.set(0, q.face, 1.45 * k * up, 'YXZ');
        if (ud.stars) { ud.stars.visible = q.down > 0.4; ud.stars.rotation.y = el * 4; }
        if (q.down <= 0) {                                          /* back on the pavement */
          var r = nearestRoad(q.x, q.y, 30); if (r) { q.w = r.w; q.s = r.w.cum[r.s] + (r.w.cum[r.s + 1] - r.w.cum[r.s]) * r.t; q.side = Math.random() < 0.5 ? 1 : -1; q.off = q.side * (r.w.half + 1.4); q.cross = 0; }
        }
        return;
      }
      if (ud.stars) ud.stars.visible = false;
      /* walking: along the pavement, now and then across the road */
      if (q.cross) { q.off += q.cross * 1.3 * dt; if ((q.cross < 0 && q.off <= -q.side * (q.w.half + 1.4)) || (q.cross > 0 && q.off >= -q.side * (q.w.half + 1.4))) { q.side = -q.side; q.off = q.side * (q.w.half + 1.4); q.cross = 0; } }
      else {
        q.s += q.dir * q.sp * dt;
        if (q.s < 0 || q.s > q.w.len) { q.dir = -q.dir; q.s = Math.max(0, Math.min(q.w.len, q.s)); }
        if (q.w.c >= 4 && Math.random() < dt * 0.04) q.cross = -q.side;
      }
      wayPoint(q.w, q.s, pp);
      var nx = -pp.dy, ny = pp.dx;                                    /* left of the way's direction */
      q.x = pp.x + nx * q.off; q.y = pp.y + ny * q.off; q.h = pp.h;
      var fx = q.cross ? nx * q.cross : pp.dx * q.dir, fy = q.cross ? ny * q.cross : pp.dy * q.dir;
      q.face = -Math.atan2(fx, fy);
      q.o.position.set(q.x, q.h, -q.y); q.o.rotation.set(0, q.face, 0);
      var sw = Math.sin(el * 7 + i) * 0.5;
      if (ud.legs && ud.legs[0]) { ud.legs[0].rotation.x = sw; ud.legs[1].rotation.x = -sw; ud.arms[0].rotation.x = -sw * 0.7; ud.arms[1].rotation.x = sw * 0.7; }
      /* hit by the player */
      var dx = q.x - player.x, dy = q.y - player.y;
      if (spd > 2.5 && Math.abs(q.h - player.h) < 1.5 && dx * dx + dy * dy < 0.95) {
        q.down = 3.5; q.fly = 0.5; q.fvx = player.vx * 0.6 + dx * 2; q.fvy = player.vy * 0.6 + dy * 2;
        if (!ud.stars && M.dizzy) ud.stars = M.dizzy(q.o);
        player.vx *= 0.85; player.vy *= 0.85; shake = Math.max(shake, 0.25); thud(spd * 0.6);
        wanted = Math.min(5, wanted + 1); wantedT = 25;
        toast(wanted >= 3 ? 'Knocked down a pedestrian! The police are after you.' : 'Knocked down a pedestrian!', 1800);
      }
    });
    if (wanted > 0 && copD > 120) { wantedT -= dt; if (wantedT <= 0) { wanted--; wantedT = 25; if (!wanted) toast('Wanted level cleared.', 1400); } }
  }

  /* ---------------- player ---------------- */
  var VEH = { auto: { acc: 6.5, top: 25, rev: 7, brake: 15, wb: 1.9, grip: 7.5, st: 0.62, r: 1.0 }, bike: { acc: 9.5, top: 37, rev: 4, brake: 18, wb: 1.35, grip: 9.5, st: 0.55, r: 0.6 } };
  var player = { x: 0, y: 0, h: 0, th: 0, vx: 0, vy: 0, steer: 0, nitroT: 0, nitroCool: 0, model: null, kind: 'auto', lean: 0, hit: 0 };
  var keys = {}, R = null, cam = null, sun = null, hemi = null, root = null, ui = {}, running = false, paused = false, last = 0, camMode = 0, opts = {};
  var camPos = null, camLook = null, shake = 0, hudT = 0, mapOpen = false, bigMap = null, audioCtx = null, eng = null, engGain = null;

  function setupRenderer() {
    root = document.createElement('div'); root.id = 'ow'; root.setAttribute('role', 'application'); root.setAttribute('aria-label', 'Open-world Bangalore. Drive with W A S D or the arrow keys.');
    root.innerHTML = '<canvas id="owc"></canvas>' +
      '<div class="ow-hud"><div class="ow-spd"><b id="owSpd">0</b><span>km/h</span></div><div class="ow-road"><b id="owRoad"></b><span id="owArea"></span></div>' +
      '<div class="ow-nos"><span>NITRO</span><div class="ow-nbar"><i id="owNos"></i></div></div><div class="ow-want" id="owWant" aria-label="Wanted level"></div></div>' +
      '<canvas id="owMini" width="360" height="360" aria-hidden="true"></canvas>' +
      '<div class="ow-btns"><button type="button" id="owMapB">Map (M)</button><button type="button" id="owCamB">Camera (C)</button><button type="button" id="owExitB">Exit</button></div>' +
      '<p class="ow-help" id="owHelp">W / S or arrows: drive and reverse. A / D: steer. Space: handbrake drift. Shift: nitro. H: horn. V: afternoon or sunset. R: back onto the road. M: city map (click to go anywhere). Esc: pause.</p>' +
      '<p class="ow-toast" id="owToast" role="status" aria-live="polite"></p>' +
      '<div class="ow-touch" id="owTouch"><div class="ow-steer" id="owSteer" aria-label="Steering: drag left or right"><i></i><span>◀ STEER ▶</span></div><button data-k="hb" aria-label="Drift">DRIFT</button><button data-k="nitro" aria-label="Nitro">N2O</button><button data-k="brake" aria-label="Brake">▼<small>BRAKE</small></button><button data-k="gas" aria-label="Accelerate">▲<small>GAS</small></button></div>' +
      '<div class="ow-map" id="owMap" hidden><canvas id="owMapC"></canvas><div class="ow-maptop"><b>Bangalore</b><span>Click anywhere on the map to drive there. Scroll or pinch to zoom, drag to pan.</span><button type="button" id="owMapX">Close (M)</button></div><div class="ow-places" id="owPlaces"></div></div>' +
      '<div class="ow-pause" id="owPause" hidden><div><h2>Paused</h2><button type="button" id="owResume">Resume</button><button type="button" id="owPMap">City map</button><button type="button" id="owPExit">Exit to menu</button></div></div>';
    var st = document.createElement('style');
    st.textContent = '#ow{position:fixed;inset:0;z-index:50;background:#9fc4e0;font-family:var(--body,system-ui,sans-serif);color:#f6f1e6;overflow:hidden;touch-action:none}#ow canvas#owc{width:100%;height:100%;display:block}' +
      '.ow-hud{position:absolute;left:16px;top:14px;display:flex;flex-direction:column;gap:8px;pointer-events:none;text-shadow:0 1px 3px #000a}' +
      '.ow-spd b{font:700 40px/1 var(--display,Impact,sans-serif)}.ow-spd span{margin-left:6px;font-size:13px;opacity:.85}.ow-road{display:flex;flex-direction:column;background:#141518cc;border-radius:10px;padding:6px 10px;max-width:min(62vw,420px)}.ow-road b{font-size:15px}.ow-road span{font-size:12px;opacity:.8}' +
      '.ow-nos{display:flex;align-items:center;gap:6px;font-size:11px;font-weight:700;letter-spacing:.06em}.ow-nbar{width:120px;height:8px;border-radius:4px;background:#ffffff30;overflow:hidden}.ow-nbar i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#4fa8ff,#bfe6ff)}.ow-want{font-size:20px;letter-spacing:2px;color:#ffd84a;text-shadow:0 1px 3px #000}' +
      '#owMini{position:absolute;right:16px;top:14px;width:180px;height:180px;border-radius:50%;border:3px solid #141518cc;box-shadow:0 4px 18px #0006}' +
      '.ow-btns{position:absolute;right:16px;top:206px;display:flex;flex-direction:column;gap:6px}.ow-btns button,.ow-pause button,.ow-maptop button,.ow-places button{font:600 13px var(--body,system-ui);background:#141518dd;color:#f6f1e6;border:1px solid #ffffff30;border-radius:9px;padding:8px 12px;cursor:pointer}.ow-btns button:hover,.ow-pause button:hover,.ow-places button:hover{background:#2b2d31}' +
      '.ow-help{position:absolute;left:16px;right:16px;bottom:10px;margin:0;font-size:12px;opacity:.85;text-shadow:0 1px 2px #000;pointer-events:none;text-align:center}.ow-toast{position:absolute;left:50%;top:18px;transform:translateX(-50%);margin:0;background:#141518dd;padding:8px 14px;border-radius:10px;font-size:14px;opacity:0;transition:opacity .3s;pointer-events:none;max-width:80vw;text-align:center}.ow-toast.on{opacity:1}' +
      '.ow-touch{display:none}@media (pointer:coarse){.ow-touch{display:block}.ow-touch button{position:absolute;bottom:calc(28px + env(safe-area-inset-bottom,0px));border-radius:18px;background:#141518b0;color:#fff;border:2px solid #ffffff50;font:700 15px system-ui;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}.ow-touch button small{font-size:9px;letter-spacing:.08em;opacity:.85}.ow-touch button.on{background:#e8742ad9;border-color:#fff}.ow-touch [data-k=gas]{right:calc(18px + env(safe-area-inset-right,0px));width:88px;height:120px;font-size:26px}.ow-touch [data-k=brake]{right:calc(118px + env(safe-area-inset-right,0px));width:76px;height:76px;font-size:22px}.ow-touch [data-k=nitro]{right:calc(18px + env(safe-area-inset-right,0px));bottom:calc(160px + env(safe-area-inset-bottom,0px));width:88px;height:56px;font-size:13px}.ow-touch [data-k=hb]{right:calc(118px + env(safe-area-inset-right,0px));bottom:calc(116px + env(safe-area-inset-bottom,0px));width:76px;height:56px;font-size:12px}.ow-steer{position:absolute;left:calc(18px + env(safe-area-inset-left,0px));bottom:calc(28px + env(safe-area-inset-bottom,0px));width:220px;height:96px;border-radius:48px;background:#141518a0;border:2px solid #ffffff50;touch-action:none;user-select:none;-webkit-user-select:none}.ow-steer span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:700 11px system-ui;letter-spacing:.1em;color:#ffffffa0;pointer-events:none}.ow-steer i{position:absolute;left:50%;top:50%;width:70px;height:70px;margin:-35px 0 0 -35px;border-radius:50%;background:#f6f1e6e0;box-shadow:0 2px 8px #0006;pointer-events:none;transition:transform .12s}.ow-steer.on i{transition:none;background:#ffb25a}.ow-help{display:none}.ow-btns{top:10px;right:auto;left:50%;transform:translateX(-50%);flex-direction:row}.ow-btns button{padding:6px 10px;font-size:12px}}@media (pointer:coarse) and (max-width:440px){.ow-steer{width:calc(100vw - 210px)}.ow-touch [data-k=brake]{right:calc(112px + env(safe-area-inset-right,0px));width:64px;height:64px}.ow-touch [data-k=hb]{right:calc(112px + env(safe-area-inset-right,0px));bottom:calc(100px + env(safe-area-inset-bottom,0px));width:64px;height:50px}}' +
      '.ow-map{position:absolute;inset:0;background:#101317f2;display:flex;flex-direction:column}.ow-map canvas{flex:1;width:100%;min-height:0;cursor:crosshair;touch-action:none}.ow-maptop{position:absolute;left:16px;right:16px;top:12px;display:flex;align-items:center;gap:12px;flex-wrap:wrap}.ow-maptop b{font:700 22px var(--display,Impact)}.ow-maptop span{font-size:13px;opacity:.8;flex:1}' +
      '.ow-places{position:absolute;left:16px;bottom:14px}.ow-places select{font:600 14px var(--body,system-ui);background:#141518;color:#f6f1e6;border:1px solid #ffffff40;border-radius:9px;padding:9px 12px;max-width:80vw}' +
      '.ow-pause{position:absolute;inset:0;background:#0009;display:grid;place-items:center}.ow-pause>div{background:#141518;border-radius:14px;padding:22px 26px;display:flex;flex-direction:column;gap:10px;min-width:220px}.ow-pause h2{margin:0 0 6px;font:700 26px var(--display,Impact)}';
    document.head.appendChild(st);
    document.body.appendChild(root);
    ['owSpd', 'owRoad', 'owArea', 'owNos', 'owWant', 'owMini', 'owToast', 'owMap', 'owMapC', 'owPlaces', 'owPause', 'owHelp'].forEach(function (id) { ui[id] = document.getElementById(id); });
    var cv = document.getElementById('owc');
    R = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.__sbrShot });
    R.outputEncoding = T.sRGBEncoding; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.0;
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
    scene = new T.Scene(); tmpC = new T.Color();
    /* two looks, switched with V: a bright tropical afternoon and a pink-and-orange sunset */
    LOOKS = [
      { sky: ['#2d78d2', '#79c2ec', '#ffe0bd'], fog: '#f0d9c2', fd: 0.0019, sun: '#ffd9a8', si: 3.1, hs: '#bfe2ff', hg: '#6a5a44', hi: 0.62, sp: [-95, 62, 55], exp: 1.0 },
      { sky: ['#3a2c6e', '#e0688e', '#ffb36b'], fog: '#e8a08a', fd: 0.0026, sun: '#ff9a5a', si: 2.6, hs: '#ff9cb8', hg: '#4a3550', hi: 0.7, sp: [-140, 26, 40], exp: 1.05 }
    ];
    LOOKS.forEach(function (L) { L.tex = canvasTex(4, 256, function (g) { var r = g.createLinearGradient(0, 0, 0, 256); r.addColorStop(0, L.sky[0]); r.addColorStop(0.55, L.sky[1]); r.addColorStop(1, L.sky[2]); g.fillStyle = r; g.fillRect(0, 0, 4, 256); }); });
    var sky = LOOKS[0].tex;
    scene.background = sky; scene.fog = new T.FogExp2('#f0d9c2', 0.0019);
    hemi = new T.HemisphereLight('#bfe2ff', '#6a5a44', 0.62); scene.add(hemi);
    sun = new T.DirectionalLight('#ffd9a8', 3.1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    var sc = sun.shadow.camera; sc.left = sc.bottom = -70; sc.right = sc.top = 70; sc.near = 1; sc.far = 400; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    scene.add(sun); scene.add(sun.target);
    var pm = new T.PMREMGenerator(R), es = new T.Scene(); es.background = sky; scene.environment = pm.fromScene(es, 0.04).texture;
    cam = new T.PerspectiveCamera(62, 1, 0.3, 1400); camPos = new T.Vector3(); camLook = new T.Vector3();
    makeMaterials();
    TREE_G = treeGeo(); TREE_M = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, map: leafTex(), alphaTest: 0.5, side: T.DoubleSide });
    LAMP_G = lampGeo(); LAMP_M = new T.MeshStandardMaterial({ color: '#5d6168', roughness: 0.6, metalness: 0.5 });
    TANK_G = new T.CylinderGeometry(0.6, 0.6, 1.1, 12); TANK_G.translate(0, 0.55, 0); TANK_M = new T.MeshStandardMaterial({ color: '#1f2124', roughness: 0.6 });
    var SK = window.BR_SKIN ? window.BR_SKIN() : { body: '#f2b705', roof: '#1e7b4f' }, am = M.v.auto(1.36, SK.body, SK.roof), bm = M.v.bike('#f2b705', '#1e7b4f', '#b3392f');
    if (!am.userData.glb) window.addEventListener('r3p-ready', function () {      /* swap in the Blender-made auto when it loads */
      var sk = window.BR_SKIN ? window.BR_SKIN() : SK, na = M.v.auto(1.36, sk.body, sk.roof); if (!na.userData.glb) return;
      if (M.nitroKit) M.nitroKit(na, 'auto'); scene.remove(player.models.auto); player.models.auto = na; scene.add(na);
    });
    if (M.nitroKit) { M.nitroKit(am, 'auto'); M.nitroKit(bm, 'bike'); }
    player.models = { auto: am, bike: bm }; scene.add(am); scene.add(bm);
    for (var pi = 0; pi < PED_N; pi++) { var po = M.scene.pedestrian(hsh(pi * 53 + 11)); po.visible = false; scene.add(po); PEDS.push({ o: po, w: null, x: 1e9, y: 1e9, h: 0 }); }
    window.addEventListener('r3p-ready', function () {              /* swap in the Blender people once they load */
      PEDS.forEach(function (q, k) { var n = M.scene.pedestrian(hsh(k * 53 + 11)); if (!n.userData.glb) return; n.visible = q.o.visible; scene.remove(q.o); q.o = n; scene.add(n); });
    });
    for (var i = 0; i < AI_N; i++) { var md = aiModel(hsh(i * 37 + 5)); md.o.visible = false; scene.add(md.o); AI.push({ o: md.o, len: md.len, r: md.r, sp: md.sp, w: null, s: 0, dir: 1, v: 0, x: 1e9, y: 1e9, h: 0, fx: 0, fy: 1, wait: 0 }); }
    placeLandmarks(); setupFx(); copSetup();
    window.addEventListener('br:skin', function () {          /* a new paint job from the shop */
      var sk = window.BR_SKIN(), na = M.v.auto(1.36, sk.body, sk.roof); if (M.nitroKit) M.nitroKit(na, 'auto');
      na.visible = player.models.auto.visible; scene.remove(player.models.auto); player.models.auto = na; scene.add(na);
    });
    grabPalm(); grabBuildings(); window.addEventListener('r3p-ready', function () { grabPalm(); grabBuildings(); });
    bindInput();
    document.getElementById('owMapB').onclick = function () { toggleMap(); };
    document.getElementById('owCamB').onclick = function () { camMode = (camMode + 1) % 3; };
    document.getElementById('owExitB').onclick = function () { stop(); };
    document.getElementById('owMapX').onclick = function () { toggleMap(false); };
    document.getElementById('owResume').onclick = function () { setPause(false); };
    document.getElementById('owPMap').onclick = function () { setPause(false); toggleMap(true); };
    document.getElementById('owPExit').onclick = function () { stop(); };
    var sel = document.createElement('select'), o0 = document.createElement('option'); sel.setAttribute('aria-label', 'Go to an area'); o0.textContent = 'Go to an area...'; o0.value = ''; sel.appendChild(o0);
    PLACES.filter(function (p) { return p.major; }).sort(function (a, b) { return a.name.localeCompare(b.name); }).forEach(function (p, i) {
      var o = document.createElement('option'); o.value = String(PLACES.indexOf(p)); o.textContent = p.name; sel.appendChild(o);
    });
    sel.onchange = function () { var p = PLACES[+sel.value]; sel.value = ''; if (p) { teleport(p.x, p.y); toggleMap(false); } };
    ui.owPlaces.appendChild(sel);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', function () { if (document.hidden && OW.active) setPause(true); });
  }
  function resize() {
    if (!R) return;
    var w = root.clientWidth, h = root.clientHeight, pr = Math.min(window.devicePixelRatio || 1, 1.75);
    R.setPixelRatio(pr); R.setSize(w, h, false); cam.aspect = w / Math.max(1, h); cam.updateProjectionMatrix(); sizePost(w, h, pr);
    if (mapOpen) drawBigMap();
  }

  /* ---------------- input ---------------- */
  var KEYMAP = { KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hb', ShiftLeft: 'nitro', ShiftRight: 'nitro', KeyN: 'nitro' };
  function bindInput() {
    window.addEventListener('keydown', function (e) {
      if (!OW.active) return;
      var k = KEYMAP[e.code];
      if (k) { keys[k] = true; e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (e.code === 'KeyM') toggleMap();
      else if (e.code === 'KeyC') camMode = (camMode + 1) % 3;
      else if (e.code === 'KeyH') horn();
      else if (e.code === 'KeyR') resetToRoad();
      else if (e.code === 'KeyV') setLook(look + 1);
      else if (e.code === 'Escape' || e.code === 'KeyP') { if (mapOpen) toggleMap(false); else setPause(!paused); }
      else { e.stopImmediatePropagation(); return; }
      e.preventDefault(); e.stopImmediatePropagation();
    }, true);
    window.addEventListener('keyup', function (e) { if (!OW.active) return; var k = KEYMAP[e.code]; if (k) { keys[k] = false; e.preventDefault(); } e.stopImmediatePropagation(); }, true);
    window.addEventListener('blur', function () { keys = {}; });
    var tb = document.querySelectorAll('#owTouch button');
    for (var i = 0; i < tb.length; i++) (function (b) {
      var k = b.getAttribute('data-k');
      /* captured, so a thumb that slides a little off the button keeps it held */
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); keys[k] = true; b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch (x) {} });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) { b.addEventListener(t, function () { keys[k] = false; b.classList.remove('on'); }); });
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    })(tb[i]);
    /* analog steering slider: drag the thumb left or right from wherever it lands; it springs back to centre on release */
    var sp = document.getElementById('owSteer'), knob = sp.querySelector('i'), sx0 = 0, sid = null;
    function steerSet(v) { keys.steer = v; knob.style.transform = 'translateX(' + Math.round(v * Math.min(70, sp.clientWidth / 2 - 38)) + 'px)'; }
    sp.addEventListener('pointerdown', function (e) { e.preventDefault(); sid = e.pointerId; sx0 = e.clientX; sp.classList.add('on'); try { sp.setPointerCapture(e.pointerId); } catch (x) {} steerSet(0); });
    sp.addEventListener('pointermove', function (e) { if (e.pointerId !== sid) return; var d = (e.clientX - sx0) / 70; steerSet(Math.max(-1, Math.min(1, Math.abs(d) < 0.08 ? 0 : d))); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) { sp.addEventListener(t, function (e) { if (e.pointerId !== sid) return; sid = null; sp.classList.remove('on'); steerSet(0); }); });
  }
  function setPause(p) { paused = !!p; ui.owPause.hidden = !paused; keys = {}; if (eng) engGain.gain.value = paused ? 0 : engGain.gain.value; }
  var toastT = 0;
  function toast(msg, ms) { ui.owToast.textContent = msg; ui.owToast.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { ui.owToast.classList.remove('on'); }, ms || 2200); }

  /* ---------------- sound: engine note and horn ---------------- */
  function startAudio() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      if (!eng) {
        eng = audioCtx.createOscillator(); eng.type = 'sawtooth'; var lp = audioCtx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
        engGain = audioCtx.createGain(); engGain.gain.value = 0; eng.connect(lp); lp.connect(engGain); engGain.connect(audioCtx.destination); eng.start();
      }
    } catch (e) { audioCtx = null; }
  }
  function horn() {
    if (!audioCtx) return;
    var t = audioCtx.currentTime, g = audioCtx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45); g.connect(audioCtx.destination);
    [415, 523].forEach(function (f) { var o = audioCtx.createOscillator(); o.type = 'square'; o.frequency.value = player.kind === 'bike' ? f * 1.3 : f; o.connect(g); o.start(t); o.stop(t + 0.5); });
  }

  /* ---------------- physics ---------------- */
  var onRoad = null;
  function surface() {
    /* the road or flyover under the vehicle: pick the highest one it can drive onto from its current height */
    var best = null, bh = -1, cx = Math.floor(player.x / CELL), cy = Math.floor(player.y / CELL);
    for (var gx = cx; gx <= cx; gx++) for (var gy = cy; gy <= cy; gy++) {
      var a = GRID.get(ckey(gx, gy)); if (!a) continue;
      for (var k = 0; k < a.length; k += 2) {
        var w = WAYS[a[k]], i = a[k + 1], p = w.p, ax = p[2 * i], ay = p[2 * i + 1], dx = p[2 * i + 2] - ax, dy = p[2 * i + 3] - ay, L2 = dx * dx + dy * dy || 1;
        var t = clamp(((player.x - ax) * dx + (player.y - ay) * dy) / L2, 0, 1), qx = ax + dx * t - player.x, qy = ay + dy * t - player.y, d = Math.sqrt(qx * qx + qy * qy);
        if (d > w.half + 0.3) continue;
        var h = w.h[i] + (w.h[i + 1] - w.h[i]) * t;
        if (h <= player.h + 0.6 && h > bh) { bh = h; best = { w: w, i: i, t: t, d: d, h: h, nx: -qx / (d || 1), ny: -qy / (d || 1) }; }
      }
    }
    return best;
  }
  function physics(dt) {
    var P = VEH[player.kind], thr = keys.gas ? 1 : 0, brk = keys.brake ? 1 : 0, st = keys.steer ? keys.steer : (keys.right ? 1 : 0) - (keys.left ? 1 : 0), hb = !!keys.hb;
    var fx = Math.sin(player.th), fy = Math.cos(player.th), rx = fy, ry = -fx;
    var vf = player.vx * fx + player.vy * fy, vl = player.vx * rx + player.vy * ry;
    onRoad = surface();
    var z = onRoad ? '' : zoneAt(player.x, player.y), water = z === 'W' && player.h < 0.5;
    if (keys.nitro && player.nitroCool <= 0 && player.nitroT <= 0 && vf > 2) { player.nitroT = 1.8; player.nitroCool = 5; shake = 0.25; toast('Nitro!', 900); }
    if (player.nitroT > 0) player.nitroT -= dt; if (player.nitroCool > 0) player.nitroCool -= dt;
    var top = P.top * (onRoad ? 1 : 0.6) * (water ? 0.3 : 1) * (player.nitroT > 0 ? 1.4 : 1);
    if (thr) { if (vf < -0.5) vf += P.brake * dt; else vf += P.acc * (player.nitroT > 0 ? 2.2 : 1) * Math.max(0, 1 - (vf / top) * (vf / top)) * dt; }
    if (brk) { if (vf > 0.5) vf -= P.brake * dt; else vf = Math.max(-P.rev, vf - P.acc * 0.8 * dt); }
    if (!thr && !brk) vf -= Math.sign(vf) * Math.min(Math.abs(vf), (onRoad ? 1.6 : 3.5) * dt);
    if (hb) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 5 * dt);
    vf -= vf * (0.02 + (onRoad ? 0 : 0.35) + (water ? 1.8 : 0)) * dt;
    if (vf > top) vf -= (vf - top) * Math.min(1, dt * 2);
    /* steering: tighter at low speed, a speed-sensitive limit like an arcade car; handbrake loosens the rear */
    var maxSt = P.st / (1 + Math.abs(vf) / 14);
    player.steer += (st * maxSt - player.steer) * Math.min(1, dt * 9);
    var yaw = vf / P.wb * Math.tan(player.steer) * (hb ? 1.45 : 1);
    if (Math.abs(vf) < 0.3) yaw = 0;
    player.th += yaw * dt;
    var grip = hb ? 1.1 : P.grip * (onRoad ? 1 : 0.7);
    vl *= Math.exp(-grip * dt);
    fx = Math.sin(player.th); fy = Math.cos(player.th); rx = fy; ry = -fx;
    player.vx = fx * vf + rx * vl; player.vy = fy * vf + ry * vl;
    player.drift = Math.abs(vl);
    player.x += player.vx * dt; player.y += player.vy * dt;
    /* height: follow the road or flyover; parapets keep you on a flyover; fall if you leave one */
    var target = onRoad ? onRoad.h : 0;
    if (onRoad && onRoad.h > 1.2 && onRoad.d > onRoad.w.half - P.r) {
      var push = onRoad.d - (onRoad.w.half - P.r); player.x += onRoad.nx * push; player.y += onRoad.ny * push;
      var vn = player.vx * onRoad.nx + player.vy * onRoad.ny; if (vn < 0) { player.vx -= vn * 1.4 * onRoad.nx; player.vy -= vn * 1.4 * onRoad.ny; shake = Math.max(shake, 0.12); }
    }
    if (target >= player.h - 0.05) player.h += (target - player.h) * Math.min(1, dt * 14), player.vh = 0;
    else { player.vh = (player.vh || 0) - 18 * dt; player.h = Math.max(target, player.h + player.vh * dt); }
    collide(P.r, dt);
    if (water && Math.abs(vf) > 3 && Math.random() < 0.3 && player.hit <= 0) { toast('Into the lake! Swalpa adjust maadi.', 1600); player.hit = 2; }
    if (player.hit > 0) player.hit -= dt;
  }
  function collide(r, dt) {
    var cx = Math.floor(player.x / CELL), cy = Math.floor(player.y / CELL), hits = 0;
    for (var gx = cx - 1; gx <= cx + 1; gx++) for (var gy = cy - 1; gy <= cy + 1; gy++) {
      var ch = CHUNKS.get(ckey(gx, gy)); if (!ch) continue;
      for (var i = 0; i < ch.col.length; i++) {
        var c = ch.col[i], nx, ny, pen;
        if (c.h != null && player.h > c.h + 0.2) continue;
        if (c.t === 'b') {
          var dx = player.x - c.x, dy = player.y - c.y, ox = -c.ay, oy = c.ax, lx = dx * c.ax + dy * c.ay, ly = dx * ox + dy * oy;
          var px = c.hx + r - Math.abs(lx), py = c.hy + r - Math.abs(ly); if (px <= 0 || py <= 0) continue;
          if (px < py) { nx = c.ax * Math.sign(lx); ny = c.ay * Math.sign(lx); pen = px; } else { nx = ox * Math.sign(ly); ny = oy * Math.sign(ly); pen = py; }
        } else {
          var ddx = player.x - c.x, ddy = player.y - c.y, d = Math.hypot(ddx, ddy); if (d >= c.r + r || d < 1e-4) continue;
          nx = ddx / d; ny = ddy / d; pen = c.r + r - d;
        }
        player.x += nx * pen; player.y += ny * pen; hits++;
        var vn = player.vx * nx + player.vy * ny; if (vn < 0) { player.vx -= vn * 1.35 * nx; player.vy -= vn * 1.35 * ny; player.vx *= 0.8; player.vy *= 0.8; if (vn < -4) { shake = Math.max(shake, Math.min(0.5, -vn / 25)); thud(-vn); if (vn < -7) { sparks(Math.min(16, Math.round(-vn)), player.x - nx * 0.9, player.y - ny * 0.9, player.h); fxv.drT = 0; fxv.drPts = 0; } } }
      }
    }
    LMK.forEach(function (L) {                            /* landmark sites are solid */
      if (!L.g) return; var dx = player.x - L.x - L.dx * L.r, dy = player.y - L.y - L.dy * L.r, d = Math.hypot(dx, dy), rr = L.r * 0.85;
      if (d < rr + r && d > 1e-4) { var nx2 = dx / d, ny2 = dy / d, pen2 = rr + r - d; player.x += nx2 * pen2; player.y += ny2 * pen2; var vn2 = player.vx * nx2 + player.vy * ny2; if (vn2 < 0) { player.vx -= vn2 * 1.3 * nx2; player.vy -= vn2 * 1.3 * ny2; } }
    });
    AI.forEach(function (a) {                             /* traffic: bump and they stop and honk */
      if (!a.o.visible || Math.abs(a.h - player.h) > 2) return;
      var dx = player.x - a.x, dy = player.y - a.y, d = Math.hypot(dx, dy), rr = a.r + r + (a.len > 5 ? 1.2 : 0);
      if (d < rr && d > 1e-4) { var nx3 = dx / d, ny3 = dy / d; player.x += nx3 * (rr - d); player.y += ny3 * (rr - d); var vn3 = player.vx * nx3 + player.vy * ny3; if (vn3 < 0) { player.vx -= vn3 * 1.4 * nx3; player.vy -= vn3 * 1.4 * ny3; if (vn3 < -3) { shake = 0.3; thud(-vn3); sparks(8, player.x - nx3, player.y - ny3, player.h); fxv.drT = 0; fxv.drPts = 0; a.wait = 2.5; if (Math.random() < 0.5) setTimeout(horn, 200); } } }
    });
  }
  var thudT = 0;
  function thud(v) {
    if (!audioCtx || performance.now() - thudT < 250) return; thudT = performance.now();
    var t = audioCtx.currentTime, o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
    g.gain.setValueAtTime(Math.min(0.3, v / 40), t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); o.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t + 0.32);
  }
  function resetToRoad() {
    var r = nearestRoad(player.x, player.y, 400, function (w) { return !w.bridge; }) || nearestRoad(player.x, player.y, 400);
    if (!r) return;
    var q = wayPoint(r.w, r.w.cum[r.s] + (r.w.cum[r.s + 1] - r.w.cum[r.s]) * r.t, {});
    var lane = r.w.one ? 0 : r.w.half * 0.5;
    player.x = q.x + q.dy * lane; player.y = q.y - q.dx * lane; player.th = Math.atan2(q.dx, q.dy); player.vx = player.vy = 0; player.h = q.h;
    toast('Back on ' + (r.w.name || 'the road') + '.', 1500);
  }
  function teleport(x, y) {
    player.x = x; player.y = y; player.h = 0; player.vx = player.vy = 0;
    CHUNKS.forEach(function (ch) { dropChunk(ch); });
    LMK.forEach(function (L) { if (L.g) { scene.remove(L.g); L.g = null; } });
    AI.forEach(function (a) { a.w = null; a.o.visible = false; }); PEDS.forEach(function (q) { q.w = null; q.down = 0; q.o.visible = false; });
    resetToRoad(); streamChunks(true); snapCam();
  }

  /* ---------------- streaming ---------------- */
  function streamChunks(all) {
    var cx = Math.floor(player.x / CELL), cy = Math.floor(player.y / CELL), R2 = 3, built = 0, need = [];
    for (var gx = cx - R2; gx <= cx + R2; gx++) for (var gy = cy - R2; gy <= cy + R2; gy++) {
      var d = Math.max(Math.abs(gx - cx), Math.abs(gy - cy)), ch = CHUNKS.get(ckey(gx, gy)), det = d <= 2;
      if (!ch) need.push([d, gx, gy, det]);
      else if (det && !ch.detail) { dropChunk(ch); need.push([d, gx, gy, det]); }
    }
    need.sort(function (a, b) { return a[0] - b[0]; });
    for (var i = 0; i < need.length && (all || built < 1); i++) { buildChunk(need[i][1], need[i][2], need[i][3]); built++; }
    CHUNKS.forEach(function (ch) { if (Math.max(Math.abs(ch.cx - cx), Math.abs(ch.cy - cy)) > R2 + 1) dropChunk(ch); });
    streamLandmarks(player.x, player.y);
  }

  /* ---------------- camera ---------------- */
  function snapCam() { updateCam(1, true); }
  function updateCam(dt, snap) {
    var spd = Math.hypot(player.vx, player.vy), fx = Math.sin(player.th), fy = Math.cos(player.th), bike = player.kind === 'bike';
    var dist = camMode === 1 ? 13 : camMode === 2 ? 0.3 : (bike ? 5.2 : 6.4) + spd * 0.06, hgt = camMode === 1 ? 6 : camMode === 2 ? (bike ? 1.55 : 1.5) : (bike ? 2.1 : 2.6) + spd * 0.015;
    var tx = player.x - fx * dist, ty = player.y - fy * dist, th = player.h + hgt;
    var k = snap ? 1 : 1 - Math.exp(-dt * (camMode === 2 ? 30 : 6));
    camPos.x += (tx - camPos.x) * k; camPos.z += (-ty - camPos.z) * k; camPos.y += (th - camPos.y) * k;
    if (camMode !== 2 && camPos.y < player.h + 0.8) camPos.y = player.h + 0.8;
    var la = camMode === 2 ? 30 : 8;
    camLook.set(player.x + fx * la, player.h + (camMode === 2 ? 1.2 : 1.1), -(player.y + fy * la));
    cam.position.copy(camPos);
    if (shake > 0) { cam.position.x += (Math.random() - 0.5) * shake * 0.6; cam.position.y += (Math.random() - 0.5) * shake * 0.6; shake = Math.max(0, shake - dt); }
    cam.lookAt(camLook);
    var fov = 62 + clamp(spd / 30, 0, 1) * 10 + (player.nitroT > 0 ? 8 : 0);
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 3); cam.updateProjectionMatrix(); }
    var sp = LOOKS[look].sp; sun.position.set(player.x + sp[0], sp[1], -player.y + sp[2]); sun.target.position.set(player.x, 0, -player.y); sun.target.updateMatrixWorld();
  }



  /* ---------------- police: at one star a jeep comes after you, at three a second; stop next to one and you're busted ---------------- */
  var COPS = [], copD = 1e9, siren = null, bustT = 0;
  function copSetup() { for (var i = 0; i < 2; i++) { var o = M.v.jeep(); o.visible = false; scene.add(o); COPS.push({ o: o, on: false, x: 0, y: 0, h: 0, th: 0, v: 0, near: 0, leave: 0, hitT: 0 }); } }
  function copSpawn(c) {
    var fx = Math.sin(player.th), fy = Math.cos(player.th);
    for (var k = 0; k < 10; k++) {
      var d = 70 + k * 12, bx = player.x - fx * d + (Math.random() - 0.5) * 50, by = player.y - fy * d + (Math.random() - 0.5) * 50, r = nearestRoad(bx, by, 60);
      if (r) { c.x = r.px; c.y = r.py; c.h = r.h || 0; break; }
      if (k === 9) { c.x = bx; c.y = by; c.h = 0; }
    }
    c.th = Math.atan2(player.x - c.x, player.y - c.y); c.v = 12; c.on = true; c.o.visible = true; c.near = 0; c.leave = 0;
  }
  function pushOut(o, r) {
    var cx = Math.floor(o.x / CELL), cy = Math.floor(o.y / CELL), hit = false;
    for (var gx = cx - 1; gx <= cx + 1; gx++) for (var gy = cy - 1; gy <= cy + 1; gy++) {
      var ch = CHUNKS.get(ckey(gx, gy)); if (!ch) continue;
      for (var i = 0; i < ch.col.length; i++) {
        var c = ch.col[i];
        if (c.t === 'b') {
          var dx = o.x - c.x, dy = o.y - c.y, ox = -c.ay, oy = c.ax, lx = dx * c.ax + dy * c.ay, ly = dx * ox + dy * oy;
          var px = c.hx + r - Math.abs(lx), py = c.hy + r - Math.abs(ly); if (px <= 0 || py <= 0) continue;
          if (px < py) { o.x += c.ax * Math.sign(lx) * px; o.y += c.ay * Math.sign(lx) * px; } else { o.x += ox * Math.sign(ly) * py; o.y += oy * Math.sign(ly) * py; }
          hit = true;
        } else {
          var ex = o.x - c.x, ey = o.y - c.y, d = Math.hypot(ex, ey); if (d >= c.r + r || d < 1e-4) continue;
          o.x += ex / d * (c.r + r - d); o.y += ey / d * (c.r + r - d); hit = true;
        }
      }
    }
    return hit;
  }
  function busted() {
    toast('BUSTED! You paid a ₹500 fine. Wanted level cleared.', 2600); wanted = 0; wantedT = 0; bustT = 3;
    player.vx = player.vy = 0; COPS.forEach(function (c) { c.near = 0; });
  }
  function copTick(dt) {
    if (!COPS.length) return;
    var need = bustT > 0 ? 0 : wanted >= 3 ? 2 : wanted >= 1 ? 1 : 0, spd = Math.hypot(player.vx, player.vy), el = performance.now() / 1000;
    if (bustT > 0) bustT -= dt;
    copD = 1e9;
    COPS.forEach(function (c, i) {
      if (i < need && !c.on) copSpawn(c);
      if (!c.on) return;
      var chasing = i < need;
      if (!chasing) { c.leave += dt; if (c.leave > 5) { c.on = false; c.o.visible = false; return; } }
      var dx = player.x - c.x, dy = player.y - c.y, d = Math.hypot(dx, dy);
      if (chasing && d > 320) { copSpawn(c); return; }
      if (chasing) copD = Math.min(copD, d);
      /* steer at where you will be in a moment; slow to your speed when alongside */
      var lead = Math.min(1.2, d / 25), tx = player.x + player.vx * lead, ty = player.y + player.vy * lead;
      var want = chasing ? Math.atan2(tx - c.x, ty - c.y) : c.th, dth = ((want - c.th) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
      c.th += clamp(dth, -2.4 * dt, 2.4 * dt);
      var top = chasing ? 20 + wanted * 1.6 : 14, tv = chasing && d < 9 ? Math.min(top, spd + 1.5) : top;
      if (Math.abs(dth) > 1.2) tv = Math.min(tv, 8);
      c.v += clamp(tv - c.v, -14 * dt, 7 * dt);
      c.x += Math.sin(c.th) * c.v * dt; c.y += Math.cos(c.th) * c.v * dt;
      if (pushOut(c, 1.2)) c.v *= 1 - Math.min(1, dt * 3);
      /* bumping the player */
      var rr = 2.7; dx = player.x - c.x; dy = player.y - c.y; d = Math.hypot(dx, dy);
      if (d < rr && d > 1e-4) {
        var nx = dx / d, ny = dy / d, vn = (player.vx - Math.sin(c.th) * c.v) * nx + (player.vy - Math.cos(c.th) * c.v) * ny;
        player.x += nx * (rr - d) * 0.6; player.y += ny * (rr - d) * 0.6; c.x -= nx * (rr - d) * 0.4; c.y -= ny * (rr - d) * 0.4;
        var ram = -(player.vx * nx + player.vy * ny);   /* how fast the player drove into the jeep */
        if (vn < 0) { if (ram > 0) { player.vx += ram * 1.2 * nx; player.vy += ram * 1.2 * ny; } c.v *= 0.6; }   /* the jeep nudges you aside, it doesn't launch you */
        if (vn < -5 && c.hitT <= 0) { c.hitT = 2; shake = Math.max(shake, 0.3); thud(-vn); sparks(10, c.x + nx * 1.3, c.y + ny * 1.3, c.h);
          if (chasing && ram > 5) { wanted = Math.min(5, wanted + 1); wantedT = 25; toast('You rammed the police! Wanted level up.', 1500); } }
      }
      if (c.hitT > 0) c.hitT -= dt;
      if (chasing && d < 7 && spd < 2.5) { c.near += dt; if (c.near > 2.5) busted(); } else c.near = Math.max(0, c.near - dt * 2);
      c.h += ((d < 30 ? player.h : 0) - c.h) * Math.min(1, dt * 4);
      c.o.position.set(c.x, c.h, -c.y); c.o.rotation.set(0, -c.th, Math.sin(el * 3 + i) * 0.01);
    });
    var on = COPS.some(function (c) { return c.on; }), G = M.glowMats || {}, ph = Math.floor(el * 7) % 2;
    if (G.copR) { G.copR.opacity = on ? (ph ? 1 : 0.1) : 0; G.copB.opacity = on ? (ph ? 0.1 : 1) : 0; }
    /* siren: a wailing tone, louder as they close in */
    if (audioCtx && on && !siren) {
      var o = audioCtx.createOscillator(), lfo = audioCtx.createOscillator(), lg = audioCtx.createGain(), f = audioCtx.createBiquadFilter(), g = audioCtx.createGain();
      o.type = 'sawtooth'; o.frequency.value = 760; lfo.frequency.value = 0.45; lg.gain.value = 230; lfo.connect(lg); lg.connect(o.frequency);
      f.type = 'lowpass'; f.frequency.value = 1800; g.gain.value = 0; o.connect(f); f.connect(g); g.connect(audioCtx.destination); o.start(); lfo.start();
      siren = { g: g };
    }
    if (siren) siren.g.gain.setTargetAtTime(on && OW.active && !paused ? 0.09 * clamp(1 - copD / 260, 0.15, 1) : 0, audioCtx.currentTime, 0.15);
  }
  /* ---------------- effects: sky dome with drifting clouds, skid marks, tyre smoke, crash sparks, drift score ---------------- */
  var SKY = null, SKID = null, SMOKE = [], SPARK = [], fxv = { lw: [null, null], dr: 0, drT: 0, drPts: 0 };
  function setupFx() {
    var L = LOOKS[look];
    SKY = new T.Mesh(new T.SphereGeometry(1100, 32, 16), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new T.Color(L.sky[0]) }, mid: { value: new T.Color(L.sky[1]) }, hor: { value: new T.Color(L.sky[2]) }, sunDir: { value: new T.Vector3(0, 1, 0) }, sunCol: { value: new T.Color(L.sun) }, time: { value: 0 }, cloud: { value: 1 } },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = vec4(p.xy, p.w * 0.9999, p.w); }',
      fragmentShader: [
        'uniform vec3 top, mid, hor, sunCol, sunDir; uniform float time, cloud; varying vec3 vD;',
        'float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
        'float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }',
        'float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }',
        'void main(){ vec3 d = normalize(vD); float e = d.y;',
        '  vec3 c = e > 0.12 ? mix(mid, top, smoothstep(0.12, 0.75, e)) : mix(hor, mid, smoothstep(-0.02, 0.12, e));',
        '  float sd = max(dot(d, normalize(sunDir)), 0.0); c += sunCol * (pow(sd, 6.0) * 0.35 + pow(sd, 400.0) * 3.0);',
        '  if (e > 0.0) { vec2 uv = d.xz / (e + 0.18) * 1.6 + vec2(time * 0.006, time * 0.002);',
        '    float cl = smoothstep(0.48, 0.78, fbm(uv)) * cloud * smoothstep(0.0, 0.18, e);',
        '    vec3 cc = mix(vec3(1.0, 0.98, 0.95), sunCol, 0.35) * (0.85 + 0.25 * fbm(uv * 2.0 + 3.0)) + sunCol * pow(sd, 8.0) * 0.6;',
        '    c = mix(c, cc, cl * 0.85); }',
        '  gl_FragColor = vec4(c, 1.0); }'].join('\n')
    }));
    SKY.renderOrder = -10; SKY.frustumCulled = false; scene.add(SKY); scene.background = null;
    /* skid marks: a ring of flat dark strips on the road */
    var sg = new T.PlaneGeometry(0.2, 1); sg.rotateX(-Math.PI / 2); sg.translate(0, 0, -0.5);
    SKID = new T.InstancedMesh(sg, new T.MeshBasicMaterial({ color: '#111111', transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), 700);
    SKID.count = 0; SKID.userData.next = 0; SKID.frustumCulled = false; scene.add(SKID);
    var puff = canvasTex(64, 64, function (g) { var r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(235,235,235,0.9)'); r.addColorStop(1, 'rgba(235,235,235,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
    for (var i = 0; i < 36; i++) { var sp = new T.Sprite(new T.SpriteMaterial({ map: puff, transparent: true, depthWrite: false, opacity: 0 })); sp.visible = false; scene.add(sp); SMOKE.push({ s: sp, t: 0, vx: 0, vy: 0 }); }
    var spk = canvasTex(32, 32, function (g) { var r = g.createRadialGradient(16, 16, 0, 16, 16, 15); r.addColorStop(0, 'rgba(255,250,210,1)'); r.addColorStop(0.4, 'rgba(255,170,40,0.9)'); r.addColorStop(1, 'rgba(255,90,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); });
    for (i = 0; i < 40; i++) { var k = new T.Sprite(new T.SpriteMaterial({ map: spk, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); k.visible = false; k.scale.setScalar(0.18); scene.add(k); SPARK.push({ s: k, t: 0, v: new T.Vector3() }); }
  }
  function skyLook() {
    if (!SKY) return; var L = LOOKS[look], u = SKY.material.uniforms;
    u.top.value.set(L.sky[0]); u.mid.value.set(L.sky[1]); u.hor.value.set(L.sky[2]); u.sunCol.value.set(L.sun); scene.background = null;
  }
  function sparks(n, x, y, h) {
    for (var i = 0, j = 0; i < SPARK.length && j < n; i++) {
      var q = SPARK[i]; if (q.t > 0) continue; j++;
      q.t = 0.5 + Math.random() * 0.4; q.s.visible = true; q.s.position.set(x, h + 0.5, -y);
      q.v.set((Math.random() - 0.5) * 9, 2 + Math.random() * 5, (Math.random() - 0.5) * 9);
    }
  }
  function fxTick(dt) {
    if (!SKY) return;
    var u = SKY.material.uniforms; u.time.value += dt; SKY.position.copy(cam.position);
    u.sunDir.value.set(LOOKS[look].sp[0], LOOKS[look].sp[1], LOOKS[look].sp[2]);
    var spd = Math.hypot(player.vx, player.vy), fx = Math.sin(player.th), fy = Math.cos(player.th), rx = fy, ry = -fx;
    var vf = player.vx * fx + player.vy * fy, braking = keys.brake && vf > 7, sliding = (player.drift > 2.2 || (keys.hb && spd > 5) || braking) && player.h < 0.6 && onRoad;
    var back = player.kind === 'bike' ? 0.7 : 0.95, wheels = player.kind === 'bike' ? [0] : [-0.55, 0.55];
    wheels.forEach(function (o, wi) {
      var wx = player.x - fx * back + rx * o, wy = player.y - fy * back + ry * o, lw = fxv.lw[wi];
      if (sliding && lw) {
        var dx = wx - lw[0], dy = wy - lw[1], d = Math.hypot(dx, dy);
        if (d > 0.25) {
          var m4 = new T.Matrix4(), q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.atan2(dx, dy) + Math.PI);
          m4.compose(new T.Vector3(lw[0], player.h + 0.03, -lw[1]), q, new T.Vector3(1, 1, Math.min(d, 3)));
          SKID.setMatrixAt(SKID.userData.next, m4); SKID.userData.next = (SKID.userData.next + 1) % 700; SKID.count = Math.max(SKID.count, SKID.userData.next);
          SKID.instanceMatrix.needsUpdate = true; fxv.lw[wi] = [wx, wy];
        }
        if (Math.random() < dt * 14) for (var i = 0; i < SMOKE.length; i++) { var p = SMOKE[i]; if (p.t > 0) continue; p.t = 1.3; p.s.visible = true; p.s.position.set(wx, player.h + 0.3, -wy); p.vx = -player.vx * 0.08 + (Math.random() - 0.5); p.vy = -player.vy * 0.08 + (Math.random() - 0.5); break; }
      } else fxv.lw[wi] = [wx, wy];
    });
    SMOKE.forEach(function (p) {
      if (p.t <= 0) return; p.t -= dt; var a = Math.max(0, p.t / 1.3);
      p.s.position.x += p.vx * dt; p.s.position.z -= p.vy * dt; p.s.position.y += 0.6 * dt;
      p.s.scale.setScalar(0.6 + (1 - a) * 1.9); p.s.material.opacity = a * 0.32; if (p.t <= 0) p.s.visible = false;
    });
    SPARK.forEach(function (q) {
      if (q.t <= 0) return; q.t -= dt; q.v.y -= 14 * dt; q.s.position.addScaledVector(q.v, dt);
      if (q.s.position.y < player.h + 0.05) { q.s.position.y = player.h + 0.05; q.v.y *= -0.3; q.v.x *= 0.6; q.v.z *= 0.6; }
      if (q.t <= 0) q.s.visible = false;
    });
    /* drift score: hold a slide above 25 km/h for points; a crash loses the run */
    if (player.drift > 2.2 && spd > 7 && onRoad && !keys.brake) { fxv.drT += dt; fxv.drPts += player.drift * spd * dt * 2; }
    else if (fxv.drT > 0) {
      if (fxv.drT > 1.2) { var pts = Math.round(fxv.drPts); OW.driftBest = Math.max(OW.driftBest || 0, pts); toast('Drift ' + fxv.drT.toFixed(1) + ' s   +' + pts + (pts >= OW.driftBest ? '   best!' : ''), 1500); }
      fxv.drT = 0; fxv.drPts = 0;
    }
  }
  /* ---------------- player visuals ---------------- */
  function updatePlayerModel(dt) {
    var o = player.models[player.kind], other = player.models[player.kind === 'bike' ? 'auto' : 'bike'];
    other.visible = false; o.visible = camMode !== 2;
    o.position.set(player.x, player.h, -player.y);
    var spd = Math.hypot(player.vx, player.vy), leanT = player.kind === 'bike' ? -player.steer * clamp(spd / 10, 0, 1) * 1.1 : -player.steer * clamp(spd / 20, 0, 1) * 0.12;
    player.lean += (leanT - player.lean) * Math.min(1, dt * 6);
    o.rotation.set(0, -player.th, player.lean, 'YXZ');
    var nos = o.userData.nos;
    if (nos) {
      nos.kit.visible = true;
      var fire = player.nitroT > 0, el = performance.now() / 1000;
      nos.flames.forEach(function (f, i) { f.visible = fire; if (fire) { var fk = 0.8 + 0.25 * Math.sin(el * 61 + i * 2); f.scale.set(1, 1, 1.2 * fk); f.userData.glow.scale.setScalar(0.9 * fk); } });
      nos.leds.forEach(function (l) { var c = fire ? '#66ccff' : player.nitroCool <= 0 ? '#22ff66' : '#ff2a1a'; if (l.userData.c !== c) { l.userData.c = c; l.emissive.set(c); } });
    }
    if (o.userData.arm) o.userData.arm.visible = false;
  }

  /* ---------------- HUD, minimap and city map ---------------- */
  var CLS_COL = ['#f6a04d', '#f6c24d', '#f4d36b', '#e8e2c8', '#d9d4c2', '#b9b4a6', '#a19d92', '#8f8b82', '#7f7b74'];
  function hud(dt) {
    hudT -= dt; if (hudT > 0) return; hudT = 0.12;
    var spd = Math.hypot(player.vx, player.vy) * 3.6;
    ui.owSpd.textContent = Math.round(spd);
    var r = onRoad || nearestRoad(player.x, player.y, 30);
    ui.owRoad.textContent = r ? (r.w.name || ['Expressway', 'Highway', 'Main road', 'Main road', 'Road', 'Lane', 'Cross road', 'Lane', 'Service lane'][r.w.c]) + (r.w.bridge ? ' (flyover)' : '') : 'Off road';
    var pl = placeNear(player.x, player.y); ui.owArea.textContent = pl ? pl.name + ', Bengaluru' : 'Bengaluru';
    ui.owNos.style.width = (player.nitroT > 0 ? player.nitroT / 1.8 * 100 : (1 - Math.max(0, player.nitroCool) / 5) * 100).toFixed(0) + '%';
    ui.owWant.textContent = wanted ? '★'.repeat(wanted) + '☆'.repeat(5 - wanted) : '';
    drawMini();
    if (eng && audioCtx) { var f = 55 + (spd % (player.kind === 'bike' ? 45 : 32)) * (player.kind === 'bike' ? 5 : 4) + spd * 0.6; eng.frequency.setTargetAtTime(f, audioCtx.currentTime, 0.05); engGain.gain.setTargetAtTime(paused ? 0 : 0.035 + Math.min(0.04, spd / 2500), audioCtx.currentTime, 0.1); }
  }
  function drawMini() {
    var c = ui.owMini, g = c.getContext('2d'), S = c.width, sc = S / 2 / 320, cx = Math.floor(player.x / CELL), cy = Math.floor(player.y / CELL);
    g.save(); g.fillStyle = '#20251f'; g.fillRect(0, 0, S, S);
    g.translate(S / 2, S / 2); g.rotate(player.th); g.scale(sc, -sc); g.translate(-player.x, -player.y);
    g.lineCap = 'round'; g.lineJoin = 'round';
    var seen = new Set();
    for (var pass = 0; pass < 2; pass++) for (var gx = cx - 2; gx <= cx + 2; gx++) for (var gy = cy - 2; gy <= cy + 2; gy++) {
      var a = GRID.get(ckey(gx, gy)); if (!a) continue;
      for (var k = 0; k < a.length; k += 2) {
        var w = WAYS[a[k]], i = a[k + 1]; if (pass === 0 ? w.c <= 3 : w.c > 3) continue; var key = a[k] * 4096 + i; if (seen.has(key)) continue; seen.add(key);
        g.strokeStyle = CLS_COL[w.c]; g.lineWidth = Math.max(2.2 / sc * 0.5, w.half * 2);
        g.beginPath(); g.moveTo(w.p[2 * i], w.p[2 * i + 1]); g.lineTo(w.p[2 * i + 2], w.p[2 * i + 3]); g.stroke();
      }
    }
    g.fillStyle = '#e5484d'; LMK.forEach(function (L) { if (Math.abs(L.x - player.x) < 400 && Math.abs(L.y - player.y) < 400) { g.beginPath(); g.arc(L.x, L.y, 9, 0, 6.283); g.fill(); } });
    g.restore();
    g.fillStyle = '#ffd84a'; g.strokeStyle = '#141518'; g.lineWidth = 3; g.beginPath(); g.moveTo(S / 2, S / 2 - 16); g.lineTo(S / 2 + 11, S / 2 + 12); g.lineTo(S / 2, S / 2 + 6); g.lineTo(S / 2 - 11, S / 2 + 12); g.closePath(); g.stroke(); g.fill();
    g.fillStyle = '#f6f1e6'; g.font = '700 22px system-ui'; g.textAlign = 'center'; g.save(); g.translate(S / 2, S / 2); g.rotate(player.th); g.fillText('N', 0, -S / 2 + 26); g.restore();
  }
  var MV = { cx: 0, cy: 0, sc: 0.02 }, mapBase = null;
  function mapImage() {
    if (mapBase) return mapBase;
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; WAYS.forEach(function (w) { for (var i = 0; i < w.n; i++) { var x = w.p[2 * i], y = w.p[2 * i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } });
    var S = 4096, sc = S / Math.max(x1 - x0, y1 - y0), c = document.createElement('canvas'); c.width = Math.ceil((x1 - x0) * sc); c.height = Math.ceil((y1 - y0) * sc);
    var g = c.getContext('2d'); g.fillStyle = '#171b1a'; g.fillRect(0, 0, c.width, c.height);
    var cs = GD.cell * sc; g.fillStyle = '#2d4a5c'; ZR.forEach(function (row, r) { for (var q = 0; q < row.length; q++) { var z = row.charAt(q); if (z === 'W' || z === 'G') { g.fillStyle = z === 'W' ? '#2d5a72' : '#22361f'; g.fillRect((GD.x0 + q * GD.cell - x0) * sc, (y1 - GD.y0 - (r + 1) * GD.cell) * sc, cs + 0.5, cs + 0.5); } } });
    g.lineCap = 'round';
    for (var c2 = 8; c2 >= 0; c2--) {
      g.strokeStyle = CLS_COL[c2]; g.lineWidth = c2 <= 2 ? 2.6 : c2 <= 4 ? 1.6 : 0.7; g.globalAlpha = c2 <= 4 ? 1 : 0.6; g.beginPath();
      WAYS.forEach(function (w) { if (w.c !== c2) return; g.moveTo((w.p[0] - x0) * sc, (y1 - w.p[1]) * sc); for (var i = 1; i < w.n; i++) g.lineTo((w.p[2 * i] - x0) * sc, (y1 - w.p[2 * i + 1]) * sc); });
      g.stroke();
    }
    g.globalAlpha = 1;
    mapBase = { c: c, x0: x0, y1: y1, sc: sc };
    return mapBase;
  }
  function toggleMap(open) {
    mapOpen = open == null ? !mapOpen : !!open; ui.owMap.hidden = !mapOpen; keys = {};
    if (mapOpen) { MV.cx = player.x; MV.cy = player.y; MV.sc = 0.06; drawBigMap(); }
  }
  function drawBigMap() {
    var cv = ui.owMapC, W = cv.clientWidth, H = cv.clientHeight, pr = Math.min(2, window.devicePixelRatio || 1); if (!W || !H) return;
    if (cv.width !== Math.round(W * pr)) { cv.width = Math.round(W * pr); cv.height = Math.round(H * pr); }
    var g = cv.getContext('2d'), mb = mapImage(); g.setTransform(pr, 0, 0, pr, 0, 0); g.fillStyle = '#101317'; g.fillRect(0, 0, W, H);
    var k = MV.sc / mb.sc;   /* screen px per base-image px */
    g.imageSmoothingEnabled = true;
    g.drawImage(mb.c, W / 2 - (MV.cx - mb.x0) * MV.sc, H / 2 - (mb.y1 - MV.cy) * MV.sc, mb.c.width * k, mb.c.height * k);
    function SX(x) { return W / 2 + (x - MV.cx) * MV.sc; } function SY(y) { return H / 2 - (y - MV.cy) * MV.sc; }
    g.font = '600 12px system-ui'; g.textAlign = 'center';
    PLACES.forEach(function (p) { if (!p.major && MV.sc < 0.25) return; if (p.major && MV.sc < 0.045 && hsh(p.x | 0) < 0.5) return; var x = SX(p.x), y = SY(p.y); if (x < -50 || y < -20 || x > W + 50 || y > H + 20) return; g.fillStyle = '#000a'; g.fillText(p.name, x + 1, y + 1); g.fillStyle = p.major ? '#ffffff' : '#cfd6d0'; g.fillText(p.name, x, y); });
    g.fillStyle = '#e5484d'; LMK.forEach(function (L) { var x = SX(L.x), y = SY(L.y); if (x > 0 && y > 0 && x < W && y < H) { g.beginPath(); g.arc(x, y, 3.5, 0, 6.283); g.fill(); } });
    var px = SX(player.x), py = SY(player.y); g.save(); g.translate(px, py); g.rotate(player.th); g.fillStyle = '#ffd84a'; g.strokeStyle = '#141518'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -12); g.lineTo(8, 9); g.lineTo(0, 4); g.lineTo(-8, 9); g.closePath(); g.stroke(); g.fill(); g.restore();
  }
  function mapEvents() {
    var cv = ui.owMapC, drag = null, moved = 0, pts = new Map(), pinch = 0;
    cv.addEventListener('wheel', function (e) { e.preventDefault(); MV.sc = clamp(MV.sc * (e.deltaY < 0 ? 1.2 : 1 / 1.2), 0.008, 1.2); drawBigMap(); }, { passive: false });
    cv.addEventListener('pointerdown', function (e) { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); drag = [e.clientX, e.clientY]; moved = 0; if (pts.size === 2) { var q = Array.from(pts.values()); pinch = Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]); } });
    cv.addEventListener('pointermove', function (e) {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) { var q = Array.from(pts.values()), d = Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]); if (pinch) MV.sc = clamp(MV.sc * d / pinch, 0.008, 1.2); pinch = d; moved = 99; drawBigMap(); return; }
      var dx = e.clientX - drag[0], dy = e.clientY - drag[1]; moved += Math.abs(dx) + Math.abs(dy); MV.cx -= dx / MV.sc; MV.cy += dy / MV.sc; drag = [e.clientX, e.clientY]; drawBigMap();
    });
    cv.addEventListener('pointerup', function (e) {
      pts.delete(e.pointerId); if (pts.size) return;
      if (moved < 6) { var rc = cv.getBoundingClientRect(), x = MV.cx + (e.clientX - rc.left - rc.width / 2) / MV.sc, y = MV.cy - (e.clientY - rc.top - rc.height / 2) / MV.sc; teleport(x, y); toggleMap(false); }
    });
  }

  /* ---------------- camera look: HDR render, soft bloom, filmic curve, grade, vignette, lens fringing, grain ---------------- */
  var POST = null, LOOKS = null, look = 0;
  function setLook(i) {
    look = i % LOOKS.length; var L = LOOKS[look];
    scene.background = L.tex; scene.fog.color.set(L.fog); scene.fog.density = L.fd; sun.color.set(L.sun); sun.intensity = L.si;
    hemi.color.set(L.hs); hemi.groundColor.set(L.hg); hemi.intensity = L.hi; if (POST) POST.comp.uniforms.exp.value = L.exp; skyLook();
    toast(look ? 'Sunset' : 'Afternoon', 1000);
  }
  var QV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  function setupPost() {
    try {
      var hf = { type: T.HalfFloatType, depthBuffer: true, samples: 4 }, lo = { type: T.HalfFloatType, depthBuffer: false };
      var P = { rt: new T.WebGLRenderTarget(4, 4, hf), a: new T.WebGLRenderTarget(4, 4, lo), b: new T.WebGLRenderTarget(4, 4, lo), scene: new T.Scene(), cam: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
      P.quad = new T.Mesh(new T.PlaneGeometry(2, 2), null); P.quad.frustumCulled = false; P.scene.add(P.quad);
      P.bright = new T.ShaderMaterial({ uniforms: { t: { value: null }, thr: { value: 0.92 } }, vertexShader: QV, depthTest: false, depthWrite: false,
        fragmentShader: 'uniform sampler2D t; uniform float thr; varying vec2 vUv; void main(){ vec3 c = texture2D(t, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * max(l - thr, 0.0) / max(l, 1e-4), 1.0); }' });
      P.blur = new T.ShaderMaterial({ uniforms: { t: { value: null }, dir: { value: new T.Vector2() } }, vertexShader: QV, depthTest: false, depthWrite: false,
        fragmentShader: 'uniform sampler2D t; uniform vec2 dir; varying vec2 vUv; void main(){ vec3 c = texture2D(t, vUv).rgb * 0.227; c += (texture2D(t, vUv + dir * 1.385).rgb + texture2D(t, vUv - dir * 1.385).rgb) * 0.316; c += (texture2D(t, vUv + dir * 3.231).rgb + texture2D(t, vUv - dir * 3.231).rgb) * 0.070; gl_FragColor = vec4(c, 1.0); }' });
      P.comp = new T.ShaderMaterial({ uniforms: { t: { value: null }, bl: { value: null }, res: { value: new T.Vector2(1, 1) }, time: { value: 0 }, exp: { value: 1.0 }, nos: { value: 0 } }, vertexShader: QV, depthTest: false, depthWrite: false,
        fragmentShader: [
          'uniform sampler2D t; uniform sampler2D bl; uniform vec2 res; uniform float time; uniform float exp; uniform float nos; varying vec2 vUv;',
          'vec3 aces(vec3 x){ x *= 0.6; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }',
          'float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
          'void main(){',
          '  vec2 d = vUv - 0.5; float r2 = dot(d, d); vec2 ca = d * (0.0025 + nos * 0.006) * (0.5 + r2 * 2.0);',
          '  vec3 c = vec3(texture2D(t, vUv + ca).r, texture2D(t, vUv).g, texture2D(t, vUv - ca).b);',
          '  c += texture2D(bl, vUv).rgb * 0.85;',
          '  c = aces(c * exp);',
          '  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));',
          '  c = mix(vec3(l), c, 1.3);',                                                     /* rich tropical colour */
          '  c *= mix(vec3(0.97, 0.9, 1.1), vec3(1.08, 0.99, 0.86), smoothstep(0.05, 0.75, l));',  /* purple-pink shadows, golden highlights */
          '  c = mix(c, c * c * (3.0 - 2.0 * c), 0.25);',                                     /* gentle S-curve */
          '  c *= 1.0 - 0.42 * smoothstep(0.18, 0.75, r2 * 2.2);',                            /* lens vignette */
          '  c = pow(max(c, 0.0), vec3(1.0 / 2.2));',
          '  float g = hash(vUv * res + fract(time * 13.7) * 91.0) - 0.5; c += g * 0.045 * (1.15 - l);',   /* film grain, stronger in the shadows */
          '  gl_FragColor = vec4(c, 1.0);',
          '}'].join('\n') });
      R.toneMapping = T.NoToneMapping; R.outputEncoding = T.LinearEncoding;
      POST = P;
    } catch (e) { POST = null; if (window.console) console.warn('post effects off', e); }
  }
  function sizePost(w, h, pr) {
    if (!POST) return;
    POST.rt.setSize(Math.round(w * pr), Math.round(h * pr)); POST.a.setSize(Math.max(2, Math.round(w * pr / 4)), Math.max(2, Math.round(h * pr / 4))); POST.b.setSize(POST.a.width, POST.a.height);
    POST.comp.uniforms.res.value.set(w * pr, h * pr);
  }
  function pass(m, target) { POST.quad.material = m; R.setRenderTarget(target); R.render(POST.scene, POST.cam); }
  function render() {
    if (!POST) { R.render(scene, cam); return; }
    try {
      R.setRenderTarget(POST.rt); R.render(scene, cam);
      var P = POST, iw = 1 / P.a.width, ih = 1 / P.a.height;
      P.bright.uniforms.t.value = P.rt.texture; pass(P.bright, P.a);
      for (var i = 0; i < 2; i++) {
        P.blur.uniforms.t.value = P.a.texture; P.blur.uniforms.dir.value.set(iw * (1 + i), 0); pass(P.blur, P.b);
        P.blur.uniforms.t.value = P.b.texture; P.blur.uniforms.dir.value.set(0, ih * (1 + i)); pass(P.blur, P.a);
      }
      var u = P.comp.uniforms; u.t.value = P.rt.texture; u.bl.value = P.a.texture; u.time.value = performance.now() / 1000 % 1000; u.nos.value = player.nitroT > 0 ? 1 : 0;
      pass(P.comp, null);
    } catch (e) {
      POST = null; R.setRenderTarget(null); R.toneMapping = T.ACESFilmicToneMapping; R.outputEncoding = T.sRGBEncoding;
      scene.traverse(function (o) { if (o.material) [].concat(o.material).forEach(function (m) { m.needsUpdate = true; }); });
      if (window.console) console.warn('post effects off', e);
    }
  }

  /* ---------------- main loop ---------------- */
  function frame(ts) {
    if (!running) return;
    requestAnimationFrame(frame);
    var dt = last ? clamp((ts - last) / 1000, 0, 0.05) : 0.016; last = ts;
    if (!paused && !mapOpen) {
      var n = Math.ceil(dt / 0.01); for (var i = 0; i < n; i++) physics(dt / n);
      aiTick(dt, player.x, player.y); pedTick(dt); copTick(dt);
      streamChunks(false);
    }
    updatePlayerModel(dt); updateCam(dt); fxTick(dt); hud(dt);
    render();
    OW.frames = (OW.frames || 0) + 1;
  }

  function start(o) {
    opts = o || {};
    if (!R) { setupRenderer(); setupPost(); mapEvents(); }
    root.hidden = false; OW.active = true; paused = false; mapOpen = false; ui.owMap.hidden = true; ui.owPause.hidden = true; keys = {};
    player.kind = opts.veh === 'bike' ? 'bike' : 'auto'; player.nitroT = 0; player.nitroCool = 0; player.vx = player.vy = 0;
    var at = opts.ll ? toXY(opts.ll[0], opts.ll[1]) : opts.at || [0, 0];
    if (typeof at === 'string') { var pl = PLACES.filter(function (p) { return p.name.toLowerCase() === at.toLowerCase(); })[0]; at = pl ? [pl.x, pl.y] : [0, 0]; }
    resize(); startAudio(); teleport(at[0], at[1]);
    running = true; last = 0; requestAnimationFrame(frame);
    toast('Welcome to Namma Bengaluru. Drive anywhere: press M for the city map.', 3500);
  }
  function stop() {
    running = false; OW.active = false; keys = {};
    if (engGain) engGain.gain.value = 0;
    if (siren) siren.g.gain.value = 0;
    if (root) root.hidden = true;
    if (opts.onExit) opts.onExit();
  }
  OW.start = start; OW.stop = stop; OW.places = function () { return PLACES; };
  OW.debug = { tick: function (dt, k) { if (k) keys = k; for (var i = 0; i < 5; i++) physics(dt / 5); aiTick(dt, player.x, player.y); pedTick(dt); copTick(dt); streamChunks(false); updatePlayerModel(dt); updateCam(dt); fxTick(dt); hud(dt); render(); }, peds: PEDS, cops: COPS, setWanted: function (n) { wanted = n; wantedT = 25; }, wanted: function () { return wanted; }, step: function (dt, n, k) { keys = k || {}; for (var i = 0; i < n; i++) { physics(dt); aiTick(dt, player.x, player.y); pedTick(dt); streamChunks(false); } return { x: player.x, y: player.y, h: player.h, th: player.th, kmh: Math.hypot(player.vx, player.vy) * 3.6, road: onRoad ? onRoad.w.name : null }; }, player: player, chunks: CHUNKS, ways: WAYS, ai: AI, landmarks: function () { return LMK; }, teleport: function (x, y) { teleport(x, y); }, keys: function () { return keys; }, nearestRoad: nearestRoad };
})();
