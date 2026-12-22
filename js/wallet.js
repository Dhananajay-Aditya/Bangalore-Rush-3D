/* Bangalore Rush 3D: connect a web3 wallet (MetaMask, Coinbase Wallet, Rabby, Brave and other EIP-1193 / EIP-6963
   Ethereum wallets).
   What it does: shows your address and network in the menu, can use your short address as your racing name, and lets
   you sign a finished run's score with your wallet, giving a tamper-proof proof (message + signature) that anyone can
   check with a signature verifier, plus a list of your signed scores.
   What it never does: it asks only for eth_requestAccounts / eth_accounts / eth_chainId and personal_sign (a plain-text
   message the wallet shows you before you approve). No transactions, no token approvals, no network switching, and it
   never sees a private key or recovery phrase. Signing costs no gas. Text from the wallet is only shown as plain text. */
(function () {
  'use strict';
  var LS = { addr: 'br.wallet.addr', scores: 'br.wallet.scores', name: 'br.wallet.name' };
  var CHAINS = { 1: 'Ethereum', 10: 'Optimism', 56: 'BNB Chain', 137: 'Polygon', 324: 'zkSync Era', 8453: 'Base', 42161: 'Arbitrum', 43114: 'Avalanche', 59144: 'Linea', 11155111: 'Sepolia testnet', 17000: 'Holesky testnet' };
  var providers = [], prov = null, addr = '', chain = 0, ui = {}, lastRun = null;

  function load(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function short(a) { return a ? a.slice(0, 6) + '…' + a.slice(-4) : ''; }
  function isAddr(a) { return typeof a === 'string' && /^0x[0-9a-fA-F]{40}$/.test(a); }
  function hexUtf8(s) { var b = new TextEncoder().encode(s), h = '0x'; for (var i = 0; i < b.length; i++) h += ('0' + b[i].toString(16)).slice(-2); return h; }
  function say(m) { if (ui.msg) ui.msg.textContent = m; }

  /* ---------- finding wallets: EIP-6963 announcements, then the classic window.ethereum ---------- */
  window.addEventListener('eip6963:announceProvider', function (e) {
    var d = e.detail; if (!d || !d.provider || !d.info) return;
    if (!providers.some(function (p) { return p.info.uuid === d.info.uuid; })) providers.push({ info: { uuid: String(d.info.uuid), name: String(d.info.name || 'Wallet').slice(0, 40), rdns: String(d.info.rdns || '') }, provider: d.provider });
    render();
  });
  function discover() { try { window.dispatchEvent(new Event('eip6963:requestProvider')); } catch (e) {} }
  function allProviders() {
    var list = providers.slice();
    if (window.ethereum && !list.some(function (p) { return p.provider === window.ethereum; })) list.push({ info: { uuid: 'injected', name: window.ethereum.isMetaMask ? 'MetaMask' : 'Browser wallet', rdns: '' }, provider: window.ethereum });
    return list;
  }

  function req(method, params) { return prov.request(params ? { method: method, params: params } : { method: method }); }
  function setChain(id) { chain = typeof id === 'string' ? parseInt(id, 16) : +id || 0; render(); }
  function setAccounts(a) {
    var x = (a && a[0]) || '';
    addr = isAddr(x) ? x : '';
    save(LS.addr, addr || null); render();
  }
  function use(p) {
    if (prov && prov.removeListener) { try { prov.removeListener('accountsChanged', setAccounts); prov.removeListener('chainChanged', setChain); } catch (e) {} }
    prov = p.provider;
    if (prov.on) { prov.on('accountsChanged', setAccounts); prov.on('chainChanged', setChain); }
  }
  function connect(p) {
    use(p); say('Approve the connection in ' + p.info.name + '…');
    req('eth_requestAccounts').then(function (a) { setAccounts(a); return req('eth_chainId'); }).then(function (c) { setChain(c); say(addr ? 'Connected. The game can see your address only, never your funds.' : ''); })
      .catch(function (e) { say(e && e.code === 4001 ? 'Connection cancelled.' : 'Could not connect: ' + String(e && e.message || e).slice(0, 120)); });
  }
  /* reconnect quietly if this site was already approved (eth_accounts never opens a prompt) */
  function quiet() {
    if (!load(LS.addr, '')) return;
    var list = allProviders(); if (!list.length) return;
    use(list[0]);
    req('eth_accounts').then(function (a) { setAccounts(a); return addr ? req('eth_chainId') : null; }).then(function (c) { if (c) setChain(c); }).catch(function () {});
  }
  function disconnect() {
    var p = prov; addr = ''; chain = 0; save(LS.addr, null); render(); say('Disconnected.');
    if (p) p.request({ method: 'wallet_revokePermissions', params: [{ eth_accounts: {} }] }).catch(function () {});   /* where the wallet supports it */
  }

  /* ---------- signed scores ---------- */
  function scores() { try { var s = JSON.parse(load(LS.scores, '[]')); return Array.isArray(s) ? s : []; } catch (e) { return []; } }
  function signRun() {
    if (!lastRun) return;
    if (!addr) { say('Connect your wallet in the menu first.'); ui.finMsg.textContent = 'Connect your wallet from the menu first (New trip, then Connect wallet).'; return; }
    var n = new Uint8Array(8); crypto.getRandomValues(n);
    var msg = ['Bangalore Rush score', 'Player: ' + addr, 'Mode: ' + lastRun.mode, 'Route: ' + lastRun.from + ' to ' + lastRun.to + ' (' + lastRun.km + ' km)',
      'Score: ' + lastRun.score, 'Time: ' + lastRun.time, 'Stars: ' + lastRun.stars + ' of 3', 'Date: ' + new Date().toISOString(),
      'Nonce: ' + Array.prototype.map.call(n, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''),
      'This signature only records a game score. It is not a transaction and costs nothing.'].join('\n');
    ui.finMsg.textContent = 'Check the message in your wallet and approve…';
    req('personal_sign', [hexUtf8(msg), addr]).then(function (sig) {
      if (typeof sig !== 'string' || !/^0x[0-9a-fA-F]{130}$/.test(sig)) throw new Error('unexpected signature');
      var list = scores(); list.unshift({ message: msg, signature: sig, address: addr, score: lastRun.score, route: lastRun.from + ' → ' + lastRun.to, mode: lastRun.mode, date: new Date().toISOString() });
      save(LS.scores, JSON.stringify(list.slice(0, 50)));
      lastRun.proof = { message: msg, signature: sig, address: addr };
      ui.finMsg.textContent = 'Signed ✓ Your score is now provable. Copy the proof to share it.'; ui.finCopy.hidden = false; render();
    }).catch(function (e) { ui.finMsg.textContent = e && e.code === 4001 ? 'Signing cancelled.' : 'Could not sign: ' + String(e && e.message || e).slice(0, 120); });
  }
  function copyProof(p) {
    var t = JSON.stringify(p, null, 2);
    try { navigator.clipboard.writeText(t).then(function () { flash('Proof copied. Anyone can check it with a signature verifier (for example Etherscan → Verify Signature).'); }, function () { flash('Copy blocked by the browser.'); }); } catch (e) { flash('Copy blocked by the browser.'); }
  }
  function flash(m) { if (ui.finMsg && !document.getElementById('fin').hidden) ui.finMsg.textContent = m; else say(m); }

  /* ---------- UI ---------- */
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function build() {
    var css = document.createElement('style');
    css.textContent = '.wallet{border:1px solid var(--line);border-radius:12px;padding:10px 12px;display:grid;gap:8px;background:#ffffff08}' +
      '.wallet .wrow{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.wallet .waddr{font:600 .85rem ui-monospace,monospace}.wallet .wnet{color:var(--muted);font-size:.78rem}' +
      '.wallet .wmsg{margin:0;color:var(--muted);font-size:.76rem;line-height:1.35}.wallet details{font-size:.78rem;color:var(--muted)}.wallet details li{margin:3px 0}' +
      '.wallet .wbtn{font:600 .8rem var(--body);padding:7px 11px;border-radius:9px;border:1px solid var(--line);background:#23252a;color:var(--ink);cursor:pointer}.wallet .wbtn.go{background:#f6851b;border-color:#f6851b;color:#141518}' +
      '#finWallet{display:grid;gap:6px;margin-top:4px}#finWallet .wmsg{margin:0;color:var(--muted);font-size:.8rem}';
    document.head.appendChild(css);
    var box = ui.box = el('div', 'wallet'); box.setAttribute('aria-label', 'Web3 wallet');
    var lab = el('p', 'lab', 'Web3 wallet'); lab.style.margin = '0';
    ui.row = el('div', 'wrow'); ui.msg = el('p', 'wmsg'); ui.msg.setAttribute('role', 'status');
    ui.list = el('details'); ui.list.appendChild(el('summary', null, 'Your signed scores'));
    ui.ol = el('ol'); ui.ol.style.margin = '6px 0 0'; ui.ol.style.paddingLeft = '18px'; ui.list.appendChild(ui.ol);
    box.appendChild(lab); box.appendChild(ui.row); box.appendChild(ui.msg); box.appendChild(ui.list);
    var hint = document.getElementById('mainHint'); if (hint) hint.parentNode.insertBefore(box, hint); else document.getElementById('start').appendChild(box);
    /* finish screen: sign this run */
    var fw = ui.fin = el('div'); fw.id = 'finWallet';
    var r = el('div', 'row'); ui.finSign = el('button', 'btn ghost', 'Sign score with wallet'); ui.finSign.type = 'button';
    ui.finCopy = el('button', 'btn ghost', 'Copy proof'); ui.finCopy.type = 'button'; ui.finCopy.hidden = true;
    ui.finMsg = el('p', 'wmsg'); ui.finMsg.setAttribute('role', 'status');
    r.appendChild(ui.finSign); r.appendChild(ui.finCopy); fw.appendChild(r); fw.appendChild(ui.finMsg);
    var finRow = document.querySelector('#fin .row'); if (finRow) finRow.parentNode.insertBefore(fw, finRow.nextSibling);
    ui.finSign.addEventListener('click', signRun);
    ui.finCopy.addEventListener('click', function () { if (lastRun && lastRun.proof) copyProof(lastRun.proof); });
  }
  function render() {
    if (!ui.row) return;
    var r = ui.row; r.textContent = '';
    if (addr) {
      r.appendChild(el('span', 'waddr', short(addr))); r.appendChild(el('span', 'wnet', CHAINS[chain] || (chain ? 'Chain ' + chain : '')));
      var nm = el('button', 'wbtn', 'Use as racing name'); nm.type = 'button';
      nm.addEventListener('click', function () { var i = document.getElementById('netNick'); if (i) { i.value = short(addr).slice(0, 16); i.dispatchEvent(new Event('input')); say('Your racing name is now ' + short(addr) + '.'); } });
      var dc = el('button', 'wbtn', 'Disconnect'); dc.type = 'button'; dc.addEventListener('click', disconnect);
      r.appendChild(nm); r.appendChild(dc);
    } else {
      var list = allProviders();
      if (!list.length) { r.appendChild(el('span', 'wnet', 'No wallet found. Install MetaMask, Coinbase Wallet, Rabby or another Ethereum wallet, then reload.')); }
      list.forEach(function (p) {
        var b = el('button', 'wbtn go', list.length > 1 ? 'Connect ' + p.info.name : 'Connect wallet'); b.type = 'button';
        b.addEventListener('click', function () { connect(p); }); r.appendChild(b);
      });
    }
    var s = scores(); ui.list.hidden = !s.length; ui.ol.textContent = '';
    s.slice(0, 10).forEach(function (x) {
      var li = el('li', null, Number(x.score || 0).toLocaleString() + ' · ' + String(x.route || '') + ' · ' + String(x.mode || '') + ' · ' + short(String(x.address || '')) + ' ');
      var cp = el('button', 'wbtn', 'Copy proof'); cp.type = 'button'; cp.style.padding = '2px 8px';
      cp.addEventListener('click', function () { copyProof({ message: x.message, signature: x.signature, address: x.address }); });
      li.appendChild(cp); ui.ol.appendChild(li);
    });
    if (ui.finSign) ui.finSign.textContent = addr ? 'Sign score with wallet' : 'Sign score with wallet (connect in menu)';
  }
  /* the game announces every finished route */
  document.addEventListener('br:finish', function (e) {
    var d = e.detail || {}; lastRun = { mode: String(d.mode || ''), from: String(d.from || ''), to: String(d.to || ''), km: Number(d.km) || 0, score: Number(d.score) || 0, time: String(d.time || ''), stars: Number(d.stars) || 0 };
    if (ui.finMsg) { ui.finMsg.textContent = addr ? 'Sign this score with ' + short(addr) + ' to make it provable.' : ''; ui.finCopy.hidden = true; }
  });

  build(); discover(); render(); setTimeout(function () { render(); quiet(); }, 600);
  window.BRWallet = { address: function () { return addr; }, chain: function () { return chain; }, scores: scores };
})();
