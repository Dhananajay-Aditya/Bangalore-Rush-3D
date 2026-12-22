/* Bangalore Rush 3D: famous Bangalore eateries and shops under their real names (Three.js r149 classic build).
   One landmark kind, `eatery`, draws the place named in `name`: its kind of building (heritage, old tiled-roof,
   modern, exposed brick or a small kiosk), a bilingual signboard in the colours it is known for (plain text, no
   logos), a queue of customers and parked scooters. Unknown names get a typical Bangalore restaurant front.
   Same local frame as models-landmarks.js: road on -X, pavement edge at x = 0, y up, z along the road. Loads after
   models.js and merges into window.R3X.lm. */
(function () {
  'use strict';
  var T = THREE, M = window.R3M;
  if (!M || !M.h) return;
  var h = M.h, std = M.std, G = h.G, TX = h.TX, PI = Math.PI;
  var KN = '"Noto Sans Kannada", "Kannada Sangam MN", "Nirmala UI", sans-serif', DM = '"DM Sans", system-ui, sans-serif';
  var SHIRTS = ['#c0392b', '#2980b9', '#16a085', '#8e44ad', '#e67e22', '#f1c40f', '#2c3e50', '#ecf0f1', '#d35400', '#27ae60'];

  /* b: building (heritage | old | modern | brick | kiosk); w wall, t trim, sb sign board, sf sign text; big, sub, kn: sign lines; q: queue */
  var STYLE = [
    { m: /mavalli|^mtr/i, b: 'heritage', w: '#efe4c8', t: '#7a1f24', sb: '#f6efd9', sf: '#8c1d22', big: 'MTR', sub: 'MAVALLI TIFFIN ROOMS · SINCE 1924', kn: 'ಮಾವಳ್ಳಿ ಟಿಫಿನ್ ರೂಮ್ಸ್', q: 9 },
    { m: /vidyarthi/i, b: 'old', w: '#efe3c4', t: '#3d5a2a', sb: '#3d5a2a', sf: '#fff4d2', big: 'VIDYARTHI BHAVAN', sub: 'GANDHI BAZAAR · SINCE 1943', kn: 'ವಿದ್ಯಾರ್ಥಿ ಭವನ', q: 8 },
    { m: /\bctr\b|central tiffin|shri sagar/i, b: 'old', w: '#f0e6cc', t: '#245c3a', sb: '#fff6d8', sf: '#245c3a', big: 'SHRI SAGAR (CTR)', sub: 'CENTRAL TIFFIN ROOM · BENNE MASALA DOSE', kn: 'ಶ್ರೀ ಸಾಗರ್ (ಸಿಟಿಆರ್)', q: 8 },
    { m: /brahmin/i, b: 'kiosk', w: '#e9e1cf', t: '#1f4e8c', sb: '#1f4e8c', sf: '#ffffff', big: "BRAHMIN'S COFFEE BAR", sub: 'IDLI · VADA · COFFEE', kn: 'ಬ್ರಾಹ್ಮಣರ ಕಾಫಿ ಬಾರ್', q: 7 },
    { m: /koshy/i, b: 'heritage', w: '#efe6d2', t: '#5b1f1a', sb: '#5b1f1a', sf: '#f7e7c1', big: "KOSHY'S", sub: "ST MARK'S ROAD · SINCE 1940", kn: 'ಕೋಶೀಸ್', q: 2 },
    { m: /kamat/i, b: 'modern', w: '#f1e7d2', t: '#c0392b', sb: '#ffd23f', sf: '#b3261e', big: 'KAMAT', sub: 'VEGETARIAN RESTAURANT', kn: 'ಕಾಮತ್', q: 3 },
    { m: /india(n)? coffee house/i, b: 'old', w: '#e9e2cf', t: '#2e6b3f', sb: '#ffffff', sf: '#2e6b3f', big: 'INDIA COFFEE HOUSE', sub: 'COFFEE WORKERS CO-OPERATIVE', kn: 'ಇಂಡಿಯಾ ಕಾಫಿ ಹೌಸ್', q: 2 },
    { m: /adiga/i, b: 'modern', w: '#efe6d6', t: '#7b1d1d', sb: '#7b1d1d', sf: '#ffd56b', big: "ADIGA'S", sub: 'PURE VEG · SOUTH INDIAN', kn: 'ಅಡಿಗಾಸ್', q: 4 },
    { m: /empire/i, b: 'modern', w: '#ece7df', t: '#b5121b', sb: '#b5121b', sf: '#ffffff', big: 'HOTEL EMPIRE', sub: 'OPEN TILL LATE', kn: 'ಹೋಟೆಲ್ ಎಂಪೈರ್', q: 4 },
    { m: /corner house/i, b: 'old', w: '#f3e3c3', t: '#6b3a1e', sb: '#6b3a1e', sf: '#ffe9b8', big: 'CORNER HOUSE', sub: 'ICE CREAMS · DEATH BY CHOCOLATE', kn: 'ಕಾರ್ನರ್ ಹೌಸ್', q: 5 },
    { m: /shanti sagar/i, b: 'modern', w: '#eef0e6', t: '#1e6b3a', sb: '#1e6b3a', sf: '#ffffff', big: 'SHANTI SAGAR', sub: 'VEG RESTAURANT', kn: 'ಶಾಂತಿ ಸಾಗರ್', q: 3 },
    { m: /truffles/i, b: 'brick', w: '#8a4b34', t: '#1d1d1f', sb: '#1d1d1f', sf: '#ffffff', big: 'TRUFFLES', sub: 'BURGERS · STEAKS · SHAKES', kn: 'ಟ್ರಫಲ್ಸ್', q: 5 },
    { m: /rameshwaram/i, b: 'modern', w: '#f5ead8', t: '#c0561b', sb: '#c0561b', sf: '#ffffff', big: 'THE RAMESHWARAM CAFE', sub: 'GHEE PODI IDLI · FILTER COFFEE', kn: 'ದಿ ರಾಮೇಶ್ವರಂ ಕೆಫೆ', q: 10 },
    { m: /cauvery/i, b: 'heritage', w: '#efe6cf', t: '#6e1f2e', sb: '#6e1f2e', sf: '#f4d48a', big: 'CAUVERY EMPORIUM', sub: 'KARNATAKA ARTS & CRAFTS', kn: 'ಕಾವೇರಿ', q: 1 },
    { m: /blossom/i, b: 'old', w: '#e7dccb', t: '#2b3a67', sb: '#2b3a67', sf: '#ffffff', big: 'BLOSSOM BOOK HOUSE', sub: 'NEW & USED BOOKS', kn: 'ಬ್ಲಾಸಮ್ ಬುಕ್ ಹೌಸ್', q: 2 },
    { m: /toit/i, b: 'brick', w: '#8f4a33', t: '#1d1d1f', sb: '#1d1d1f', sf: '#f2c14e', big: 'TOIT', sub: 'BREWPUB · 100 FEET ROAD', kn: 'ಟಾಯ್ಟ್', q: 4 },
    { m: /udupi garden/i, b: 'modern', w: '#f1ebdc', t: '#a3271f', sb: '#a3271f', sf: '#ffe08a', big: 'UDUPI GARDEN', sub: 'VEG RESTAURANT', kn: 'ಉಡುಪಿ ಗಾರ್ಡನ್', q: 3 }
  ];
  var GENERIC = { b: 'modern', w: '#efe7d6', t: '#a3271f', sb: '#a3271f', sf: '#ffffff', big: '', sub: 'VEG · NON-VEG', kn: '', q: 3 };
  function styleFor(name) {
    for (var i = 0; i < STYLE.length; i++) if (STYLE[i].m.test(name || '')) return STYLE[i];
    var s = Object.assign({}, GENERIC); s.big = String(name || 'HOTEL').toUpperCase().slice(0, 28); return s;
  }

  /* the signboard: big name, a second line, and the Kannada name */
  function signTex(S) {
    return TX('fam-sign' + S.big + S.sb, function () {
      return h.canvasTex(1024, 288, function (g, w, ht) {
        g.fillStyle = S.sb; g.fillRect(0, 0, w, ht);
        g.strokeStyle = S.sf; g.globalAlpha = 0.55; g.lineWidth = 8; g.strokeRect(14, 14, w - 28, ht - 28); g.globalAlpha = 1;
        g.fillStyle = S.sf; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = '800 ' + (S.big.length > 14 ? 96 : 132) + 'px ' + DM; g.fillText(S.big, w / 2, S.kn ? 104 : 128, w - 60);
        g.font = '700 40px ' + DM; g.fillText(S.sub, w / 2, S.kn ? 186 : 222, w - 80);
        if (S.kn) { g.font = '700 44px ' + KN; g.fillText(S.kn, w / 2, 246, w - 80); }
      });
    });
  }
  /* the street face: wall colour, windows on the upper floors, an open lit ground floor or arches */
  function faceTex(S, floors) {
    return TX('fam-face' + S.b + S.w + S.t + floors, function () {
      return h.canvasTex(512, 128 * floors, function (g, w, ht) {
        g.fillStyle = S.w; g.fillRect(0, 0, w, ht);
        var f, i, x, y;
        for (f = 1; f < floors; f++) {
          y = ht - (f + 1) * 128;
          g.fillStyle = S.t; g.fillRect(0, y + 120, w, 8);
          for (i = 0; i < 4; i++) {
            x = 30 + i * 122;
            if (S.b === 'heritage') { g.fillStyle = S.t; g.beginPath(); g.moveTo(x - 6, y + 104); g.lineTo(x - 6, y + 46); g.arc(x + 41, y + 46, 47, PI, 0); g.lineTo(x + 88, y + 104); g.fill(); }
            g.fillStyle = S.b === 'brick' ? '#1d1f22' : '#2a3440'; g.fillRect(x, y + 34, 82, 70);
            g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x + 4, y + 38, 36, 30);
            if (S.b !== 'modern' && S.b !== 'brick') { g.strokeStyle = S.t; g.lineWidth = 4; g.strokeRect(x, y + 34, 82, 70); g.beginPath(); g.moveTo(x + 41, y + 34); g.lineTo(x + 41, y + 104); g.stroke(); }
          }
        }
        if (S.b === 'brick') {   /* exposed brick courses */
          g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 2;
          for (y = 4; y < ht - 128; y += 14) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
        }
        y = ht - 128;   /* ground floor: an open, lit front */
        g.fillStyle = '#3a2f25'; g.fillRect(16, y + 40, w - 32, 88);
        g.fillStyle = 'rgba(255,214,140,0.85)'; g.fillRect(28, y + 50, w - 56, 26);
        g.fillStyle = '#6b5a48'; g.fillRect(28, y + 96, w - 56, 32);
        if (S.b === 'heritage' || S.b === 'old') { g.fillStyle = S.w; for (i = 0; i < 5; i++) g.fillRect(14 + i * 118, y + 40, 14, 88); }
      });
    });
  }

  function eatery(p, name) {
    var S = styleFor(name), kiosk = S.b === 'kiosk';
    var floors = kiosk ? 1 : S.b === 'modern' ? 3 : 2, H = floors * 3.3, fr = kiosk ? 7 : 13, dp = kiosk ? 5 : 10;
    var wall = std(S.w, { r: 0.9 }), trim = std(S.t, { r: 0.7 }), face = std('#ffffff', { r: 0.85, map: faceTex(S, floors) });
    h.box(p, dp, H, fr, wall, 1 + dp / 2, H / 2, 0);
    var fm = new T.Mesh(G('fam-face' + fr + 'x' + H, function () { var q = new T.PlaneGeometry(fr, H); q.rotateY(-PI / 2); return q; }), face);
    fm.position.set(0.98, H / 2, 0); fm.receiveShadow = true; p.add(fm);
    /* roof: tiled for heritage and old houses, a parapet and a black Sintex tank otherwise */
    if (S.b === 'heritage' || S.b === 'old' || kiosk) {
      var rf = h.mesh(G('fam-roof' + dp + 'x' + fr, function () { var c = new T.CylinderGeometry(0.01, 1, 1, 4, 1); c.rotateY(PI / 4); c.scale(dp * 0.78, 2.2, fr * 0.78); return c; }), std('#9a4a2e', { r: 0.85, flat: true }), 1 + dp / 2, H + 1.1, 0, p);
      rf.castShadow = true;
    } else {
      h.box(p, dp, 0.8, fr, trim, 1 + dp / 2, H + 0.4, 0);
      h.mesh(h.cylG(0.55, 0.55, 1.0, 14), std('#1f2124', { r: 0.6 }), 1 + dp * 0.7, H + 1.3, fr * 0.25, p);
    }
    h.box(p, 0.3, 0.22, fr + 0.2, trim, 0.9, 3.0, 0);                                   /* trim band above the ground floor */
    /* signboard over the entrance, lit at night */
    var sw = Math.min(fr - 0.6, 11), sh = sw * 288 / 1024, sm = std('#ffffff', { r: 0.6, map: signTex(S), e: '#ffffff', ei: 0 });
    sm.emissiveMap = sm.map; sm.userData.sign = true;
    var sg = new T.Mesh(G('fam-sign' + sw, function () { var q = new T.PlaneGeometry(sw, sw * 288 / 1024); q.rotateY(-PI / 2); return q; }), sm);
    sg.position.set(0.7, kiosk ? 3.5 : 3.25 + sh / 2, 0); p.add(sg);
    h.box(p, 0.3, sh + 0.2, sw + 0.2, trim, 0.86, sg.position.y, 0);
    /* awning and a counter or steps out front */
    var aw = h.box(p, 1.6, 0.07, fr * (kiosk ? 0.9 : 0.6), std(S.t, { r: 0.8, side: true }), 0.2, 2.75, 0); aw.rotation.z = 0.26;
    if (kiosk) h.box(p, 0.8, 1.0, fr * 0.7, std('#8a7a66', { r: 0.9 }), 0.4, 0.5, 0);
    else h.box(p, 1.2, 0.3, fr * 0.5, std('#b9b2a5', { r: 0.95 }), 0.4, 0.15, 0);
    /* the queue that every famous Bangalore tiffin place has, along the pavement */
    for (var i = 0; i < S.q; i++) {
      var r1 = M.hsh(i * 31 + S.big.length * 7), r2 = M.hsh(i * 17 + 3);
      h.person(p, { x: -0.9 - r1 * 0.6, z: -fr * 0.42 + i * (fr * 0.84 / Math.max(1, S.q)) + r2 * 0.4, ry: PI / 2 + (r2 - 0.5) * 0.8, shirt: SHIRTS[(i * 3 + S.big.length) % SHIRTS.length] });
    }
    /* parked scooters and a Bangalore tree */
    if (M.v && M.v.scooter) for (i = 0; i < 2; i++) {
      var sc = M.v.scooter(null, null, i + S.big.length, true); sc.position.set(-1.7, 0, fr * 0.5 + 0.8 + i * 1.1); sc.rotation.y = PI / 2 + 0.3; p.add(sc);
    }
    if (h.tree) h.tree(p, -1.6, fr * 0.5 + 3.4, M.hsh(S.big.length * 13), false);   /* on the far side, so it never hides the sign as you drive up */
    return fr / 2 + 2.5;
  }

  window.R3X = window.R3X || {};
  window.R3X.lm = Object.assign(window.R3X.lm || {}, { eatery: eatery });
})();
