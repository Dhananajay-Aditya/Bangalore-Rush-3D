#!/usr/bin/env python3
"""Local race server for Bangalore Rush 3D: online races on your own Wi-Fi, without claude.ai.

  python3 tools/race_server.py              then open the address it prints, on this laptop and on your friends' devices
  python3 tools/race_server.py --port 9000  use another port

It serves the game (index.html and js/) and passes race positions between players, so the game's Create race and Join
buttons work as they do on the claude.ai share link (js/local-room.js is the browser side). Python standard library only.
Players must reach this laptop: the same Wi-Fi, or a tunnel such as ngrok or Cloudflare Tunnel for friends elsewhere.
Races live in memory and nothing is written to disk. Only the game files are served, never the rest of the folder.
Stop it with Ctrl+C.
"""
import base64, hashlib, hmac, json, os, re, socket, ssl, sys, threading, time, urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOM_RE = re.compile(r'^[a-z0-9][a-z0-9_.-]{0,47}$')   # same grammar as claude.ai room names
PEER_RE = re.compile(r'^[a-z0-9]{8,32}$')
KEY_RE = re.compile(r'^[a-z0-9]{16,64}$')               # each player's secret: only its owner can update or remove a peer
TTL = 6.0                                              # a player who stops polling for this long has left
MAX_ROOMS, MAX_PEERS, MAX_PRESENCE = 200, 32, 4096
ROOMS = {}                                             # room name -> {peer: {'presence', 'seen', 't', 'key'}}
LOCK = threading.Lock()
LAN = ''

# ---------------- payments (optional) ----------------
# Razorpay checkout (UPI, cards, net banking, wallets) for cosmetic auto paint jobs, and a UPI tip jar.
# Set these in the environment before starting the server; nothing here is ever sent to the browser except the public
# key id and the UPI id:  RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET (test keys start rzp_test_), UPI_ID (e.g. name@okaxis), UPI_NAME.
# Prices live only here: the browser names an item, the server decides what it costs, and a purchase only unlocks after
# Razorpay's HMAC signature on (order id | payment id) checks out with the secret.
CATALOG = {
    'skin_gold': {'name': 'Gold Rush auto paint', 'paise': 4900},
    'skin_metro': {'name': 'Namma Metro purple auto paint', 'paise': 4900},
    'skin_classic': {'name': 'Classic black and yellow auto paint', 'paise': 2900},
}
RZP_ID, RZP_SECRET = os.environ.get('RAZORPAY_KEY_ID', ''), os.environ.get('RAZORPAY_KEY_SECRET', '')
UPI_ID, UPI_NAME = os.environ.get('UPI_ID', ''), os.environ.get('UPI_NAME', 'Bangalore Rush')
LEDGER = os.path.join(ROOT, 'tools', 'purchases.json')   # local record of verified payments (not served)
ORDERS = {}                                              # order id -> item, created here (so verify knows the item)
ORDER_TIMES = []                                         # simple rate limit on order creation
UPI_RE = re.compile(r'^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$')
CTX = ssl.create_default_context(cafile='/etc/ssl/cert.pem') if os.path.exists('/etc/ssl/cert.pem') else ssl.create_default_context()


def rzp_order(item):
    body = json.dumps({'amount': CATALOG[item]['paise'], 'currency': 'INR', 'receipt': 'br-%s-%d' % (item, int(time.time())), 'notes': {'item': item}}).encode()
    req = urllib.request.Request('https://api.razorpay.com/v1/orders', data=body, method='POST', headers={
        'Content-Type': 'application/json', 'Authorization': 'Basic ' + base64.b64encode(('%s:%s' % (RZP_ID, RZP_SECRET)).encode()).decode()})
    with urllib.request.urlopen(req, timeout=20, context=CTX) as r:
        return json.loads(r.read())


def record(entry):
    try:
        data = json.load(open(LEDGER)) if os.path.exists(LEDGER) else []
    except ValueError:
        data = []
    data.append(entry)
    with open(LEDGER, 'w') as f:
        json.dump(data, f, indent=1)


def prune():
    t = time.time()
    for name in list(ROOMS):
        r = ROOMS[name]
        for p in [p for p, v in r.items() if t - v['seen'] > TTL]:
            del r[p]
        if not r:
            del ROOMS[name]


