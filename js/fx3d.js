/* Bangalore Rush 3D: HDR bloom, screen-space ambient occlusion and particles.
   Bloom: the scene renders into a half-float target, bright parts are blurred at four sizes and added back,
   then tone mapping runs once at the end, so lamps, signals, sparks and the sun glow for real.
   Particles live in road coordinates (game x, world distance, height) so they stay put on the bending street. */
(function () {
  'use strict';
  var T = THREE, M = window.R3M, E = window.Rush3D.Engine, ZS = window.Rush3D.K.ZS;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  var COL = {};
  function col(hex, k) { var key = hex + '*' + (k || 1); return COL[key] || (COL[key] = new T.Color(hex).multiplyScalar(k || 1)); }

  /* ---------- bloom ---------- */
  var VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  function Post(R) {
    this.R = R; this.ok = !!R.capabilities.isWebGL2;
    this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new T.Scene();
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    function sm(u, fs) { return new T.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false }); }
    this.bright = sm({ tDiffuse: { value: null }, threshold: { value: 1 }, knee: { value: 0.5 } },
      'uniform sampler2D tDiffuse; uniform float threshold; uniform float knee; varying vec2 vUv;\n' +
      'void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; float l = max(c.r, max(c.g, c.b));\n' +
      ' float s = clamp(l - threshold + knee, 0.0, 2.0 * knee); s = s * s / (4.0 * knee + 1e-4);\n' +
      ' float w = max(s, l - threshold) / max(l, 1e-4); gl_FragColor = vec4(min(c * w, vec3(24.0)), 1.0); }');
    this.blur = sm({ tDiffuse: { value: null }, dir: { value: new T.Vector2() } },
      'uniform sampler2D tDiffuse; uniform vec2 dir; varying vec2 vUv;\n' +
      'void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb * 0.227027;\n' +
      ' c += (texture2D(tDiffuse, vUv + dir * 1.384615).rgb + texture2D(tDiffuse, vUv - dir * 1.384615).rgb) * 0.316216;\n' +
      ' c += (texture2D(tDiffuse, vUv + dir * 3.230769).rgb + texture2D(tDiffuse, vUv - dir * 3.230769).rgb) * 0.070270;\n' +
      ' gl_FragColor = vec4(c, 1.0); }');
    /* final pass: bloom, slight lens fringing, radial speed blur, then a film-style grade (warm highlights, cool shadows,
       gentle contrast and saturation, vignette, fine grain) before conversion to screen colours */
    this.comp = sm({ tScene: { value: null }, b0: { value: null }, b1: { value: null }, b2: { value: null }, b3: { value: null }, strength: { value: 0.6 },
      speed: { value: 0 }, time: { value: 0 }, res: { value: new T.Vector2(1, 1) }, tRay: { value: null }, rayStr: { value: 0 }, tAO: { value: null }, aoStr: { value: 0 } },
      'uniform sampler2D tScene; uniform sampler2D b0; uniform sampler2D b1; uniform sampler2D b2; uniform sampler2D b3; uniform sampler2D tRay; uniform float rayStr; uniform float strength; uniform float speed; uniform float time; uniform vec2 res; varying vec2 vUv;\n' +
      'uniform sampler2D tAO; uniform float aoStr;\n' +
      'void main(){ vec2 uv = vUv, c = uv - 0.5; float r = length(c); vec2 ca = c * 0.0022 * (0.6 + speed);\n' +
      ' vec3 col = vec3(texture2D(tScene, uv - ca).r, texture2D(tScene, uv).g, texture2D(tScene, uv + ca).b);\n' +
      ' if (speed > 0.01) { vec3 acc = col; for (int i = 1; i < 6; i++) acc += texture2D(tScene, uv - c * float(i) * 0.014 * speed * smoothstep(0.15, 0.6, r)).rgb; col = acc / 6.0; }\n' +
      /* ambient occlusion darkens the lit scene before bloom and shafts are added; very bright (emissive) pixels keep their glow */
      ' if (aoStr > 0.001) col *= 1.0 - texture2D(tAO, uv).r * aoStr * (1.0 - smoothstep(1.5, 6.0, dot(col, vec3(0.2126, 0.7152, 0.0722))));\n' +
      ' vec3 b = texture2D(b0, uv).rgb * 0.9 + texture2D(b1, uv).rgb * 0.8 + texture2D(b2, uv).rgb * 0.7 + texture2D(b3, uv).rgb * 0.6;\n' +
      ' if (rayStr > 0.01) col += texture2D(tRay, uv).rgb * rayStr * vec3(1.0, 0.88, 0.7);\n' +
      ' gl_FragColor = vec4(col + b * strength, 1.0);\n#include <tonemapping_fragment>\n' +
      ' vec3 g = max(gl_FragColor.rgb, 0.0); float l = dot(g, vec3(0.2126, 0.7152, 0.0722));\n' +
      ' g = mix(vec3(l), g, 1.32); g *= mix(vec3(0.97, 0.9, 1.1), vec3(1.08, 0.99, 0.86), smoothstep(0.05, 0.6, l));\n' +
      ' g = pow(g / 0.18, vec3(1.07)) * 0.18; g *= 1.0 - smoothstep(0.42, 0.95, r) * 0.42;\n' +
      ' float n = fract(sin(dot(uv * res + time, vec2(12.9898, 78.233))) * 43758.5453); g += (n - 0.5) * 0.02;\n' +
      ' gl_FragColor = vec4(clamp(g, 0.0, 1.0), 1.0);\n#include <encodings_fragment>\n}');
    /* sun shafts: march the soft bright buffer toward the sun's screen position so light streams between buildings */
    this.rays = sm({ tDiffuse: { value: null }, sun: { value: new T.Vector2(0.5, 0.5) }, aspect: { value: 1 } },
      'uniform sampler2D tDiffuse; uniform vec2 sun; uniform float aspect; varying vec2 vUv;\n' +
      'void main(){ vec2 d = (sun - vUv) / 40.0; vec2 uv = vUv; float w = 1.0, tot = 0.0; vec3 acc = vec3(0.0);\n' +
      ' for (int i = 0; i < 40; i++) { float m = smoothstep(0.8, 0.0, length((uv - sun) * vec2(aspect, 1.0))); acc += texture2D(tDiffuse, uv).rgb * w * m; tot += w; w *= 0.962; uv += d; }\n' +
      ' gl_FragColor = vec4(acc / tot * 2.5, 1.0); }');
    /* ambient occlusion. A depth-only copy of the scene is drawn at half resolution with one cheap override material
       (no colour writes, no shadow update). Per draw it copies the culling side of the object's own material, so
       double-sided awnings and umbrellas count, and it writes no depth for sprites, particles, lines, glass, glows and
       decals. The SAO pass rebuilds view-space positions from that depth, takes 16 spiral samples within a world radius
       (0.55 m close up to 1.5 m far away), ignores samples beyond the radius so silhouettes get no halo, and fades out
       with fog and distance. Two depth-aware blur passes follow. Targets store occlusion (0 = open), so an empty or failed
       target never darkens the frame. aoK is the strength the engine passes in; 0 switches AO off. */
    var am = this.aoMat = new T.MeshBasicMaterial({ colorWrite: false, fog: false, side: T.DoubleSide });
    am.onBeforeRender = function (r, s, c, g, o, grp) {
      var m = o.material;
      if (Array.isArray(m)) m = m[grp && grp.materialIndex != null ? grp.materialIndex : 0];
      var skip = !o.isMesh || !m || m.transparent || !m.depthWrite || !m.depthTest || m.alphaTest > 0 || !!o.userData.noAO;
      am.depthWrite = !skip; am.side = m && m.side != null ? m.side : T.FrontSide;
    };
    this.ao = sm({ tDepth: { value: null }, proj: { value: new T.Matrix4() }, projInv: { value: new T.Matrix4() }, texel: { value: new T.Vector2(1, 1) }, fogD: { value: 0 } },
      'uniform highp sampler2D tDepth; uniform mat4 proj; uniform mat4 projInv; uniform vec2 texel; uniform float fogD; varying vec2 vUv;\n' +
      'vec3 vpos(vec2 p, float d){ vec4 q = projInv * vec4(vec3(p, d) * 2.0 - 1.0, 1.0); return q.xyz / q.w; }\n' +
      'vec3 vat(vec2 p){ return vpos(p, texture2D(tDepth, p).x); }\n' +
      'float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }\n' +
      'void main(){ float d = texture2D(tDepth, vUv).x;\n' +
      ' if (d >= 1.0) { gl_FragColor = vec4(0.0, 4000.0, 0.0, 1.0); return; }\n' +
      ' vec3 P = vpos(vUv, d); float z = -P.z;\n' +
      ' float fade = exp(-fogD * fogD * z * z) * (1.0 - smoothstep(130.0, 240.0, z));\n' +
      ' float rw = mix(0.55, 1.5, smoothstep(4.0, 90.0, z));\n' +
      ' vec2 sr = vec2(proj[0][0], proj[1][1]) * (0.5 * rw / max(z, 0.05)); sr *= min(1.0, 0.12 / sr.y);\n' +
      ' if (fade < 0.02 || sr.y < texel.y * 2.0) { gl_FragColor = vec4(0.0, z, 0.0, 1.0); return; }\n' +
      ' vec3 pl = vat(vUv - vec2(texel.x, 0.0)), pr = vat(vUv + vec2(texel.x, 0.0)), pd = vat(vUv - vec2(0.0, texel.y)), pu = vat(vUv + vec2(0.0, texel.y));\n' +
      ' vec3 dx = abs(pr.z - P.z) < abs(P.z - pl.z) ? pr - P : P - pl;\n' +
      ' vec3 dy = abs(pu.z - P.z) < abs(P.z - pd.z) ? pu - P : P - pd;\n' +
      ' vec3 N = normalize(cross(dx, dy));\n' +
      ' float a = ign(gl_FragCoord.xy) * 6.2831853, j = ign(gl_FragCoord.yx + vec2(23.0, 41.0));\n' +
      ' vec2 dir = vec2(cos(a), sin(a)); mat2 rot = mat2(-0.7373688, 0.6754903, -0.6754903, -0.7373688);\n' +
      ' float r2 = rw * rw, bz = 0.015 + z * 0.0025, occ = 0.0; vec2 lo = texel * 0.5, hi = 1.0 - texel * 0.5;\n' +
      ' for (int i = 0; i < 16; i++) {\n' +
      '  float t = 0.06 + 0.94 * (float(i) + j) / 16.0;\n' +
      '  vec3 v = vat(clamp(vUv + dir * sr * t, lo, hi)) - P; float vv = dot(v, v);\n' +
      '  occ += max((dot(v, N) - bz) * inversesqrt(vv + 1e-4), 0.0) * max(1.0 - vv / r2, 0.0);\n' +
      '  dir = rot * dir;\n' +
      ' }\n' +
      ' gl_FragColor = vec4(clamp(occ * (2.3 / 16.0), 0.0, 1.0) * fade, z, 0.0, 1.0); }');
    this.aoBlur = sm({ tAO: { value: null }, dir: { value: new T.Vector2() } },
      'uniform highp sampler2D tAO; uniform vec2 dir; varying vec2 vUv;\n' +
      'void main(){ vec2 c = texture2D(tAO, vUv).rg; float k = 1.0 / (0.1 * c.y + 0.1), s = c.x, w = 1.0;\n' +
      ' for (int i = 1; i < 5; i++) { float g = exp(-float(i * i) * 0.08); vec2 o = dir * float(i);\n' +
      '  vec2 p = texture2D(tAO, vUv + o).rg, q = texture2D(tAO, vUv - o).rg;\n' +
      '  float wp = g * max(0.0, 1.0 - abs(p.y - c.y) * k), wq = g * max(0.0, 1.0 - abs(q.y - c.y) * k);\n' +
      '  s += p.x * wp + q.x * wq; w += wp + wq; }\n' +
      ' gl_FragColor = vec4(s / w, c.y, 0.0, 1.0); }');
    this.aoK = 0.72; this.aoD = this.aoA = this.aoB = null; this.aoBad = false; this.aoChecked = false;
    this.A = []; this.B = [];
  }
  /* ao: allocate the half-resolution AO targets (defaults to on whenever MSAA is on, i.e. not lite) */
  Post.prototype.setSize = function (w, h, samples, ao) {
    if (this.rt) { this.rt.dispose(); this.A.concat(this.B).forEach(function (r) { r.dispose(); }); }
    this.disposeAO();
    if (ao === undefined ? samples > 0 : ao) {
      var aw = Math.max(1, w >> 1), ah = Math.max(1, h >> 1), ho = { type: T.HalfFloatType, depthBuffer: false };
      var dt = new T.DepthTexture(aw, ah, T.FloatType);
      this.aoD = new T.WebGLRenderTarget(aw, ah, { depthTexture: dt, depthBuffer: true, stencilBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
      this.aoA = new T.WebGLRenderTarget(aw, ah, ho); this.aoB = new T.WebGLRenderTarget(aw, ah, ho);
      this.ao.uniforms.tDepth.value = dt; this.ao.uniforms.texel.value.set(1 / aw, 1 / ah);
    }
    this.rt = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: samples });
    this.A = []; this.B = [];
    for (var i = 0; i < 4; i++) {
      var lw = Math.max(1, w >> (i + 1)), lh = Math.max(1, h >> (i + 1)), o = { type: T.HalfFloatType, depthBuffer: false };
      this.A.push(new T.WebGLRenderTarget(lw, lh, o)); this.B.push(new T.WebGLRenderTarget(lw, lh, o));
    }
    if (this.RY) this.RY.dispose();
    this.RY = new T.WebGLRenderTarget(Math.max(1, w >> 2), Math.max(1, h >> 2), { type: T.HalfFloatType, depthBuffer: false });
  };
  Post.prototype.disposeAO = function () {
    if (this.aoD) { this.aoD.depthTexture.dispose(); this.aoD.dispose(); this.aoA.dispose(); this.aoB.dispose(); }
    this.aoD = this.aoA = this.aoB = null; this.ao.uniforms.tDepth.value = null; this.aoBlur.uniforms.tAO.value = null; this.comp.uniforms.tAO.value = null;
  };
  Post.prototype.pass = function (m, t) { this.quad.material = m; this.R.setRenderTarget(t); this.R.render(this.scene, this.cam); };
  /* runs after the main scene render, so world matrices and shadows are already current for this frame */
  Post.prototype.renderAO = function (scene, cam) {
    var R = this.R, prev = R.getRenderTarget(), au = R.shadowMap.autoUpdate, om = scene.overrideMaterial, mu = scene.matrixWorldAutoUpdate, u = this.ao.uniforms, b = this.aoBlur.uniforms, self = this;
    R.shadowMap.autoUpdate = false; scene.overrideMaterial = this.aoMat; scene.matrixWorldAutoUpdate = false;
    try { R.setRenderTarget(this.aoD); R.render(scene, cam); }
    finally { scene.overrideMaterial = om; scene.matrixWorldAutoUpdate = mu; R.shadowMap.autoUpdate = au; this.aoMat.depthWrite = true; R.setRenderTarget(prev); }
    u.proj.value.copy(cam.projectionMatrix); u.projInv.value.copy(cam.projectionMatrixInverse);
    u.fogD.value = scene.fog && scene.fog.isFogExp2 ? scene.fog.density : 0;
    this.pass(this.ao, this.aoA);
    b.tAO.value = this.aoA.texture; b.dir.value.set(1 / this.aoA.width, 0); this.pass(this.aoBlur, this.aoB);
    b.tAO.value = this.aoB.texture; b.dir.value.set(0, 1 / this.aoB.height); this.pass(this.aoBlur, this.aoA);
    R.setRenderTarget(prev);
    if (!this.aoChecked) {                                              /* a shader that failed to build switches AO off for good */
      this.aoChecked = true;
      try { [this.aoMat, this.ao, this.aoBlur].forEach(function (m) { var p = R.properties.get(m).currentProgram; if (p && p.diagnostics && p.diagnostics.runnable === false) self.aoBad = true; }); } catch (e) { /* diagnostics are optional */ }
      if (this.aoBad && window.console) console.warn('Ambient occlusion disabled: shader did not compile');
    }
  };
  /* ao: AO strength for this frame; 0 (lite mode, or aoK = 0) skips the depth, SAO and blur passes entirely */
  Post.prototype.render = function (scene, cam, thr, str, ao) {
    var R = this.R, b = this.blur.uniforms, i, src, cu = this.comp.uniforms, aoOn = ao > 0.001 && !!this.aoD && !this.aoBad;
    R.setRenderTarget(this.rt); R.render(scene, cam);
    if (aoOn) {
      try { this.renderAO(scene, cam); } catch (err) { this.aoBad = true; aoOn = false; if (window.console) console.warn('Ambient occlusion disabled', err); }
    }
    cu.aoStr.value = aoOn && !this.aoBad ? ao : 0; cu.tAO.value = aoOn ? this.aoA.texture : null;
    this.bright.uniforms.tDiffuse.value = this.rt.texture; this.bright.uniforms.threshold.value = thr;
    this.pass(this.bright, this.A[0]);
    for (i = 0; i < 4; i++) {
      src = i === 0 ? this.A[0] : this.A[i - 1];
      b.tDiffuse.value = src.texture; b.dir.value.set(1 / src.width, 0); this.pass(this.blur, this.B[i]);
      b.tDiffuse.value = this.B[i].texture; b.dir.value.set(0, 1 / this.B[i].height); this.pass(this.blur, this.A[i]);
    }
    var u = this.comp.uniforms;
    if (u.rayStr.value > 0.01) { this.rays.uniforms.tDiffuse.value = this.A[0].texture; this.rays.uniforms.aspect.value = this.rt.width / this.rt.height; this.pass(this.rays, this.RY); }
    u.tRay.value = this.RY.texture;
    u.tScene.value = this.rt.texture; u.b0.value = this.A[0].texture; u.b1.value = this.A[1].texture; u.b2.value = this.A[2].texture; u.b3.value = this.A[3].texture; u.strength.value = str;
    this.pass(this.comp, null);
  };

  /* ---------- particle pools ---------- */
  var PVS = 'attribute float size; attribute vec4 pcol; uniform float scale; varying vec4 vC;\n' +
    'void main(){ vC = pcol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(size * scale / max(0.1, -mv.z), 320.0); gl_Position = projectionMatrix * mv; }';
  var PFS = 'uniform sampler2D map; varying vec4 vC;\n' +
    'void main(){ float a = texture2D(map, gl_PointCoord).a * vC.a; if (a < 0.004) discard; gl_FragColor = vec4(vC.rgb, a);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}';
  function puffTex() {
    var c = document.createElement('canvas'); c.width = c.height = 64; var g = c.getContext('2d');
    for (var i = 0; i < 7; i++) {
      var x = 32 + (Math.random() - 0.5) * 14, y = 32 + (Math.random() - 0.5) * 14, r = 14 + Math.random() * 14, rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, 'rgba(255,255,255,.35)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
    }
    return new T.CanvasTexture(c);
  }
  var F = ['x', 'w', 'h', 'vx', 'vw', 'vh', 'life', 'max', 's0', 's1', 'cr', 'cg', 'cb', 'a', 'drag', 'grav', 'lit'];
  function PSys(n, additive, tex) {
    var self = this; this.n = n; this.i = 0;
    F.forEach(function (k) { self[k] = new Float32Array(n); });
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.size = new Float32Array(n);
    var g = this.g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('pcol', new T.BufferAttribute(this.col, 4).setUsage(T.DynamicDrawUsage));
    g.setAttribute('size', new T.BufferAttribute(this.size, 1).setUsage(T.DynamicDrawUsage));
    this.mat = new T.ShaderMaterial({ uniforms: { map: { value: tex }, scale: { value: 500 } }, vertexShader: PVS, fragmentShader: PFS, transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending });
    this.pts = new T.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = additive ? 6 : 5;
  }
  /* x: game units across, w: world distance along the road, h: meters up; vx and vw are game units per second */
  PSys.prototype.spawn = function (x, w, h, vx, vw, vh, life, s0, s1, c, a, drag, grav, lit) {
    var i = this.i; this.i = (i + 1) % this.n;
    this.x[i] = x; this.w[i] = w; this.h[i] = h; this.vx[i] = vx; this.vw[i] = vw; this.vh[i] = vh;
    this.life[i] = this.max[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.cr[i] = c.r; this.cg[i] = c.g; this.cb[i] = c.b;
    this.a[i] = a; this.drag[i] = drag; this.grav[i] = grav; this.lit[i] = lit ? 1 : 0;
  };
  PSys.prototype.update = function (dt, eng, ws, light, scale) {
    var p = this.pos, cl = this.col, sz = this.size, v = eng._v, i, t, fade, dr, L, o;
    for (i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { sz[i] = 0; cl[i * 4 + 3] = 0; continue; }
      this.life[i] -= dt;
      dr = Math.max(0, 1 - this.drag[i] * dt);
      this.vx[i] *= dr; this.vw[i] *= dr; this.vh[i] = this.vh[i] * dr - this.grav[i] * dt;
      this.x[i] += this.vx[i] * dt; this.w[i] += this.vw[i] * dt; this.h[i] += this.vh[i] * dt;
      if (this.h[i] < 0.02) { this.h[i] = 0.02; this.vh[i] *= -0.35; this.vx[i] *= 0.6; this.vw[i] *= 0.6; }
      eng.at(this.x[i], this.w[i] - ws, this.h[i], v);
      o = i * 3; p[o] = v.x; p[o + 1] = v.y; p[o + 2] = v.z;
      t = 1 - Math.max(0, this.life[i]) / this.max[i]; fade = Math.min(1, t * 8) * (1 - t * t);
      sz[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * t;
      L = this.lit[i] ? light : 1; o = i * 4;
      cl[o] = this.cr[i] * L; cl[o + 1] = this.cg[i] * L; cl[o + 2] = this.cb[i] * L; cl[o + 3] = this.a[i] * fade;
    }
    var at = this.g.attributes; at.position.needsUpdate = at.pcol.needsUpdate = at.size.needsUpdate = true;
    this.mat.uniforms.scale.value = scale;
  };

  /* exhaust per traffic type: rate/s, colour, start size, end size, alpha, life, pipe height */
  var EX = { bus: [9, '#55524c', 0.5, 2.6, 0.3, 1.7, 0.5], auto: [7, '#8c8a84', 0.3, 1.5, 0.26, 1.2, 0.3], scooter: [3, '#9a9892', 0.2, 0.9, 0.2, 0.9, 0.3],
    car: [2.2, '#a4a29c', 0.2, 1.0, 0.15, 0.9, 0.3], rival: [4, '#9a9892', 0.25, 1.0, 0.2, 0.9, 0.35], bike: [4, '#9a9892', 0.25, 1.0, 0.2, 0.9, 0.35], delivery: [3, '#9a9892', 0.2, 0.9, 0.2, 0.9, 0.3],
    volvo: [7, '#6a6862', 0.5, 2.4, 0.22, 1.5, 0.5], schoolbus: [9, '#55524c', 0.5, 2.6, 0.3, 1.7, 0.5], garbage: [11, '#4a4743', 0.6, 2.8, 0.34, 1.8, 0.6], tanker: [10, '#4a4743', 0.6, 2.8, 0.32, 1.8, 0.6],
    lorry: [12, '#3f3c38', 0.6, 3.0, 0.36, 1.9, 0.6], cab: [2, '#a4a29c', 0.2, 1.0, 0.15, 0.9, 0.3], tempo: [3, '#a4a29c', 0.25, 1.2, 0.18, 1.0, 0.35], milkvan: [3, '#a4a29c', 0.25, 1.2, 0.18, 1.0, 0.35] };

  E.prototype.initFx = function () {
    this.sparks = new PSys(1600, true, M.tex.glow()); this.smoke = new PSys(1600, false, puffTex());
    this.scene.add(this.sparks.pts); this.scene.add(this.smoke.pts);
    this.post = new Post(this.R); this.fxEl = null; this.moteAcc = 0; this.splashAcc = 0; this.wheelAcc = 0; this.pExA = 0; this.lastV = 0;
  };
  E.prototype.onResize = function (w, h, lite) { if (this.post && this.post.ok) this.post.setSize(w, h, lite ? 0 : 4, !lite); };
  E.prototype.draw = function (S) {
    var P = this.post;
    if (P && P.ok && P.rt) {
      try {
        var k = Math.max(this.u || 0, S.wet ? 0.7 : 0);
        var cu = P.comp.uniforms, ry = 0;
        if (this.sunW && this.sunW.y > 0) {
          var sp = this._sp || (this._sp = new T.Vector3());
          sp.copy(this.sunW).multiplyScalar(1000).add(this.cam.position).project(this.cam);
          if (sp.z < 1) { P.rays.uniforms.sun.value.set((sp.x + 1) / 2, (sp.y + 1) / 2); ry = (0.35 + 0.65 * (this.u || 0)) * clamp(1.6 - Math.hypot(sp.x, sp.y) * 0.6, 0, 1) * (S.wet ? 0.25 : 1); }
        }
        cu.rayStr.value = ry; cu.speed.value = S.reduce ? 0 : clamp(((S.v || 0) - 450) / 800, 0, 1) * 0.8; cu.time.value = (S.elapsed || 0) % 100; cu.res.value.set(P.rt.width, P.rt.height);
        P.render(this.scene, this.cam, 1.15 - 0.6 * k, 0.85 + 0.35 * k, S.lite ? 0 : P.aoK);
        return;
      } catch (err) { P.ok = false; this.R.setRenderTarget(null); if (window.console) console.warn('Bloom disabled', err); }
    }
    this.R.render(this.scene, this.cam);
  };

  E.prototype.updateFx = function (S) {
    var el = S.elapsed, dt = this.fxEl == null ? 0 : clamp(el - this.fxEl, 0, 0.05), self = this, ws = S.ws, v = S.v || 0, wet = !!S.wet, u = this.u || 0, i;
    this.fxEl = el; this.lastV = v;
    if (dt > 0) {
      this.objs.forEach(function (o, e) {                                  /* traffic exhaust and rain spray */
        var ex = EX[e.t], ud = o.userData;
        if (!ex || ud.key.charAt(0) === 'x' || e.st === 'down') return;
        var d = S.GY - e.y; if (d < -60 || d > 560) return;
        var wE = ws + d, vw = ud.lw != null ? clamp((wE - ud.lw) / dt, 0, 1500) : v * 0.6, rear = ws + d - (ud.len || 2) / 2 / ZS;
        ud.lw = wE; ud.exA = (ud.exA || 0) + ex[0] * dt;
        while (ud.exA >= 1) { ud.exA -= 1; self.smoke.spawn(e.x + 7, rear, ex[6], rnd(-6, 6), vw * 0.85, rnd(0.2, 0.6), ex[5] * rnd(0.8, 1.2), ex[2], ex[3], col(ex[1]), ex[4], 2.5, -0.15, 1); }
        if (wet) {
          ud.spA = (ud.spA || 0) + (e.t === 'bus' ? 16 : 7) * dt;
          while (ud.spA >= 1) { ud.spA -= 1; var sd = Math.random() < 0.5 ? -1 : 1; self.smoke.spawn(e.x + sd * (e.w || 30) * 0.4, rear + 3, 0.15, sd * rnd(10, 40), vw * 0.7, rnd(0.8, 1.8), 0.6, 0.25, 1.3, col('#dfe8f2'), 0.28, 2, 3, 1); }
        }
      });
      var P = S.player;
      if (S.live && P && S.state !== 'over') {                              /* player exhaust, wheel dust, spray and drift smoke */
        var bike = S.vehicle === 'bike', pr = ws - (bike ? 1.0 : 1.35) / ZS, drift = S.tr && S.tr.dr > 0.15;
        this.pExA += (bike ? 6 : 10) * dt;
        while (this.pExA >= 1) { this.pExA -= 1; this.smoke.spawn(P.x + (bike ? 4 : 8), pr, bike ? 0.4 : 0.3, rnd(-4, 4), v * 0.9, rnd(0.2, 0.5), 1.0, 0.25, 1.3, col('#8c8a84'), 0.22, 2.5, -0.15, 1); }
        if (S.nitro && S.nitro.t > 0) {                                    /* nitro: blue sparks and hot haze from the booster nozzles */
          var nz = ws - (bike ? 0.95 : 1.55) / ZS, nx = bike ? 5.2 : 7.5, nh = bike ? 0.5 : 0.26;
          this.nosA = (this.nosA || 0) + 90 * dt;
          while (this.nosA >= 1) {
            this.nosA -= 1; var ns = Math.random() < 0.5 ? -1 : 1;
            this.sparks.spawn(P.x + ns * nx + rnd(-1, 1), nz, nh + rnd(-0.03, 0.03), rnd(-8, 8), v * rnd(0.35, 0.7), rnd(-0.2, 0.5), rnd(0.15, 0.3), 0.16, 0.03, col(Math.random() < 0.4 ? '#ffffff' : '#5fb4ff', 3), 1, 1, 0.5, 0);
            if (Math.random() < 0.3) this.smoke.spawn(P.x + ns * nx, nz - 2, nh, rnd(-5, 5), v * 0.75, rnd(0.2, 0.6), 0.6, 0.2, 1.0, col('#b8c6d8'), 0.18, 2.5, -0.2, 1);
          }
        }
        this.wheelAcc += (clamp((v - 350) / 700, 0, 1) + (drift ? 1.2 : 0)) * (wet ? 40 : 22) * dt;
        while (this.wheelAcc >= 1) {
          this.wheelAcc -= 1; var s2 = Math.random() < 0.5 ? -1 : 1, wx = P.x + (bike ? 0 : s2 * 13);
          if (wet) this.smoke.spawn(wx, pr, 0.12, s2 * rnd(5, 30), v * rnd(0.55, 0.8), rnd(1, 2.4), 0.55, 0.2, 1.1, col('#e4ecf5'), 0.3, 2, 4, 1);
          else if (drift) this.smoke.spawn(wx, pr, 0.15, s2 * rnd(10, 40), v * 0.6, rnd(0.3, 0.9), 1.3, 0.4, 2.4, col('#d8d6d0'), 0.4, 1.5, -0.2, 1);
          else this.smoke.spawn(wx, pr, 0.08, s2 * rnd(5, 20), v * rnd(0.6, 0.85), rnd(0.2, 0.7), 0.7, 0.15, 0.9, col('#c9b48f'), 0.2, 2.5, 0.5, 1);
        }
      }
      this.moteAcc += 30 * (1 - u) * (wet ? 0 : 1) * dt;                    /* sunlit dust drifting in the air */
      while (this.moteAcc >= 1) { this.moteAcc -= 1; this.sparks.spawn(180 + rnd(-260, 260), ws + rnd(30, 520), rnd(0.4, 5), rnd(-8, 8), rnd(-10, 10), rnd(-0.1, 0.15), rnd(2, 3.5), 0.045, 0.045, col('#ffe7b0', 1.4), 0.5, 0, 0, 1); }
      if (wet) {                                                            /* raindrops splashing on the road */
        this.splashAcc += 170 * dt;
        while (this.splashAcc >= 1) { this.splashAcc -= 1; this.sparks.spawn(rnd(S.roadL - 60, S.roadR + 60), ws + rnd(-40, 330), 0.03, 0, 0, rnd(0.4, 0.9), 0.28, 0.05, 0.22, col('#dfe9ff', 0.9), 0.55, 0, 3, 1); }
      }
    }
    var light = (1 - 0.45 * u) * (wet ? 0.8 : 1), scale = (this.h || 600) * (this.pr || 1) / (2 * Math.tan(this.cam.fov * Math.PI / 360));
    this.sparks.update(dt, this, ws, light, scale); this.smoke.update(dt, this, ws, light, scale);
  };

  /* one-off effects fired by game events; d is distance ahead of the player in game units */
  E.prototype.fx = function (k, x, d, c, n) {
    if (!this.sparks) return;
    var w = (this.lastWs || 0) + d, v = this.lastV || 0, sp = this.sparks, sm = this.smoke, i, a, s;
    switch (k) {
      case 'coin':
        for (i = 0; i < 18; i++) { a = Math.random() * 6.28; s = rnd(1, 3); sp.spawn(x, w, 1.0, Math.cos(a) * s * 25, v * 0.95 + Math.sin(a) * s * 14, rnd(0.5, 3), rnd(0.4, 0.7), 0.16, 0.02, col('#ffae1a', 2.6), 1, 1.5, 3, 0); }
        break;
      case 'coffee':
        for (i = 0; i < 14; i++) { a = Math.random() * 6.28; sp.spawn(x, w, 0.8, Math.cos(a) * 30, v * 0.95 + Math.sin(a) * 20, rnd(1, 3), rnd(0.5, 0.8), 0.14, 0.02, col(i % 2 ? '#ffd9a0' : '#ff9a2a', 2.6), 1, 1.5, 2, 0); }
        for (i = 0; i < 6; i++) sm.spawn(x + rnd(-8, 8), w, 1.0, 0, v * 0.95, rnd(0.6, 1.2), 1.1, 0.3, 1.4, col('#f4f4f4'), 0.35, 1.5, -0.3, 1);
        break;
      case 'shield':
        for (i = 0; i < 32; i++) { a = i / 32 * 6.28; sp.spawn(x, w, 0.9, Math.cos(a) * 70, v * 0.9 + Math.sin(a) * 50, rnd(0, 1.5), 0.6, 0.15, 0.03, col('#ffb820', 2.6), 1, 2, 1, 0); }
        break;
      case 'crash':
        for (i = 0; i < 50; i++) sp.spawn(x + rnd(-10, 10), w + rnd(-10, 10), rnd(0.3, 1.2), rnd(-90, 90), v * 0.3 + rnd(-70, 70), rnd(1.5, 5.5), rnd(0.5, 0.95), 0.11, 0.03, col(i % 3 ? '#ff8a2a' : '#ffd08a', 3.2), 1, 0.6, 9.8, 0);
        for (i = 0; i < 14; i++) sm.spawn(x + rnd(-14, 14), w + rnd(-10, 10), rnd(0.3, 1), rnd(-15, 15), v * 0.2, rnd(0.6, 1.6), rnd(1.4, 2.2), 0.6, 3.2, col('#4b4845'), 0.5, 1.2, -0.2, 1);
        for (i = 0; i < 12; i++) sm.spawn(x, w, 0.6, rnd(-80, 80), rnd(-60, 60), rnd(2, 4.5), 1.2, 0.09, 0.09, col('#2a2a2c'), 0.95, 0.4, 9.8, 1);
        break;
      case 'bump':
        for (i = 0; i < 8; i++) sm.spawn(x + rnd(-14, 14), w, 0.1, rnd(-25, 25), v * 0.5, rnd(0.3, 1), 0.9, 0.3, 1.4, col('#b9a78a'), 0.35, 2, 0.3, 1);
        for (i = 0; i < 6; i++) sm.spawn(x, w, 0.1, rnd(-40, 40), v * 0.6, rnd(1.5, 3), 0.7, 0.06, 0.06, col('#3a3836'), 0.9, 0.5, 9.8, 1);
        break;
      case 'burst':
        for (i = 0; i < (n || 8) * 2; i++) { a = Math.random() * 6.28; s = rnd(30, 90); sp.spawn(x, w, rnd(0.6, 1.3), Math.cos(a) * s, v * 0.7 + Math.sin(a) * s, rnd(1, 4), rnd(0.35, 0.65), 0.1, 0.02, col(c || '#ffd84a', 2.4), 1, 1, 6, 0); }
        break;
      case 'splash':
        for (i = 0; i < 26; i++) sm.spawn(x + rnd(-16, 16), w, 0.1, rnd(-60, 60), v * rnd(0.5, 0.9), rnd(1.5, 3.5), rnd(0.5, 0.9), 0.15, 0.7, col('#e4ecf5'), 0.45, 1.5, 6, 1);
        break;
      case 'dust':
        sm.spawn(x + rnd(-5, 5), w, 0.1, rnd(-10, 10), v * 0.7, rnd(0.2, 0.6), 0.8, 0.3, 1.2, col('#c9b48f'), 0.25, 2, 0.2, 1);
        break;
    }
  };
})();
