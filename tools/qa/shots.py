#!/usr/bin/env python3
"""Screenshots of the web game for visual checks (headless Chrome, frames stepped through the test hooks).
  python3 tools/qa/shots.py race-auto|race-bike|race-top|ow-day|ow-sunset [out.png]"""
import os, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
scene = sys.argv[1] if len(sys.argv) > 1 else 'race-auto'
out = os.path.abspath(sys.argv[2] if len(sys.argv) > 2 else '/tmp/claude-501/shot_%s.jpg' % scene)
# each scene: setup code, then a per-frame step; frames run in small batches across timers so the page never looks hung
SETUP = {
 'race': '''var A=__sbrTest.api,ts=1e7;function K(c,d){dispatchEvent(new KeyboardEvent(d?"keydown":"keyup",{code:c,key:c,bubbles:true}))}
  A.setMode(MODE);document.getElementById("go").click();for(var i=0;i<6;i++){ts+=50;A.frame(ts)}
  if(document.getElementById("chMain")&&A.get()==="stopped")document.getElementById("chMain").click();A.forcePlay();K("KeyW",true);''',
 'ow': '''var A=__sbrTest.api;A.setMode("free");document.querySelector("[data-spot=ow-mg]").click();document.querySelector("[data-veh=auto]").click();
  document.getElementById("go").click();var D=OW.debug;LOOK'''}
STEP = {'race': 'ts+=50;A.frame(ts);if(n===NF0-1)document.title+=" "+A.get()+" "+JSON.stringify(A.lmarks().map(function(q){return q.k+":"+q.ahead}));', 'ow': 'D.tick(1/30,{gas:n<NGAS});', 'owdrift': 'D.tick(1/10,{gas:true,nitro:n===8,hb:n>16,right:n>16});', 'owcops': 'if(n===0)D.setWanted(3);D.tick(1/4,{});if(n%5===0)document.title+=" |"+D.cops.map(function(c){return c.on?Math.round(Math.hypot(c.x-D.player.x,c.y-D.player.y)):"off"}).join(",")+" w"+D.wanted();'}
GRAB = '''if(window.unwrap)unwrap();var cs=[].slice.call(document.querySelectorAll("canvas")).filter(function(c){var r=c.getBoundingClientRect();return r.width>200&&r.height>150&&getComputedStyle(c).display!=="none"&&!c.closest("[hidden]")});
  var W=innerWidth,H=innerHeight,o=document.createElement("canvas");o.width=W;o.height=H;var g=o.getContext("2d");g.fillStyle="#000";g.fillRect(0,0,W,H);
  cs.forEach(function(c){var r=c.getBoundingClientRect();g.drawImage(c,r.left,r.top,r.width,r.height)});
  [].forEach.call(document.querySelectorAll("button,.ow-steer,.ow-steer i"),function(b){var r=b.getBoundingClientRect(),st=getComputedStyle(b);if(!r.width||st.display==="none"||st.visibility==="hidden"||b.closest("[hidden]")||r.top>H)return;var hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);if(!hit||!(b.contains(hit)||hit.contains(b)))return;
    g.fillStyle=st.backgroundColor;g.strokeStyle="#fff8";g.lineWidth=2;g.beginPath();g.roundRect?g.roundRect(r.left,r.top,r.width,r.height,Math.min(r.width,r.height)/2*(parseFloat(st.borderRadius)>=r.height/2?1:parseFloat(st.borderRadius)/(r.height/2))):g.rect(r.left,r.top,r.width,r.height);g.fill();g.stroke();
    g.fillStyle=st.color;g.font="700 12px system-ui";g.textAlign="center";g.textBaseline="middle";g.fillText((b.innerText||"").split(String.fromCharCode(10)).join(" ").slice(0,14),r.left+r.width/2,r.top+r.height/2)});
  var pre=document.createElement("pre");pre.id="shot";pre.textContent=o.toDataURL("image/jpeg",.9);document.body.appendChild(pre);window.requestAnimationFrame=function(){};console.log("BRDBG grabbed "+pre.textContent.length);if(window.__dbgDom)document.title+=" DOM "+[].map.call(document.querySelectorAll("canvas,#stage,.stage,#owTouch,.pedal"),function(c){var r=c.getBoundingClientRect();return (c.id||c.className)+":"+Math.round(r.left)+","+Math.round(r.top)+","+Math.round(r.width)+"x"+Math.round(r.height)+":"+getComputedStyle(c).display}).join(" ");'''
