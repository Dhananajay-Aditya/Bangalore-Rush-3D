#!/usr/bin/env python3
"""How bright or dull the buildings are along every route stretch, by real Bengaluru locality: adds `ar` to the
stretches in js/routes-data.js.

  python3 tools/add_area.py

Each stretch (main and back road) is sampled at the same 40 points as its land-use string `th` (tools/add_scenery.py).
Every point takes the grade of the OpenStreetMap localities around it (place=suburb, neighbourhood, quarter, locality,
town or village nodes, weighted by distance), then the land use there can nudge it:
  0 grimy    the old market core: soot-black monsoon streaks, peeling paint, faded colours (Chickpete, Majestic, KR Market)
  1 worn     dense old villages the city swallowed and busy old bazaars: faded, stained, patched
  2 ordinary the everyday Bengaluru street
  3 fresh    planned layouts and well-kept residential areas: clean, freshly painted
  4 bright   the polished parts of town: vivid fresh paint, glass and aluminium-clad shopfronts (Indiranagar, Sadashivanagar)
Named localities are graded by hand below, from how they look today; the rest follow the kind of name they have
(an old -pete market town, a swallowed -halli or -palya village, a planned layout or bank colony). IT parks (T) are at
least 3, industrial and construction land (U) at most 1. Place data is cached in tools/overpass_places.json.
Data (c) OpenStreetMap contributors, ODbL.
"""
import json, math, os, re, subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(os.path.dirname(HERE), 'js', 'routes-data.js')
CACHE = os.path.join(HERE, 'overpass_places.json')
BB = '12.78,77.48,13.13,77.78'
N = 40
COS = math.cos(math.radians(12.97))
def xy(lat, lon): return ((lon - 77.6) * COS * 111320.0, (lat - 12.97) * 110570.0)

# hand grades, matched against the whole locality name (case-insensitive)
GRADE = [
    # 4: polished
    (r'sadashivanagar|dollars? (scheme )?colony|high grounds|(upper|lower) palace orchard|indiranagar.*|vasanth nagar|jayamahal( extension)?', 4),
    # 3: fresh, well kept
    (r'koramangala.*|hsr layout|sector [1-7]|richmond town|langford (town|gardens)|cambridge layout|benson town|sanjay nagara?|'
     r'jayanagar.*|jp nagar.*|electronics? city.*|whitefield|rmv.*|kumara park (east|west)|hal (2nd|3rd) stage|new thippasandra|'
     r'domlur bda layout|hrbr layout.*|kasturi nagar.*|indira gandhi colony|aecs layout.*|isro colony|rbi colony|sbi colony|lic colony|'
     r'ias officers colony|officers colony|central excise layout|canara bank colony|vijaya bank colony|bank of baroda colony|idbi layout|'
     r'mico arekere layout.*|nal layout|ngef layout|lake city|wellington paradise layout|royal placid layout|silver springs layout|'
     r'green glen layout|mcHS colony|bhbcs layout|shbcs layout|sfhs layout|nobo nagar', 3),
    # 2: ordinary
    (r'btm.*|hebbal|rt nagar|yelahanka|bellanduru|haralur|kasavanahalli|ambalipura|kaikondrahalli|bilekahalli|arekere|'
     r'seshadripuram|gandhi bazaar|domlur|hulimavu|banaswadi|hoysala nagar|cleveland town|cox town|frazer town|'
     r'cubbon road|sampangirama nagar|kodihalli|vimanapura|hal township|jakkur plantation|kothnur|commercial street market|'
     r'murugeshpalaya|marenahalli|chamundi nagara|vyalikaval|swimming pool extension|kumara krupa|agara|mahadevapura|malleswaram|basavanagudi', 2),
    # 1: worn
    (r'marathahalli|madiwala|bommanahalli|garvebhavi ?palya|hongasandra|kudlu|singasandra|roopena agrahara|kalena agrahara|'
     r'gottigere|doddathoguru|munekolala|hoodi|benniganahalli|old thippasandra|jogupalya|domlur village|varthur.*|gunjur|iblur|'
     r'kaadubeesanahalli|devarabeesanahalli|yemaluru|beguru|ejipura|viveknagar|adugodi|ns palya|lakkasandra|wilson garden|'
     r'siddapura|shanti nagar|austin town|tasker town|arab lines|pottery town|ilyas nagar|bismillah nagar|mavalli|'
     r'chamarajapete|williams town|grace town|byatarayanapura|sriramapuram|sadgunte palya|shampura|kadiranpalaya|'
     r'kachamaranahalli|gm palya|vannarapete|neelasandra|anepalya|ambedkar nagara?|jai bheema nagar|rajendranagar|'
     r'kariyammana agrahara|konena agrahara|konappana agrahara|pattanduru agrahara|thubarahalli|nallurahalli|pillaganahlli|kalkere|'
     r'jc nagar|sudhama nagara|okalipuram', 1),
    # 0: grimy old core
    (r'gandhi ?nagar|balepet|cottonpete|chikkapete|cubbonpet|kalasipalyam?|sultanpete|old tharagupete|ganigarpet|mamulpete|'
     r'ranasingpete|sowrashtrapet|nagarthpete|shivajinagar|darga mohalla|avenue road|kr market|city market', 0),
]
GRADE = [(re.compile('^(' + p + ')$', re.I), g) for p, g in GRADE]
SUFFIX = [
    (re.compile(r'pete?$|pet$|pete\b', re.I), 0),                                                  # old market towns
    (re.compile(r'\b(bank|rbi|sbi|lic|isro|ias|officers|aecs|bel|bhel|hal|nal|central excise|teacher\'?s?)\b', re.I), 3),   # staff colonies
    (re.compile(r'(palya|palaya|palyam|halli|hlli|agrahara|sandra|kere|gunte|mohalla|lines|kaval|guttahalli|doddi)$', re.I), 1),  # swallowed villages
    (re.compile(r'(layout|colony|extension|stage|phase|sector|block)\b', re.I), 2),              # planned layouts
]
def grade(name):
    for rx, g in GRADE:
        if rx.match(name): return g
    for rx, g in SUFFIX:
        if rx.search(name): return g
    return 2


