#!/usr/bin/env python3
"""Add real landmarks from OpenStreetMap to js/routes-data.js.

Runs one Overpass API query for notable named places in Bengaluru (temples, mosques, churches, malls, lakes,
parks, metro stations, hospitals, stadiums, attractions), then, for every route stretch, records the ones within
a few hundred meters of the road: how far along the stretch they are and which side of the road they sit on.

Run after tools/fetch_routes.py:  python3 tools/add_landmarks.py
The Overpass response is cached in tools/overpass_cache.json.
Data (c) OpenStreetMap contributors, ODbL.
"""
import json, math, os, subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(os.path.dirname(HERE), 'js', 'routes-data.js')
CACHE = os.path.join(HERE, 'overpass_cache.json')
BB = '12.78,77.48,13.13,77.78'
QUERY = f"""[out:json][timeout:180];
(
  nwr["amenity"="place_of_worship"]["name"]["wikidata"]({BB});
  nwr["shop"="mall"]["name"]({BB});
  nwr["natural"="water"]["water"~"lake|reservoir"]["name"]({BB});
  nwr["leisure"="park"]["name"]["wikidata"]({BB});
  nwr["railway"="station"]["name"]({BB});
  nwr["amenity"="hospital"]["name"]["wikidata"]({BB});
  nwr["leisure"="stadium"]["name"]({BB});
  nwr["tourism"~"attraction|museum"]["name"]["wikidata"]({BB});
  nwr["historic"]["name"]["wikidata"]({BB});
);
out tags bb;"""

COS = math.cos(math.radians(12.97))
def xy(lat, lon): return ((lon - 77.6) * COS * 111.32, (lat - 12.97) * 110.57)


def fetch():
    if os.path.exists(CACHE):
        return json.load(open(CACHE))
    out = subprocess.run(['curl', '-s', '-m', '200', '-A', 'BangaloreRush3D/1.0 (offline landmark generator)',
                          '--data-urlencode', 'data=' + QUERY, 'https://overpass-api.de/api/interpreter'], capture_output=True, check=True).stdout
    data = json.loads(out)
    json.dump(data, open(CACHE, 'w'))
    return data


def kind_of(t):
    rel = (t.get('religion') or '').lower()
    if t.get('amenity') == 'place_of_worship':
        return 'mosque' if rel == 'muslim' else 'church' if rel == 'christian' else 'temple'
    if t.get('shop') == 'mall': return 'mall'
    if t.get('natural') == 'water': return 'lake'
    if t.get('leisure') == 'park': return 'park'
    if t.get('leisure') == 'stadium': return 'stadium'
    if t.get('amenity') == 'hospital': return 'hospital'
    if t.get('railway') == 'station':
        net = ' '.join(t.get(k, '') for k in ('network', 'operator', 'name', 'station', 'subway')).lower()
        return 'metro' if ('metro' in net or 'bmrcl' in net or 'subway' in net or 'light_rail' in net) else 'railway'
    return 'monument'


