#!/usr/bin/env python3
"""
Replace dummy (generated "generica") stock rims with the real rim of the closest sibling car, /cartown-hd only.

73 wheel assets have no original art on any source we have (fbgamesweb, the old revival, source/cdn-dump,
the Internet Archive): every copy is the same generated gold dummy. For each car whose stock rim is such a dummy,
this finds the same-make car with the most similar model name (bonus for same rim size, small penalty per year
apart) whose stock rim IS real, and copies that rim's converted files over the dummy's asset id into
source/overrides/swflib/cdn/data/6/wheels/ (served first to /cartown-hd). Originals are not touched.

Only matches scoring >= MIN_SCORE (plus the hand-picked MANUAL ones) are applied; the rest stay dummies and are
listed in tools/CAR_ART_STATUS.md.

    python3 tools/substitute_wheels.py          # apply
    python3 tools/substitute_wheels.py --dry    # just print the table
"""
import difflib, json, os, re, shutil, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
CAT = os.path.join(ROOT, 'source', 'original', 'catalog', 'US.xml')
SOURCES = [os.path.join(ROOT, 'source/overrides', 'swflib'),
           os.path.join(ROOT, 'source', 'fbgamesweb', 'swflib'),
           os.path.join(ROOT, 'source', 'original', 'swflib')]
OUT = os.path.join(ROOT, 'source/overrides', 'swflib', 'cdn', 'data', '6', 'wheels')
MIN_SCORE = 0.6
MANUAL = {'1172'}   # Mazda Furai: best sibling is its own Legend Edition, score only 0.55
# Shop cars with no close sibling: rim picked by eye (car's own thumbnail where it still shows the real rims).
PICKS = {
    '207': '5151',   # Lamborghini LM002      <- 1988 Countach 25th Anniversary: silver Lamborghini disc, same era
    '284': '590',    # Hummer H1 Alpha        <- 2008 Hummer H2
    '1187': '2635',  # Range Rover 2010       <- 2012 Land Rover Evoque split-spoke
    '304': '3112',   # Defender 110           <- 2012 Jeep Wrangler Rubicon: dark 5-spoke, as in the car's thumbnail
    '1485': '2410',  # Mitsubishi GTO 1998    <- 1998 Mitsubishi Eclipse: silver thin spokes, as in the thumbnail
    '1505': '4485',  # Toyota Chaser 1998     <- 1991 Toyota Celica GT-Four: silver 5-spoke, as in the thumbnail
    '1451': '950',   # Mazdaspeed3 Race Ed.   <- 2010 Mazda RX-8 18" 5-spoke
}


def lib(name):
    for base in SOURCES:
        p = os.path.join(base, 'cdn', 'data', '6', 'wheels', name)
        if os.path.isfile(os.path.join(p, 'library.json')):
            return p
    return None


def kind(ai):
    p = lib(f'{ai}_a_a.swf')
    if not p:
        return 'missing'
    j = json.load(open(os.path.join(p, 'library.json')))
    g = j.get('sintetica')
    if j.get('sustituta'):
        return 'substituted'
    if not g:
        return 'real'
    return 'dummy' if isinstance(g, dict) and g.get('origen') == 'generica' else 'thumb'


def main():
    dry = '--dry' in sys.argv
    s = open(CAT, encoding='utf-8', errors='ignore').read()
    cps, cars = {}, {}
    for m in re.finditer(r'<cp\s([^>]*)>', s):
        a = dict(re.findall(r'(\w+)="([^"]*)"', m.group(1)))
        if a.get('cpid') == '1':
            cps[a['id']] = a
    for m in re.finditer(r'<c\s([^>]*)>', s):
        a = dict(re.findall(r'(\w+)="([^"]*)"', m.group(1)))
        if 'dwh' in a and a['dwh'] in cps:
            cars[a['id']] = a
    k = {}
    def K(ai):
        if ai not in k:
            k[ai] = kind(ai)
        return k[ai]

    plan = {}   # dummy ai -> (score, src ai, car, sibling)
    rows = []
    for cid, c in cars.items():
        ai = cps[c['dwh']]['ai']
        if K(ai) not in ('dummy', 'substituted'):
            continue
        sz = cps[c['dwh']].get('sz')
        best = None
        for oid, o in cars.items():
            if oid == cid or o['m'] != c['m']:
                continue
            oai = cps[o['dwh']]['ai']
            if K(oai) not in ('real', 'thumb'):
                continue
            r = difflib.SequenceMatcher(None, c['md'].lower(), o['md'].lower()).ratio() \
                + (0.15 if cps[o['dwh']].get('sz') == sz else 0) - abs(int(o['y']) - int(c['y'])) * 0.01
            if not best or r > best[0]:
                best = (r, oai, oid)
        name = f"{c['y']} {c['m']} {c['md']}"
        sib = cars[best[2]] if best else None
        if cid in PICKS:
            src = PICKS[cid]
            owner = next((oid for oid, o in cars.items() if cps[o['dwh']]['ai'] == src), cid)
            best = (1.0, src, owner)
            sib = cars[owner]
        ok = best and (best[0] >= MIN_SCORE or cid in MANUAL)
        rows.append((name, cid, ai, c.get('ip') == '1', best, sib, ok))
        if ok and (ai not in plan or best[0] > plan[ai][0]):
            plan[ai] = (best[0], best[1], cid, best[2])

    for name, cid, ai, shop, best, sib, ok in sorted(rows):
        sibn = f"{sib['y']} {sib['m']} {sib['md']}" if sib else '-'
        print(f"{'FIX ' if ok else 'keep'} {cid:>5} {name[:44]:44} rim {ai:>5} {'shop' if shop else '    '} "
              f"<- {sibn[:40]} ({best[1] if best else '-'}, {best[0]:.2f})" if best else
              f"keep {cid:>5} {name[:44]:44} rim {ai:>5} no sibling")
    if dry:
        return
    n = 0
    for ai, (score, src, cid, sid) in plan.items():
        for suf in ('{}_a_a.swf', '{}_i_a.swf', '{}_i_b.swf', 'w_{}_th.swf'):
            sp = lib(suf.format(src))
            if not sp:
                continue
            dst = os.path.join(OUT, suf.format(ai))
            if os.path.isdir(dst):
                shutil.rmtree(dst)
            shutil.copytree(sp, dst)
            jp = os.path.join(dst, 'library.json')
            j = json.load(open(jp))
            j['sustituta'] = {'from_wheel': src, 'from_car': sid, 'for_car': cid, 'score': round(score, 2),
                              'why': 'original rim art lost on every source; real rim of the closest sibling car'}
            json.dump(j, open(jp, 'w'), separators=(',', ':'))
            n += 1
    print(f'{len(plan)} dummy rims replaced ({n} files) in {os.path.relpath(OUT, ROOT)}')


if __name__ == '__main__':
    main()
