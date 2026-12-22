/* Bangalore Rush 3D: procedural models and textures.
   Built for Three.js r149 (classic build). Units are meters; +Y is up and the front of every vehicle faces -Z.
   Optional photo textures (asphalt, plaster, brick, concrete, pavers, bark) come from js/textures-data.js
   (Poly Haven, CC0; rebuilt by tools/embed_textures.py); when that file is absent the procedural textures are used. */
(function () {
  'use strict';
  var T = THREE;
  T.ColorManagement.legacyMode = false;

  var BCOL = ['#c8b08a', '#b98a73', '#a9b8c4', '#d6c27a', '#9fb08a', '#c98a96', '#86aab8'];
  var HOUSEC = ['#e8d9b5', '#cfe0d2', '#f0c9b0', '#d5d0e6', '#f2e6a0', '#bfd8e8', '#e6b8b8'];
  var AWN = ['#e5484d', '#f4c430', '#2d8a5b', '#2f6f9f', '#d8742a'];
  /* How built-up areas look in Bangalore, by level: 0 old core (Majestic, KR Market, Chickpet, Shivajinagar): faded,
     sun-bleached walls with black monsoon streaks; 1 settled layouts (Jayanagar, Malleshwaram, BTM): muted pastels;
     2 newer areas (Koramangala, Indiranagar, HSR, Whitefield): freshly painted, bright emulsion colours.
     The engine sets the area tone (0..1) for each block with scene.tone(); level() dithers it so areas blend. */
  var BCOLS = [['#a89e8a', '#9c8676', '#8e9693', '#aea377', '#8d9579', '#a48680', '#80909a'], BCOL,
    ['#f2c94c', '#ef8f6a', '#7cc9a6', '#f4a3b6', '#8fcbea', '#f4eee0', '#c4a3e0']];
  var HOUSECS = [['#cdc2a6', '#b8c1b3', '#cdb09a', '#b9b5c4', '#d2c890', '#a9bccb', '#c1a3a1'], HOUSEC,
    ['#fff0b0', '#b2efcf', '#ffc6a2', '#d8cbff', '#ffdf5e', '#a6dbff', '#ffb1c0']];
  var AWNS = [['#9b4a46', '#b59a4a', '#4c6e58', '#4a6276', '#9a6a46'], AWN, ['#ff3b46', '#ffc61a', '#1fae6a', '#1f7fd6', '#ff7a1a']];
  var TONE = 0.5;
  function setTone(t) { TONE = t == null || isNaN(t) ? 0.5 : Math.max(0, Math.min(1, t)); }
  function level(j, salt) { var x = TONE + (hsh(j * 167 + salt) - 0.5) * 0.38; return x < 0.36 ? 0 : x < 0.68 ? 1 : 2; }
  var ROOFC = ['#8b5e3c', '#b4552d', '#6b7b8c', '#9a4f5a'];
  var SKIN = ['#8d5a3b', '#a56b45', '#6e452e', '#b97f56'];
  var SHIRTS = ['#3c6e9e', '#d9d4c7', '#a23b3b', '#4d7f4a', '#6b4f8a', '#c9893a'];
  /* shop boards mix Kannada and English, as on real Bengaluru streets */
  /* typical Bangalore shop boards: Kannada above, English below */
  var SHOPS = [['ಶ್ರೀ ಲಕ್ಷ್ಮಿ ದರ್ಶಿನಿ', 'SRI LAKSHMI DARSHINI'], ['ಭಾರತ್ ಮೊಬೈಲ್ಸ್', 'BHARATH MOBILES'], ['ಐಯ್ಯಂಗಾರ್ ಬೇಕರಿ', 'IYENGAR BAKERY'], ['ಶ್ರೀ ಸಾಯಿ ಮೆಡಿಕಲ್ಸ್', 'SRI SAI MEDICALS'],
    ['ನಂದಿನಿ ಹಾಲಿನ ಅಂಗಡಿ', 'NANDINI MILK PARLOUR'], ['ಜೆರಾಕ್ಸ್ ಸೆಂಟರ್', 'XEROX CENTRE'], ['ಮೈಸೂರು ಸಿಲ್ಕ್ಸ್', 'MYSORE SILKS'], ['ಶ್ರೀ ಗಣೇಶ್ ಪ್ರಾವಿಷನ್ ಸ್ಟೋರ್ಸ್', 'SRI GANESH PROVISIONS'],
    ['ರೂಪಾ ಫ್ಯಾನ್ಸಿ ಸ್ಟೋರ್', 'ROOPA FANCY STORE'], ['ಹೋಟೆಲ್ ಅನ್ನಪೂರ್ಣ', 'HOTEL ANNAPOORNA'], ['ವಿಷನ್ ಆಪ್ಟಿಕಲ್ಸ್', 'VISION OPTICALS'], ['ಶ್ರೀ ದುರ್ಗಾ ಹಾರ್ಡ್‌ವೇರ್', 'SRI DURGA HARDWARE'],
    ['ಶ್ರೀ ರಾಘವೇಂದ್ರ ಉಪಾಹಾರ', 'SRI RAGHAVENDRA TIFFINS'], ['ಮಲ್ಲಿಗೆ ಹೂವಿನ ಅಂಗಡಿ', 'MALLIGE FLOWERS'], ['ಉಡುಪಿ ಉಪಾಹಾರ', 'UDUPI UPAHARA'], ['ಮಿಲಿಟರಿ ಹೋಟೆಲ್', 'MILITARY HOTEL']];
  var KNF = '\"Noto Sans Kannada\", \"Kannada Sangam MN\", \"Nirmala UI\", sans-serif';

  function hsh(n) { n |= 0; n = (n ^ 61) ^ (n >>> 16); n = (n + (n << 3)) | 0; n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); n = n ^ (n >>> 15); return (n >>> 0) / 4294967296; }
  function pick(a, r) { return a[Math.floor(r * a.length) % a.length]; }

  /* ---------- caches ---------- */
  var matCache = {}, geoCache = {}, texCache = {};
  function G(key, make) { return geoCache[key] || (geoCache[key] = make()); }
  function TX(key, make) { return texCache[key] || (texCache[key] = make()); }

  function std(color, o) {
    o = o || {};
    var key = [color, o.r, o.m, o.e, o.ei, o.side, o.flat, o.map && o.map.uuid, o.emap && o.emap.uuid].join('|');
    if (matCache[key]) return matCache[key];
    var m = new T.MeshStandardMaterial({ color: color, roughness: o.r != null ? o.r : 0.75, metalness: o.m || 0, flatShading: !!o.flat });
    if (o.map) m.map = o.map;
    if (o.e) { m.emissive = new T.Color(o.e); m.emissiveIntensity = o.ei != null ? o.ei : 1; }
    if (o.emap) { m.emissiveMap = o.emap; m.emissive = new T.Color('#ffffff'); m.emissiveIntensity = 0; m.userData.windows = true; }
    if (o.side) m.side = T.DoubleSide;
    return (matCache[key] = m);
  }

  /* ---------- canvas textures ---------- */
  function canvasTex(w, h, paint, repeat) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    paint(c.getContext('2d'), w, h);
    var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8;
    if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  }
  function speckle(g, w, h, n, a, light) {
    for (var i = 0; i < n; i++) {
      g.fillStyle = (light && Math.random() < 0.5) ? 'rgba(255,255,255,' + a * Math.random() + ')' : 'rgba(0,0,0,' + a * Math.random() + ')';
      g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
    }
  }

  /* ---------- photo textures ----------
     js/textures-data.js (Poly Haven, CC0) sets window.BLR_TEX: per surface a diffuse, OpenGL normal and roughness JPEG as data URIs,
     plus m, the metres one tile covers. Without it, or until its images decode, everything keeps the procedural look. */
  var PH = window.BLR_TEX || null, phSets = {};
  function phStats(img) {
    try {
      var c = document.createElement('canvas'), g, d, i, k, v, n, s = [0, 0, 0], l = [0, 0, 0];
      c.width = c.height = 64; g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, 64, 64);
      d = g.getImageData(0, 0, 64, 64).data; n = d.length / 4;
      for (i = 0; i < d.length; i += 4) for (k = 0; k < 3; k++) { v = d[i + k]; s[k] += v; v /= 255; l[k] += v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
      return { srgb: [s[0] / n, s[1] / n, s[2] / n], lin: [l[0] / n, l[1] / n, l[2] / n] };
    } catch (e) { return { srgb: [128, 128, 128], lin: [0.22, 0.22, 0.22] }; }
  }
  function phReady(s) {
    var st = phStats(s.img.diff), cbs = s.cbs;
    s.srgb = st.srgb; s.lin = st.lin.map(function (v) { return Math.max(0.02, v); }); s.rmean = Math.max(0.05, phStats(s.img.rough).srgb[1] / 255);
    s.tex = {};
    ['diff', 'nor', 'rough'].forEach(function (k) {
      var t = new T.Texture(s.img[k]); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8;
      if (k === 'diff') t.encoding = T.sRGBEncoding;                 /* normal and roughness stay linear */
      t.needsUpdate = true; s.tex[k] = t;
    });
    s.ready = true; s.cbs = [];
    cbs.forEach(function (f) { try { f(s); } catch (e) { if (window.console) console.warn('photo texture ' + s.name, e); } });
  }
  /* cb(set) runs once the three images of a set have decoded (straight away if they already have); false if the set is missing */
  function photo(name, cb) {
    if (!PH || !PH[name]) return false;
    var s = phSets[name];
    if (!s) {
      s = phSets[name] = { name: name, m: PH[name].m || 2, img: {}, cbs: [], left: 3, ready: false };
      ['diff', 'nor', 'rough'].forEach(function (k) {
        var im = new Image();
        im.onload = function () { if (--s.left === 0) phReady(s); };
        im.src = PH[name][k]; s.img[k] = im;
      });
    }
    if (cb) { if (s.ready) cb(s); else s.cbs.push(cb); }
    return true;
  }
  /* the same for several sets at once: cb gets { name: set } for the ones that exist */
  function photos(names, cb) {
    var got = {}, want = names.filter(function (n) { return PH && PH[n]; }), left = want.length;
    want.forEach(function (n) { photo(n, function (s) { got[n] = s; if (--left === 0) cb(got); }); });
    return want.length > 0;
  }
  if (PH) Object.keys(PH).forEach(function (k) { photo(k); });      /* start decoding at load */

  /* how many tiles of m metres to fit along len metres, keeping each tile closest to its real size */
  function fitN(len, m) { var n = Math.max(1, Math.floor(len / m)); return Math.abs(Math.log(len / n / m)) <= Math.abs(Math.log(len / (n + 1) / m)) ? n : n + 1; }
  /* nx by ny copies of an image over a canvas rect, on whole pixels so no seams show */
  function tileImg(g, img, x, y, w, h, nx, ny) {
    g.imageSmoothingQuality = 'high';
    for (var i = 0; i < nx; i++) for (var j = 0; j < ny; j++) {
      var x0 = Math.round(x + i * w / nx), x1 = Math.round(x + (i + 1) * w / nx), y0 = Math.round(y + j * h / ny), y1 = Math.round(y + (j + 1) * h / ny);
      g.drawImage(img, x0, y0, x1 - x0, y1 - y0);
    }
  }
  /* move a drawn photo's average colour (avg in sRGB 0-255) onto hex, channel by channel: multiply darkens, screen lightens */
  function levelTo(g, x, y, w, h, avg, hex) {
    var mu = [], sc = [], k, a, t;
    for (k = 0; k < 3; k++) {
      t = parseInt(hex.substr(1 + k * 2, 2), 16); a = Math.max(1, avg[k]);
      mu[k] = Math.round(Math.min(1, t / a) * 255); sc[k] = t > a ? Math.round((1 - (255 - t) / Math.max(1, 255 - a)) * 255) : 0;
    }
    g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(' + mu.join(',') + ')'; g.fillRect(x, y, w, h);
    if (sc[0] || sc[1] || sc[2]) { g.globalCompositeOperation = 'screen'; g.fillStyle = 'rgb(' + sc.join(',') + ')'; g.fillRect(x, y, w, h); }
    g.restore();
  }
  /* shift a grey (roughness) canvas so its mean is target (0-255), keeping the detail */
  function normGrey(g, w, h, target) {
    try {
      var im = g.getImageData(0, 0, w, h), d = im.data, i, s = 0, off;
      for (i = 0; i < d.length; i += 4) s += d[i + 1];
      off = target - s / (d.length / 4);
      for (i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = d[i + 1] + off;
      g.putImageData(im, 0, 0);
    } catch (e) { /* leave the raw photo */ }
  }

  /* Photo materials sample their maps in metres along the mesh's own scaled axes (a box projection picked per pixel from the
     normal), so walls, decks and pillars tile at real-world size whatever their UVs or scale. A material map, if any (facades),
     is drawn over the photo by its premultiplied alpha, and the photo's normal and roughness only show where the map is clear. */
  var PH_FRAG = [
    'uniform sampler2D phDiff;', 'uniform sampler2D phNor;', 'uniform sampler2D phRough;',
    'uniform float phTile;', 'uniform vec3 phTint;', 'uniform float phNs;', 'uniform float phRk;',
    'varying vec3 vPhP;', 'varying vec3 vPhN;',
    '#if __VERSION__ >= 300',
    '#define PH_TEX(t, p) textureGrad(t, p, phG0, phG1)',
    '#else',
    '#define PH_TEX(t, p) texture2D(t, p)',
    '#endif',
    'vec2 phProj(vec3 p, vec3 a) { return a.y > max(a.x, a.z) ? p.xz : (a.x > a.z ? p.zy : p.xy); }',
    'vec3 phPerturb(vec3 eye, vec3 n, vec3 m, vec2 s0, vec2 s1, float fd) {',
    '  vec3 q0 = dFdx(eye), q1 = dFdy(eye), q1p = cross(q1, n), q0p = cross(n, q0);',
    '  vec3 tg = q1p * s0.x + q0p * s1.x, bt = q1p * s0.y + q0p * s1.y;',
    '  float det = max(dot(tg, tg), dot(bt, bt)), sc = det == 0.0 ? 0.0 : fd * inversesqrt(det);',
    '  return normalize(tg * (m.x * sc) + bt * (m.y * sc) + m.z * n);',
    '}', ''].join('\n');
  var PH_MAP = [
    'vec3 phA = abs(vPhN);',
    'vec2 phUv = phProj(vPhP, phA) / phTile, phG0 = phProj(dFdx(vPhP), phA) / phTile, phG1 = phProj(dFdy(vPhP), phA) / phTile;',
    '#ifdef USE_MAP',
    'vec4 phFac = texture2D(map, vUv);',
    '#else',
    'vec4 phFac = vec4(0.0);',
    '#endif',
    'float phMask = 1.0 - phFac.a;',
    'diffuseColor.rgb *= phFac.rgb + PH_TEX(phDiff, phUv).rgb * phTint * phMask;'].join('\n');
  var PH_NRM = '{ vec3 phM = PH_TEX(phNor, phUv).xyz * 2.0 - 1.0; phM.xy *= phNs * phMask;\n' +
    '  normal = phPerturb(-vViewPosition, normal, phM, phG0, phG1, gl_FrontFacing ? 1.0 : -1.0); }';
  function photoOBC(sh) {
    var u = this.phU, k;
    for (k in u) sh.uniforms[k] = u[k];
    sh.vertexShader = 'varying vec3 vPhP;\nvarying vec3 vPhN;\n' + sh.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\n vPhP = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));\n vPhN = normal;');
    sh.fragmentShader = PH_FRAG + sh.fragmentShader
      .replace('#include <map_fragment>', PH_MAP)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor *= mix(1.0, PH_TEX(phRough, phUv).g * phRk, phMask);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + PH_NRM);
  }
  /* o.natural keeps the photo's own colours; o.tint recolours it (facades, whose material colour stays white);
     otherwise the photo is normalised so the material's own colour stays the average. o.ns is the normal strength. */
  function setPhoto(m, s, o) {
    var tn = new T.Vector3(1, 1, 1), c;
    if (!o.natural) { c = new T.Color(o.tint || '#ffffff'); tn.set(c.r / s.lin[0], c.g / s.lin[1], c.b / s.lin[2]); }
    else m.color.set('#ffffff');
    /* uniforms live outside userData: the engine clones materials to fade them and userData is copied through JSON */
    m.phU = { phDiff: { value: s.tex.diff }, phNor: { value: s.tex.nor }, phRough: { value: s.tex.rough }, phTile: { value: o.tile || s.m },
      phTint: { value: tn }, phNs: { value: o.ns != null ? o.ns : 0.8 }, phRk: { value: 1 / s.rmean } };
    m.onBeforeCompile = photoOBC; m.needsUpdate = true;
  }
  /* a wall material in a photo set; color is the plain colour shown without photos (and the tint, unless o.natural) */
  var phMats = {};
  function photoMat(set, color, r, o) {
    if (!PH || !PH[set]) return std(color, { r: r });
    var key = set + color + r + (o && o.natural ? 'n' : '');
    if (phMats[key]) return phMats[key];
    var m = phMats[key] = new T.MeshStandardMaterial({ color: color, roughness: r });
    photo(set, function (s) { setPhoto(m, s, o || {}); });
    return m;
  }
  /* tree trunks: the cylinder's own UVs wrap round the trunk, so the bark uses ordinary repeated maps */
  var barkM = null;
  function barkMat() {
    if (!PH || !PH.bark) return std('#5b4636', { r: 0.95, flat: true });
    if (barkM) return barkM;
    barkM = new T.MeshStandardMaterial({ color: '#5b4636', roughness: 0.95 });
    photo('bark', function (s) {
      var c = new T.Color('#6a5644'), t = s.tex;
      t.diff.repeat.set(2, 3);                                         /* trunk is about 1.8 m round and 3.4 m tall: tiles near 1 m */
      barkM.map = t.diff; barkM.normalMap = t.nor; barkM.roughnessMap = t.rough;
      barkM.color.setRGB(c.r / s.lin[0], c.g / s.lin[1], c.b / s.lin[2]); barkM.roughness = 0.95 / s.rmean;
      barkM.needsUpdate = true;
    });
    return barkM;
  }
  /* the shared concrete of the metro viaduct, flyovers and landmark structures: std(colour, { r: 0.9 }) is cached, so every caller gets these */
  ['#bdb7ab', '#b5b0a6', '#a9a398'].forEach(function (c) { var m = std(c, { r: 0.9 }); photo('concrete', function (s) { setPhoto(m, s, { ns: 0.9 }); }); });
  /* road texture tiling: the map spans the road's width (GEO main 256 or back 168 game units at 0.04 m) and 7.7 m along (LV 110 x 0.07 m) */
  function roadTiles(n) { var w = n === 3 ? 6.72 : 10.24, nx = fitN(w, PH.asphalt.m || 4); return [nx, fitN(7.7, w / nx)]; }
  /* the pavers fill the 2.3 m pavement top (u 0 to .6) of the kerb texture, 7.7 m along */
  function kerbTiles() { var nx = fitN(2.3, PH.paving.m || 1.6); return [nx, fitN(7.7, 2.3 / nx)]; }

  var tex = {
    glow: function () {
      return TX('glow', function () {
        return canvasTex(64, 64, function (g) {
          var r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
          r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = r; g.fillRect(0, 0, 64, 64);
        });
      });
    },
    /* with photo asphalt the canvas is drawn twice: procedural at once, then over the photo when it has decoded */
    road: function (n) {
      return TX('road' + n, function () {
        var S = PH && PH.asphalt ? 1024 : 512, t;
        function paint(g, w, h, s) {
          var lw = w / n, q = w / 512, k, i, nt;
          if (s) { nt = roadTiles(n); tileImg(g, s.img.diff, 0, 0, w, h, nt[0], nt[1]); levelTo(g, 0, 0, w, h, s.srgb, '#3d3e42'); }
          else { g.fillStyle = '#3b3c40'; g.fillRect(0, 0, w, h); speckle(g, w, h, 9000 * q * q, 0.22, true); }
          for (k = 0; k < n; k++) {                                  /* darker tyre tracks in each lane */
            g.fillStyle = 'rgba(0,0,0,.12)';
            g.fillRect(k * lw + lw * 0.22, 0, lw * 0.14, h); g.fillRect(k * lw + lw * 0.64, 0, lw * 0.14, h);
          }
          for (i = 0; i < 5; i++) {                                  /* patch repairs and oil stains */
            g.fillStyle = Math.random() < 0.5 ? 'rgba(20,20,22,.35)' : 'rgba(90,90,92,.25)';
            g.fillRect(Math.random() * w, Math.random() * h, (30 + Math.random() * 70) * q, (20 + Math.random() * 60) * q);
          }
          g.globalAlpha = s ? 0.9 : 1;                               /* worn paint lets the asphalt through */
          g.fillStyle = '#e9e6dc'; g.fillRect(8 * q, 0, 7 * q, h); g.fillRect(w - 15 * q, 0, 7 * q, h);
          for (k = 1; k < n; k++) { g.fillRect(k * lw - 3 * q, 0, 6 * q, h * 0.42); }
          g.globalAlpha = 1;
          if (!s) speckle(g, w, h, 1500 * q * q, 0.3, false);
        }
        t = canvasTex(S, S, function (g, w, h) { paint(g, w, h, null); }, true);
        photo('asphalt', function (s) { paint(t.image.getContext('2d'), S, S, s); t.needsUpdate = true; });
        return t;
      });
    },
    kerb: function () {
      /* u 0-.6 paver tiles, .6-.8 plain concrete, .8-1 black and yellow painted curb */
      return TX('kerb', function () {
        var big = !!(PH && PH.paving), t;
        function paint(g, w, h, s) {
          var i, j, x6 = Math.round(w * 0.6), x8 = Math.round(w * 0.8), sx = w / 256, sy = h / 256, pv = s && s.paving, cc = s && s.concrete, nt;
          if (pv) { nt = kerbTiles(); tileImg(g, pv.img.diff, 0, 0, x6, h, nt[0], nt[1]); levelTo(g, 0, 0, x6, h, pv.srgb, '#a9a49a'); }
          else {
            g.fillStyle = '#a9a49a'; g.fillRect(0, 0, x6, h);
            g.strokeStyle = 'rgba(60,55,50,.35)'; g.lineWidth = 2 * sx;
            for (i = 0; i < 6; i++) for (j = 0; j < 16; j++) g.strokeRect(i * w * 0.1 + (j % 2) * 6 * sx, j * 16 * sy, w * 0.1, 16 * sy);
          }
          if (cc) { tileImg(g, cc.img.diff, x6, 0, x8 - x6, h, 1, fitN(7.7, cc.m)); levelTo(g, x6, 0, x8 - x6, h, cc.srgb, '#b8b2a6'); }
          else { g.fillStyle = '#b8b2a6'; g.fillRect(x6, 0, x8 - x6, h); }
          for (j = 0; j < 8; j++) { g.fillStyle = j % 2 ? '#f2c21c' : '#1b1b1d'; g.fillRect(x8, j * h / 8, w - x8, h / 8); }
          if (cc) { g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.5; tileImg(g, cc.img.diff, x8, 0, w - x8, h, 1, 8); g.restore(); }
          if (!pv) speckle(g, w, h, 2500 * sx * sy, 0.25, true);
        }
        t = canvasTex(big ? 512 : 256, big ? 1024 : 256, function (g, w, h) { paint(g, w, h, null); }, true);
        photos(['paving', 'concrete'], function (s) { paint(t.image.getContext('2d'), t.image.width, t.image.height, s); t.needsUpdate = true; });
        return t;
      });
    },
    ground: function () {
      return TX('ground', function () {
        return canvasTex(128, 128, function (g, w, h) {
          g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, w, h);
          speckle(g, w, h, 5000, 0.35, true);
          for (var i = 0; i < 30; i++) { g.fillStyle = 'rgba(0,0,0,.06)'; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 4 + Math.random() * 14, 0, 7); g.fill(); }
        }, true);
      });
    },
    stripes: function () {
      return TX('stripes', function () {
        return canvasTex(16, 64, function (g) { g.fillStyle = '#f2c21c'; g.fillRect(0, 0, 16, 32); g.fillStyle = '#18181a'; g.fillRect(0, 32, 16, 32); }, true);
      });
    },
    chevron: function (right) {
      return TX('chev' + right, function () {
        return canvasTex(128, 64, function (g) {
          g.fillStyle = '#141414'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#f4c430';
          for (var k = 0; k < 3; k++) {
            var x = 18 + k * 36; g.beginPath();
            if (right) { g.moveTo(x, 10); g.lineTo(x + 22, 32); g.lineTo(x, 54); g.lineTo(x + 10, 54); g.lineTo(x + 32, 32); g.lineTo(x + 10, 10); }
            else { g.moveTo(x + 32, 10); g.lineTo(x + 10, 32); g.lineTo(x + 32, 54); g.lineTo(x + 22, 54); g.lineTo(x, 32); g.lineTo(x + 22, 10); }
            g.fill();
          }
        });
      });
    },
    coin: function () {
      return TX('coin', function () {
        return canvasTex(128, 128, function (g) {
          var r = g.createRadialGradient(50, 46, 6, 64, 64, 64); r.addColorStop(0, '#fff2a6'); r.addColorStop(0.6, '#f4c430'); r.addColorStop(1, '#b07a0c');
          g.fillStyle = r; g.fillRect(0, 0, 128, 128);
          g.strokeStyle = '#9a6a08'; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.stroke();
          g.fillStyle = '#8a5d08'; g.font = '700 70px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('₹', 64, 68);
        });
      });
    },
    busBoard: function (txt) {
      return TX('bus' + txt, function () {
        return canvasTex(256, 64, function (g) {
          g.fillStyle = '#0c0c0d'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#ff9a1f'; g.font = '700 26px ' + KNF; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(txt, 128, 34, 248);
        });
      });
    },
    sign: function (i) {
      return TX('sign' + i, function () {
        return canvasTex(512, 128, function (g) {
          var bg = ['#b3262c', '#1f5fa8', '#1e7b4f', '#f2c21c', '#6b2d7a', '#e8742a'][i % 6];
          g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
          g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 5; g.strokeRect(7, 7, 498, 114);
          var sh = SHOPS[i % SHOPS.length]; g.fillStyle = bg === '#f2c21c' ? '#1b1b1d' : '#fff7e0'; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.font = '700 46px ' + KNF; g.fillText(sh[0], 256, 44, 476);
          g.font = '800 36px "DM Sans", system-ui, sans-serif'; g.fillText(sh[1], 256, 96, 476);
        });
      });
    },
    tin: function () {
      return TX('tin', function () {
        return canvasTex(128, 128, function (g) {
          g.fillStyle = '#9aa0a4'; g.fillRect(0, 0, 128, 128);
          for (var x = 0; x < 128; x += 8) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x, 0, 3, 128); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + 4, 0, 2, 128); }
          for (var i = 0; i < 9; i++) { g.fillStyle = 'rgba(140,70,30,' + (0.15 + (i % 3) * 0.1) + ')'; g.beginPath(); g.arc((i * 37) % 128, (i * 53) % 128, 6 + (i % 4) * 5, 0, 7); g.fill(); }
        }, true);
      });
    },
    checker: function () {
      return TX('checker', function () {
        return canvasTex(128, 32, function (g) { for (var i = 0; i < 16; i++) for (var j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f4'; g.fillRect(i * 8, j * 8, 8, 8); } }, true);
      });
    },
    zebra: function () {
      return TX('zebra', function () {
        return canvasTex(64, 16, function (g) { g.fillStyle = 'rgba(240,238,230,.9)'; g.fillRect(0, 0, 36, 16); }, true);
      });
    },
    banner: function (name) {
      return TX('ban' + name, function () {
        return canvasTex(512, 64, function (g) {
          var r = g.createLinearGradient(0, 0, 0, 64); r.addColorStop(0, '#2aa066'); r.addColorStop(1, '#14603c');
          g.fillStyle = r; g.fillRect(0, 0, 512, 64); g.fillStyle = '#f6f1e6'; g.font = '400 30px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(('FINISH  ' + (name || '')).toUpperCase(), 256, 34, 490);
        });
      });
    },
    skyline: function () {
      return TX('skyline', function () {
        return canvasTex(2048, 256, function (g, w, h) {
          var x = 0, k = 0, bh, bw;
          g.fillStyle = 'rgba(255,255,255,.55)';                    /* far hills */
          g.beginPath(); g.moveTo(0, h);
          for (var i = 0; i <= 64; i++) g.lineTo(i * w / 64, h - 70 - Math.sin(i * 0.4) * 22 - hsh(i * 3) * 26);
          g.lineTo(w, h); g.fill();
          while (x < w) {
            k++; bw = 18 + hsh(k * 7) * 46; bh = 30 + hsh(k * 13) * (hsh(k * 5) > 0.85 ? 150 : 70);
            g.fillStyle = '#ffffff'; g.fillRect(x, h - bh, bw, bh);
            if (hsh(k * 11) > 0.8) g.fillRect(x + bw / 2 - 1, h - bh - 18, 2, 18);
            x += bw + hsh(k * 17) * 8;
          }
        }, true);
      });
    },
    skylineLit: function () {
      return TX('skylineLit', function () {
        return canvasTex(2048, 256, function (g, w, h) {
          g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
          for (var i = 0; i < 1400; i++) { g.fillStyle = Math.random() < 0.7 ? '#ffcf86' : '#cfe3ff'; g.fillRect(Math.random() * w, h - 10 - Math.random() * 90, 2, 2); }
        }, true);
      });
    },
    cloud: function () {
      return TX('cloud', function () {
        return canvasTex(256, 128, function (g) {
          for (var q = 0; q < 16; q++) {
            var cx = 40 + hsh(q * 3) * 176, cy = 70 + (hsh(q * 5) - 0.5) * 28, r = 22 + hsh(q * 7) * 26, rg = g.createRadialGradient(cx, cy - r * 0.2, r * 0.1, cx, cy, r);
            rg.addColorStop(0, 'rgba(255,255,255,.9)'); rg.addColorStop(0.6, 'rgba(245,247,252,.5)'); rg.addColorStop(1, 'rgba(240,244,250,0)');
            g.fillStyle = rg; g.fillRect(cx - r, cy - r, r * 2, r * 2);
          }
        });
      });
    }
  };

  function heightToNormal(g, S, k) {
    var src = g.getImageData(0, 0, S, S).data, out = g.createImageData(S, S), d = out.data, x, y, i, nx, ny, l;
    function h(xx, yy) { return src[((((yy + S) % S) * S + ((xx + S) % S)) * 4)] / 255; }
    for (y = 0; y < S; y++) for (x = 0; x < S; x++) {
      nx = (h(x - 1, y) - h(x + 1, y)) * k; ny = (h(x, y - 1) - h(x, y + 1)) * k; l = Math.sqrt(nx * nx + ny * ny + 1); i = (y * S + x) * 4;
      d[i] = (nx / l * 0.5 + 0.5) * 255; d[i + 1] = (ny / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    g.putImageData(out, 0, 0);
  }
  function rawTex(S, paint) {
    var c = document.createElement('canvas'); c.width = c.height = S; paint(c.getContext('2d'), S);
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t;
  }
  /* the photo normal and roughness canvases repeat exactly like tex.road(n)/tex.kerb() so the bumps line up with the colour
     (three r149 applies the colour map's UV transform to every map of a material) */
  function photoCanvas(key, w, h, fill, draw) {
    return TX(key, function () {
      var c = document.createElement('canvas'), g, t; c.width = w; c.height = h; g = c.getContext('2d');
      g.fillStyle = fill; g.fillRect(0, 0, w, h);
      t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8;
      draw(function () { t.needsUpdate = true; }, g);
      return t;
    });
  }
  tex.roadNormal = function (n) {
    if (PH && PH.asphalt) {
      n = n || 4;
      return photoCanvas('roadNP' + n, 1024, 1024, 'rgb(128,128,255)', function (done, g) {
        photo('asphalt', function (s) { var nt = roadTiles(n); tileImg(g, s.img.nor, 0, 0, 1024, 1024, nt[0], nt[1]); done(); });
      });
    }
    return TX('roadN', function () {
      return rawTex(256, function (g, S) {
        g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); speckle(g, S, S, 26000, 0.35, true);
        g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 1.4;
        for (var k = 0; k < 16; k++) { var x = Math.random() * S, y = Math.random() * S; g.beginPath(); g.moveTo(x, y); for (var q = 0; q < 8; q++) { x += (Math.random() - 0.5) * 26; y += (Math.random() - 0.3) * 22; g.lineTo(x, y); } g.stroke(); }
        for (k = 0; k < 6; k++) { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(Math.random() * S, Math.random() * S, 20 + Math.random() * 50, 14 + Math.random() * 40); }
        heightToNormal(g, S, 2.2);
      });
    });
  };
  tex.roadWet = function () {
    return TX('roadW', function () {
      return rawTex(256, function (g, S) {
        g.fillStyle = 'rgb(150,150,150)'; g.fillRect(0, 0, S, S);
        for (var k = 0; k < 14; k++) { var x = Math.random() * S, y = Math.random() * S, r = 10 + Math.random() * 34, rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, 'rgb(8,8,8)'); rg.addColorStop(0.7, 'rgb(30,30,30)'); rg.addColorStop(1, 'rgba(150,150,150,0)'); g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2); }
      });
    });
  };
  /* dry asphalt roughness (null without photos): mean 0.88, to be used with material roughness 1 */
  tex.roadRough = function (n) {
    if (!PH || !PH.asphalt) return null;
    n = n || 4;
    return photoCanvas('roadRP' + n, 512, 512, 'rgb(224,224,224)', function (done, g) {
      photo('asphalt', function (s) { var nt = roadTiles(n); tileImg(g, s.img.rough, 0, 0, 512, 512, nt[0], nt[1]); normGrey(g, 512, 512, 224); done(); });
    });
  };
  /* kerb normals (null without photo pavers): pavers on the pavement top, concrete on the faces and the painted curb */
  tex.kerbNormal = function () {
    if (!PH || !PH.paving) return null;
    return photoCanvas('kerbNP', 512, 1024, 'rgb(128,128,255)', function (done, g) {
      photos(['paving', 'concrete'], function (s) {
        var x6 = Math.round(512 * 0.6), x8 = Math.round(512 * 0.8), nt = kerbTiles();
        tileImg(g, s.paving.img.nor, 0, 0, x6, 1024, nt[0], nt[1]);
        if (s.concrete) { tileImg(g, s.concrete.img.nor, x6, 0, x8 - x6, 1024, 1, fitN(7.7, s.concrete.m)); tileImg(g, s.concrete.img.nor, x8, 0, 512 - x8, 1024, 1, 8); }
        done();
      });
    });
  };

  /* Facades come in pairs: a colour map and an emissive map with the windows that light up at dusk.
     With photo textures the colour map is repainted with the wall left clear, and facadeMat() shows plaster (or, on one shop
     variant in six, brick) through it at real-world scale. */
  function facade(kind, ci, floors, vr, lv) {
    lv = lv == null ? 1 : lv;
    var key = kind + ci + '_' + floors + '_' + vr + '_' + lv;
    if (texCache[key]) return texCache[key];
    var W = 128, H = kind === 'tech' ? 512 : floors * 64, lit = [], col, em, out;
    var base = kind === 'tech' ? null : kind === 'house' ? HOUSECS[lv][ci % 7] : BCOLS[lv][ci % 7];
    col = canvasTex(W, H, function (g) { paint(g, false); });
    function paint(g, clear) {
      var f, x, y, i;
      lit.length = 0;
      if (kind === 'tech') {
        var r = g.createLinearGradient(0, 0, W, H); r.addColorStop(0, vr % 2 ? '#6f8fae' : '#5d7a8a'); r.addColorStop(1, vr % 2 ? '#2e4a66' : '#2c4448');
        g.fillStyle = r; g.fillRect(0, 0, W, H);
        g.fillStyle = 'rgba(255,255,255,.12)'; for (i = 0; i < 6; i++) g.fillRect(hsh(vr * 9 + i) * W, 0, 6 + hsh(i) * 14, H);
        for (y = 0; y < H; y += 26) for (x = 0; x < W; x += 16) if (hsh(vr * 101 + x * 7 + y * 13) < 0.35) lit.push([x + 2, y + 3, 12, 19]);
        g.fillStyle = 'rgba(25,32,40,.9)'; for (y = 0; y < H; y += 26) g.fillRect(0, y, W, 3); for (x = 0; x < W; x += 16) g.fillRect(x, 0, 2, H);
        return;
      }
      if (clear) g.clearRect(0, 0, W, H);
      else { g.fillStyle = base; g.fillRect(0, 0, W, H); speckle(g, W, H, 900, 0.12, true); }
      for (i = 0; i < 8; i++) { g.fillStyle = 'rgba(40,30,20,.07)'; g.fillRect(hsh(ci * 31 + i * 7 + vr) * W, 0, 3 + hsh(i * 3) * 6, H); }
      for (f = 0; f < floors; f++) {
        y = H - 64 * (f + 1);
        if (f === 0 && kind === 'shop') {
          if (vr % 3 === 0) { g.fillStyle = '#8d9196'; g.fillRect(8, y + 8, W - 16, 56); g.fillStyle = 'rgba(0,0,0,.25)'; for (i = 0; i < 14; i++) g.fillRect(8, y + 10 + i * 4, W - 16, 1.5); }
          else {
            g.fillStyle = '#2a2622'; g.fillRect(8, y + 8, W - 16, 56);
            for (i = 0; i < 12; i++) { g.fillStyle = pick(['#e5484d', '#f4c430', '#2f6f9f', '#2d8a5b', '#f2f0ea', '#d8742a'], hsh(ci * 7 + i * 13 + vr)); g.fillRect(14 + (i % 6) * 17, y + 16 + Math.floor(i / 6) * 18, 13, 12); }
            lit.push([8, y + 8, W - 16, 56]);
          }
          g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, y + 62, W, 2);
          continue;
        }
        if (f === 0 && kind === 'house') {
          g.fillStyle = '#6b4a2e'; g.fillRect(16, y + 18, 26, 46);
          g.fillStyle = '#e9e2d0'; g.fillRect(62, y + 20, 44, 28); g.fillStyle = '#34414c'; g.fillRect(65, y + 23, 38, 22);
          g.strokeStyle = '#222'; g.lineWidth = 1.5; for (i = 0; i < 6; i++) { g.beginPath(); g.moveTo(68 + i * 6.5, y + 23); g.lineTo(68 + i * 6.5, y + 45); g.stroke(); }
          if (hsh(ci * 17 + vr) < 0.6) lit.push([65, y + 23, 38, 22]);
          continue;
        }
        for (i = 0; i < 2; i++) {
          x = i ? 72 : 16;
          g.fillStyle = '#e8e2d6'; g.fillRect(x - 3, y + 13, 46, 38);
          g.fillStyle = '#33414d'; g.fillRect(x, y + 16, 40, 32);
          g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x + 2, y + 18, 12, 28);
          if (kind === 'house' || vr % 2) { g.strokeStyle = 'rgba(30,30,30,.8)'; g.lineWidth = 1.5; for (var b = 1; b < 6; b++) { g.beginPath(); g.moveTo(x + b * 6.7, y + 16); g.lineTo(x + b * 6.7, y + 48); g.stroke(); } }
          if (hsh(ci * 53 + f * 7 + i * 3 + vr * 11) < 0.5) lit.push([x, y + 16, 40, 32]);
        }
        g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, y + 56, W, 5);
        g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(0, y + 55, W, 1.5);
      }
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, W, 4);
      weather(g, W, H, floors, ci * 37 + vr * 5 + floors, lv);
    }
    em = canvasTex(W, H, function (g) {
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      for (var i = 0; i < lit.length; i++) { var q = lit[i]; g.fillStyle = kind === 'tech' && i % 3 ? '#cfe3ff' : '#ffc977'; g.fillRect(q[0], q[1], q[2], q[3]); }
    });
    out = { map: col, emap: em, base: base, brick: kind === 'shop' && vr === 5 && !!(PH && PH.brick) };
    /* once: redraw with the wall clear (same windows, all hashed) and upload premultiplied so the photo shows through cleanly */
    out.clear = function () {
      if (out.cleared) return; out.cleared = true;
      paint(col.image.getContext('2d'), true); col.premultiplyAlpha = true; col.needsUpdate = true;
    };
    return (texCache[key] = out);
  }

  /* Weathering by area level. Old areas: black monsoon streaks running down from parapets and window sills, mouldy
     patches, faded paint and road splash along the base. Settled areas get a lighter version; new areas stay crisp,
     with clean white bands at each floor slab. */
  function weather(g, W, H, floors, seed, lv) {
    var i, x, y, len, a, r;
    if (lv === 2) { g.fillStyle = 'rgba(255,255,255,.35)'; for (i = 1; i < floors; i++) g.fillRect(0, H - 64 * i - 2, W, 2); return; }
    var k = lv === 0 ? 1 : 0.45;
    for (i = 0; i < (lv === 0 ? 14 : 6); i++) {                                         /* streaks down from the parapet and the slabs */
      x = hsh(seed * 13 + i * 7) * W; y = hsh(i * 5 + seed) < 0.4 ? 0 : (H - 64 * (1 + Math.floor(hsh(seed + i * 11) * floors)) + 56);
      len = 18 + hsh(seed * 3 + i) * 46; a = (0.18 + hsh(i * 17 + seed) * 0.22) * k;
      var gr = g.createLinearGradient(0, y, 0, y + len); gr.addColorStop(0, 'rgba(28,26,22,' + a + ')'); gr.addColorStop(1, 'rgba(28,26,22,0)');
      g.fillStyle = gr; g.fillRect(x, y, 2 + hsh(i * 23 + seed) * 7, len);
    }
    for (i = 0; i < (lv === 0 ? 7 : 3); i++) {                                          /* damp and mould, faded or peeling patches */
      x = hsh(seed * 29 + i) * W; y = hsh(seed * 31 + i * 3) * H; r = 6 + hsh(i * 41 + seed) * 16;
      g.fillStyle = i % 2 ? 'rgba(60,66,48,' + 0.14 * k + ')' : 'rgba(255,250,235,' + 0.16 * k + ')';
      g.beginPath(); g.ellipse(x, y, r * 1.4, r, 0, 0, 6.283); g.fill();
    }
    var sp = g.createLinearGradient(0, H - 22, 0, H); sp.addColorStop(0, 'rgba(70,58,44,0)'); sp.addColorStop(1, 'rgba(70,58,44,' + 0.45 * k + ')');
    g.fillStyle = sp; g.fillRect(0, H - 22, W, 22);                                     /* road splash and dust at the base */
    if (lv === 0) { g.fillStyle = 'rgba(150,140,120,.12)'; g.fillRect(0, 0, W, H); }   /* sun-bleached, greyed paint */
  }

  /* ---------- geometry helpers ---------- */
  function mesh(geo, mat, x, y, z, parent, noShadow) {
    var m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = !noShadow; m.receiveShadow = true;
    if (parent) parent.add(m);
    return m;
  }
  function boxG(w, h, d) { return G('b' + w + ',' + h + ',' + d, function () { return new T.BoxGeometry(w, h, d); }); }
  function box(p, w, h, d, mat, x, y, z) { return mesh(boxG(w, h, d), mat, x, y, z, p); }
  function sphereG(r, ws, hs) { return G('s' + r + ',' + ws, function () { return new T.SphereGeometry(r, ws || 12, hs || 9); }); }
  function cylG(rt, rb, h, seg) { return G('c' + rt + ',' + rb + ',' + h + ',' + seg, function () { return new T.CylinderGeometry(rt, rb, h, seg || 12); }); }
  function rrShape(w, h, r) {
    var s = new T.Shape(), x0 = -w / 2, y0 = -h / 2;
    r = Math.max(0.001, Math.min(r, w / 2, h / 2));
    s.moveTo(x0 + r, y0); s.lineTo(x0 + w - r, y0); s.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
    s.lineTo(x0 + w, y0 + h - r); s.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h);
    s.lineTo(x0 + r, y0 + h); s.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r);
    s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0);
    return s;
  }
  /* rounded box: w along x, h along y, d along z */
  function rboxG(w, h, d, b) {
    return G('rb' + w + ',' + h + ',' + d + ',' + b, function () {
      var g = new T.ExtrudeGeometry(rrShape(w - 2 * b, h - 2 * b, b), { depth: Math.max(0.001, d - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 3 });
      g.center(); return g;
    });
  }
  /* side profile extruded across the vehicle: pts are [forward, up] pairs */
  function profG(key, pts, width, bevel) {
    return G(key, function () {
      var s = new T.Shape(), b = bevel || 0, i;
      s.moveTo(pts[0][0], pts[0][1]); for (i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
      var g = new T.ExtrudeGeometry(s, { depth: Math.max(0.001, width - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 2 });
      g.translate(0, 0, -(width - 2 * b) / 2); g.rotateY(Math.PI / 2);
      return g;
    });
  }
  function wheel(p, r, wd, x, y, z) {
    var g = new T.Group(); g.position.set(x, y, z);
    mesh(G('tire' + r + wd, function () { var c = new T.CylinderGeometry(r, r, wd, 16); c.rotateZ(Math.PI / 2); return c; }), std('#18191b', { r: 0.92 }), 0, 0, 0, g);
    mesh(G('hub' + r + wd, function () { var c = new T.CylinderGeometry(r * 0.56, r * 0.56, wd + 0.02, 10); c.rotateZ(Math.PI / 2); return c; }), std('#a3a8ae', { r: 0.3, m: 0.85 }), 0, 0, 0, g, true);
    p.add(g); return g;
  }
  function limb(p, w, l, d, mat, x, y, z, rx) {
    var q = new T.Group(); q.position.set(x, y, z); q.rotation.x = rx || 0;
    box(q, w, l, d, mat, 0, -l / 2, 0); p.add(q); return q;
  }

  /* ---------- glows: additive sprites grouped in classes the engine dims or brightens ---------- */
  var glowMats = {};
  var GLOW_COL = { nos: '#7fc8ff', tail: '#ff3322', head: '#fff1cc', lamp: '#ffc46b', red: '#ff4a3a', amber: '#ffb020', green: '#3cff7a', coin: '#ffc23a', shield: '#ffcf40', bulb: '#ffd27a', white: '#ffffff', copR: '#ff3030', copB: '#3070ff' };
  function glowMat(cls) {
    if (glowMats[cls]) return glowMats[cls];
    var m = new T.SpriteMaterial({ map: tex.glow(), color: GLOW_COL[cls] || '#ffffff', blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.6 });
    m.userData.noFade = true;
    return (glowMats[cls] = m);
  }
  function glow(p, cls, size, x, y, z) {
    var s = new T.Sprite(glowMat(cls)); s.scale.set(size, size, 1); s.position.set(x, y, z); s.userData.noFade = true; p.add(s); return s;
  }

  /* shared emissive materials the engine animates */
  var LM = {
    tail: std('#c4160c', { r: 0.4, e: '#ff2a14', ei: 0.6 }),
    head: std('#fff8e6', { r: 0.2, e: '#fff1cc', ei: 0.8 }),
    lamp: std('#fff1cc', { r: 0.3, e: '#ffc46b', ei: 0.2 }),
    sigOff: std('#22262c', { r: 0.4 }),
    sig: { red: std('#ff4a3a', { r: 0.3, e: '#ff3322', ei: 0 }), amber: std('#ffb020', { r: 0.3, e: '#ffa010', ei: 0 }), green: std('#3cff7a', { r: 0.3, e: '#22ff66', ei: 0 }) }
  };
  [LM.tail, LM.head, LM.lamp, LM.sig.red, LM.sig.amber, LM.sig.green].forEach(function (m) { m.userData.noFade = true; });
  var GLASS = std('#1d2a36', { r: 0.08, m: 0.6 });
  var BLACK = std('#1c1d20', { r: 0.7 });
  var CHROME = std('#c9ced6', { r: 0.22, m: 0.95 });

  /* clear-coated vehicle paint that picks up sky reflections */
  var paintCache = {};
  function paint(color, metal) {
    var k = color + '|' + (metal == null ? 0.4 : metal);
    return paintCache[k] || (paintCache[k] = new T.MeshPhysicalMaterial({ color: color, metalness: metal == null ? 0.4 : metal, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.06 }));
  }
  /* soft dark patch under each vehicle so it sits on the road */
  var cshadow = {};
  function contact(p, w, l, a) {
    a = a || 0.6;
    var m = cshadow[a] || (cshadow[a] = new T.MeshBasicMaterial({ map: TX('cs', function () { return canvasTex(64, 64, function (g) { var r = g.createRadialGradient(32, 32, 3, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.55, 'rgba(0,0,0,.5)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }); }), color: '#000000', transparent: true, opacity: a, depthWrite: false }));
    var q = new T.Mesh(G('cplane', function () { var pl = new T.PlaneGeometry(1, 1); pl.rotateX(-Math.PI / 2); return pl; }), m);
    q.scale.set(w * 1.3, 1, l * 1.15); q.position.y = 0.02; q.renderOrder = 1; p.add(q); return q;
  }

  /* ---------- people ---------- */
  function person(p, o) {
    var g = new T.Group(); g.position.set(o.x || 0, o.y || 0, o.z || 0); g.rotation.y = o.ry || 0;
    var sh = std(o.shirt || '#3c6e9e', { r: 0.85 }), pa = std(o.pants || '#2c2f36', { r: 0.9 }), sk = std(o.skin || SKIN[0], { r: 0.8 });
    if (o.seated) { box(g, 0.36, 0.15, 0.46, pa, 0, 0.08, -0.15); box(g, 0.3, 0.46, 0.14, pa, 0, -0.16, -0.36); }
    else { box(g, 0.13, 0.82, 0.15, pa, -0.1, 0.41, 0); box(g, 0.13, 0.82, 0.15, pa, 0.1, 0.41, 0); }
    var by = o.seated ? 0.14 : 0.82, torso = new T.Group(); torso.position.y = by; torso.rotation.x = o.lean || 0; g.add(torso);
    mesh(rboxG(0.42, 0.56, 0.26, 0.06), sh, 0, 0.3, 0, torso);
    limb(torso, 0.1, 0.5, 0.12, sh, -0.26, 0.54, 0, o.armX != null ? o.armX : 0.2);
    limb(torso, 0.1, 0.5, 0.12, sh, 0.26, 0.54, 0, o.armX != null ? o.armX : 0.2);
    if (o.helmet) {
      mesh(sphereG(0.17, 14, 10), std(o.helmet, { r: 0.25, m: 0.1 }), 0, 0.78, 0, torso);
      mesh(G('visor', function () { var s = new T.SphereGeometry(0.172, 12, 6, -Math.PI * 0.75, Math.PI * 0.5, Math.PI * 0.35, Math.PI * 0.3); return s; }), GLASS, 0, 0.78, 0, torso, true);
    } else {
      mesh(sphereG(0.12), sk, 0, 0.74, 0, torso);
      mesh(G('hair', function () { return new T.SphereGeometry(0.126, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5); }), std('#151210', { r: 0.9 }), 0, 0.76, 0.01, torso, true);
    }
    g.userData.torso = torso;
    p.add(g); return g;
  }

  /* ---------- vehicles ---------- */
  function auto(w, body, roof) {
    var g = new T.Group(), Mb = paint(body, 0.2), Mr = std(roof, { r: 0.85, side: true }), hw = w / 2;
    mesh(rboxG(w, 0.52, 1.25, 0.08), Mb, 0, 0.64, 0.62, g);                               /* rear passenger tub */
    box(g, w + 0.01, 0.05, 1.27, BLACK, 0, 0.9, 0.62);
    box(g, w * 0.9, 0.1, 1.3, BLACK, 0, 0.42, -0.3);                                      /* floor */
    mesh(profG('anose' + w, [[0, 0.32], [0.5, 0.32], [0.62, 0.55], [0.56, 0.98], [0.3, 1.08], [0, 1.08]], w * 0.72, 0.03), Mb, 0, 0, -0.75, g);
    box(g, 0.34, 0.12, 0.5, Mb, 0, 0.5, -1.08);                                           /* front mudguard */
    var ws = box(g, w * 0.7, 0.5, 0.03, GLASS, 0, 1.34, -0.86); ws.rotation.x = 0.18;
    mesh(G('aroof' + w, function () { var c = new T.CylinderGeometry(hw + 0.04, hw + 0.04, 2.1, 18, 1, true, -Math.PI / 2, Math.PI); c.rotateX(-Math.PI / 2); c.scale(1, 0.5, 1); return c; }), Mr, 0, 1.45, 0.08, g);
    mesh(G('acap' + w, function () { var c = new T.CircleGeometry(hw + 0.04, 18, 0, Math.PI); c.scale(1, 0.5, 1); return c; }), Mr, 0, 1.45, 1.13, g);
    box(g, w + 0.06, 0.6, 0.04, Mr, 0, 1.15, 1.12);                                      /* rear canvas */
    [[-hw + 0.04, -0.82], [hw - 0.04, -0.82], [-hw + 0.04, 1.1], [hw - 0.04, 1.1]].forEach(function (q) { mesh(cylG(0.025, 0.025, 0.6, 6), BLACK, q[0], 1.18, q[1], g); });
    box(g, w * 0.86, 0.14, 0.5, std('#3a2a22', { r: 0.8 }), 0, 0.95, 0.52);               /* seat */
    box(g, w * 0.86, 0.42, 0.1, std('#3a2a22', { r: 0.8 }), 0, 1.18, 0.86);
    person(g, { seated: true, shirt: '#b59a62', pants: '#8f7a4c', skin: SKIN[2], x: 0, y: 0.92, z: -0.42, armX: 1.15 });
    box(g, 0.6, 0.04, 0.04, CHROME, 0, 1.06, -0.78);
    wheel(g, 0.22, 0.12, 0, 0.22, -1.08); wheel(g, 0.24, 0.14, -hw + 0.1, 0.24, 0.72); wheel(g, 0.24, 0.14, hw - 0.1, 0.24, 0.72);
    var hl = mesh(G('ahl', function () { var c = new T.CylinderGeometry(0.08, 0.08, 0.05, 12); c.rotateX(Math.PI / 2); return c; }), LM.head, 0, 0.86, -1.39, g, true);
    glow(g, 'head', 0.9, 0, 0.86, -1.45);
    box(g, 0.12, 0.08, 0.03, LM.tail, -hw + 0.14, 0.7, 1.26); box(g, 0.12, 0.08, 0.03, LM.tail, hw - 0.14, 0.7, 1.26);
    glow(g, 'tail', 0.55, -hw + 0.14, 0.7, 1.32); glow(g, 'tail', 0.55, hw - 0.14, 0.7, 1.32);
    box(g, 0.34, 0.12, 0.02, std('#f2d14b', { r: 0.6 }), 0, 0.52, 1.26);
    contact(g, w, 2.7); g.userData.len = 2.7; hl.castShadow = false;
    return g;
  }

  /* The Blender-made auto rickshaw (tools/blender/auto_rickshaw.py) once it has loaded; the procedural one until then.
     Body and Canopy take this vehicle's colours, the lamps become the game's lamps (they glow at dusk), and it keeps the
     same driver, glows, contact shadow and size as the procedural auto. */
  var autoMats = {};
  function autoModel(w, body, roof) {
    var P = window.R3P;
    if (!P || !P.ready || !P.has || !P.has('auto_rickshaw')) return auto(w, body, roof);
    var g = new T.Group(), m = P.place(g, 'auto_rickshaw', 0, 0, 0, 0, w / 1.3), key = body + '|' + roof;
    var mats = autoMats[key] || (autoMats[key] = {});
    m.traverse(function (o) {
      if (!o.isMesh) return;
      o.material = [].concat(o.material).map(function (mt) {
        if (mt.name === 'HeadLamp') return LM.head;
        if (mt.name === 'TailLamp') return LM.tail;
        if (mt.name === 'Body' || mt.name === 'Canopy') { if (!mats[mt.name]) { mats[mt.name] = mt.clone(); mats[mt.name].color.set(mt.name === 'Body' ? body : roof); } return mats[mt.name]; }
        return mt;
      });
      if (o.material.length === 1) o.material = o.material[0];
    });
    person(g, { seated: true, shirt: '#b59a62', pants: '#8f7a4c', skin: SKIN[2], x: 0, y: 0.92, z: -0.3, armX: 1.15 });
    glow(g, 'head', 0.9, 0, 0.86, -1.47);
    glow(g, 'tail', 0.55, -0.525, 0.7, 1.31); glow(g, 'tail', 0.55, 0.525, 0.7, 1.31);
    contact(g, w, 2.7); g.userData.len = 2.7; g.userData.glb = true;
    return g;
  }

  /* the Blender-made hatchback (tools/blender/street_models.py), recoloured per car; procedural car until it loads */
  var carMats = {};
  function carModel(w, color) {
    var P = window.R3P;
    if (!P || !P.ready || !P.has || !P.has('car_hatch')) return car(w, color);
    var g = new T.Group(), s = w / 1.66, m = P.place(g, 'car_hatch', 0, 0, 0, 0, s), pm = carMats[color];
    m.traverse(function (o) {
      if (!o.isMesh) return;
      o.material = [].concat(o.material).map(function (mt) {
        if (mt.name === 'HeadLamp') return LM.head;
        if (mt.name === 'TailLamp') return LM.tail;
        if (mt.name === 'Paint') { if (!pm) { pm = carMats[color] = mt.clone(); pm.color.set(color); } return pm; }
        return mt;
      });
      if (o.material.length === 1) o.material = o.material[0];
    });
    glow(g, 'head', 0.7, -0.55 * s, 0.72 * s, -1.92 * s); glow(g, 'head', 0.7, 0.55 * s, 0.72 * s, -1.92 * s);
    glow(g, 'tail', 0.5, -0.7 * s, 0.92 * s, 1.86 * s); glow(g, 'tail', 0.5, 0.7 * s, 0.92 * s, 1.86 * s);
    contact(g, w, 3.75 * s); g.userData.len = 3.75 * s; g.userData.glb = true;
    return g;
  }

  function car(w, color) {
    var g = new T.Group(), Mb = paint(color), hw = w / 2;
    mesh(profG('cbody' + w, [[-2.0, 0.3], [2.0, 0.3], [2.06, 0.52], [1.96, 0.78], [1.0, 0.93], [-1.72, 0.98], [-2.02, 0.9], [-2.06, 0.5]], w, 0.06), Mb, 0, 0, 0, g);
    mesh(profG('ccab' + w, [[1.0, 0.92], [0.18, 1.4], [-1.25, 1.43], [-1.74, 0.97]], w * 0.86, 0.02), GLASS, 0, 0, 0, g);
    box(g, w * 0.88, 0.06, 1.42, Mb, 0, 1.45, 0.53);                                      /* roof */
    box(g, 0.06, 0.48, 0.08, Mb, -hw * 0.87, 1.18, 0.0); box(g, 0.06, 0.48, 0.08, Mb, hw * 0.87, 1.18, 0.0);
    box(g, w * 0.96, 0.16, 0.12, BLACK, 0, 0.4, 2.04); box(g, w * 0.96, 0.16, 0.12, BLACK, 0, 0.4, -2.04);
    box(g, 0.42, 0.12, 0.02, std('#f4f4f0', { r: 0.5 }), 0, 0.58, 2.09);
    [-1, 1].forEach(function (s) {
      wheel(g, 0.31, 0.2, s * (hw - 0.12), 0.31, 1.3); wheel(g, 0.31, 0.2, s * (hw - 0.12), 0.31, -1.3);
      box(g, 0.3, 0.12, 0.05, LM.tail, s * (hw - 0.22), 0.84, 2.0); glow(g, 'tail', 0.75, s * (hw - 0.22), 0.84, 2.08);
      box(g, 0.28, 0.1, 0.04, LM.head, s * (hw - 0.24), 0.72, -2.03);
      box(g, 0.1, 0.08, 0.14, Mb, s * (hw + 0.04), 1.02, -0.85);
    });
    contact(g, w, 4.1); g.userData.len = 4.1;
    return g;
  }

  function bus(label) {
    var g = new T.Group(), W = 2.35, L = 9.4, hw = W / 2, blue = paint('#1f5fa8', 0.25), white = paint('#e9edf0', 0.1);
    mesh(rboxG(W, 1.2, L, 0.1), blue, 0, 0.95, 0, g);
    box(g, W - 0.02, 0.95, L - 0.25, GLASS, 0, 2.0, 0);
    mesh(rboxG(W, 0.36, L, 0.1), white, 0, 2.62, 0, g);
    box(g, W + 0.02, 0.12, L - 0.05, white, 0, 1.5, 0);
    for (var k = -3; k <= 3; k++) box(g, W + 0.01, 0.95, 0.1, white, 0, 2.0, k * 1.35);
    var bd = new T.Mesh(G('busbd', function () { return new T.PlaneGeometry(1.3, 0.3); }), new T.MeshBasicMaterial({ map: tex.busBoard(label || '500D'), toneMapped: false }));
    bd.position.set(0, 2.55, L / 2 + 0.02); g.add(bd);
    box(g, W * 0.9, 0.2, 0.12, BLACK, 0, 0.45, L / 2 + 0.02);
    [-1, 1].forEach(function (s) {
      wheel(g, 0.5, 0.3, s * (hw - 0.18), 0.5, L / 2 - 2.0); wheel(g, 0.5, 0.3, s * (hw - 0.18), 0.5, -L / 2 + 2.0);
      box(g, 0.14, 0.4, 0.04, LM.tail, s * (hw - 0.12), 1.05, L / 2 + 0.02); glow(g, 'tail', 0.9, s * (hw - 0.12), 1.05, L / 2 + 0.1);
      box(g, 0.3, 0.14, 0.04, LM.head, s * (hw - 0.3), 0.8, -L / 2 - 0.02);
    });
    contact(g, W, L, 0.7); g.userData.len = L;
    return g;
  }

  function scooter(hc, bag, seed, parked) {
    var g = new T.Group(), body = paint(pick(['#d9dde2', '#2b2d31', '#a3262a', '#33507a', '#e8e4da'], seed), 0.3);
    wheel(g, 0.22, 0.1, 0, 0.22, -0.62); wheel(g, 0.22, 0.12, 0, 0.22, 0.6);
    mesh(rboxG(0.42, 0.36, 0.78, 0.1), body, 0, 0.56, 0.28, g);
    box(g, 0.34, 0.06, 0.52, BLACK, 0, 0.32, -0.18);
    var ap = mesh(rboxG(0.4, 0.62, 0.14, 0.05), body, 0, 0.62, -0.5, g); ap.rotation.x = -0.2;
    box(g, 0.32, 0.1, 0.55, BLACK, 0, 0.8, 0.24);
    box(g, 0.62, 0.05, 0.05, CHROME, 0, 1.02, -0.55);
    if (!parked) person(g, { seated: true, shirt: pick(SHIRTS, seed * 7 % 1), helmet: hc, x: 0, y: 0.78, z: 0.18, armX: 0.95, lean: -0.08 });
    if (bag && !parked) { mesh(rboxG(0.46, 0.46, 0.38, 0.04), std(bag, { r: 0.7 }), 0, 1.36, 0.5, g); box(g, 0.47, 0.05, 0.39, std('#f4f0e6', { r: 0.7 }), 0, 1.5, 0.5); }
    box(g, 0.14, 0.06, 0.03, LM.tail, 0, 0.66, 0.68); glow(g, 'tail', 0.45, 0, 0.66, 0.74);
    contact(g, 0.6, 1.8, 0.5); g.userData.len = 1.8;
    return g;
  }

  /* Nitro booster on the player's vehicle: blue N2O bottles clamped to the back with chrome straps, a feed line to a
     flared nozzle, a status LED on each valve (green ready, red recharging) and blue flame cones the engine shows and
     flickers while the nitro fires. bike: one bottle each side of the rear wheel; auto: two upright bottles behind the tub. */
  var nosFlameMats = null;
  function nitroKit(veh, kind) {
    var g = new T.Group(); veh.add(g);
    var bottleM = paint('#1d5fd1', 0.35), capM = std('#d42a2a', { r: 0.4 }), strapM = CHROME, k = { flames: [], leds: [], kit: g };
    if (!nosFlameMats) {
      var ft = TX('nosFlame', function () {
        return canvasTex(32, 128, function (q) {
          var r = q.createLinearGradient(0, 0, 0, 128); r.addColorStop(0, 'rgba(40,60,255,0)'); r.addColorStop(0.3, 'rgba(60,120,255,.55)'); r.addColorStop(0.75, 'rgba(160,220,255,.95)'); r.addColorStop(1, 'rgba(255,255,255,1)');
          q.fillStyle = r; q.fillRect(0, 0, 32, 128);
        });
      });
      nosFlameMats = [new T.MeshBasicMaterial({ map: ft, color: '#6fb8ff', transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }),
        new T.MeshBasicMaterial({ map: ft, color: '#ffffff', transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })];
      nosFlameMats.forEach(function (m) { m.userData.noFade = true; });
    }
    /* cone from the nozzle (origin) back along +z, 1 m long before scaling */
    var coneG = G('nosCone', function () { var c = new T.ConeGeometry(1, 1, 14, 1, true); c.translate(0, 0.5, 0); c.rotateX(Math.PI / 2); return c; });
    function bottle(x, y, z, len, r, upright) {
      var b = new T.Group(); b.position.set(x, y, z); if (!upright) b.rotation.x = Math.PI / 2; g.add(b);
      mesh(G('nosBody' + len + r, function () { return new T.CapsuleGeometry(r, len, 4, 14); }), bottleM, 0, 0, 0, b);
      box(b, r * 2.05, len * 0.22, r * 2.05, std('#f1f1ee', { r: 0.5 }), 0, len * 0.05, 0);              /* white label band */
      [-0.3, 0.3].forEach(function (f) { mesh(cylG(r * 1.12, r * 1.12, 0.035, 14), strapM, 0, f * len, 0, b, true); });
      mesh(cylG(r * 0.35, r * 0.45, 0.08, 10), strapM, 0, len / 2 + r + 0.02, 0, b, true);                /* valve */
      mesh(cylG(r * 0.55, r * 0.55, 0.04, 10), capM, 0, len / 2 + r + 0.07, 0, b, true);                  /* red knob */
      var led = new T.MeshStandardMaterial({ color: '#103010', emissive: '#22ff66', emissiveIntensity: 2, roughness: 0.3 }); led.userData.noFade = true;
      mesh(sphereG(0.022, 8, 6), led, r * 0.6, len / 2 + r + 0.03, 0, b, true); k.leds.push(led);
      return b;
    }
    function nozzle(x, y, z, r) {
      mesh(G('nosNoz' + r, function () { var c = new T.CylinderGeometry(r * 1.5, r, 0.16, 12, 1, true); c.rotateX(Math.PI / 2); return c; }), CHROME, x, y, z, g, true);
      mesh(G('nosNozIn' + r, function () { var c = new T.CircleGeometry(r * 1.4, 12); return c; }), std('#0b0b0c', { r: 0.9 }), x, y, z + 0.05, g, true);
      var f = new T.Group(); f.position.set(x, y, z + 0.07); f.visible = false; g.add(f);
      var o = new T.Mesh(coneG, nosFlameMats[0]), i = new T.Mesh(coneG, nosFlameMats[1]);
      o.scale.set(r * 1.5, r * 1.5, 1); i.scale.set(r * 0.8, r * 0.8, 0.55); o.renderOrder = i.renderOrder = 7; f.add(o); f.add(i);
      f.userData.glow = glow(f, 'nos', 0.9, 0, 0, 0.12);
      k.flames.push(f);
    }
    if (kind === 'bike') {
      [-1, 1].forEach(function (s) {
        bottle(s * 0.21, 0.66, 0.42, 0.34, 0.065, false);
        box(g, 0.05, 0.22, 0.05, BLACK, s * 0.17, 0.78, 0.32);                                            /* frame bracket */
        mesh(cylG(0.015, 0.015, 0.36, 6), CHROME, s * 0.21, 0.6, 0.76, g, true).rotation.x = 1.1;            /* feed line */
        nozzle(s * 0.21, 0.5, 0.92, 0.045);
      });
    } else {
      [-1, 1].forEach(function (s) {
        bottle(s * 0.3, 0.66, 1.36, 0.42, 0.08, true);
        box(g, 0.05, 0.05, 0.16, CHROME, s * 0.3, 0.86, 1.28); box(g, 0.05, 0.05, 0.16, CHROME, s * 0.3, 0.46, 1.28);   /* clamps to the tub */
        mesh(cylG(0.018, 0.018, 0.2, 6), CHROME, s * 0.3, 0.3, 1.4, g, true);                              /* feed line down to the nozzle */
        nozzle(s * 0.3, 0.26, 1.5, 0.055);
      });
      box(g, 0.78, 0.04, 0.06, BLACK, 0, 0.46, 1.33);                                                      /* rack bar */
    }
    veh.userData.nos = k;
    return k;
  }

  function bike(jacket, helmet, bodyCol) {
    var g = new T.Group(), Mb = paint(bodyCol, 0.5), jk = std(jacket, { r: 0.8 });
    wheel(g, 0.31, 0.12, 0, 0.31, -0.7); wheel(g, 0.31, 0.15, 0, 0.31, 0.68);
    var fork = box(g, 0.07, 0.55, 0.07, CHROME, 0, 0.6, -0.62); fork.rotation.x = -0.35;
    mesh(rboxG(0.32, 0.24, 0.56, 0.07), Mb, 0, 0.84, -0.2, g);
    box(g, 0.27, 0.1, 0.6, BLACK, 0, 0.86, 0.3);
    box(g, 0.28, 0.3, 0.42, std('#2a2c30', { r: 0.5, m: 0.5 }), 0, 0.52, 0.0);
    mesh(rboxG(0.24, 0.14, 0.4, 0.04), Mb, 0, 0.9, 0.62, g);
    var ex = mesh(G('exh', function () { var c = new T.CylinderGeometry(0.05, 0.06, 0.7, 10); c.rotateX(Math.PI / 2); return c; }), CHROME, 0.17, 0.4, 0.42, g); ex.rotation.x = -0.1;
    box(g, 0.66, 0.04, 0.04, BLACK, 0, 1.04, -0.5);
    box(g, 0.14, 0.12, 0.08, LM.head, 0, 0.95, -0.72); glow(g, 'head', 0.7, 0, 0.95, -0.8);
    box(g, 0.12, 0.06, 0.03, LM.tail, 0, 0.9, 0.84); glow(g, 'tail', 0.5, 0, 0.9, 0.9);
    var r = person(g, { seated: true, shirt: jacket, pants: '#25272d', helmet: helmet, x: 0, y: 0.86, z: 0.2, armX: 1.05, lean: -0.38 });
    /* swinging arm and club for Road Rash attacks (hidden until used) */
    var arm = new T.Group(); arm.position.set(0, 0.55, 0); r.userData.torso.add(arm);
    box(arm, 0.7, 0.11, 0.12, jk, 0.35, 0, 0);
    var club = new T.Group(); club.position.set(0.72, 0, 0); arm.add(club);
    mesh(cylG(0.035, 0.05, 0.75, 8), std('#7a5230', { r: 0.8 }), 0, 0.2, 0, club);
    arm.visible = false; contact(g, 0.6, 2.0, 0.5);
    g.userData.arm = arm; g.userData.club = club; g.userData.len = 2.0;
    return g;
  }

  /* An Indian street cow (zebu): barrel body with hip bones and a hump over the shoulders, a hanging dewlap, a long
     tapered face with droopy ears and curved horns (often painted), jointed legs with dark hooves and a tufted tail.
     Coats seen around Bangalore: v0 grey-white Hallikar type with darker shoulders, v1 red-brown, v2 black-and-white
     crossbred, v3 fawn. The engine nods userData.head (rotation.x about 0.55) and swishes userData.tail (rotation.z). */
  function cowCoat(v) {
    return TX('cowCoat' + v, function () {
      return canvasTex(256, 128, function (g, w, h) {
        var base = ['#d9d6cf', '#8a4f2c', '#f2efe8', '#c9a57a'][v], i, x, y, r;
        g.fillStyle = base; g.fillRect(0, 0, w, h);
        if (v === 0) { var gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(70,70,72,.55)'); gr.addColorStop(0.35, 'rgba(70,70,72,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
        if (v === 2) for (i = 0; i < 9; i++) {
          x = hsh(i * 13 + 5) * w; y = hsh(i * 7 + 3) * h; r = 14 + hsh(i * 3) * 26; g.fillStyle = '#1b1a1a'; g.beginPath();
          for (var a = 0; a < 12; a++) { var q = a / 12 * 6.283, rr = r * (0.7 + 0.5 * hsh(i * 31 + a)); g.lineTo(x + Math.cos(q) * rr * 1.4, y + Math.sin(q) * rr); }
          g.fill();
        }
        g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, h * 0.82, w, h * 0.18);                     /* darker belly */
        for (i = 0; i < 700; i++) { g.fillStyle = 'rgba(' + (hsh(i) < 0.5 ? '0,0,0,.06' : '255,255,255,.06') + ')'; g.fillRect(hsh(i * 3 + 1) * w, hsh(i * 5 + 2) * h, 1, 3); }   /* hair */
      });
    });
  }
  function cow(v) {
    v &= 3;
    var g = new T.Group(), body = new T.Group(), skin = ['#d9d6cf', '#8a4f2c', '#f2efe8', '#c9a57a'][v];
    var M1 = std('#ffffff', { r: 0.95, map: cowCoat(v) }), Mp = std(skin, { r: 0.95 }), dark = std('#2a2422', { r: 0.8 }), nose = std(v === 1 ? '#3a2a24' : '#5c4a48', { r: 0.6 });
    var Mh = std(v === 0 ? '#9a9894' : v === 2 ? '#1f1d1c' : shadeC(skin, -0.25), { r: 0.95 });        /* head, neck and hump shading */
    g.add(body);
    mesh(G('cowBarrel', function () { var c = new T.CapsuleGeometry(0.34, 0.82, 6, 14); c.rotateX(Math.PI / 2); c.scale(0.84, 1.1, 1); return c; }), M1, 0, 1.0, 0.04, body).castShadow = true;
    mesh(sphereG(0.33, 14, 10), M1, 0, 1.02, 0.5, body).scale.set(0.86, 0.95, 0.9);                     /* haunch */
    mesh(sphereG(0.32, 14, 10), M1, 0, 0.98, -0.42, body).scale.set(0.8, 1.02, 0.9);                    /* chest */
    [-1, 1].forEach(function (s) { mesh(sphereG(0.09, 8, 6), Mp, s * 0.2, 1.24, 0.62, body, true); });  /* hip (pin) bones */
    mesh(sphereG(0.07, 8, 6), Mp, 0, 1.28, 0.58, body, true);                                         /* tail head */
    mesh(sphereG(0.2, 12, 9), Mh, 0, 1.32, -0.42, body).scale.set(0.62, 1.05, 1.15);                     /* zebu hump */
    var neck = mesh(cylG(0.15, 0.21, 0.5, 10), Mh, 0, 1.12, -0.72, body); neck.rotation.x = 1.05;
    var dew = mesh(sphereG(0.24, 10, 8), Mh, 0, 0.82, -0.66, body, true); dew.scale.set(0.16, 1.0, 0.95); /* dewlap */
    if (v === 1 || v === 3) mesh(sphereG(0.11, 10, 8), std('#d9a3a0', { r: 0.8 }), 0, 0.68, 0.32, body, true);  /* udder on the cows */
    /* head: the engine pitches 'head'; 'face' tilts it down so the cow looks along the road at the kerb */
    var head = new T.Group(); head.position.set(0, 1.2, -0.9); head.rotation.x = 0.55; body.add(head);
    var face = new T.Group(); face.rotation.x = -1.05; head.add(face);
    mesh(G('cowSkull', function () { var c = new T.CylinderGeometry(0.075, 0.13, 0.5, 12); c.rotateX(-Math.PI / 2); c.scale(1, 1.15, 1); return c; }), Mh, 0, 0, -0.22, face);
    mesh(sphereG(0.13, 12, 9), Mh, 0, 0.02, -0.02, face).scale.set(1, 1.05, 0.9);                       /* poll */
    mesh(sphereG(0.085, 10, 8), nose, 0, -0.01, -0.48, face).scale.set(1.15, 0.85, 0.8);                 /* muzzle */
    [-1, 1].forEach(function (s) {
      mesh(sphereG(0.022, 6, 5), dark, s * 0.035, 0.03, -0.54, face, true);                             /* nostrils */
      mesh(sphereG(0.03, 8, 6), std('#0d0b0a', { r: 0.15 }), s * 0.11, 0.06, -0.12, face, true);           /* eyes */
      var ear = mesh(sphereG(0.1, 10, 6), Mh, s * 0.2, 0.02, 0.02, face, true); ear.scale.set(1.3, 0.35, 0.6); ear.rotation.z = s * 0.45;
      /* horns curving out, then up and slightly back: a quarter torus, painted on two coats of four */
      var hg = new T.Group(); hg.position.set(s * 0.08, 0.12, 0.04); hg.rotation.set(0.35, 0, s * -0.3); face.add(hg);
      var hornM = (v & 1) ? std(v === 1 ? '#e8742a' : '#2f6f9f', { r: 0.5 }) : std('#3a332c', { r: 0.6 });
      var hn = mesh(G('cowHorn', function () { var t = new T.TorusGeometry(0.16, 0.024, 6, 10, Math.PI * 0.35); return t; }), hornM, 0, 0, 0, hg, true);
      hn.rotation.set(0, s > 0 ? 0 : Math.PI, 0); hn.position.x = s * -0.16;
      mesh(cylG(0.004, 0.024, 0.07, 6), hornM, s * -0.16 + s * 0.16 * Math.cos(Math.PI * 0.35), 0.16 * Math.sin(Math.PI * 0.35) + 0.03, 0, hg, true);
    });
    /* legs: upper leg, knee or hock, slim cannon and a dark split hoof; the hind legs angle back at the hock */
    [[-0.17, -0.45, 0], [0.17, -0.45, 0], [-0.17, 0.52, 1], [0.17, 0.52, 1]].forEach(function (q) {
      var L = new T.Group(); L.position.set(q[0], 0.86, q[1]); body.add(L);
      var up = mesh(cylG(0.1, 0.065, 0.42, 8), M1, 0, -0.18, q[2] ? 0.05 : 0, L); up.rotation.x = q[2] ? -0.25 : 0.05;
      mesh(sphereG(0.055, 8, 6), Mp, 0, -0.4, q[2] ? 0.1 : 0.0, L, true);                               /* knee / hock */
      mesh(cylG(0.05, 0.045, 0.38, 7), Mp, 0, -0.6, q[2] ? 0.06 : 0, L);
      mesh(cylG(0.05, 0.058, 0.08, 8), dark, 0, -0.82, q[2] ? 0.05 : -0.01, L, true);                   /* hoof */
    });
    var tail = new T.Group(); tail.position.set(0, 1.25, 0.72); body.add(tail);
    var tl = mesh(cylG(0.018, 0.03, 0.78, 6), Mp, 0, -0.39, 0.03, tail, true); tl.rotation.x = -0.06;
    mesh(G('cowTuft', function () { var c = new T.SphereGeometry(0.055, 7, 6); c.scale(1, 2.2, 1); return c; }), dark, 0, -0.84, 0.05, tail, true);
    body.scale.setScalar(0.95);
    contact(g, 0.9, 2.2, 0.45); g.userData.head = head; g.userData.tail = tail; g.userData.len = 2.2;
    return g;
  }

  function cart(w, seed) {
    var g = new T.Group(), wood = std('#8a5a32', { r: 0.85 }), hw = w / 2;
    box(g, w, 0.1, 1.9, wood, 0, 0.88, 0);
    box(g, w, 0.18, 0.06, wood, 0, 1.0, -0.95); box(g, w, 0.18, 0.06, wood, 0, 1.0, 0.95);
    box(g, 0.06, 0.18, 1.9, wood, -hw, 1.0, 0); box(g, 0.06, 0.18, 1.9, wood, hw, 1.0, 0);
    wheel(g, 0.42, 0.07, -hw - 0.05, 0.42, 0.15); wheel(g, 0.42, 0.07, hw + 0.05, 0.42, 0.15);
    box(g, 0.08, 0.85, 0.08, wood, 0, 0.42, -0.85);
    ['#f28c28', '#5aa832', '#f2cf2a', '#c83a2a'].forEach(function (c, i) {
      var heap = mesh(G('heap', function () { return new T.SphereGeometry(0.42, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2); }), std(c, { r: 0.6, flat: true }), (i % 2 ? 0.25 : -0.25) * w / 1.2, 0.93, i < 2 ? -0.45 : 0.45, g);
      heap.scale.set(0.9, 0.55, 1.05);
    });
    box(g, 0.05, 0.05, 0.6, wood, -hw + 0.1, 1.05, 1.2); box(g, 0.05, 0.05, 0.6, wood, hw - 0.1, 1.05, 1.2);
    mesh(cylG(0.025, 0.025, 1.5, 6), BLACK, 0, 1.7, 0, g);
    var um = mesh(G('umb', function () { return new T.ConeGeometry(1.05, 0.38, 8, 1, true); }), std(pick(AWN, seed), { r: 0.8, side: true, flat: true }), 0, 2.4, 0, g);
    person(g, { shirt: pick(SHIRTS, seed), pants: '#4a463e', skin: pick(SKIN, seed * 3 % 1), x: 0, y: 0, z: 1.55, armX: 0.9 });
    contact(g, w, 2.4, 0.5); g.userData.len = 3.4; um.castShadow = true;
    return g;
  }

  /* police jeep: white with a blue stripe, POLICE / ಪೊಲೀಸ್ on the doors, red and blue light bar (the engine flashes copR / copB) */
  function jeep() {
    var g = new T.Group(), W = 1.85, hw = W / 2, body = paint('#f4f6f8', 0.3), blue = paint('#1c3f94', 0.35);
    mesh(rboxG(W, 1.0, 4.3, 0.1), body, 0, 0.95, 0, g);
    mesh(rboxG(W - 0.08, 0.8, 2.6, 0.08), body, 0, 1.8, 0.45, g);
    var ws = box(g, W * 0.9, 0.62, 0.04, GLASS, 0, 1.85, -0.86); ws.rotation.x = 0.18;
    box(g, W + 0.01, 0.48, 2.3, GLASS, 0, 1.86, 0.5); box(g, W * 0.9, 0.5, 0.04, GLASS, 0, 1.86, 1.76);
    box(g, W + 0.02, 0.18, 4.3, blue, 0, 1.1, 0);
    var tex = TX('policeTex', function () { return canvasTex(512, 128, function (c) { c.fillStyle = '#1c3f94'; c.fillRect(0, 0, 512, 128); c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 52px "DM Sans", system-ui, sans-serif'; c.fillText('POLICE', 150, 66); c.font = '700 48px ' + KNF; c.fillText('ಪೊಲೀಸ್', 380, 66); }); });
    [-1, 1].forEach(function (s) { var d = new T.Mesh(G('jdoor', function () { return new T.PlaneGeometry(1.9, 0.48); }), std('#ffffff', { r: 0.5, map: tex })); d.position.set(s * (hw + 0.012), 1.1, 0.2); d.rotation.y = s * Math.PI / 2; g.add(d); });
    var bar = new T.Group(); bar.position.set(0, 2.26, 0.15); g.add(bar);
    box(bar, 1.2, 0.1, 0.3, BLACK, 0, -0.05, 0);
    box(bar, 0.52, 0.13, 0.28, std('#ff3030', { r: 0.3, e: '#ff2020', ei: 2.5 }), -0.3, 0.06, 0); box(bar, 0.52, 0.13, 0.28, std('#3070ff', { r: 0.3, e: '#2060ff', ei: 2.5 }), 0.3, 0.06, 0);
    glow(bar, 'copR', 2.6, -0.3, 0.12, 0); glow(bar, 'copB', 2.6, 0.3, 0.12, 0);
    [-1, 1].forEach(function (s) { wheel(g, 0.42, 0.28, s * (hw - 0.1), 0.42, 1.35); wheel(g, 0.42, 0.28, s * (hw - 0.1), 0.42, -1.4); box(g, 0.34, 0.14, 0.04, LM.head, s * (hw - 0.3), 0.95, -2.16); });
    mesh(G('jspare', function () { var c = new T.CylinderGeometry(0.38, 0.38, 0.22, 14); c.rotateX(Math.PI / 2); return c; }), std('#18191b', { r: 0.9 }), 0, 1.15, 2.25, g);
    box(g, W * 0.96, 0.18, 0.12, BLACK, 0, 0.5, -2.18); box(g, W * 0.96, 0.18, 0.12, BLACK, 0, 0.5, 2.18);
    contact(g, W, 4.3, 0.65); g.userData.len = 4.3;
    return g;
  }

  /* ---------- road items and pickups ---------- */
  function pothole(w, l) {
    var g = new T.Group(), dark = std('#121315', { r: 0.95 }), rim = std('#46474c', { r: 1 });
    var r1 = mesh(G('phrim', function () { var r = new T.RingGeometry(0.78, 1.12, 18); r.rotateX(-Math.PI / 2); return r; }), rim, 0, 0.012, 0, g, true);
    var inner = mesh(G('phin', function () { var r = new T.CircleGeometry(0.86, 18); r.rotateX(-Math.PI / 2); return r; }), dark, 0, 0.016, 0, g, true);
    g.scale.set(w / 2, 1, l / 2);
    g.userData.inner = inner; g.userData.dark = dark; r1.receiveShadow = inner.receiveShadow = true;
    return g;
  }
  var WATER = std('#4d5d6e', { r: 0.05, m: 0.4 });

  function bump(w) {
    var g = new T.Group(), t = tex.stripes().clone(); t.needsUpdate = true; t.repeat.set(1, w / 0.5);
    var m = new T.MeshStandardMaterial({ map: t, roughness: 0.7 });
    mesh(G('bump' + w, function () { var c = new T.CylinderGeometry(0.3, 0.3, w, 16, 1, false, 0, Math.PI); c.rotateZ(Math.PI / 2); c.scale(1, 0.42, 1); return c; }), m, 0, 0, 0, g);
    return g;
  }

  function ramp(w, l) {
    var g = new T.Group(), metal = std('#8c939c', { r: 0.4, m: 0.7 });
    mesh(profG('ramp' + w + l, [[-l / 2, 0], [l / 2, 0], [l / 2, 0.9], [l / 2 - 0.12, 0.95]], w, 0.02), metal, 0, 0, 0, g);
    var slope = Math.atan2(0.92, l), len = Math.hypot(l, 0.92), t = tex.chevron(true).clone(); t.needsUpdate = true;
    var pl = mesh(G('rampc' + w + l, function () { var p = new T.PlaneGeometry(len * 0.8, w * 0.7); p.rotateZ(Math.PI / 2); p.rotateX(-Math.PI / 2 + slope); return p; }), new T.MeshStandardMaterial({ map: t, roughness: 0.6 }), 0, 0.49, 0, g, true);
    pl.receiveShadow = true;
    return g;
  }

  function coin() {
    var g = new T.Group(), gold = std('#f4c430', { r: 0.22, m: 1, e: '#6a4500', ei: 0.4 }), face = std('#ffffff', { r: 0.25, m: 1, map: tex.coin(), e: '#6a4500', ei: 0.4 });
    var c = new T.Mesh(G('coin', function () { var cg = new T.CylinderGeometry(0.34, 0.34, 0.07, 28); cg.rotateX(Math.PI / 2); return cg; }), [gold, face, face]);
    c.castShadow = true; g.add(c); glow(g, 'coin', 1.4, 0, 0, 0);
    g.userData.spin = c;
    return g;
  }
  function coffee() {
    var g = new T.Group(), steel = std('#d7dbe0', { r: 0.18, m: 1 }), s = new T.Group(); s.scale.setScalar(1.9); g.add(s);
    mesh(cylG(0.17, 0.14, 0.1, 18), steel, 0, 0.05, 0, s);
    mesh(cylG(0.105, 0.085, 0.28, 18), steel, 0, 0.24, 0, s);
    mesh(cylG(0.09, 0.09, 0.01, 16), std('#5a3518', { r: 0.4 }), 0, 0.375, 0, s, true);
    glow(g, 'coin', 1.2, 0, 0.6, 0);
    g.userData.steam = [glow(g, 'white', 0.35, 0, 0.9, 0), glow(g, 'white', 0.28, 0.05, 1.15, 0)];
    return g;
  }
  function club() {
    var g = new T.Group(), s = new T.Group(); g.add(s); s.rotation.z = 0.9;
    mesh(cylG(0.05, 0.08, 0.95, 10), std('#8a5a2e', { r: 0.75 }), 0, 0, 0, s);
    mesh(cylG(0.055, 0.055, 0.2, 10), std('#c9a24a', { r: 0.5, m: 0.4 }), 0, -0.4, 0, s);
    glow(g, 'coin', 1.0, 0, 0, 0);
    g.userData.spin = s;
    return g;
  }

  /* signal gantry: width is the road width; the stop line sits at local z=0 */
  function signal(width) {
    var g = new T.Group(), hw = width / 2, pole = std('#7a7e84', { r: 0.4, m: 0.7 });
    var line = mesh(G('sl' + width, function () { var p = new T.PlaneGeometry(width, 0.45); p.rotateX(-Math.PI / 2); return p; }), std('#efede4', { r: 0.6 }), 0, 0.02, 0, g, true);
    var zt = tex.zebra().clone(); zt.needsUpdate = true; zt.repeat.set(width / 0.9, 1);
    mesh(G('zb' + width, function () { var p = new T.PlaneGeometry(width, 3.2); p.rotateX(-Math.PI / 2); return p; }), new T.MeshStandardMaterial({ map: zt, transparent: true, roughness: 0.6 }), 0, 0.018, -2.4, g, true);
    [-1, 1].forEach(function (s) { mesh(cylG(0.12, 0.14, 6.2, 10), pole, s * (hw + 1.3), 3.1, -0.3, g); });
    box(g, width + 2.8, 0.22, 0.22, pole, 0, 5.9, -0.3);
    [-hw + 1.2, hw - 1.2].forEach(function (x) {
      box(g, 0.46, 1.2, 0.32, std('#111317', { r: 0.5 }), x, 5.1, -0.3);
      ['red', 'amber', 'green'].forEach(function (c, i) {
        var y = 5.45 - i * 0.36, lamp = mesh(sphereG(0.13, 12, 8), LM.sig[c], x, y, -0.12, g, true);
        lamp.userData.noFade = true;
        box(g, 0.34, 0.04, 0.2, std('#111317', { r: 0.5 }), x, y + 0.17, -0.04);
        glow(g, c, 1.6, x, y, 0.05);
      });
    });
    line.receiveShadow = true;
    return g;
  }
  function finish(width, name) {
    var g = new T.Group(), hw = width / 2, pole = std('#d9d6cc', { r: 0.5 }), ct = tex.checker().clone(); ct.needsUpdate = true; ct.repeat.set(width / 6.4, 0.875);
    mesh(G('fl' + width, function () { var p = new T.PlaneGeometry(width, 1.4); p.rotateX(-Math.PI / 2); return p; }), new T.MeshStandardMaterial({ map: ct, roughness: 0.6 }), 0, 0.02, 0, g, true);
    [-1, 1].forEach(function (s) { mesh(cylG(0.16, 0.18, 6.4, 10), pole, s * (hw + 1.2), 3.2, 0, g); });
    var ban = new T.Mesh(G('ban' + width, function () { return new T.BoxGeometry(width + 2.6, 1.2, 0.2); }), [pole, pole, pole, pole, std('#ffffff', { r: 0.6, map: tex.banner(name) }), std('#ffffff', { r: 0.6, map: tex.banner(name) })]);
    ban.position.set(0, 6.0, 0); ban.castShadow = true; g.add(ban);
    for (var k = 0; k < 9; k++) { var x = -hw - 1 + k * (width + 2) / 8; mesh(sphereG(0.09, 8, 6), LM.lamp, x, 6.72, 0, g, true); glow(g, 'bulb', 0.9, x, 6.72, 0.1); }
    return g;
  }

  /* ---------- scenery. Local frame: x=0 is the outer edge of the pavement, -x points at the road, z runs along it ---------- */
  var UNIT = new T.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0);
  function facadeMat(kind, ci, floors, vr, lv) {
    var f = facade(kind, ci, floors, vr, lv), m = std('#ffffff', { r: kind === 'tech' ? 0.15 : lv === 2 ? 0.75 : lv === 0 ? 0.95 : 0.85, m: kind === 'tech' ? 0.6 : 0, map: f.map, emap: f.emap });
    if (f.base && !m.userData.phWall) {
      m.userData.phWall = true;
      photo(f.brick ? 'brick' : 'plaster', function (s) { f.clear(); setPhoto(m, s, f.brick ? { natural: true, ns: 1 } : { tint: f.base, ns: 0.7 }); });
    }
    return m;
  }
  function block(p, mats, sx, sy, sz, x, y, z) { var m = new T.Mesh(UNIT, mats); m.scale.set(sx, sy, sz); m.position.set(x, y || 0, z || 0); m.castShadow = m.receiveShadow = true; p.add(m); return m; }
  function tank(p, x, y, z) { mesh(cylG(0.55, 0.55, 1.0, 14), std('#1f2124', { r: 0.6 }), x, y + 0.5, z, p); mesh(cylG(0.2, 0.2, 0.15, 10), std('#1f2124', { r: 0.6 }), x, y + 1.07, z, p); }

  /* Blender buildings (tools/blender/buildings.py): which ones suit an area, by its level (0 old core .. 2 new) */
  var BLDG_BY_LV = { shop: [['bldg_shop', 0.7, 'bldg_tiled'], ['bldg_shop', 0.65, 'bldg_stilt'], ['bldg_glass', 0.45, 'bldg_stilt']], house: [['bldg_tiled', 0.55, 'bldg_stilt'], ['bldg_stilt', 0.6, 'bldg_tiled'], ['bldg_stilt', 0.85, 'bldg_glass']] };
  var bldgMats = {};
  function bldgReady() { var P = window.R3P; return !!(P && P.ready && P.has && P.has('bldg_shop')); }
  function glbBuilding(p, j, hv, h2v, front, kind) {
    var lv = level(j, Math.floor(h2v * 997) + (kind === 'shop' ? 0 : 7)), pick = BLDG_BY_LV[kind][lv], name = hsh(j * 61 + 5) < pick[1] ? pick[0] : pick[2];
    var ci = Math.floor(hsh(j * 3 + 1) * 7), col = (kind === 'shop' ? BCOLS : HOUSECS)[lv][ci], key = name + col + lv;
    var m = window.R3P.place(p, name, 0.3, 0, 0, 0); m.scale.set(1, 1, front / 6.1);
    var wall = bldgMats[key] || (bldgMats[key] = photoMat('plaster', col, lv === 2 ? 0.8 : 0.95));
    m.traverse(function (o) { if (o.isMesh) o.material = [].concat(o.material).map(function (mt) { return mt.name === 'Wall' ? wall : mt; }); if (o.isMesh && o.material.length === 1) o.material = o.material[0]; });
    if (name === 'bldg_shop' || name === 'bldg_glass') {              /* a real-looking name board on the signboard band */
      var si = Math.floor(hsh(j * 11 + 3) * 60), sg = new T.Mesh(G('sign' + front, function () { var q = new T.PlaneGeometry(front * 0.82, 0.62); q.rotateY(-Math.PI / 2); return q; }), std('#ffffff', { r: 0.6, map: tex.sign(si), e: '#ffffff', ei: 0 }));
      sg.material.emissiveMap = sg.material.map; sg.material.userData.sign = true; sg.position.set(0.3 - 0.2, name === 'bldg_shop' ? 3.37 : 2.88, 0); p.add(sg);
    }
  }
  function shop(p, j, hv, h2v, front) {
    if (bldgReady()) { glbBuilding(p, j, hv, h2v, front, 'shop'); return; }
    var floors = 2 + Math.floor(hv * 3), depth = 7 + h2v * 5, ht = floors * 3.2 + 0.4, ci = Math.floor(hsh(j * 3 + 1) * BCOL.length), vr = Math.floor(hsh(j * 5 + 2) * 6);
    var brick = vr === 5 && !!(PH && PH.brick);                     /* matches the brick facade variant */
    var lv = level(j, Math.floor(h2v * 997)), PAL = BCOLS[lv];
    var wall = brick ? photoMat('brick', lv === 0 ? '#8a5a48' : '#a3593f', 0.9, { natural: lv !== 0, ns: 1 }) : photoMat('plaster', PAL[ci], lv === 2 ? 0.8 : 0.95), fac = facadeMat('shop', ci, floors, vr, lv), roof = std('#7d7a72', { r: 0.95 });
    block(p, [wall, fac, roof, wall, wall, wall], depth, ht, front, 0.3, 0, 0);
    box(p, 0.5, 0.28, front + 0.1, std(lv === 2 ? '#f6f4ee' : shadeC(PAL[ci], -0.25), { r: 0.9 }), 0.2, ht + 0.02, 0);
    box(p, 0.2, 0.6, front, std('#5d564c', { r: 0.95 }), 0.22, 0.3, 0);
    var aw = box(p, 1.4, 0.06, front * 0.92, std(pick(AWNS[lv], hsh(j * 9)), { r: 0.8, side: true }), -0.35, 2.75, 0); aw.rotation.z = 0.28;
    var si = Math.floor(hsh(j * 11 + 3) * 60), sg = new T.Mesh(G('sign' + front, function () { var q = new T.PlaneGeometry(front * 0.82, 0.62); q.rotateY(-Math.PI / 2); return q; }), std('#ffffff', { r: 0.6, map: tex.sign(si), e: '#ffffff', ei: 0 }));
    sg.material.emissiveMap = sg.material.map; sg.material.userData.sign = true; sg.position.set(0.24, 3.3, 0); p.add(sg);
    if (hsh(j * 13) < 0.65) tank(p, 0.3 + depth * 0.6, ht, (hsh(j * 17) - 0.5) * front * 0.5);
    if (vr % 3 === 0 && window.R3P && window.R3P.ready) {           /* the shutter-front variant gets real roller shutters (Poly Haven, CC0) */
      var nsh = Math.max(1, Math.floor(front * 0.86 / 1.12)), shw = front * 0.86 / nsh;
      for (var si2 = 0; si2 < nsh; si2++) { var sh = window.R3P.place(p, 'rollershutter_door', 0.3, 0.02, (si2 + 0.5) * shw - front * 0.43, Math.PI / 2); if (sh) sh.scale.set(shw / 1.08, 1.05, 1); }
    }
    var rz = (hsh(j * 43) - 0.5) * front * 0.4, rm = std(shadeC(PAL[ci], -0.1), { r: 0.95 });
    if (hsh(j * 47) < 0.55) { box(p, 2.6, 2.4, 2.4, rm, 0.3 + depth * 0.35, ht + 1.2, rz); box(p, 0.06, 1.9, 0.9, std('#4a4f57', { r: 0.6, m: 0.4 }), 0.3 + depth * 0.35 - 1.31, ht + 0.95, rz); }
    if (hsh(j * 53) < 0.3) {                                     /* columns with rebar sticking up, waiting for the next floor */
      var reb = std('#5b4636', { r: 0.7, m: 0.5 }), cx0 = 0.6, cx1 = 0.3 + depth - 0.4, cz = front * 0.42;
      [[cx0, -cz], [cx0, cz], [cx1, -cz], [cx1, cz]].forEach(function (c) {
        box(p, 0.35, 0.5, 0.35, rm, c[0], ht + 0.25, c[1]);
        for (var r = 0; r < 4; r++) mesh(cylG(0.012, 0.012, 1.3, 4), reb, c[0] + (r & 1 ? 0.1 : -0.1), ht + 1.15, c[1] + (r & 2 ? 0.1 : -0.1), p, true);
      });
    }
    if (hsh(j * 59) < 0.4) {                                     /* a DTH dish on the parapet */
      var dz = (hsh(j * 61) - 0.5) * front * 0.7, dm = std('#e9e9e4', { r: 0.5 });
      var dish = mesh(G('dthDish', function () { var q = new T.SphereGeometry(0.33, 12, 6, 0, Math.PI * 2, 0, 0.9); q.rotateZ(Math.PI / 2); return q; }), dm, 0.9, ht + 0.75, dz, p);
      dish.rotation.y = 0.4; mesh(cylG(0.025, 0.025, 0.6, 6), dm, 1.0, ht + 0.3, dz, p, true);
    }
    if (hsh(j * 19) < 0.3) box(p, 0.05, 1.2, front * 0.9, std('#2a2c30', { r: 0.6 }), 0.32, ht - 1.1, 0);
    var rail = std('#3a3d42', { r: 0.5, m: 0.6 }), acm = std('#d9dcd6', { r: 0.6 });
    for (var f = 1; f < floors; f++) {
      if (hsh(j * 31 + f) < 0.55) { box(p, 0.9, 0.12, front * 0.55, std('#cfc8ba', { r: 0.9 }), -0.15, f * 3.2 + 0.05, (hsh(j + f) - 0.5) * 1.2); box(p, 0.05, 0.9, front * 0.55, rail, -0.58, f * 3.2 + 0.55, (hsh(j + f) - 0.5) * 1.2); }
      if (hsh(j * 37 + f) < 0.6) box(p, 0.45, 0.55, 0.8, acm, 0.05, f * 3.2 + 2.2, (hsh(j * 41 + f) - 0.5) * front * 0.7);
    }
  }
  /* Real storefronts: a 1-3 floor building whose ground floor is fitted out for its trade, with the business's own
     name on its board (names come from OpenStreetMap, drawn as canvas text) and the trade in English and Kannada.
     k: p pub / restobar, b bakery, r restaurant, c cafe, f darshini, w wine shop, m pharmacy, o mobiles, g grocery,
     j jewellers, x clothes, s salon, h hardware, e opticals. Returns a function that frees the sign texture. */
  var STORE = {
    p: { bg: '#161616', fg: '#f6c445', tag: 'PUB · RESTOBAR', kn: 'ಬಾರ್ ಮತ್ತು ರೆಸ್ಟೋರೆಂಟ್', wall: '#3b2f2a' },
    b: { bg: '#c0392b', fg: '#fff3d6', tag: 'BAKERY · SWEETS', kn: 'ಬೇಕರಿ', wall: '#f1e3c8' },
    r: { bg: '#7b1d1d', fg: '#ffe08a', tag: 'RESTAURANT', kn: 'ಹೋಟೆಲ್', wall: '#efe6d6' },
    c: { bg: '#3b2a1f', fg: '#f2e2c4', tag: 'CAFE · COFFEE', kn: 'ಕಾಫಿ', wall: '#e9dfcc' },
    f: { bg: '#f2b705', fg: '#1b1b1d', tag: 'DARSHINI · TIFFINS', kn: 'ದರ್ಶಿನಿ', wall: '#f3ecd9' },
    w: { bg: '#5a1a2b', fg: '#ffffff', tag: 'WINES', kn: 'ವೈನ್ಸ್', wall: '#d9d3c7' },
    m: { bg: '#1e7b4f', fg: '#ffffff', tag: 'PHARMACY · MEDICALS', kn: 'ಔಷಧಾಲಯ', wall: '#f2f2ee' },
    o: { bg: '#1f5fa8', fg: '#ffffff', tag: 'MOBILES · ACCESSORIES', kn: 'ಮೊಬೈಲ್ಸ್', wall: '#e6e8ec' },
    g: { bg: '#e8742a', fg: '#ffffff', tag: 'SUPERMARKET · PROVISIONS', kn: 'ದಿನಸಿ', wall: '#efe9dc' },
    j: { bg: '#6b4a12', fg: '#ffd56b', tag: 'JEWELLERS', kn: 'ಆಭರಣ', wall: '#f4ecd6' },
    x: { bg: '#6b2d7a', fg: '#ffffff', tag: 'TEXTILES · FASHION', kn: 'ಬಟ್ಟೆ ಅಂಗಡಿ', wall: '#efe5ee' },
    s: { bg: '#d6336c', fg: '#ffffff', tag: 'SALON · SPA', kn: 'ಸಲೂನ್', wall: '#f6eef2' },
    h: { bg: '#2c3e50', fg: '#ffd23f', tag: 'HARDWARE · PAINTS', kn: 'ಹಾರ್ಡ್‌ವೇರ್', wall: '#dcd6cb' },
    e: { bg: '#0f6b8f', fg: '#ffffff', tag: 'OPTICALS', kn: 'ಕನ್ನಡಕ', wall: '#eaf1f4' }
  };
  /* typical names for storefronts where the map has no named business */
  var STORE_NAMES = { p: ['Hops & Barrel', 'The Tap Room', 'Down Town Bar'], b: ['Iyengar Bakery', 'Sri Lakshmi Bakery', 'Hot Bake Iyengars'], r: ['Hotel Annapoorna', 'Andhra Meals Hotel', 'Nati Military Hotel'],
    c: ['Filter Kaapi Corner', 'Chai Katte'], f: ['Sri Raghavendra Darshini', 'Udupi Upahara', 'Brahmin Tiffin Centre'], w: ['Lakshmi Wines', 'Sri Durga Wines'],
    m: ['Sri Sai Medicals', 'Janatha Medicals'], o: ['Bharath Mobiles', 'Sri Venkateshwara Mobiles'], g: ['Sri Ganesh Provisions', 'Daily Fresh Mart'], j: ['Lalitha Jewellers'], x: ['Mysore Silks', 'Roopa Fashions'], s: ['Style Zone Salon'], h: ['Sri Durga Hardware'], e: ['Vision Opticals'] };
  function storeSign(S, name) {
    return canvasTex(512, 128, function (g) {
      g.fillStyle = S.bg; g.fillRect(0, 0, 512, 128);
      g.strokeStyle = S.fg; g.globalAlpha = 0.6; g.lineWidth = 4; g.strokeRect(6, 6, 500, 116); g.globalAlpha = 1;
      g.fillStyle = S.fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '800 ' + (name.length > 20 ? 40 : 52) + 'px "DM Sans", system-ui, sans-serif'; g.fillText(name.toUpperCase(), 256, 48, 480);
      g.font = '700 22px "DM Sans", system-ui, sans-serif'; g.fillText(S.tag, 150, 102, 260);
      g.font = '700 24px ' + KNF; g.fillText(S.kn, 384, 102, 220);
    });
  }
  function store(p, k, name, j, hv, h2v, front) {
    var S = STORE[k] || STORE.r, nm = String(name || pick(STORE_NAMES[k] || STORE_NAMES.r, hv)).slice(0, 34);
    var floors = 1 + Math.floor(hv * 3), depth = 7 + h2v * 3, ht = floors * 3.2 + 0.4, ci = Math.floor(hsh(j * 3 + 1) * BCOL.length), i;
    var brickF = k === 'p' && PH && PH.brick;
    var lv = level(j, Math.floor(h2v * 997) + 3), swall = lv === 0 ? '#' + new T.Color(S.wall).lerp(new T.Color('#8f8676'), 0.4).getHexString() : S.wall;
    var wall = brickF ? photoMat('brick', '#8f4a33', 0.9, { natural: true, ns: 1 }) : photoMat('plaster', swall, 0.9);
    var fac = floors > 1 ? facadeMat('shop', ci, floors, Math.floor(hsh(j * 5 + 2) * 5), lv) : wall, roof = std('#7d7a72', { r: 0.95 });
    block(p, [wall, fac, roof, wall, wall, wall], depth, ht, front, 0.3, 0, 0);
    /* the open shop front: lit interior, then the fittings for the trade */
    var inner = std(k === 'p' ? '#3a2412' : '#f6e3b8', { r: 0.8, e: k === 'p' ? '#ffb347' : '#fff1cf', ei: k === 'p' ? 0.6 : 0.35 });
    box(p, 0.06, 2.4, front * 0.84, inner, 0.27, 1.3, 0);
    var trim = std(S.bg, { r: 0.7 });
    box(p, 0.3, 0.2, front + 0.05, trim, 0.2, 2.62, 0);
    if (k === 'b' || k === 'c' || k === 'j' || k === 'o' || k === 'x' || k === 'e' || k === 's' || k === 'g') {       /* glass display cases */
      var gl = std('#cfe8ee', { r: 0.1, m: 0.2 }); gl.transparent = true; gl.opacity = 0.35;
      box(p, 0.9, 1.0, front * 0.7, std('#8a6a3e', { r: 0.8 }), -0.05, 0.5, 0); box(p, 0.88, 0.5, front * 0.7, gl, -0.05, 1.25, 0);
      if (k === 'b') for (i = 0; i < 6; i++) mesh(sphereG(0.09, 8, 6), std(['#d9a05b', '#f2d1a1', '#b5651d'][i % 3], { r: 0.7 }), -0.05, 1.12, (i - 2.5) * front * 0.1, p, true);
    } else if (k === 'f') {                                                         /* darshini: stand-up counter, steel tumblers */
      box(p, 0.7, 1.05, front * 0.6, std('#c9c3b5', { r: 0.6, m: 0.3 }), -0.2, 0.53, 0);
      for (i = 0; i < 5; i++) mesh(cylG(0.04, 0.035, 0.1, 8), std('#d9dce0', { r: 0.25, m: 0.9 }), -0.25, 1.11, (i - 2) * 0.35, p, true);
    } else if (k === 'w') {                                                         /* wine shop: the barred counter */
      var bar = std('#2b2d31', { r: 0.5, m: 0.6 });
      box(p, 0.1, 2.3, front * 0.6, std('#4a2a1f', { r: 0.8 }), 0.2, 1.15, 0);
      for (i = 0; i < 9; i++) box(p, 0.04, 2.0, 0.04, bar, 0.12, 1.2, (i - 4) * front * 0.07);
      box(p, 0.5, 0.08, front * 0.6, bar, -0.05, 1.0, 0);
    } else if (k === 'm') {                                                         /* pharmacy: lit green cross */
      var cm = std('#2ecc71', { r: 0.5, e: '#2ecc71', ei: 0.9 });
      box(p, 0.12, 0.9, 0.3, cm, -0.25, 3.6, front * 0.38); box(p, 0.12, 0.3, 0.9, cm, -0.25, 3.6, front * 0.38);
    } else if (k === 'p' || k === 'r') {                                            /* pub / restaurant: tables out front */
      for (i = 0; i < 2; i++) { mesh(cylG(0.32, 0.32, 0.05, 12), std('#3a2f28', { r: 0.6 }), -0.9, k === 'p' ? 1.05 : 0.75, (i - 0.5) * front * 0.45, p); mesh(cylG(0.04, 0.04, k === 'p' ? 1.05 : 0.75, 6), std('#2b2d31', { r: 0.5, m: 0.6 }), -0.9, k === 'p' ? 0.52 : 0.37, (i - 0.5) * front * 0.45, p, true); }
    }
    if (k === 'p') for (i = 0; i < 10; i++) mesh(sphereG(0.05, 6, 4), std('#ffd27a', { r: 0.4, e: '#ffd27a', ei: 1.2 }), -0.2, 3.05 + Math.sin(i * 0.9) * 0.08, (i - 4.5) * front * 0.09, p, true);
    if (k === 'b' || k === 'r' || k === 'f' || k === 'g') { var aw = box(p, 1.3, 0.06, front * 0.9, std(pick(AWN, hsh(j * 9)), { r: 0.8, side: true }), -0.35, 2.75, 0); aw.rotation.z = 0.28; }
    /* the board with the real name, lit at night */
    var tx = storeSign(S, nm), sm = std('#ffffff', { r: 0.6, map: tx, e: '#ffffff', ei: 0 });
    sm.emissiveMap = tx; sm.userData.sign = true;
    var sg = new T.Mesh(G('stSign' + front, function () { var q = new T.PlaneGeometry(front * 0.9, front * 0.9 / 4); q.rotateY(-Math.PI / 2); return q; }), sm);
    sg.position.set(0.18, 2.75 + front * 0.9 / 8 + 0.35, 0); p.add(sg);
    if (hsh(j * 13) < 0.6) tank(p, 0.3 + depth * 0.6, ht, (hsh(j * 17) - 0.5) * front * 0.5);
    return function () { tx.dispose(); sm.dispose(); };
  }
  /* What fills the gaps between buildings: a compound wall with a gate, a tree, or an empty plot with a "site for sale"
     board; Bengaluru's streets are rarely an unbroken wall of buildings. */
  function plotFill(p, j, z0, len, empty) {
    if (len < 0.8) return;
    var wall = std(pick(['#d8d1c2', '#c9c1b0', '#e2d9c6', '#b9b2a2'], hsh(j * 151)), { r: 0.95 }), r = hsh(j * 157);
    box(p, 0.22, 1.2, len, wall, 0.4, 0.6, z0);
    if (empty) {
      mesh(G('plotDirt' + Math.round(len * 10), function () { var q = new T.PlaneGeometry(6, len); q.rotateX(-Math.PI / 2); return q; }), std('#8c7a5b', { r: 1 }), 3.6, 0.03, z0, p, true);
      if (r < 0.5) {
        var bt = TX('saleBoard', function () { return canvasTex(256, 128, function (g) { g.fillStyle = '#f4f1e6'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#b3262c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 30px "DM Sans", sans-serif'; g.fillText('SITE FOR SALE', 128, 44, 240); g.font = '700 26px ' + KNF; g.fillText('ಮಾರಾಟಕ್ಕೆ', 128, 92, 240); }); });
        var sb = new T.Mesh(G('saleB', function () { var q = new T.PlaneGeometry(1.6, 0.8); q.rotateY(-Math.PI / 2); return q; }), std('#ffffff', { r: 0.7, map: bt })); sb.position.set(1.2, 1.9, z0); p.add(sb);
        box(p, 0.06, 1.6, 0.06, std('#6b5d4a', { r: 0.8 }), 1.24, 0.8, z0);
      }
      bush(p, 2.5 + r * 3, z0 + (r - 0.5) * len * 0.5, r);
    } else {
      if (len > 2.2) box(p, 0.12, 1.4, Math.min(2.4, len * 0.5), std('#2b2d31', { r: 0.45, m: 0.6 }), 0.42, 0.7, z0);   /* gate */
      if (r > 0.55) tree(p, 2.2, z0, r, false);
    }
  }
  /* The untidy side of Bengaluru, for industrial yards, construction sites and railway land: half-built RCC frames with
     rebar and a green safety net, unplastered brick houses with blue tarpaulin roofs, and tin-sheet sheds behind broken
     compound walls. */
  function rough(p, j, hv, h2v, front) {
    var v = Math.floor(hsh(j * 89 + 5) * 3), depth = 7 + h2v * 4, cz = front * 0.42, i;
    var conc = std('#9d988e', { r: 0.95 }), reb = std('#5b4636', { r: 0.7, m: 0.5 });
    var brick = PH && PH.brick ? photoMat('brick', '#a3593f', 0.9, { natural: true, ns: 1 }) : std('#a0573c', { r: 0.95 });
    if (v === 0) {                                                     /* half-built frame, waiting for walls */
      var fl = 2 + Math.floor(hv * 2), H3 = fl * 3.1, xs = [0.6, 0.3 + depth / 2, depth];
      for (i = 0; i <= fl; i++) box(p, depth, 0.22, front * 0.92, conc, 0.3 + depth / 2, i * 3.1 + 0.11, 0);
      xs.forEach(function (x) { [-cz, cz].forEach(function (z) {
        box(p, 0.3, H3, 0.3, conc, x, H3 / 2, z);
        for (var r = 0; r < 4; r++) mesh(cylG(0.012, 0.012, 1.2, 4), reb, x + (r & 1 ? 0.08 : -0.08), H3 + 0.7, z + (r & 2 ? 0.08 : -0.08), p, true);
      }); });
      box(p, 0.25, 2.9, front * 0.9, brick, 0.5, 1.56, 0);
      box(p, 0.04, H3 * 0.8, front * 0.55, std('#2f6b3a', { r: 0.9, side: true }), 0.25, H3 * 0.55, front * 0.18);
      mesh(G('sandPile', function () { return new T.ConeGeometry(1.3, 0.9, 10); }), std('#c9b48a', { r: 1 }), 1.6, 0.45, -cz * 0.5, p);
    } else if (v === 1) {                                              /* unplastered brick, tarpaulin on the roof */
      var ht = (1 + Math.floor(hv * 2)) * 3.1;
      box(p, depth, ht, front * 0.86, brick, 0.3 + depth / 2, ht / 2, 0);
      var tp = box(p, depth * 0.85, 0.06, front * 0.8, std(hv > 0.5 ? '#2f6fb3' : '#c46a2a', { r: 0.6, side: true }), 0.3 + depth / 2, ht + 0.5, 0); tp.rotation.z = 0.12;
      for (i = 0; i < 3; i++) box(p, 0.08, 1.2, 0.9, std('#25282c', { r: 0.6 }), 0.27, ht - 1.7 - (i % 2) * 1.6, (i - 1) * front * 0.28);
      box(p, 0.06, 1.6, 1.6, std('#a7a49d', { r: 0.95 }), 0.27, 1.4, front * 0.2);   /* cement patch */
      tank(p, 0.3 + depth * 0.6, ht, -front * 0.2);
    } else {                                                           /* tin sheds and scrap behind a broken wall */
      var tin = std('#8c9195', { r: 0.55, m: 0.55, map: tex.tin() }), rust = std('#8a4b2a', { r: 0.9 });
      box(p, depth, 3.6, front * 0.8, tin, 0.3 + depth / 2 + 1.5, 1.8, 0);
      box(p, depth + 0.4, 0.08, front * 0.84, rust, 0.3 + depth / 2 + 1.5, 3.7, 0);
      var wall = std('#b9b2a2', { r: 0.95 });
      [[-0.42, 0.3], [-0.05, 0.35], [0.32, 0.2]].forEach(function (q) { box(p, 0.25, 1.8 - Math.abs(q[0]) * 0.8, front * q[1], wall, 0.45, 0.8, q[0] * front); });
      for (i = 0; i < 5; i++) { var sb = box(p, 0.5 + hsh(j + i) * 0.8, 0.4 + hsh(j * 3 + i) * 0.6, 0.6, i % 2 ? rust : std('#4d5257', { r: 0.8 }), 1.4 + hsh(j * 7 + i) * 2, 0.3, (hsh(j * 11 + i) - 0.5) * front * 0.7); sb.rotation.y = hsh(j * 13 + i) * 3; }
    }
  }
  /* rubbish dumped at the kerb (on the pavement, 0.16 m kerb): black bags, a torn sack and a broken crate */
  function rubbish(p, r) {
    var bag = std('#1f2124', { r: 0.4 }), z = (r - 0.5) * 4;
    for (var i = 0; i < 5; i++) mesh(sphereG(0.22 + hsh(i * 7 + r * 99) * 0.12, 8, 6), i === 2 ? std('#e9e4d6', { r: 0.9 }) : bag, -0.5 - hsh(i * 3 + r * 50) * 0.5, 0.34, z + (i - 2) * 0.33, p);
    var cr = box(p, 0.5, 0.35, 0.4, std('#8a6a3e', { r: 0.9 }), -0.9, 0.34, z + 1); cr.rotation.y = 0.5;
  }
  function tech(p, j, hv, h2v, front) {
    var ht = 18 + h2v * 26, vr = Math.floor(hsh(j * 7) * 4), fac = facadeMat('tech', 0, 10, vr), roof = std('#5f6670', { r: 0.8 });
    block(p, [fac, fac, roof, roof, fac, fac], 14, ht, front, 3.2, 0, 0);
    block(p, [GLASS, GLASS, roof, roof, GLASS, GLASS], 15, 4.2, front + 0.6, 2.7, 0, 0);
    box(p, 0.4, 0.4, front * 0.8, std('#e5e8ec', { r: 0.4, m: 0.3 }), 2.6, 4.4, 0);
    mesh(cylG(0.05, 0.05, 3.5, 6), std('#9aa0a8', { r: 0.4 }), 10, ht + 1.75, 0, p);
  }
  function house(p, j, hv, h2v, front) {
    if (bldgReady()) { glbBuilding(p, j, hv, h2v, front, 'house'); if (hsh(j * 23) < 0.35) palm(p, -0.2, front * 0.36, hsh(j * 29)); return; }
    var lv = level(j, Math.floor(h2v * 997) + 7), floors = hv > 0.45 ? 2 : 1, ci = Math.floor(hsh(j * 3 + 7) * 7), ht = floors * 3.2, fac = facadeMat('house', ci, floors, Math.floor(hv * 3), lv), wall = photoMat('plaster', HOUSECS[lv][ci], lv === 2 ? 0.8 : 0.95);
    var cw = photoMat('plaster', lv === 0 ? '#b3ab9a' : lv === 2 ? '#f2efe8' : '#d8d1c2', 0.95);
    box(p, 0.22, 1.3, front * 0.36, cw, 0.4, 0.65, -front * 0.31); box(p, 0.22, 1.3, front * 0.36, cw, 0.4, 0.65, front * 0.31);
    box(p, 0.12, 1.1, front * 0.25, std('#2b2d31', { r: 0.4, m: 0.6 }), 0.4, 0.55, 0);
    block(p, [wall, fac, std('#b7b1a6', { r: 0.95 }), wall, wall, wall], 8, ht, front * 0.86, 2.6, 0, 0);
    if (h2v > 0.55) {
      var rf = mesh(G('hroof' + front, function () { var c = new T.CylinderGeometry(0.01, 5.4, 2.0, 4, 1); c.rotateY(Math.PI / 4); c.scale(1.08, 1, front * 0.13); return c; }), std(pick(ROOFC, hv), { r: 0.85, flat: true }), 6.6, ht + 1.0, 0, p);
      rf.castShadow = true;
    } else { box(p, 8.2, 0.5, front * 0.88, wall, 6.6, ht + 0.25, 0); tank(p, 7.5, ht + 0.5, front * 0.2); }
    if (hsh(j * 23) < 0.5) palm(p, 1.6, 0, front * 0.3, hsh(j * 29));
  }
  function tree(p, x, z, v, flowers) {
    /* rain tree / gulmohar: trunk, three spreading limbs, a wide flat umbrella of lumpy clumps */
    var g = new T.Group(), s = 0.8 + v * 0.6; g.position.set(x, 0, z); g.scale.setScalar(s); g.rotation.y = v * 6; p.add(g);
    var bk = barkMat(); mesh(cylG(0.22, 0.34, 3.6, 8), bk, 0, 1.8, 0, g);
    for (var l = 0; l < 3; l++) {
      var lb = mesh(cylG(0.09, 0.16, 2.4, 6), bk, 0, 0, 0, g), la = l * 2.1 + v * 2;
      lb.position.set(Math.cos(la) * 0.75, 4.0, Math.sin(la) * 0.75); lb.rotation.set(0, -la, 0.8, 'YXZ');
    }
    var greens = ['#4f8a43', '#3f7a3a', '#5e9a4c', '#477f3c'];
    var lumpy = G('canopyLumpy', function () {
      var q = new T.IcosahedronGeometry(1, 1), ps = q.attributes.position;
      for (var i = 0; i < ps.count; i++) { var j = 0.8 + 0.32 * hsh(Math.round(ps.getX(i) * 13 + ps.getY(i) * 7 + ps.getZ(i) * 5) + 3); ps.setXYZ(i, ps.getX(i) * j, ps.getY(i) * j, ps.getZ(i) * j); }
      q.computeVertexNormals(); return q;
    });
    for (var k = 0; k < 7; k++) {
      var a = k * 0.9 + v * 3, r = k ? 1.75 : 2.3, rad = k ? 2.2 : 0, c = flowers && k % 2 ? '#d8452b' : greens[k % 4];
      var m = mesh(lumpy, std(c, { r: 0.9, flat: true }), Math.cos(a) * rad, 5.0 + (k ? (k % 3) * 0.35 : 0.55), Math.sin(a) * rad, g);
      m.scale.set(r, r * 0.55, r);
    }
  }
  function palm(p, x, z, v) {
    var P = window.R3P;
    if (P && P.ready && P.has && P.has('palm')) { P.place(p, 'palm', x, 0, z, v * 6.28, 0.75 + v * 0.45); return; }   /* the Blender coconut palm */
    var g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = v * 6; p.add(g);
    var tm = std('#7a6248', { r: 0.95, flat: true }), lean = 0.12 + v * 0.1, px = 0, py = 0;
    for (var k = 0; k < 5; k++) { var seg = mesh(cylG(0.15, 0.19, 1.6, 7), tm, px, py + 0.8, 0, g); seg.rotation.z = -lean * (k + 1) * 0.3; px += Math.sin(lean * (k + 1) * 0.3) * 1.6; py += 1.55; }
    var lf = std('#4a8a3a', { r: 0.85, side: true, flat: true });
    for (k = 0; k < 8; k++) {
      var q = new T.Group(); q.position.set(px, py, 0); q.rotation.y = k * Math.PI / 4; g.add(q);
      var leaf = mesh(G('leaf', function () { var b = new T.PlaneGeometry(2.6, 0.5, 3, 1); b.translate(1.3, 0, 0); b.rotateX(-Math.PI / 2); return b; }), lf, 0, 0, 0, q); leaf.rotation.z = -0.45 - (k % 2) * 0.2;
    }
    mesh(sphereG(0.32, 8, 6), std('#6a7a2a', { r: 0.8 }), px, py - 0.25, 0, g);
  }
  function bush(p, x, z, v) {
    var c = ['#4f8a43', '#5e9a4c', '#3f7a3a'][Math.floor(v * 3) % 3];
    for (var k = 0; k < 3; k++) { var m = mesh(G('canopy', function () { return new T.IcosahedronGeometry(1, 1); }), std(c, { r: 0.9, flat: true }), x + (k - 1) * 0.7, 0.45, z + (k % 2) * 0.4, p); m.scale.set(0.7, 0.55, 0.7); }
  }
  function lamp(p, x, z) {
    var pole = std('#6f747b', { r: 0.45, m: 0.6 });
    mesh(cylG(0.07, 0.11, 7.6, 8), pole, x, 3.8, z, p);
    box(p, 1.9, 0.08, 0.08, pole, x - 0.9, 7.55, z);
    box(p, 0.62, 0.14, 0.3, pole, x - 1.85, 7.5, z);
    mesh(G('lampb', function () { var q = new T.PlaneGeometry(0.5, 0.22); q.rotateX(Math.PI / 2); return q; }), LM.lamp, x - 1.85, 7.42, z, p, true);
    glow(p, 'lamp', 1.5, x - 1.85, 7.3, z);
    var cm = std('#141414', { r: 0.8 });
    [6.4, 6.0, 5.5].forEach(function (h, k) {
      var c = new T.Mesh(G('cable' + k, function () {
        var span = 11.2, pts = [];
        for (var i = 0; i <= 10; i++) { var t = i / 10; pts.push(new T.Vector3((k - 1) * 0.12, -Math.sin(t * Math.PI) * (0.5 + k * 0.15), t * span)); }
        return new T.TubeGeometry(new T.CatmullRomCurve3(pts), 10, 0.018, 3, false);
      }), cm);
      c.position.set(x + 0.05, h, z); c.castShadow = false; p.add(c);
    });
  }
  function chevron(p, x, z, right) {
    var pole = std('#e8e8e8', { r: 0.6 });
    mesh(cylG(0.04, 0.04, 1.2, 6), pole, x, 0.6, z - 0.6, p); mesh(cylG(0.04, 0.04, 1.2, 6), pole, x, 0.6, z + 0.6, p);
    var b = new T.Mesh(G('chev', function () { var q = new T.PlaneGeometry(1.6, 0.8); q.rotateY(-Math.PI / 2); return q; }), std('#ffffff', { r: 0.5, map: tex.chevron(right), e: '#ffffff', ei: 0.05 }));
    b.position.set(x - 0.03, 1.5, z); p.add(b);
  }
  function metro(p, span, drop) {
    var con = std('#bdb7ab', { r: 0.9 }), ph = 9.5 + (drop || 0), py = (9.5 - (drop || 0)) / 2;
    mesh(cylG(0.85, 0.95, ph, 14), con, 1.6, py, 0, p); mesh(cylG(0.85, 0.95, ph, 14), con, -span - 1.6, py, 0, p);
    box(p, 3.2, 1.2, 4.6, con, 1.6, 9.9, 0); box(p, 3.2, 1.2, 4.6, con, -span - 1.6, 9.9, 0);
    var deck = box(p, span + 7, 1.7, 4.2, con, -span / 2, 11.3, 0);
    box(p, span + 7, 0.9, 0.18, con, -span / 2, 12.6, 2.0); box(p, span + 7, 0.9, 0.18, con, -span / 2, 12.6, -2.0);
    box(p, span + 7, 0.16, 4.25, std('#6b2d7a', { r: 0.6 }), -span / 2, 10.55, 0);           /* purple line stripe */
    deck.castShadow = true;
  }

  function shadeC(hex, k) { return '#' + new T.Color(hex).multiplyScalar(1 + k).getHexString(); }
  /* people walking on the pavement: legs and arms swing, about a third wear sarees */
  var CLOTH = ['#c0392b', '#e67e22', '#f1c40f', '#16a085', '#2980b9', '#8e44ad', '#d35400', '#e84393', '#2c3e50', '#ecf0f1', '#7f8c8d', '#27ae60', '#b03060'];
  function pedestrian(seed) {
    var g = new T.Group(), r = function (k) { return hsh(Math.floor(seed * 99991) + k * 131); };
    /* height in 5 cm steps: limb and torso geometry is cached by size, so a continuous height grew the cache without bound */
    var saree = r(1) < 0.35, c1 = pick(CLOTH, r(2)), c2 = pick(CLOTH, r(3)), h = 1.55 + Math.floor(r(5) * 6) * 0.05, legs = [], arms = [];
    var legM = std(saree ? c1 : r(6) < 0.5 ? '#2c2f36' : '#4a4f5a', { r: 0.85 }), top = std(c1, { r: 0.85 }), sk = std(pick(SKIN, r(4)), { r: 0.8 });
    [-1, 1].forEach(function (s) { legs.push(limb(g, 0.12, h * 0.5, 0.13, legM, s * 0.09, h * 0.52, 0, 0)); arms.push(limb(g, 0.09, h * 0.36, 0.1, saree ? sk : top, s * 0.24, h * 0.84, 0, 0)); });
    mesh(rboxG(0.38, h * 0.34, 0.22, 0.05), top, 0, h * 0.7, 0, g);
    if (saree) { mesh(G('saree', function () { return new T.CylinderGeometry(0.17, 0.28, 0.95, 10); }), top, 0, 0.5, 0, g); var dr = box(g, 0.07, h * 0.36, 0.26, std(c2, { r: 0.8 }), 0.12, h * 0.72, 0); dr.rotation.z = 0.35; }
    mesh(sphereG(0.105, 10, 8), sk, 0, h * 0.93, 0, g);
    mesh(G('hairP', function () { return new T.SphereGeometry(0.11, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.35); }), std('#151210', { r: 0.9 }), 0, h * 0.945, 0.01, g, true);
    g.userData.legs = legs; g.userData.arms = arms;
    return g;
  }

  /* ---------- real landmarks from OpenStreetMap ---------- */
  function nameTex(text, bg, fg, arrow, kn) {
    return TX('nt' + text + bg + (arrow || '') + (kn || ''), function () {
      return canvasTex(512, 128, function (g) {
        g.fillStyle = bg; g.fillRect(0, 0, 512, 128); g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(8, 8, 496, 112);
        g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 46px "DM Sans", system-ui, sans-serif';
        if (kn) { g.font = '700 38px ' + KNF; g.fillText(kn, arrow ? 230 : 256, 40, arrow ? 400 : 470); g.font = '700 32px "DM Sans", system-ui, sans-serif'; g.fillText(text, arrow ? 230 : 256, 92, arrow ? 400 : 470); }
        else g.fillText(text, arrow ? 230 : 256, 66, arrow ? 400 : 470);
        if (arrow) { g.font = '700 64px system-ui, sans-serif'; g.fillText(arrow, 462, 64); }
      });
    });
  }
  function board(p, text, bg, fg, w, h, x, y, z, arrow, lit, kn) {
    var m = std('#ffffff', { r: 0.5, map: nameTex(text, bg, fg, arrow, kn), e: lit ? '#ffffff' : null, ei: 0 });
    if (lit) { m.emissiveMap = m.map; m.userData.sign = true; }
    m.userData.nt = 'nt' + text + bg + (arrow || '') + (kn || '');
    var q = new T.Mesh(G('board' + w + 'x' + h, function () { var pl = new T.PlaneGeometry(w, h); pl.rotateY(-Math.PI / 2); return pl; }), m);
    q.position.set(x, y, z); p.add(q); return q;
  }
  /* name boards are keyed by each landmark's own name, so the engine releases them when a landmark leaves the street */
  function dropNames(o) {
    o.traverse(function (q) {
      var m = q.material, k, t;
      if (!m || !m.userData || !m.userData.nt) return;
      t = m.map; if (texCache[m.userData.nt] === t) delete texCache[m.userData.nt];
      for (k in matCache) if (matCache[k] === m) delete matCache[k];
      if (t) t.dispose(); m.dispose();
    });
  }
  function roadSign(p, name, side, z, kn) {
    var pole = std('#8a8f96', { r: 0.4, m: 0.7 });
    mesh(cylG(0.06, 0.06, 4.2, 6), pole, -2.2, 2.1, z - 1.2, p); mesh(cylG(0.06, 0.06, 4.2, 6), pole, -2.2, 2.1, z + 1.2, p);
    board(p, name, '#1e6b3c', '#ffffff', 3.2, kn ? 1.25 : 0.95, -2.26, kn ? 3.85 : 3.7, z, side > 0 ? '\u2192' : '\u2190', true, kn);
  }
  var LM_KIND = {
    temple: function (p) {
      var stone = std('#e8dcc0', { r: 0.85 }), cols = [std('#d9a441', { r: 0.7 }), std('#b5452c', { r: 0.7 }), stone, std('#3f7f8c', { r: 0.7 })];
      box(p, 0.4, 1.8, 18, std('#d8cfbf', { r: 0.9 }), 0.6, 0.9, 0); block(p, stone, 5, 4.2, 8, 4, 0, 0);
      for (var t = 0; t < 6; t++) block(p, cols[t % 4], 4.4 - t * 0.6, 1.7, 7.6 - t * 1.05, 4.3 + t * 0.3, 4.2 + t * 1.7, 0);
      var top = 4.2 + 6 * 1.7, gold = std('#e0b04a', { r: 0.3, m: 0.9 });
      mesh(G('tbarrel', function () { var c = new T.CylinderGeometry(0.7, 0.7, 2.2, 10); c.rotateX(Math.PI / 2); return c; }), cols[1], 6.2, top + 0.5, 0, p);
      [-0.8, 0, 0.8].forEach(function (zz) { mesh(G('kal', function () { return new T.ConeGeometry(0.16, 0.7, 8); }), gold, 6.2, top + 1.5, zz, p); });
      block(p, stone, 8, 4, 11, 10, 0, 0); return 10;
    },
    mosque: function (p) {
      var w = std('#f1efe8', { r: 0.8 }), gr = std('#2e7d5b', { r: 0.5, m: 0.2 });
      block(p, w, 11, 6, 13, 4, 0, 0); mesh(G('mdome', function () { return new T.SphereGeometry(3.4, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2); }), gr, 9.5, 6, 0, p);
      [-6, 6].forEach(function (zz) { mesh(cylG(0.45, 0.55, 17, 10), w, 3.5, 8.5, zz, p); mesh(sphereG(0.6, 10, 8), gr, 3.5, 17.3, zz, p); }); return 9;
    },
    church: function (p) {
      var w = std('#ece4d4', { r: 0.85 }), roof = std('#8b5e3c', { r: 0.8, flat: true });
      block(p, w, 14, 7, 8, 5, 0, 0); var rf = mesh(G('croof', function () { var c = new T.CylinderGeometry(4.6, 4.6, 14, 3, 1); c.rotateZ(Math.PI / 2); c.rotateX(Math.PI); return c; }), roof, 12, 8.6, 0, p); rf.scale.set(1, 0.6, 1);
      block(p, w, 3, 15, 3, 2.6, 0, 0); mesh(G('cspire', function () { return new T.ConeGeometry(1.6, 6, 4); }), roof, 4.1, 18, 0, p);
      box(p, 0.15, 1.6, 0.15, std('#d9c27a', { r: 0.3, m: 0.8 }), 4.1, 21.6, 0); box(p, 0.15, 0.15, 0.9, std('#d9c27a', { r: 0.3, m: 0.8 }), 4.1, 21.9, 0); return 9;
    },
    mall: function (p, name) {
      var f = facadeMat('tech', 0, 10, 2), c = std('#d6d2ca', { r: 0.7 });
      block(p, [c, f, c, c, f, f], 30, 17, 36, 3, 0, 0); block(p, c, 31, 1.4, 37, 2.6, 17, 0);
      box(p, 3, 0.3, 12, std('#2a2c30', { r: 0.4, m: 0.6 }), 1.6, 4.5, 0);
      board(p, name, '#151821', '#ffd27a', 22, 3, 2.9, 12.5, 0, null, true); return 20;
    },
    lake: function (p, name) {
      var water = std('#2f5d62', { r: 0.04, m: 0.7 }), shore = std('#7d7458', { r: 1 });
      mesh(G('lshore', function () { var q = new T.PlaneGeometry(56, 66); q.rotateX(-Math.PI / 2); return q; }), shore, 30, -0.55, 0, p, true);
      var wm = mesh(G('lwater', function () { var q = new T.PlaneGeometry(50, 60); q.rotateX(-Math.PI / 2); return q; }), water, 31, -0.45, 0, p, true); wm.receiveShadow = true;
      var rail = std('#6f747b', { r: 0.4, m: 0.7 }); box(p, 0.06, 0.06, 60, rail, 1.2, 1.0, 0); box(p, 0.06, 0.06, 60, rail, 1.2, 0.6, 0);
      for (var k = 0; k < 9; k++) tree(p, 8 + hsh(k * 3) * 44, (k % 2 ? -1 : 1) * (31 + hsh(k) * 4), hsh(k * 7), k % 4 === 0);
      board(p, name, '#1f4f7a', '#ffffff', 5, 0.9, 1.6, 1.6, 4, null, false); return 32;
    },
    park: function (p, name) {
      var lawn = std('#4f8a43', { r: 1 }), fence = std('#2f5d3a', { r: 0.6, m: 0.4 }), pil = std('#c9b79c', { r: 0.9 });
      mesh(G('plawn', function () { var q = new T.PlaneGeometry(36, 44); q.rotateX(-Math.PI / 2); return q; }), lawn, 19, 0.03, 0, p, true);
      box(p, 0.08, 1.3, 40, fence, 0.8, 0.65, 0);
      box(p, 0.8, 4, 0.8, pil, 0.8, 2, -2.6); box(p, 0.8, 4, 0.8, pil, 0.8, 2, 2.6); box(p, 0.9, 0.8, 6.2, pil, 0.8, 4.3, 0);
      board(p, name, '#2f5d3a', '#f4f0e0', 4.6, 0.7, 0.32, 4.3, 0, null, false);
      for (var k = 0; k < 10; k++) tree(p, 6 + hsh(k * 5) * 28, (hsh(k * 11) - 0.5) * 38, hsh(k * 13), k % 3 === 0); return 22;
    },
    metro: function (p, name) {
      var con = std('#bdb7ab', { r: 0.9 }), pur = std('#6b2d7a', { r: 0.5 });
      [-12, -4, 4, 12].forEach(function (zz) { mesh(cylG(0.8, 0.9, 8, 12), con, 6, 4, zz, p); });
      block(p, con, 13, 1.2, 32, 0, 8, 0); block(p, [con, std('#9fb4c4', { r: 0.15, m: 0.6 }), con, con, con, con], 12, 4.5, 30, 0.5, 9.2, 0);
      block(p, pur, 12.4, 0.6, 30.4, 0.3, 13.7, 0); box(p, 2, 0.4, 8, con, 0, 4.2, 14).rotation.x = -0.5;
      board(p, name, '#6b2d7a', '#ffffff', 10, 1.4, 0.42, 11.6, 0, null, true); return 17;
    },
    railway: function (p, name) {
      var brick = photoMat('brick', '#b0563f', 0.9, { natural: true, ns: 1 }), cr = std('#e6dcc4', { r: 0.9 });
      block(p, [cr, brick, cr, cr, brick, brick], 10, 6, 24, 3, 0, 0); block(p, std('#5a5f66', { r: 0.6 }), 11, 0.5, 25, 2.5, 6, 0);
      board(p, name, '#f2c21c', '#111111', 9, 1.2, 2.9, 4.6, 0, null, false); return 14;
    },
    hospital: function (p, name) {
      var w = std('#f3f4f2', { r: 0.7 }), red = std('#d12b2b', { r: 0.5, e: '#ff2a2a', ei: 0.2 });
      block(p, [w, facadeMat('shop', 2, 4, 1), w, w, w, w], 14, 13.2, 20, 2, 0, 0);
      box(p, 0.3, 2.4, 0.7, red, 1.8, 15, 0); box(p, 0.3, 0.7, 2.4, red, 1.8, 15, 0);
      board(p, name, '#1f5fa8', '#ffffff', 12, 1.2, 1.9, 11.5, 0, null, true); return 12;
    },
    stadium: function (p, name) {
      var con = std('#c9c4b8', { r: 0.9 });
      var st = mesh(G('stand', function () { var c = new T.CylinderGeometry(26, 32, 14, 28, 1, true, Math.PI, Math.PI); return c; }), std('#b8b2a4', { r: 0.9, side: true }), 34, 7, 0, p); st.rotation.y = Math.PI / 2;
      [[8, -24], [8, 24], [56, -24], [56, 24]].forEach(function (q) { mesh(cylG(0.4, 0.5, 26, 8), con, q[0], 13, q[1], p); box(p, 1, 2, 4, LM.lamp, q[0], 26, q[1]); });
      board(p, name, '#1b2a4a', '#ffffff', 14, 1.4, 1.5, 3.2, 0, null, true); return 28;
    },
    monument: function (p, name) {
      var stone = std('#c9b79c', { r: 0.85 }), w = std('#e9e2d2', { r: 0.8 });
      block(p, stone, 16, 9, 22, 6, 0, 0); for (var k = -4; k <= 4; k++) mesh(cylG(0.45, 0.5, 7.5, 12), w, 4.8, 3.75, k * 2.4, p);
      block(p, w, 2, 1, 22, 4, 7.5, 0); mesh(G('mdome2', function () { return new T.SphereGeometry(3.6, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2); }), w, 14, 9, 0, p);
      board(p, name, '#4a3b2a', '#f4e8cf', 7, 0.9, 1.0, 2, 8, null, false); return 13;
    }
  };
  function landmark(kind, name, side, kn) {
    var g = new T.Group(), low = new T.Group(); g.add(low); g.userData.low = low;
    var X = window.R3X && window.R3X.lm, XS = window.R3X && window.R3X.struct, fn = LM_KIND[kind] || (X && X[kind]) || (kind === 'hebbal' && XS && XS.hebbal ? function (p) { return XS.hebbal(p); } : null) || LM_KIND.monument;
    var span = fn(low, name) || 10;
    roadSign(g, name, side, (side > 0 ? 1 : -1) * (span + 6), kn);
    g.userData.span = span;
    return g;
  }

  window.R3M = {
    hsh: hsh, std: std, tex: tex, LM: LM, WATER: WATER, glowMat: glowMat, glowMats: glowMats, matCache: matCache, GLOW_COL: GLOW_COL, dropNames: dropNames,
    nitroKit: nitroKit,
    v: { auto: autoModel, autoProc: auto, car: carModel, carProc: car, bus: bus, scooter: scooter, bike: bike, cow: cow, cart: cart, jeep: jeep },
    item: { pothole: pothole, bump: bump, ramp: ramp, coin: coin, coffee: coffee, club: club, signal: signal, finish: finish },
    scene: { bldgReady: bldgReady, tone: setTone, shop: shop, tech: tech, house: house, rough: rough, rubbish: rubbish, store: store, plotFill: plotFill, tree: tree, palm: palm, bush: bush, lamp: lamp, chevron: chevron, metro: metro, landmark: landmark, pedestrian: pedestrian }, paint: paint,
    /* building blocks for the other model files (models-city.js, models-landmarks.js) */
    h: { G: G, TX: TX, mesh: mesh, box: box, boxG: boxG, rboxG: rboxG, profG: profG, cylG: cylG, sphereG: sphereG, wheel: wheel, limb: limb, glow: glow, person: person, contact: contact, canvasTex: canvasTex, pick: pick, block: block, facadeMat: facadeMat, tree: tree, board: board, roadSign: roadSign, nameTex: nameTex, SKIN: SKIN, SHIRTS: SHIRTS, AWN: AWN, BCOL: BCOL, GLASS: GLASS, BLACK: BLACK, CHROME: CHROME }
  };
})();