# hand-picked city icons, matched to routes like the OpenStreetMap places (coordinates approximate)
SPECIAL = [
    ('Vidhana Soudha', 'ವಿಧಾನ ಸೌಧ', 12.9796, 77.5907, 'vidhana'), ('Lalbagh Glass House', 'ಲಾಲ್‌ಬಾಗ್ ಗಾಜಿನ ಮನೆ', 12.9507, 77.5848, 'glasshouse'),
    ('Cubbon Park', 'ಕಬ್ಬನ್ ಉದ್ಯಾನ', 12.9763, 77.5929, 'park'), ('UB City', 'ಯುಬಿ ಸಿಟಿ', 12.9716, 77.5960, 'ubcity'),
    ('Bangalore Palace', 'ಬೆಂಗಳೂರು ಅರಮನೆ', 12.9987, 77.5920, 'palace'), ('KR Market', 'ಕೆ.ಆರ್. ಮಾರುಕಟ್ಟೆ', 12.9647, 77.5770, 'krmarket'),
    ('Majestic Bus Stand', 'ಮೆಜೆಸ್ಟಿಕ್ ಬಸ್ ನಿಲ್ದಾಣ', 12.9776, 77.5713, 'busstand'), ('Hebbal Flyover', 'ಹೆಬ್ಬಾಳ ಮೇಲ್ಸೇತುವೆ', 13.0358, 77.5970, 'hebbal'),
    ('ITPL', 'ಐಟಿಪಿಎಲ್', 12.9857, 77.7364, 'techpark'), ('Manyata Tech Park', 'ಮಾನ್ಯತಾ ಟೆಕ್ ಪಾರ್ಕ್', 13.0446, 77.6212, 'techpark'),
    ('Airport Road', 'ವಿಮಾನ ನಿಲ್ದಾಣ ರಸ್ತೆ', 13.0700, 77.5940, 'airport'), ('Silk Board Junction', 'ಸಿಲ್ಕ್ ಬೋರ್ಡ್', 12.9177, 77.6228, 'silkboard'),
    # popular landmarks with their own detailed models (js/models-lm-*.js); coordinates from OpenStreetMap,
    # last value = rough site radius in km, so small monuments only attach when a road really passes them
    ('High Court of Karnataka', 'ಕರ್ನಾಟಕ ಉಚ್ಚ ನ್ಯಾಯಾಲಯ', 12.9779, 77.59263, 'highcourt', 0.12),
    ('Town Hall', 'ಪುರಭವನ', 12.96377, 77.58579, 'townhall', 0.05), ('Mayo Hall', 'ಮೇಯೊ ಹಾಲ್', 12.97409, 77.61071, 'mayohall', 0.05),
    ('Bangalore Fort', 'ಬೆಂಗಳೂರು ಕೋಟೆ', 12.9629, 77.57578, 'fort', 0.08),
    ("Tipu Sultan's Summer Palace", 'ಟಿಪ್ಪು ಸುಲ್ತಾನ್ ಬೇಸಿಗೆ ಅರಮನೆ', 12.9594, 77.5739, 'tipupalace', 0.06),
    ('Freedom Park', 'ಸ್ವಾತಂತ್ರ್ಯ ಉದ್ಯಾನ', 12.97741, 77.5819, 'freedompark', 0.12), ('Ashoka Pillar', 'ಅಶೋಕ ಸ್ತಂಭ', 12.94591, 77.58637, 'ashokapillar', 0.03),
    ('Lalbagh West Gate', 'ಲಾಲ್‌ಬಾಗ್ ಪಶ್ಚಿಮ ದ್ವಾರ', 12.94827, 77.58033, 'lalbaghgate', 0.03),
    ('Jawaharlal Nehru Planetarium', 'ಜವಾಹರಲಾಲ್ ನೆಹರು ತಾರಾಲಯ', 12.98457, 77.5901, 'planetarium', 0.05),
    ('Ragigudda Anjaneya Temple', 'ರಾಗಿಗುಡ್ಡ ಆಂಜನೇಯ ದೇವಸ್ಥಾನ', 12.91419, 77.59333, 'ragigudda', 0.08),
    ('Kadu Malleshwara Temple', 'ಕಾಡು ಮಲ್ಲೇಶ್ವರ ದೇವಸ್ಥಾನ', 13.00497, 77.57145, 'kadumalleshwara', 0.05),
    ('Banashankari Temple', 'ಬನಶಂಕರಿ ದೇವಸ್ಥಾನ', 12.91588, 77.57306, 'banashankari', 0.05),
    ('Shivoham Shiva Temple', 'ಶಿವೋಹಂ ಶಿವ ದೇವಸ್ಥಾನ', 12.95791, 77.65642, 'shivastatue', 0.05),
    ('Gurudwara Sri Guru Singh Sabha', 'ಗುರುದ್ವಾರ', 12.97609, 77.62072, 'gurudwara', 0.03),
    ("St Mark's Cathedral", 'ಸಂತ ಮಾರ್ಕರ ಕೆಥೆಡ್ರಲ್', 12.97604, 77.60039, 'stmarks', 0.05),
    ('Holy Trinity Church', 'ಹೋಲಿ ಟ್ರಿನಿಟಿ ಚರ್ಚ್', 12.97206, 77.62054, 'trinity', 0.05),
    ("St Mary's Basilica", 'ಸೇಂಟ್ ಮೇರಿ ಬಸಿಲಿಕ', 12.98441, 77.60427, 'stmarys', 0.05),
    ('Jamia Masjid', 'ಜಾಮಿಯಾ ಮಸೀದಿ', 12.96402, 77.57857, 'jamiamasjid', 0.04),
    ('Infosys', 'ಇನ್ಫೋಸಿಸ್', 12.8489, 77.6659, 'infosys', 0.4), ('Forum Mall', 'ಫೋರಂ ಮಾಲ್', 12.93459, 77.61124, 'forum', 0.08),
    ('Mantri Square', 'ಮಂತ್ರಿ ಸ್ಕ್ವೇರ್', 12.99158, 77.57058, 'mantri', 0.08),
    ('HAL Aerospace Museum', 'ಎಚ್‌ಎಎಲ್ ವೈಮಾಂತರಿಕ್ಷ ವಸ್ತುಸಂಗ್ರಹಾಲಯ', 12.95538, 77.68133, 'halmuseum', 0.1),
    ('IIM Bangalore', 'ಐಐಎಂ ಬೆಂಗಳೂರು', 12.89587, 77.60232, 'iimb', 0.25), ('Christ University', 'ಕ್ರೈಸ್ಟ್ ವಿಶ್ವವಿದ್ಯಾಲಯ', 12.93453, 77.60584, 'christ', 0.12),
    ('Jakkur Aerodrome', 'ಜಕ್ಕೂರು ವಿಮಾನ ನಿಲ್ದಾಣ', 13.07793, 77.59761, 'jakkur', 0.4),
    ('M. Chinnaswamy Stadium', 'ಎಂ. ಚಿನ್ನಸ್ವಾಮಿ ಕ್ರೀಡಾಂಗಣ', 12.97883, 77.59953, 'chinnaswamy', 0.15)]

