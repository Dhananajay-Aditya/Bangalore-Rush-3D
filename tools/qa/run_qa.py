#!/usr/bin/env python3
"""Run the scripted QA pass (tools/qa/qa.js) in headless Chrome against index.html and print the results."""
import html, os, re, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
src = open(os.path.join(ROOT, 'index.html')).read()
hook = ('<script>window.__sbrTest={};window.__errs=[];addEventListener("error",function(e){__errs.push(e.message+" @"+(e.filename||"").split("/").pop()+":"+e.lineno)});'
        'addEventListener("unhandledrejection",function(e){__errs.push("rejection "+e.reason)});(function(){var ce=console.error;console.error=function(){__errs.push("console.error "+[].join.call(arguments," ").slice(0,200));ce.apply(console,arguments)}})();</script>')
src = src.replace('<title>Bangalore Rush</title>', '<title>QA</title>' + hook, 1)
src = src[:src.index('</body></html>')] + '<script src="tools/qa/qa.js"></script></body></html>'
page = os.path.join(ROOT, '_qa.html'); open(page, 'w').write(src)
try:
    out = subprocess.run(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
                          '--allow-file-access-from-files', '--window-size=480,300', '--virtual-time-budget=200000', '--dump-dom', 'file://' + page],
                         capture_output=True, text=True, timeout=2400).stdout
finally:
    os.remove(page)
m = re.search(r'<pre id="qa">(.*?)</pre>', out, re.S)
res = html.unescape(m.group(1)) if m else 'NO RESULT (page did not finish)'
print(res)
sys.exit(0 if m and 'FAIL' not in res else 1)
