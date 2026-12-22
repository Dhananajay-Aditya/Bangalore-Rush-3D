/* Bangalore Rush 3D: swaps the Blender-made vehicles and Namma Metro (tools/blender/vehicles.py) in for the procedural
   ones once they have loaded (window.R3P). Until then, and if they fail to load, the procedural models are used.
   Each vehicle keeps what the engine relies on: facing -Z, userData.len, a contact shadow, lamps that glow at dusk,
   and the procedural rider on two-wheelers. Load after models.js, models-city.js and models-landmarks.js. */
(function () {
  'use strict';
  var T = window.THREE, M = window.R3M, X = window.R3X;
  if (!T || !M || !M.h) return;
  var H = M.h, LM = M.LM, mats = {};
  function ready(n) { var P = window.R3P; return !!(P && P.ready && P.has && P.has(n)); }
  /* place a model, recolour Paint / Paint2, use the game's lamp materials */
  function place(g, name, s, paint, paint2) {
    var m = window.R3P.place(g, name, 0, 0, 0, 0, s || 1), key = name + '|' + paint + '|' + paint2;
    var cache = mats[key] || (mats[key] = {});
    m.traverse(function (o) {
      if (!o.isMesh) return;
      o.material = [].concat(o.material).map(function (mt) {
        if (mt.name === 'HeadLamp') return LM.head;
        if (mt.name === 'TailLamp') return LM.tail;
        if ((mt.name === 'Paint' && paint) || (mt.name === 'Paint2' && paint2)) {
          if (!cache[mt.name]) { cache[mt.name] = mt.clone(); cache[mt.name].color.set(mt.name === 'Paint' ? paint : paint2); }
          return cache[mt.name];
        }
        return mt;
      });
      if (o.material.length === 1) o.material = o.material[0];
    });
    return m;
  }
  function finish(g, w, len, lamps) {
    (lamps || []).forEach(function (q) { H.glow(g, q[0], q[1], q[2], q[3], q[4]); });
    H.contact(g, w, len); g.userData.len = len; g.userData.glb = true; return g;
  }
  var V = M.v, XV = X && X.v;
  var BODY2W = ['#d9dde2', '#2b2d31', '#a3262a', '#33507a', '#e8e4da', '#6b6f75', '#f2f0ea'];

  /* scooter (and delivery riders, with their box) */
  var scooter0 = V.scooter;
  V.scooter = function (hc, bag, seed, parked) {
    if (!ready('veh_scooter')) return scooter0(hc, bag, seed, parked);
    var g = new T.Group(), r = seed || Math.random();
    place(g, 'veh_scooter', 1, H.pick(BODY2W, r));
    if (!parked) H.person(g, { seated: true, shirt: H.pick(H.SHIRTS, r * 7 % 1), helmet: hc, x: 0, y: 0.8, z: 0.22, armX: 0.95, lean: -0.08 });
    if (bag && !parked) { H.mesh(H.rboxG(0.46, 0.46, 0.38, 0.04), M.std(bag, { r: 0.7 }), 0, 1.36, 0.55, g); }
    return finish(g, 0.6, 1.8, [['tail', 0.45, 0, 0.7, 0.88]]);
  };
  /* traffic motorcycles (the player's and Road Rash rivals' bikes keep their attack arms, so they stay procedural) */
  V.moto = function (jacket, helmet, seed) {
    if (!ready('veh_moto')) return V.bike(jacket, helmet, '#3a3d44');
    var g = new T.Group(), r = seed || Math.random();
    place(g, 'veh_moto', 1, H.pick(['#a3262a', '#1d1d1f', '#33507a', '#c9ccd1', '#2d6a3a'], r));
    H.person(g, { seated: true, shirt: jacket, pants: '#25272d', helmet: helmet, x: 0, y: 0.86, z: 0.22, armX: 1.05, lean: -0.3 });
    return finish(g, 0.6, 2.0, [['head', 0.7, 0, 1.02, -0.75], ['tail', 0.5, 0, 0.9, 0.72]]);
  };
  /* BMTC buses */
  var bus0 = V.bus, BUSC = [['#1f5fa8', '#e9edf0'], ['#2d8a5b', '#e9edf0'], ['#1f5fa8', '#7fc8e8'], ['#c0392b', '#f2f0ea']];
  V.bus = function (label) {
    if (!ready('veh_bus')) return bus0(label);
    var g = new T.Group(), c = BUSC[(String(label || '').length + (label || ' ').charCodeAt(0)) % BUSC.length];
    place(g, 'veh_bus', 1, c[0], c[1]);
    return finish(g, 2.55, 11.5, [['tail', 0.9, -1.18, 1.1, 5.8], ['tail', 0.9, 1.18, 1.1, 5.8], ['head', 1.0, -0.9, 0.82, -5.85], ['head', 1.0, 0.9, 0.82, -5.85]]);
  };
  if (XV) {
    var cab0 = XV.cab, tempo0 = XV.tempo, lorry0 = XV.lorry;
    if (cab0) XV.cab = function (w) {
      if (!ready('veh_sedan')) return cab0(w);
      var g = new T.Group(), s = (w || 1.7) / 1.7; place(g, 'veh_sedan', s, '#f2f0e8');
      return finish(g, w || 1.7, 4.0 * s, [['head', 0.7, -0.56 * s, 0.7, -1.95 * s], ['head', 0.7, 0.56 * s, 0.7, -1.95 * s], ['tail', 0.5, -0.6 * s, 0.8, 2.0 * s], ['tail', 0.5, 0.6 * s, 0.8, 2.0 * s]]);
    };
    if (tempo0) XV.tempo = function (w) {
      if (!ready('veh_minitruck')) return tempo0(w);
      var g = new T.Group(), r = Math.random(); place(g, 'veh_minitruck', 1, H.pick(['#f2f0ea', '#e8c84a', '#d9dde2', '#3a7bd5'], r), H.pick(['#1f5fa8', '#c0392b', '#2d8a5b'], r * 3 % 1));
      return finish(g, 1.5, 3.8, [['head', 0.6, -0.5, 0.82, -1.85], ['head', 0.6, 0.5, 0.82, -1.85], ['tail', 0.45, -0.66, 0.72, 2.05], ['tail', 0.45, 0.66, 0.72, 2.05]]);
    };
    if (lorry0) XV.lorry = function (seed) {
      if (!ready('veh_lorry')) return lorry0(seed);
      var g = new T.Group(), P = [['#e0a020', '#c0392b'], ['#2d6fbf', '#e8742a'], ['#c0392b', '#f2c21c'], ['#2d8a5b', '#f2c21c']], c = P[Math.floor((seed || Math.random()) * P.length) % P.length];
      place(g, 'veh_lorry', 1, c[0], c[1]);
      return finish(g, 2.4, 7.6, [['head', 0.9, -0.95, 1.0, -3.8], ['head', 0.9, 0.95, 1.0, -3.8], ['tail', 0.6, -1.0, 0.95, 3.75], ['tail', 0.6, 1.0, 0.95, 3.75]]);
    };
  }
  /* Namma Metro: a three-coach train (driving coaches at both ends) and round piers with wide pier caps */
  var S = X && X.struct;
  if (S && S.train) {
    var train0 = S.train;
    S.train = function () {
      if (!ready('metro_cab')) return train0();
      var g = new T.Group(), P = window.R3P;
      P.place(g, 'metro_cab', 0, 0, -20.9, 0);                                              /* lead coach, nose forward (-Z) */
      P.place(g, 'metro_coach', 0, 0, 0, 0);
      P.place(g, 'metro_cab', 0, 0, 20.9, Math.PI);                                  /* trailing coach faces back */
      g.traverse(function (o) { if (o.isMesh && o.material && o.material.name === 'HeadLamp') o.material = LM.head; });
      g.userData.glb = true; return g;
    };
  }
  if (S && S.metroSpan) {                     /* the race viaduct: swap the pillar and pier cap for the Blender pier */
    var span0 = S.metroSpan;
    S.metroSpan = function (lenM) {
      var g = span0(lenM);
      if (!ready('metro_pier')) return g;
      g.children.slice(0, 3).forEach(function (c) { g.remove(c); });
      var q = window.R3P.place(g, 'metro_pier', -1.0, 0, 0, 0); q.scale.set(1, 10.1 / 11.05, 1);
      return g;
    };
  }
  /* people (tools/blender/people.py): jointed so the engine can swing legs and arms, recoloured per person */
  var ped0 = M.scene.pedestrian, CL = ['#c0392b', '#e67e22', '#f1c40f', '#16a085', '#2980b9', '#8e44ad', '#d35400', '#e84393', '#2c3e50', '#ecf0f1', '#7f8c8d', '#27ae60', '#b03060', '#3c6e9e', '#e9e2d0'];
  var SKINS = ['#8d5a3b', '#a56b45', '#6e452e', '#b97f56', '#7a4a30'];
  M.scene.pedestrian = function (seed) {
    if (!ready('person_shirt')) return ped0(seed);
    var r = function (k) { return M.hsh(Math.floor((seed || 0.5) * 99991) + k * 131); };
    var kind = r(1) < 0.35 ? 'person_saree' : r(1) < 0.55 ? 'person_kurta' : 'person_shirt';
    var g = new T.Group(), inner = new T.Group(); inner.rotation.y = Math.PI; g.add(inner);         /* the model faces +Z; the game's people face -Z */
    var c1 = H.pick(CL, r(2)), c2 = kind === 'person_shirt' ? H.pick(['#2c2f36', '#4a4f5a', '#3b3f46', '#6b5a45'], r(3)) : H.pick(CL, r(3)), sk = H.pick(SKINS, r(4));
    var key = kind + c1 + c2 + sk, cache = mats[key] || (mats[key] = {});
    var m = window.R3P.place(inner, kind, 0, 0, 0, 0, 0.92 + r(5) * 0.14);
    m.traverse(function (o) {
      if (!o.isMesh) return;
      o.material = [].concat(o.material).map(function (mt) {
        var want = mt.name === 'Skin' ? sk : mt.name === 'Cloth1' ? c1 : mt.name === 'Cloth2' ? c2 : null;
        if (!want) return mt;
        return cache[mt.name] || (cache[mt.name] = (function () { var c = mt.clone(); c.color.set(want); return c; })());
      });
      if (o.material.length === 1) o.material = o.material[0];
    });
    var f = function (n) { return m.getObjectByName(n); };
    g.userData.legs = [f('LegL'), f('LegR')]; g.userData.arms = [f('ArmL'), f('ArmR')]; g.userData.torso = f('Torso'); g.userData.glb = true;
    if (!g.userData.legs[0] || !g.userData.arms[0]) return ped0(seed);
    return g;
  };
  /* dizzy stars that circle over a knocked-down person's head */
  M.dizzy = function (parent) {
    var s = new T.Group(); s.position.set(0, 1.85, 0);
    for (var i = 0; i < 3; i++) { var sp = H.glow(s, 'coin', 0.28, Math.cos(i * 2.1) * 0.22, 0, Math.sin(i * 2.1) * 0.22); sp.userData.noFade = true; }
    s.visible = false; parent.add(s); return s;
  };
  var metro0 = M.scene.metro;
  M.scene.metro = function (p, span, drop) {
    if (!ready('metro_pier')) return metro0(p, span, drop);
    var d = drop || 0, con = M.std('#bdb7ab', { r: 0.9 }), sy = (10.45 + d) / 11.05;
    [1.6, -span - 1.6].forEach(function (x) { var q = window.R3P.place(p, 'metro_pier', x, -d, 0, Math.PI / 2); q.scale.set(1, sy, 1); });
    var deck = H.box(p, span + 7, 1.7, 4.2, con, -span / 2, 11.3, 0);
    H.box(p, span + 7, 0.9, 0.18, con, -span / 2, 12.6, 2.0); H.box(p, span + 7, 0.9, 0.18, con, -span / 2, 12.6, -2.0);
    H.box(p, span + 7, 0.16, 4.25, M.std('#6b2d7a', { r: 0.6 }), -span / 2, 10.55, 0);
    deck.castShadow = true;
  };
})();