# famous eateries and shops under their real names (js/models-famous.js draws them); OpenStreetMap coordinates.
# They only appear when a road passes within about 80 m, and never push out the big landmarks above.
FAMOUS = [
    ('MTR (Mavalli Tiffin Rooms)', 'ಮಾವಳ್ಳಿ ಟಿಫಿನ್ ರೂಮ್ಸ್', 12.95517, 77.58552), ('Kamat Minerva', 'ಕಾಮತ್ ಮಿನರ್ವ', 12.95547, 77.58017),
    ('India Coffee House', 'ಇಂಡಿಯಾ ಕಾಫಿ ಹೌಸ್', 12.98232, 77.59472), ("Adiga's", 'ಅಡಿಗಾಸ್', 12.92188, 77.62012),
    ('Hotel Empire', 'ಹೋಟೆಲ್ ಎಂಪೈರ್', 12.97984, 77.60279), ('Corner House', 'ಕಾರ್ನರ್ ಹೌಸ್', 12.92288, 77.58498),
    ('Shanti Sagar', 'ಶಾಂತಿ ಸಾಗರ್', 12.98709, 77.619), ('Shanti Sagar, Maruthi Nagar', 'ಶಾಂತಿ ಸಾಗರ್', 12.92563, 77.61528),
    ('Truffles', 'ಟ್ರಫಲ್ಸ್', 12.9807, 77.64057), ('The Rameshwaram Cafe', 'ದಿ ರಾಮೇಶ್ವರಂ ಕೆಫೆ', 12.9818, 77.64097),
    ('Cauvery Emporium', 'ಕಾವೇರಿ', 12.97484, 77.60809), ('Blossom Book House', 'ಬ್ಲಾಸಮ್ ಬುಕ್ ಹೌಸ್', 12.97415, 77.60697)]

PRIORITY = {'special': -1, 'lake': 0, 'monument': 1, 'stadium': 1, 'temple': 2, 'mosque': 2, 'church': 2, 'mall': 3, 'metro': 3, 'park': 4, 'hospital': 5, 'railway': 5}


