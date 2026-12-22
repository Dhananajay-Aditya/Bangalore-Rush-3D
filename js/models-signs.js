/* Bangalore Rush 3D: green direction signboards at checkpoints (Three.js r149 classic build).
   R3X.signBoard(spec, roadW) builds a sign for the signal gantry in the style of Karnataka's road signs: a green board with a white
   border, the road number in a white shield and the road name across the top, then one row per destination with an
   arrow, the Kannada name above the English name, and the road distance on the right.
   spec = { ref: 'NH44', road: 'Bellary Road', roadKn: '...', rows: [{ en, kn, km }] }. Names come from map data,
   so they are only ever drawn as text. Local frame as for landmarks: road on -X, pavement edge at x = 0, y up,
   z along the road; the board's face is local -Z, which looks back at oncoming traffic once the engine turns a left-side landmark round. Loads after models.js. */
(function () {
  'use strict';
  var T = THREE, M = window.R3M;
  if (!M || !M.h) return;
  var h = M.h, std = M.std, PI = Math.PI;
  var KN = '"Noto Sans Kannada", "Kannada Sangam MN", "Nirmala UI", sans-serif', EN = '"DM Sans", system-ui, -apple-system, "Segoe UI", sans-serif';
  var GREEN = '#0b6b3a';

  function arrowUp(g, x, y, s) {
    g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 0.7, y - s * 0.2); g.lineTo(x + s * 0.25, y - s * 0.2); g.lineTo(x + s * 0.25, y + s);
    g.lineTo(x - s * 0.25, y + s); g.lineTo(x - s * 0.25, y - s * 0.2); g.lineTo(x - s * 0.7, y - s * 0.2); g.closePath(); g.fill();
  }
  function rrect(g, x, y, w, ht, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + ht, r); g.arcTo(x + w, y + ht, x, y + ht, r); g.arcTo(x, y + ht, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function km(v) { return (Number(v) || 0).toFixed(1) + ' km'; }   /* exact to 100 m, from the road lengths */

  function paint(spec) {
    var rows = spec.rows.slice(0, 3), W = 1024, HEAD = 150, ROW = 196, H = HEAD + rows.length * ROW + 28;
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d');
    g.fillStyle = GREEN; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#ffffff'; g.lineWidth = 9; rrect(g, 12, 12, W - 24, H - 24, 26); g.stroke();
    var x = 44;
    if (spec.ref) {                                              /* road number in a white shield, e.g. NH 44 */
      var ref = String(spec.ref).replace(/^(NH|SH)\s?(\d+)$/, '$1 $2');
      g.font = '800 54px ' + EN; var rw = g.measureText(ref).width + 44;
      g.fillStyle = '#ffffff'; rrect(g, x, 36, rw, 80, 14); g.fill();
      g.fillStyle = GREEN; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(ref, x + 22, 78);
      x += rw + 28;
    }
    g.fillStyle = '#ffffff'; g.textAlign = 'left'; g.textBaseline = 'middle';
    if (spec.roadKn) { g.font = '700 40px ' + KN; g.fillText(spec.roadKn, x, 56, W - x - 40); g.font = '700 38px ' + EN; g.fillText(spec.road || '', x, 104, W - x - 40); }
    else { g.font = '700 46px ' + EN; g.fillText(spec.road || '', x, 78, W - x - 40); }
    g.fillRect(30, HEAD - 6, W - 60, 5);
    rows.forEach(function (r, i) {
      var y0 = HEAD + i * ROW;
      if (i) { g.globalAlpha = 0.55; g.fillRect(60, y0, W - 120, 3); g.globalAlpha = 1; }
      arrowUp(g, 78, y0 + ROW / 2, 44);
      g.textAlign = 'left';
      var dist = km(r.km); g.font = '800 62px ' + EN; var dw = g.measureText(dist).width;
      if (r.kn) { g.font = '700 54px ' + KN; g.fillText(r.kn, 150, y0 + 64, W - 210 - dw); g.font = '700 50px ' + EN; g.fillText(r.en, 150, y0 + 138, W - 210 - dw); }
      else { g.font = '700 58px ' + EN; g.fillText(r.en, 150, y0 + ROW / 2, W - 210 - dw); }
      g.font = '800 62px ' + EN; g.textAlign = 'right'; g.fillText(dist, W - 46, y0 + ROW / 2);
    });
    var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8;
    return { tex: t, aspect: H / W };
  }

  /* The board sits on top of the checkpoint's traffic-signal gantry (beam at 5.9 m, 0.3 m behind the stop line in the
     road-centred frame, x across the road), between the two signal heads, on the same line as the lights. */
  function signBoard(spec, roadW) {
    var g = new T.Group(), P = paint(spec), hw = (roadW || 10) / 2, BW = Math.max(3.0, Math.min(5.2, 2 * (hw - 1.2) - 0.9)), BH = BW * P.aspect;
    var bottom = 6.13, cy = bottom + BH / 2, z = -0.3;
    P.tex.anisotropy = 16;
    /* one solid board, the face is its own +Z side, so there is no second surface to flicker against it;
       retroreflective sheeting: always bright, never darkened by haze or by its own shadow */
    var face = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, map: P.tex, emissive: new T.Color('#ffffff'), emissiveMap: P.tex, emissiveIntensity: 0.4, fog: false });
    var back = std('#6d7378', { r: 0.7, m: 0.3 }), steel = std('#7a7e84', { r: 0.4, m: 0.7 });
    var bgeo = new T.BoxGeometry(BW, BH, 0.08);                    /* material order: +x, -x, +y, -y, +z, -z; the face is +z */
    var board = new T.Mesh(bgeo, [back, back, back, back, face, back]); board.position.set(0, cy, z);
    board.castShadow = true; board.receiveShadow = false; g.add(board);
    [-1, 1].forEach(function (sx) { var br = h.box(g, 0.1, bottom - 5.99, 0.1, steel, sx * BW * 0.35, (bottom + 5.99) / 2, z); br.castShadow = true; });
    g.userData.road = true;                                        /* placed on the road centre line, like the gantry itself */
    g.userData.span = 0;
    g.userData.onDrop = function () { P.tex.dispose(); face.dispose(); bgeo.dispose(); };
    return g;
  }

  /* The real road that crosses at a checkpoint junction (tools/add_crossroads.py): its lanes, a median when it is a
     divided road, lane and centre lines, a zebra crossing and stop line at each mouth, pavements, and its name on a
     bilingual street board at the near-left corner. Road-centred frame: x across the main road, z along it, the
     player approaching from +z; the cross road runs along x, centred where the cross traffic drives. */
  function streetBoard(name, kn) {
    var c = document.createElement('canvas'); c.width = 512; c.height = 160;
    var g = c.getContext('2d');
    g.fillStyle = GREEN; g.fillRect(0, 0, 512, 160); g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.strokeRect(8, 8, 496, 144);
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (kn) { g.font = '700 46px ' + KN; g.fillText(kn, 256, 56, 470); g.font = '700 40px ' + EN; g.fillText(name, 256, 114, 470); }
    else { g.font = '700 50px ' + EN; g.fillText(name, 256, 82, 470); }
    var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t;
  }
  function crossRoad(spec, roadW, eL, eR) {
    var g = new T.Group(), lanes = Math.max(2, Math.min(8, spec.lanes || 2)), div = !!spec.div, W = lanes * 3.2 + (div ? 1.2 : 0);
    var x0 = (roadW || 10) / 2 + 2.6, L = 80, i, k;
    var asph = std('#3d3f43', { r: 0.92 }), paint = std('#eeeae0', { r: 0.6 }), walk = std('#aaa69c', { r: 0.9 }), kerb = std('#d8d2c4', { r: 0.8 });
    var own = [];
    var plane = h.G('xroad' + W + ',' + L, function () { var q = new T.PlaneGeometry(L, W); q.rotateX(-Math.PI / 2); return q; });
    [-1, 1].forEach(function (sd) {
      var cx = sd * (x0 + L / 2), road = h.mesh(plane, asph, cx, 0.03, 0, g, true); road.receiveShadow = true;
      /* asphalt across the mouth too, from the main road's edge over the (lowered) pavement, so the junction reads as one road */
      var me = (sd < 0 ? eL : eR) || (roadW || 10) / 2, mw = x0 - me + 0.05;
      if (mw > 0.1) { var mo = new T.Mesh(new T.PlaneGeometry(mw, W).rotateX(-Math.PI / 2), asph); mo.position.set(sd * (me + mw / 2), 0.03, 0); mo.receiveShadow = true; g.add(mo); own.push(mo.geometry); }
      [-1, 1].forEach(function (e) { h.box(g, L, 0.16, 2.4, walk, cx, 0.08, e * (W / 2 + 1.2)); h.box(g, L, 0.18, 0.18, kerb, cx, 0.09, e * (W / 2 + 0.05)); });
      if (div) { h.box(g, L - 6, 0.25, 1.0, kerb, cx + sd * 3, 0.15, 0); }
      for (k = 0; k < L / 3.6; k++) {
        var lx = sd * (x0 + 7 + k * 3.6); if (Math.abs(lx) > x0 + L - 1) break;
        if (!div) h.box(g, 1.8, 0.01, 0.13, paint, lx, 0.045, 0);                     /* centre line */
        for (i = 1; i < lanes / 2; i++) [-1, 1].forEach(function (e) { h.box(g, 1.8, 0.01, 0.1, paint, lx, 0.045, e * (i * 3.2 + (div ? 0.6 : 0))); });
      }
      for (var z = -W / 2 + 0.5; z < W / 2 - 0.3; z += 0.9) h.box(g, 2.8, 0.012, 0.45, paint, sd * (x0 + 2.2), 0.046, z);   /* zebra at the mouth */
      h.box(g, 0.3, 0.012, W / 2 - (div ? 0.6 : 0), paint, sd * (x0 + 4.3), 0.046, sd * (W / 4 + (div ? 0.3 : 0)));      /* stop line, traffic keeps left */
    });
    var drop = null;
    if (spec.name) {                                                                    /* street board at the near-left corner */
      var bt = streetBoard(spec.name, spec.kn), bm = new T.MeshStandardMaterial({ map: bt, roughness: 0.6, emissive: new T.Color('#ffffff'), emissiveMap: bt, emissiveIntensity: 0.3 });
      var bd = new T.Mesh(new T.PlaneGeometry(1.9, 0.6), bm); bd.position.set(-(x0 + 0.8), 2.6, W / 2 + 1.5); g.add(bd);
      h.mesh(h.cylG(0.05, 0.05, 2.3, 8), std('#4a4f55', { r: 0.5, m: 0.6 }), -(x0 + 0.8), 1.15, W / 2 + 1.45, g);
      drop = function () { bt.dispose(); bm.dispose(); bd.geometry.dispose(); };
    }
    g.userData.road = true; g.userData.span = W / 2 + 3.5; g.userData.cut = true;
    g.userData.onDrop = function () { own.forEach(function (q) { q.dispose(); }); if (drop) drop(); };
    return g;
  }

  window.R3X = window.R3X || {};
  window.R3X.signBoard = signBoard;
  window.R3X.crossRoad = crossRoad;
})();
