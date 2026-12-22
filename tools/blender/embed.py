#!/usr/bin/env python3
"""Embed the Blender-made models (tools/blender/out/*.glb) in js/models-blender-data.js so the game also runs from a
double-clicked file. Run after Blender: python3 tools/blender/embed.py"""
import base64, os
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, 'tools', 'blender', 'out'); OUT = os.path.join(ROOT, 'js', 'models-blender-data.js')
items = sorted(f for f in os.listdir(SRC) if f.endswith('.glb'))
with open(OUT, 'w') as f:
    f.write('/* Models made in Blender for Bangalore Rush 3D (tools/blender/*.py), embedded as base64 GLB. */\nwindow.BLR_GLB = {\n')
    for n in items:
        f.write('  %s: "%s",\n' % (n[:-4], base64.b64encode(open(os.path.join(SRC, n), 'rb').read()).decode()))
    f.write('};\n')
print('wrote', OUT, os.path.getsize(OUT) // 1024, 'KB:', items)