def key_hash(k):
    return hashlib.sha256(k.encode()).hexdigest()


def owns(rec, key):
    return rec is not None and KEY_RE.match(key or '') is not None and hmac.compare_digest(rec['key'], key_hash(key))


def snapshot(name):
    return [{'peer': p, 'presence': v['presence'], 't': v['t']} for p, v in ROOMS.get(name, {}).items()]


class Handler(SimpleHTTPRequestHandler):
    timeout = 15                                       # drop connections that stall mid-request

    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def log_message(self, fmt, *args):   # keep the console quiet
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('X-Frame-Options', 'SAMEORIGIN')
        super().end_headers()

    def send_json(self, code, obj):
        body = json.dumps(obj, separators=(',', ':')).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    @staticmethod
    def game_file(path):
        return path in ('/', '/index.html') or (re.match(r'^/js/[A-Za-z0-9_.-]+\.js$', path) is not None)

    def do_HEAD(self):
        if not self.game_file(urlparse(self.path).path):
            return self.send_error(404)
        return super().do_HEAD()

    def do_GET(self):
        u = urlparse(self.path)
        if u.path == '/api/pay/config':
            return self.send_json(200, {'razorpay': bool(RZP_ID and RZP_SECRET), 'key_id': RZP_ID if RZP_SECRET else '', 'test': RZP_ID.startswith('rzp_test_'),
                                        'upi': UPI_ID if UPI_RE.match(UPI_ID or '') else '', 'upi_name': UPI_NAME[:40],
                                        'catalog': {k: {'name': v['name'], 'rupees': v['paise'] / 100} for k, v in CATALOG.items()}})
        if u.path == '/api/ping':
            return self.send_json(200, {'ok': True, 'lan': LAN})
        m = re.match(r'^/api/room/([^/]+)/peers$', u.path)
        if m:
            q = parse_qs(u.query)
            name, peer, key = m.group(1), (q.get('peer') or [''])[0], (q.get('key') or [''])[0]
            if not ROOM_RE.match(name):
                return self.send_json(400, {'error': 'room'})
            with LOCK:
                prune()
                r = ROOMS.get(name)
                if r and owns(r.get(peer), key):
                    r[peer]['seen'] = time.time()
                return self.send_json(200, {'peers': snapshot(name)})
        if not self.game_file(u.path):
            return self.send_error(404)
        return super().do_GET()

    def read_json(self, limit=2048):
        try:
            n = int(self.headers.get('Content-Length') or 0)
        except ValueError:
            return None
        if n <= 0 or n > limit:
            return None
        try:
            d = json.loads(self.rfile.read(n))
        except (ValueError, UnicodeDecodeError, RecursionError):
            return None
        return d if isinstance(d, dict) else None

    def pay(self, path):
        if not (RZP_ID and RZP_SECRET):
            return self.send_json(503, {'error': 'payments are not set up on this server'})
        d = self.read_json()
        if d is None:
            return self.send_json(400, {'error': 'bad request'})
        if path == 'order':
            item = str(d.get('item', ''))
            if item not in CATALOG:
                return self.send_json(400, {'error': 'unknown item'})
            with LOCK:
                now = time.time(); ORDER_TIMES[:] = [t for t in ORDER_TIMES if now - t < 60]
                if len(ORDER_TIMES) >= 20:
                    return self.send_json(429, {'error': 'too many orders, try again in a minute'})
                ORDER_TIMES.append(now)
            try:
                o = rzp_order(item)
            except Exception as e:                       # network or Razorpay error: report without the secret
                return self.send_json(502, {'error': 'Razorpay did not create the order (%s)' % type(e).__name__})
            with LOCK:
                ORDERS[o['id']] = item
            return self.send_json(200, {'order_id': o['id'], 'amount': o['amount'], 'currency': o['currency'], 'name': CATALOG[item]['name'], 'key_id': RZP_ID})
        if path == 'verify':
            oid, pid, sig = str(d.get('razorpay_order_id', '')), str(d.get('razorpay_payment_id', '')), str(d.get('razorpay_signature', ''))
            with LOCK:
                item = ORDERS.get(oid)
            if not item or not re.match(r'^pay_[A-Za-z0-9]{6,40}$', pid) or not re.match(r'^[0-9a-f]{64}$', sig):
                return self.send_json(400, {'ok': False, 'error': 'unknown order or malformed payment'})
            good = hmac.new(RZP_SECRET.encode(), ('%s|%s' % (oid, pid)).encode(), hashlib.sha256).hexdigest()
            if not hmac.compare_digest(good, sig):
                return self.send_json(400, {'ok': False, 'error': 'signature check failed'})
            with LOCK:
                ORDERS.pop(oid, None)
                record({'item': item, 'order_id': oid, 'payment_id': pid, 'paise': CATALOG[item]['paise'], 'at': time.strftime('%Y-%m-%dT%H:%M:%S')})
            return self.send_json(200, {'ok': True, 'item': item})
        return self.send_error(404)

    def do_POST(self):
        u = urlparse(self.path)
        pm = re.match(r'^/api/pay/(order|verify)$', u.path)
        if pm:
            return self.pay(pm.group(1))
        m = re.match(r'^/api/room/([^/]+)/(presence|leave)$', u.path)
        if not m:
            return self.send_error(404)
        try:
            n = int(self.headers.get('Content-Length') or 0)
        except ValueError:
            n = -1
        if n <= 0 or n > MAX_PRESENCE + 256:
            return self.send_json(413, {'error': 'size'})
        try:
            data = json.loads(self.rfile.read(n))
        except (ValueError, UnicodeDecodeError, RecursionError):
            return self.send_json(400, {'error': 'json'})
        name = m.group(1)
        peer = str(data.get('peer', '')) if isinstance(data, dict) else ''
        key = str(data.get('key', '')) if isinstance(data, dict) else ''
        if not ROOM_RE.match(name) or not PEER_RE.match(peer) or not KEY_RE.match(key):
            return self.send_json(400, {'error': 'id'})
        with LOCK:
            prune()
            rec = ROOMS.get(name, {}).get(peer)
            if rec is not None and not owns(rec, key):
                return self.send_json(403, {'error': 'not yours'})
            if m.group(2) == 'leave':
                ROOMS.get(name, {}).pop(peer, None)
                return self.send_json(200, {'peers': snapshot(name)})
            pres = data.get('presence')
            if not isinstance(pres, dict) or len(json.dumps(pres)) > MAX_PRESENCE:
                return self.send_json(400, {'error': 'presence'})
            r = ROOMS.get(name)
            if r is None:
                if len(ROOMS) >= MAX_ROOMS:
                    return self.send_json(503, {'error': 'busy'})
                r = ROOMS[name] = {}
            if peer not in r and len(r) >= MAX_PEERS:
                return self.send_json(503, {'error': 'race full'})
            old = r.get(peer)
            t = old['t'] if old and old['presence'] == pres else int(time.time() * 1000)
            r[peer] = {'presence': pres, 'seen': time.time(), 't': t, 'key': old['key'] if old else key_hash(key)}
            return self.send_json(200, {'peers': snapshot(name)})