def main():
    if not os.path.exists(CACHE):
        q = '[out:json][timeout:120];(node["place"~"^(suburb|neighbourhood|quarter|locality|town|village)$"]["name"](' + BB + '););out;'
        raw = subprocess.run(['curl', '-s', '-m', '150', '-A', 'BangaloreRush3D/1.0 (offline scenery generator)', '--data-urlencode', 'data=' + q,
                              'https://overpass-api.de/api/interpreter'], capture_output=True, check=True).stdout
        json.loads(raw); open(CACHE, 'wb').write(raw)
    places = []
    for e in json.load(open(CACHE)).get('elements', []):
        n = (e.get('tags', {}).get('name:en') or e.get('tags', {}).get('name') or '').strip()
        if n and 'lat' in e: x, y = xy(e['lat'], e['lon']); places.append((x, y, grade(n), n))
    src = open(DATA).read(); head, body = src.split('window.BLR_ROUTES = ', 1)
    routes = json.loads(body.rstrip().rstrip(';'))
    hist = [0] * 5; used = {}
    for R in routes.values():
        for sg in R['segs']:
            for side in ('m', 'b'):
                road = sg.get(side)
                if not road or len(road.get('p', [])) < 2: continue
                P = [xy(a, b) for a, b in road['p']]; cum = [0.0]
                for i in range(1, len(P)): cum.append(cum[-1] + math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]))
                total = cum[-1] or 1.0; th = road.get('th') or '.' * N; out = []; k = 0
                for s in range(N):
                    t = (s + 0.5) / N * total
                    while k < len(P) - 2 and cum[k + 1] < t: k += 1
                    L = (cum[k + 1] - cum[k]) or 1.0; f = (t - cum[k]) / L
                    x = P[k][0] + (P[k + 1][0] - P[k][0]) * f; y = P[k][1] + (P[k + 1][1] - P[k][1]) * f
                    near = sorted(((math.hypot(px - x, py - y), g, n) for px, py, g, n in places), key=lambda z: z[0])[:4]
                    near = [z for z in near if z[0] < 1600] or near[:1]
                    wsum = sum(1 / (z[0] + 150) ** 3 for z in near); gv = sum(z[1] / (z[0] + 150) ** 3 for z in near) / wsum   # the closest locality counts most
                    used[near[0][2]] = near[0][1]
                    c = th[s] if s < len(th) else '.'
                    if c == 'T': gv = max(gv, 3)
                    elif c == 'U': gv = min(gv, 1)
                    out.append(gv)
                sm = [sorted(out[max(0, i - 2):i + 3])[len(out[max(0, i - 2):i + 3]) // 2] for i in range(N)]   # median: no flicker
                ar = ''.join(str(int(max(0, min(4, round(v))))) for v in sm)
                road['ar'] = ar
                for ch in ar: hist[int(ch)] += 1
    with open(DATA, 'w') as f:
        f.write(head + 'window.BLR_ROUTES = '); json.dump(routes, f, separators=(',', ':')); f.write(';\n')
    tot = sum(hist) or 1
    print('samples by grade 0..4:', hist, ' share:', [round(h / tot * 100) for h in hist])
    for g in range(5): print(g, ', '.join(sorted(n for n, v in used.items() if v == g))[:600])


if __name__ == '__main__':
    main()
