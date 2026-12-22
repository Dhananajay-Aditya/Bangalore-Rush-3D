/* Bangalore Rush 3D: web2 payments. A small shop of cosmetic auto paint jobs paid through Razorpay Checkout (UPI, cards,
   net banking and wallets such as Paytm and PhonePe), and a UPI tip jar (QR code, or a tap-to-pay link on phones).
   Needs the local race server (tools/race_server.py), which keeps the prices and the Razorpay secret, creates each order
   and checks Razorpay's signature before a paint job unlocks. Card, UPI and bank details are entered only in Razorpay's
   own checkout window or your UPI app: this page never sees them. Paint jobs are cosmetic (they change nothing in play). */
(function () {
  'use strict';
  var SKINS = { std: { name: 'Bangalore green and yellow', body: '#f2b705', roof: '#1e7b4f' }, skin_gold: { name: 'Gold Rush', body: '#d4a017', roof: '#2a2217' },
    skin_metro: { name: 'Namma Metro purple', body: '#6b2d7a', roof: '#d5d9de' }, skin_classic: { name: 'Classic black and yellow', body: '#f2b705', roof: '#1b1b1b' } };
  var LS = { owned: 'br.skins.owned', active: 'br.skins.active' }, cfg = null, ui = {};
  function load(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function owned() { try { var o = JSON.parse(load(LS.owned, '[]')); return Array.isArray(o) ? o : []; } catch (e) { return []; } }
  function active() { var a = load(LS.active, 'std'); return SKINS[a] && (a === 'std' || owned().indexOf(a) >= 0) ? a : 'std'; }
  /* the engine and the open world read the paint job from here */
  window.BR_SKIN = function () { return SKINS[active()]; };
  function setActive(k) { save(LS.active, k); try { window.dispatchEvent(new Event('br:skin')); } catch (e) {} render(); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function say(m) { ui.msg.textContent = m; }
  function script(src) {
    return new Promise(function (res, rej) {
      if (document.querySelector('script[src="' + src + '"]')) return res();
      var s = document.createElement('script'); s.src = src; s.async = true; s.onload = res; s.onerror = function () { rej(new Error('could not load ' + src)); }; document.head.appendChild(s);
    });
  }
  function post(path, body) {
    return fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || ('server answered ' + r.status)); return j; }); });
  }

  /* ---------- Razorpay checkout ---------- */
  function buy(item) {
    say('Starting checkout…');
    Promise.all([post('/api/pay/order', { item: item }), script('https://checkout.razorpay.com/v1/checkout.js')]).then(function (r) {
      var o = r[0];
      var rz = new window.Razorpay({
        key: o.key_id, order_id: o.order_id, amount: o.amount, currency: o.currency, name: 'Bangalore Rush', description: o.name,
        theme: { color: '#f4c430' }, modal: { ondismiss: function () { say('Checkout closed. Nothing was charged.'); } },
        handler: function (resp) {
          say('Checking the payment…');
          post('/api/pay/verify', { razorpay_order_id: resp.razorpay_order_id, razorpay_payment_id: resp.razorpay_payment_id, razorpay_signature: resp.razorpay_signature })
            .then(function (v) {
              if (!v.ok || !SKINS[v.item]) throw new Error(v.error || 'not verified');
              var o2 = owned(); if (o2.indexOf(v.item) < 0) o2.push(v.item); save(LS.owned, JSON.stringify(o2));
              setActive(v.item); say('Paid and verified. ' + SKINS[v.item].name + ' is now on your auto.');
            }).catch(function (e) { say('Payment received by Razorpay but not verified here (' + e.message + '). Keep your receipt and contact support.'); });
        }
      });
      rz.on('payment.failed', function (e) { say('Payment failed: ' + String(e && e.error && e.error.description || 'unknown reason').slice(0, 120)); });
      rz.open();
    }).catch(function (e) { say(String(e.message || e)); });
  }

  /* ---------- UPI tip jar ---------- */
  function upiLink(amount) {
    var q = new URLSearchParams({ pa: cfg.upi, pn: cfg.upi_name || 'Bangalore Rush', am: String(amount), cu: 'INR', tn: 'Bangalore Rush tip' });
    return 'upi://pay?' + q.toString();
  }
  function tip(amount) {
    var link = upiLink(amount), box = ui.qr; box.textContent = '';
    var mobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
    var a = el('a', 'wbtn go', 'Open a UPI app to pay ₹' + amount); a.href = link; a.rel = 'noopener';
    if (mobile) { box.appendChild(a); say('Tap to pay ₹' + amount + ' with Google Pay, PhonePe, Paytm or BHIM.'); return; }
    say('Scan with any UPI app (Google Pay, PhonePe, Paytm, BHIM) to tip ₹' + amount + '.');
    script('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js').then(function () {
      var q = el('div'); q.style.background = '#fff'; q.style.padding = '8px'; q.style.width = 'max-content'; q.style.borderRadius = '8px'; box.appendChild(q);
      new window.QRCode(q, { text: link, width: 160, height: 160, correctLevel: window.QRCode.CorrectLevel.M });
      box.appendChild(el('p', 'wmsg', 'Paying to ' + cfg.upi));
    }).catch(function () { box.appendChild(a); });
  }

  /* ---------- UI ---------- */
  function build() {
    var box = ui.box = el('div', 'wallet'); box.setAttribute('aria-label', 'Shop and support');
    var lab = el('p', 'lab', 'Shop and support'); lab.style.margin = '0';
    ui.skins = el('div', 'wrow'); ui.tips = el('div', 'wrow'); ui.qr = el('div'); ui.msg = el('p', 'wmsg'); ui.msg.setAttribute('role', 'status');
    box.appendChild(lab); box.appendChild(ui.skins); box.appendChild(ui.tips); box.appendChild(ui.qr); box.appendChild(ui.msg);
    var after = document.querySelector('.wallet'), hint = document.getElementById('mainHint');
    if (after && after.parentNode) after.parentNode.insertBefore(box, after.nextSibling); else if (hint) hint.parentNode.insertBefore(box, hint);
  }
  function render() {
    if (!ui.skins) return;
    var s = ui.skins, own = owned(), act = active(); s.textContent = '';
    Object.keys(SKINS).forEach(function (k) {
      var sk = SKINS[k], have = k === 'std' || own.indexOf(k) >= 0, b = el('button', 'wbtn' + (k === act ? ' go' : ''));
      b.type = 'button';
      var sw = el('span'); sw.style.cssText = 'display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px;background:linear-gradient(135deg,' + sk.body + ' 50%,' + sk.roof + ' 50%)';
      b.appendChild(sw);
      var price = cfg && cfg.catalog && cfg.catalog[k] ? ' · ₹' + cfg.catalog[k].rupees : '';
      b.appendChild(document.createTextNode(sk.name + (k === act ? ' (on)' : have ? '' : price)));
      b.setAttribute('aria-pressed', k === act ? 'true' : 'false');
      b.addEventListener('click', function () {
        if (have) { setActive(k); say(sk.name + ' is on your auto.'); return; }
        if (!cfg) return say('The shop works when the game is opened through the local race server (python3 tools/race_server.py).');
        if (!cfg.razorpay) return say('Payments are not set up yet: start the server with RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET (see README).');
        buy(k);
      });
      s.appendChild(b);
    });
    var t = ui.tips; t.textContent = '';
    if (cfg && cfg.upi) {
      t.appendChild(el('span', 'wnet', 'Tip the developer by UPI:'));
      [20, 50, 100].forEach(function (a) { var b = el('button', 'wbtn', '₹' + a); b.type = 'button'; b.addEventListener('click', function () { tip(a); }); t.appendChild(b); });
    }
    if (cfg && cfg.razorpay && cfg.test && !ui.msg.textContent) say('Test mode: use Razorpay test cards or UPI id success@razorpay. No real money moves.');
  }
  build(); render();
  if (location.protocol !== 'file:') fetch('/api/pay/config', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (c) { cfg = c && typeof c === 'object' ? c : null; render(); }).catch(function () { render(); });
})();