def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('10.255.255.255', 1))   # picks the Wi-Fi interface; no packet is sent
        return s.getsockname()[0]
    except OSError:
        return '127.0.0.1'
    finally:
        s.close()


def main():
    global LAN
    try:
        port = int(sys.argv[sys.argv.index('--port') + 1]) if '--port' in sys.argv else 8765
        assert 1 <= port <= 65535
    except (IndexError, ValueError, AssertionError):
        raise SystemExit('usage: python3 tools/race_server.py [--port 1-65535]')
    srv = ThreadingHTTPServer(('0.0.0.0', port), Handler)
    LAN = 'http://%s:%d' % (lan_ip(), port)
    print('Bangalore Rush race server')
    print('  On this laptop:          http://localhost:%d' % port)
    print('  Friends on your Wi-Fi:   %s' % LAN)
    print('  Payments: Razorpay %s, UPI tips %s' % ('on (%s mode)' % ('test' if RZP_ID.startswith('rzp_test_') else 'LIVE') if RZP_ID and RZP_SECRET else 'off (set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET)', 'on' if UPI_RE.match(UPI_ID or '') else 'off (set UPI_ID)'))
    print('Create a race in the game, share the code, and have friends open the Wi-Fi address and join. Ctrl+C stops it.')
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print('\nStopped.')


if __name__ == '__main__':
    main()
