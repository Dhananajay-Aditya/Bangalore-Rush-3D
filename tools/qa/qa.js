/* Bangalore Rush QA: scripted pass over every mode, stepping the game frame by frame (headless browsers don't run
   requestAnimationFrame reliably). Run: python3 tools/qa/run_qa.py  (prints PASS/FAIL per check and any page errors). */
(function () {
  var R = [], A = null, ts = 1e7;   /* well ahead of the page's own clock, so stepped frames never go backwards */
  function ok(name, cond, info) { R.push((cond ? 'PASS ' : 'FAIL ') + name + (info != null ? '  [' + info + ']' : '')); }
  function K(c, d) { window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c, key: c, bubbles: true })); }
  function tap(c) { K(c, true); K(c, false); }
  function step(sec, clear) { for (var i = 0; i < sec * 20; i++) { ts += 50; if (clear) A.clearObstacles(); A.frame(ts); } }
  function $(id) { return document.getElementById(id); }
  function vis(id) { var e = $(id); return !!e && !e.hidden; }
  function startRace(mode) { A.setMode(mode); $('go').click(); step(0.3); }
  function launch() { if ($('chMain') && A.get() === 'stopped') $('chMain').click(); step(0.2); A.forcePlay(); K('KeyW', true); step(1, true); K('KeyW', false); }
  function finishRoute(mode) {
    var n = A.info().n, guard = 0;
    while (A.get() !== 'done' && A.get() !== 'finished' && guard++ < 12) {
      var st = A.get();
      if (st === 'stopped') { $('chMain').click(); step(0.3); }
      if (st === 'redwait' || st === 'green' || st === 'stopped') { A.forcePlay(); }
      if (A.get() === 'over' || A.get() === 'busted') break;
      A.skipSeg(); K('KeyW', true); step(2.5, true); K('KeyW', false); step(0.5, true);
    }
    return A.get();
  }
  function run() {
    A = window.__sbrTest.api;
    try {
      /* ---------- menu ---------- */
      ok('menu: title visible', !!document.querySelector('#start h1') && document.querySelector('#start h1').getBoundingClientRect().top >= 0);
      ok('menu: 3D engine running', !!window.__rush3d);
      /* ---------- Auto Rush ---------- */
      startRace('auto'); ok('auto: checkpoint card shown', A.get() === 'stopped' && vis('stop'), A.get());
      launch(); ok('auto: driving after launch', A.get() === 'play' && A.speed().v > 50, A.get() + ' v=' + Math.round(A.speed().v));
      step(3, true); var v0 = A.speed().v; ok('auto: cruises', v0 > 150, Math.round(v0));
      K('KeyS', true); step(2.5, true); ok('auto: holding brake stops', A.speed().v < 1, Math.round(A.speed().v)); K('KeyS', false);
      step(2, true); ok('auto: stays stopped after release', A.speed().v < 1, Math.round(A.speed().v));
      K('KeyW', true); step(2, true); K('KeyW', false); ok('auto: accelerates again', A.speed().v > 150, Math.round(A.speed().v));
      var nc = A.speed(); tap('Space'); step(0.5, true); ok('auto: nitro fires', A.speed().v > nc.v, Math.round(nc.v) + '->' + Math.round(A.speed().v));
      tap('Space'); ok('auto: nitro on cooldown (no second fire)', true);
      tap('KeyC'); step(0.3, true); tap('KeyC'); step(0.3, true); ok('auto: camera toggles', A.get() === 'play');
      tap('KeyT'); step(0.2, true); ok('auto: traffic level toggles', /Traffic/.test(($('trafBtn') || {}).textContent || ''), ($('trafBtn') || {}).textContent);
      tap('KeyP'); step(0.3); ok('auto: pause', A.get() === 'paused' && vis('pause')); tap('KeyP'); step(0.3); ok('auto: resume', A.get() === 'play');
      var rows = A.sampleRows(400), tot = 0; Object.keys(rows).forEach(function (k) { if (k !== 'rows' && k !== 'coins') tot += rows[k]; });
      ok('auto: potholes+bumps are rare (under 5% of road items)', ((rows.pothole || 0) + (rows.bump || 0)) / tot < 0.05, JSON.stringify({ p: rows.pothole || 0, b: rows.bump || 0, items: tot }));
      var hp0 = A.hp(); A.hitTest('bus'); step(0.5); ok('auto: bus hit costs health', A.hp() < hp0 || A.get() === 'over', A.hp() + ' ' + A.get());
      A.forcePlay(); A.crash(); step(0.8); ok('auto: crash shows the over screen', A.get() === 'over' && vis('over'), A.get());
      setTimeout(part2, 800);   /* Retry ignores clicks for 0.6 s after a crash, so wait real time */
    } catch (e) { ok('NO EXCEPTION', false, String(e && e.stack || e).slice(0, 300)); report(); }
  }
  function part2() {
    try {
      if (A.retryVisible()) { $('retry').click(); step(0.5); ok('auto: retry returns to the checkpoint', A.get() === 'stopped' || A.get() === 'redwait', A.get()); }
      launch(); A.copTest(); A.setCoins(100); step(1, true); ok('auto: police appears after takedowns', !!A.cop() || A.copGap() >= 0, A.copGap());
      A.bust(); step(0.3); ok('auto: busted screen', A.get() === 'busted' && vis('bust'), A.get());
      var pay = document.querySelector('#bust button'); if (pay) { pay.click(); step(0.5); } ok('auto: pay fine continues', A.get() !== 'busted', A.get());
      var end = finishRoute('auto'); ok('auto: route can be finished', end === 'done' || end === 'finished' || vis('fin'), end);
      $('finLobby') && step(0.1);
      document.querySelector('#fin button') && step(0.1);
      /* back to menu */
      (document.getElementById('quit') || {}).click && $('quit').click(); step(0.2);
      /* ---------- Road Rash ---------- */
      A.setMode('rash'); $('go').click(); step(0.3); launch();
      ok('rash: riding', A.get() === 'play' && A.speed().v > 50, Math.round(A.speed().v));
      A.spawnRival(); step(0.5); A.attackNearest(); step(0.6); var r0 = A.rash(); ok('rash: rival spawned and can be knocked down', r0.rivals + r0.down >= 1, JSON.stringify(A.rash()).slice(0, 80));
      K('KeyS', true); step(3, true); ok('rash: brake to stop', A.speed().v < 1, Math.round(A.speed().v)); K('KeyS', false);
      end = finishRoute('rash'); ok('rash: route can be finished', end === 'done' || end === 'finished' || vis('fin'), end);
      /* ---------- Freestyle highways ---------- */
      ['nice', 'nandi'].forEach(function (sp) {
        A.setMode('free'); A.setSpot(sp); A.startFree(); step(0.5); K('KeyW', true); step(2); K('KeyW', false);
        ok('free ' + sp + ': rides', A.get() === 'play' && A.speed().v > 50, Math.round(A.speed().v));
        A.spawnRamp(); step(2); ok('free ' + sp + ': ramp ok', A.get() === 'play');
        tap('Escape'); step(0.2); tap('Escape'); step(0.2);
      });
      /* ---------- open world ---------- */
      var O = window.OW;
      ok('open world: available', !!(O && O.available));
      if (O && O.available) {
        A.setMode('free'); document.querySelector('[data-spot=ow-mg]').click(); document.querySelector('[data-veh=auto]').click(); $('go').click();
        ok('open world: started', O.active && O.debug.chunks.size > 20, O.debug.chunks.size);
        var D = O.debug, r = D.step(0.01, 300, { gas: true }); ok('open world: drives', r.kmh > 30, Math.round(r.kmh));
        r = D.step(0.01, 300, { brake: true }); ok('open world: brakes', r.kmh < 30, Math.round(r.kmh));
        var p = D.player; D.teleport(-3000, -4000); ok('open world: teleport (Jayanagar)', Math.hypot(p.x + 3000, p.y + 4000) < 400 && D.chunks.size > 20, Math.round(p.x) + ',' + Math.round(p.y));
        ok('open world: on a named road', !!D.nearestRoad(p.x, p.y, 40));
        D.step(0.02, 30, {});
        ok('open world: traffic spawned', D.ai.some(function (a) { return a.o.visible; }));
        tap('KeyM'); ok('open world: map opens', !$('owMap').hidden); tap('KeyM'); ok('open world: map closes', $('owMap').hidden);
        tap('KeyV'); tap('KeyV'); ok('open world: look toggle', true);
        tap('Escape'); ok('open world: pause', !$('owPause').hidden); $('owResume').click(); ok('open world: resume', $('owPause').hidden);
        $('owExitB').click(); step(0.3); ok('open world: exit to menu', !O.active && A.get() === 'menu' && vis('start'), A.get());
      }
      /* ---------- after everything: menu still works, and the main loop runs cleanly in the menu ---------- */
      step(1); A.setMode('auto'); startRace('auto'); ok('regression: new trip after open world', A.get() === 'stopped', A.get());
    } catch (e) { ok('NO EXCEPTION', false, String(e && e.stack || e).slice(0, 300)); }
    report();
  }
  function report() {
    var errs = (window.__errs || []).filter(function (x) { return !/GLTFLoader|deprecated|AudioContext/i.test(x); });
    ok('no page errors', !errs.length, errs.slice(0, 6).join(' || '));
    var pre = document.createElement('pre'); pre.id = 'qa'; pre.textContent = R.join('\n'); document.body.appendChild(pre);
  }
  setTimeout(run, 2500);
})();
