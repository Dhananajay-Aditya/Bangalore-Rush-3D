#!/usr/bin/env python3
"""Package the game for sharing: writes share/index.html (page content without the outer document wrapper,
which the publishing host adds) and copies the game scripts to share/js/. Run: python3 tools/build_share.py"""
import os, re, shutil
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'share')
src = open(os.path.join(ROOT, 'index.html')).read()
src = re.sub(r'^<!doctype html>.*?<body>\n', '', src, count=1, flags=re.S | re.I)
src = re.sub(r'(\s*</body></html>)+\s*$', '\n', src)
src = src.replace("  if (R3) window.__rush3d = R3;   /* handle for debugging the 3D view from the console */\n", '')
src = src.replace('<script src="js/local-room.js"></script>\n', '')   # the share link uses claude.ai's own live room
os.makedirs(os.path.join(OUT, 'js'), exist_ok=True)
open(os.path.join(OUT, 'index.html'), 'w').write(src)
for f in ('routes-data.js', 'traffic-data.js', 'textures-data.js', 'models-ext-data.js', 'models-blender-data.js', 'models-ext.js', 'ow-data.js', 'openworld.js', 'models.js', 'models-city.js', 'models-landmarks.js', 'models-lm-heritage.js', 'models-lm-temples.js', 'models-lm-modern.js', 'models-famous.js', 'models-signs.js', 'models-glb.js', 'wallet.js', 'payments.js', 'signs-data.js', 'pois-data.js', 'engine3d.js', 'fx3d.js'):
    shutil.copy(os.path.join(ROOT, 'js', f), os.path.join(OUT, 'js', f))
print('share/ ready:', sorted(os.listdir(os.path.join(OUT, 'js'))), os.path.getsize(os.path.join(OUT, 'index.html')), 'bytes page')
