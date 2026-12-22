/* Bangalore Rush 3D: online races through the local race server (tools/race_server.py).
   On the claude.ai share link the page gets a live `room` from claude.ai. Anywhere else served over http (the race
   server), this file provides the same small room interface the game uses (join, presence, peers, onPeers, leave) by
   polling the server about 7 times a second, so Create race and Join work on your own Wi-Fi. It does nothing on
   claude.ai, when claude.ai already provides `window.claude`, or for a file opened from disk. Not part of the share build. */
(function () {
  'use strict';
  if (window.claude || location.protocol === 'file:' || /(^|\.)claude(usercontent)?\.(ai|com)$/.test(location.hostname)) return;
  var ABC = 'abcdefghijklmnopqrstuvwxyz0123456789', PEER = '', i, probe = null, rooms = {};
  for (i = 0; i < 16; i++) PEER += ABC.charAt(Math.floor(Math.random() * ABC.length));
  /* secret known only to this tab: the server lets only its holder update or remove this player */
  var KEY = '', rb = new Uint8Array(24); (window.crypto || window.msCrypto).getRandomValues(rb);
  for (i = 0; i < rb.length; i++) KEY += ABC.charAt(rb[i] % 36);

  function api(path, body) {
    var opt = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' } : { cache: 'no-store' };
    return fetch(path, opt).then(function (r) { if (!r.ok) throw new Error('race server answered ' + r.status); return r.json(); });
  }
  /* one named race room: my presence goes up whenever it changed, everyone's comes back on every poll */
  function NamedRoom(name, onLeave) {
    var mine = {}, list = [], hs = [], ch = [], timer = 0, dirty = true, busy = false, alive = true, ok = false;
    function toPeers(rows) {
      return (rows || []).map(function (r) {
        var me = r.peer === PEER;
        return { peer: String(r.peer), by: null, isMe: me, sameTab: me, kind: 'viewer', guest: false, presence: r.presence && typeof r.presence === 'object' ? r.presence : {}, updatedAt: Number(r.t) || 0 };
      });
    }
    function setOk(v) { if (v !== ok) { ok = v; ch.forEach(function (h) { h(ok); }); } }
    function tick() {
      if (!alive) return;
      busy = true;
      var send = dirty; dirty = false;
      var req = send ? api('/api/room/' + name + '/presence', { peer: PEER, key: KEY, presence: mine }) : api('/api/room/' + name + '/peers?peer=' + PEER + '&key=' + KEY);
      req.then(function (res) {
        setOk(true); list = toPeers(res.peers);
        var change = { peers: list, joined: [], left: [], updated: [] };
        hs.slice().forEach(function (h) { try { h(change); } catch (e) { setTimeout(function () { throw e; }, 0); } });
      }, function () { setOk(false); if (send) dirty = true; })
        .then(function () { busy = false; if (alive) timer = setTimeout(tick, dirty ? 40 : 140); });
    }
    this.name = name;
    this.presence = function (patch) {
      Object.keys(patch || {}).forEach(function (k) { if (patch[k] === null) delete mine[k]; else mine[k] = patch[k]; });
      dirty = true;
      if (!busy && alive) { clearTimeout(timer); timer = setTimeout(tick, 0); }
      return Promise.resolve();
    };
    this.peers = function () { return list; };
    this.onPeers = function (h) { hs.push(h); setTimeout(function () { h({ peers: list, joined: list, left: [], updated: [] }); }, 0); return function () { hs = hs.filter(function (x) { return x !== h; }); }; };
    this.emit = function () { return Promise.resolve(); };
    this.on = function () { return function () {}; };
    this.connected = function () { return ok; };
    this.onConnection = function (h) { ch.push(h); setTimeout(function () { h(ok); }, 0); return function () { ch = ch.filter(function (x) { return x !== h; }); }; };
    this.leave = function () { alive = false; clearTimeout(timer); onLeave(); return api('/api/room/' + name + '/leave', { peer: PEER, key: KEY }).then(function () {}, function () {}); };
    tick();
  }
  var ROOM = {
    join: function (name) {
      if (!/^[a-z0-9][a-z0-9_.-]{0,47}$/.test(name)) return Promise.reject({ code: 'invalid_argument', message: 'room name' });
      if (rooms[name]) return Promise.resolve(rooms[name]);
      return api('/api/ping').then(function () {
        return rooms[name] || (rooms[name] = new NamedRoom(name, function () { delete rooms[name]; }));
      }, function () { throw { code: 'upstream_error', message: 'race server not reachable' }; });
    },
    peers: function () { return []; },
    onPeers: function () { return function () {}; },
    presence: function () { return Promise.resolve(); },
    connected: function () { return true; }
  };
  window.__localRace = { lan: '' };
  window.claude = {
    use: function (n) {
      if (n !== 'room') return Promise.resolve(null);
      if (!probe) probe = api('/api/ping').then(function (r) {
        if (!r || r.ok !== true) return null;
        window.__localRace.lan = typeof r.lan === 'string' && /^http:\/\/[0-9.]+:\d+$/.test(r.lan) ? r.lan : '';
        return ROOM;
      }, function () { return null; });
      return probe;
    }
  };
})();
