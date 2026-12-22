/* Bangalore Rush 3D: real scanned street props (Poly Haven, CC0) from js/models-ext-data.js.
   Parses each glTF once with THREE.GLTFLoader, then hands out cheap copies that share geometry and textures.
   window.R3P.place(parent, name, x, y, z, ry, scale) returns the copy, or null while the props are still loading
   (or if the loader or data is missing), so the game always works without them.
   Names: utility_box_01, rollershutter_door, old_tyre, Barrel_01, water_manhole_cover. */
(function () {
  'use strict';
  var T = window.THREE, DATA = window.BLR_GLTF || {}, GLB = window.BLR_GLB || {}, src = {}, left = 0;
  var P = window.R3P = { ready: false, place: function () { return null; }, has: function (n) { return !!src[n]; } };
  if (!T || !T.GLTFLoader) return;
  var loader = new T.GLTFLoader(), KEEP = { rollershutter_door: 'rollershutter_door' };   /* the shutter file also holds a graffiti copy */

  function done() {
    if (--left > 0) return;
    P.ready = true;
    P.place = function (parent, name, x, y, z, ry, s) {
      var o = src[name]; if (!o || !parent) return null;
      var c = o.clone(true); c.position.set(x || 0, y || 0, z || 0); c.rotation.y = ry || 0; if (s) c.scale.setScalar(s);
      parent.add(c); return c;
    };
    try { window.dispatchEvent(new Event('r3p-ready')); } catch (e) {}
  }
  function prep(name, root) {
    if (KEEP[name]) root.children.slice().forEach(function (ch) { if (ch.name !== KEEP[name]) root.remove(ch); });
    root.traverse(function (m) {
      if (!m.isMesh) return;
      m.castShadow = m.receiveShadow = true;
      if (m.material) [].concat(m.material).forEach(function (mt) { mt.envMapIntensity = 0.8; mt.userData.ext = true; });
    });
    src[name] = root;
  }
  /* models made in Blender (base64 GLB) */
  Object.keys(GLB).forEach(function (name) {
    left++;
    try {
      var bin = atob(GLB[name]), buf = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      loader.parse(buf.buffer, '', function (g) { prep(name, g.scene); done(); }, function (err) { if (window.console) console.warn('model ' + name, err); done(); });
    } catch (e) { if (window.console) console.warn('model ' + name, e); done(); }
  });
  Object.keys(DATA).forEach(function (name) {
    left++;
    try {
      loader.parse(JSON.stringify(DATA[name]), '', function (g) {
        prep(name, g.scene); done();
      }, function (err) { if (window.console) console.warn('prop ' + name, err); done(); });
    } catch (e) { if (window.console) console.warn('prop ' + name, e); done(); }
  });
})();