def places():
    out = []
    for el in fetch().get('elements', []):
        t = el.get('tags', {}); name = t.get('name:en') or t.get('name')
        if not name or len(name) > 40: continue
        if 'lat' in el: la, lo, rad = el['lat'], el['lon'], 0.0
        elif 'bounds' in el:
            b = el['bounds']; la, lo = (b['minlat'] + b['maxlat']) / 2, (b['minlon'] + b['maxlon']) / 2
            x0, y0 = xy(b['minlat'], b['minlon']); x1, y1 = xy(b['maxlat'], b['maxlon']); rad = min(1.5, math.hypot(x1 - x0, y1 - y0) / 2)
        else: continue
        k = kind_of(t)
        if k == 'lake' and rad < 0.15: continue
        out.append({'n': name, 'k': k, 'x': xy(la, lo), 'r': rad, 'kn': t.get('name:kn')})
    for n, kn, la, lo, k, *rad in SPECIAL: out.insert(0, {'n': n, 'k': k, 'x': xy(la, lo), 'r': rad[0] if rad else 0.45, 'kn': kn, 'sp': True})
    for n, kn, la, lo in FAMOUS: out.insert(0, {'n': n, 'k': 'eatery', 'x': xy(la, lo), 'r': 0.0, 'kn': kn, 'pr': -0.5, 'me': 0.08})
    seen, uniq = set(), []
    for p in out:
        if p['n'] not in seen: seen.add(p['n']); uniq.append(p)
    return uniq


def near_info(pts, q):
    P = [xy(a, b) for a, b in pts]; cum = [0.0]
    for i in range(1, len(P)): cum.append(cum[-1] + math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]))
    best = (1e9, 0, 1)
    for i in range(len(P) - 1):
        ax, ay = P[i]; dx, dy = P[i + 1][0] - ax, P[i + 1][1] - ay; L2 = dx * dx + dy * dy
        t = 0.0 if L2 == 0 else max(0.0, min(1.0, ((q[0] - ax) * dx + (q[1] - ay) * dy) / L2))
        wx, wy = q[0] - ax - dx * t, q[1] - ay - dy * t; d = math.hypot(wx, wy)
        if d < best[0]: best = (d, cum[i] + (cum[i + 1] - cum[i]) * t, -1 if dx * wy - dy * wx > 0 else 1)
    return best[0], best[1] / (cum[-1] or 1), best[2]


def attach(road, pl):
    if not road: return
    found = []
    for p in pl:
        d, f, side = near_info(road['p'], p['x'])
        edge = max(0.0, d - p['r'])
        if edge <= p.get('me', 0.35 if p['k'] in ('lake', 'park', 'stadium') else 0.25) and 0.04 < f < 0.96:
            item = {'n': p['n'], 'k': p['k'], 'f': round(f, 3), 's': 0 if p['k'] == 'silkboard' else side}
            if p.get('kn'): item['kn'] = p['kn']
            found.append((p['pr'] if 'pr' in p else PRIORITY['special'] if p.get('sp') else PRIORITY[p['k']], edge, item))
    found.sort(key=lambda z: (z[0], z[1]))
    picked = []
    for _, _, item in found:
        # keep landmarks apart along the road, but let two face each other across it (Vidhana Soudha and the High Court)
        if all(abs(item['f'] - o['f']) > 0.12 or (item['s'] * o['s'] < 0 and abs(item['f'] - o['f']) > 0.01) for o in picked): picked.append(item)
        if len(picked) >= 5: break
    road['poi'] = sorted(picked, key=lambda z: z['f'])


def main():
    src = open(DATA).read(); head, body = src.split('window.BLR_ROUTES = ', 1)
    routes = json.loads(body.rstrip().rstrip(';'))
    pl = places(); print('landmarks in Bengaluru:', len(pl))
    total = 0
    for key, R in routes.items():
        for sg in R['segs']:
            attach(sg['m'], pl); attach(sg['b'], pl); total += len(sg['m'].get('poi', []))
    with open(DATA, 'w') as f:
        f.write(head + 'window.BLR_ROUTES = '); json.dump(routes, f, separators=(',', ':')); f.write(';\n')
    print('attached', total, 'landmarks to main-road stretches across', len(routes), 'routes')
    ex = routes.get('indiranagar-koramangala') or next(iter(routes.values()))
    print('example:', [(p['n'], p['k']) for sg in ex['segs'] for p in sg['m'].get('poi', [])][:10])


if __name__ == '__main__':
    main()
