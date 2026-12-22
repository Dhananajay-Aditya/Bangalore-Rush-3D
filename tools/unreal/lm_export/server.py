#!/usr/bin/env python3
"""Serves the web game folder on 127.0.0.1 and accepts POST /save?name=<file> from export.html, writing the exported
landmark GLBs to tools/blender/out/landmarks/ (for the Unreal import)."""
import http.server, os, re, sys, urllib.parse
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
OUT = os.path.join(ROOT, 'tools', 'blender', 'out', 'landmarks'); os.makedirs(OUT, exist_ok=True)
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def log_message(self, *a): pass
    def do_POST(self):
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query); name = q.get('name', [''])[0]
        if not re.fullmatch(r'[a-z0-9_]+\.(glb|json)', name): self.send_response(400); self.end_headers(); return
        n = int(self.headers.get('Content-Length', 0)); data = self.rfile.read(n)
        open(os.path.join(OUT, name), 'wb').write(data); print('saved', name, len(data), flush=True)
        self.send_response(200); self.end_headers()
http.server.ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1]) if len(sys.argv) > 1 else 8811), H).serve_forever()