kind, var = scene.split('-')
NF = int(os.environ.get('NF', '120'))
setup = SETUP[kind].replace('MODE', '"%s"' % ('bike' if var == 'bike' else 'auto'))
if os.environ.get('SKIP'): setup += 'A.skipSeg();A.clearObstacles();'
if var == 'top': setup = 'document.querySelector("[data-view=top]").click();' + setup
setup = setup.replace('LOOK', 'dispatchEvent(new KeyboardEvent("keydown",{code:"KeyV",key:"v",bubbles:true}));' if var == 'sunset' else '')
step = STEP['owdrift' if var == 'drift' else 'owcops' if var == 'cops' else kind].replace('NGAS', str(int(NF * 0.7))).replace('NF0', str(NF))
body = setup + ';var n=0;function go(){try{for(var k=0;k<4&&n<' + str(NF) + ';k++,n++){' + step + '}if(n%20===0)console.log("BRDBG n="+n);if(n<' + str(NF) + ')setTimeout(go,0);else{' + step + GRAB + '}}catch(e){document.title="ERR "+e}}go();'
src = open(os.path.join(ROOT, 'index.html')).read()
TOUCH = ('var mm=window.matchMedia;window.matchMedia=function(q){return /coarse/.test(q)?{matches:true,addListener:function(){},addEventListener:function(){}}:mm.call(window,q)};'
         'function unwrap(){[].forEach.call(document.querySelectorAll("style"),function(t){if(/pointer: ?coarse/.test(t.textContent))t.textContent=t.textContent.replace(/@media \\(pointer: ?coarse\\)/g,"@media all")})}setInterval(unwrap,200);') if os.environ.get('TOUCH') else ''
src = src.replace('<title>Bangalore Rush</title>', '<title>SHOT</title><script>' + TOUCH + 'window.__sbrTest={};window.__sbrShot=1;addEventListener("error",function(e){document.title+=" PAGEERR "+e.message+" @"+(e.filename||"").split("/").pop()+":"+e.lineno});</script>', 1)
src = src[:src.index('</body></html>')] + '<script>addEventListener("load",function(){setTimeout(function(){try{' + body + '}catch(e){document.title="ERR "+e}},2500)});</script></body></html>'
page = os.path.join(ROOT, '_shot.html'); open(page, 'w').write(src)
try:
    r = subprocess.run(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '--headless=new', '--use-angle=' + os.environ.get('ANGLE', 'metal'), '--enable-gpu', '--ignore-gpu-blocklist',
                    '--allow-file-access-from-files', '--window-size=' + os.environ.get('WS', '1280,720'), '--virtual-time-budget=60000',
                    '--enable-logging=stderr', '--v=0', '--dump-dom', 'file://' + page], capture_output=True, timeout=600)
    import re, base64
    m = re.search(rb'<pre id="shot">data:image/jpeg;base64,([^<]+)</pre>', r.stdout)
    print('title', (re.findall(rb'<title>([^<]*)', r.stdout) or [b''])[0].decode()[:400])
    if m: open(out, 'wb').write(base64.b64decode(m.group(1)))
    else: print('stdout bytes', len(r.stdout)); print('\n'.join(l[-160:] for l in r.stderr.decode(errors='ignore').splitlines() if 'BRDBG' in l or 'Uncaught' in l)); print(re.findall(rb'<title>[^<]*', r.stdout)[:1]); print(r.returncode, '\n'.join(l for l in r.stderr.decode().splitlines() if 'updater' not in l and 'event_history' not in l)[-1500:])
finally:
    os.remove(page)
print(out, os.path.exists(out))
