#!/usr/bin/env python3
"""
Replace generated ("sintetica") car art with the real art from cartown.fbgamesweb.com, HD page only.

Our converted assets (source/original/swflib/cdn/data/6/...) contain 1,539 files that the
revival we scraped from GENERATED because the originals were missing (smeared body kits, faceted hoods,
low-res rims). cartown.fbgamesweb.com serves real versions of them at the same /swflib/... paths, publicly.

For each generated library.json this script fetches the remote library.json; if the remote one is NOT
generated, it downloads it plus framescripts.json and every image / shape it references into
source/overrides/swflib/... (served only to /cartown-hd by server.js). source/original/ is untouched.

    python3 tools/fetch_real_art.py                 # all
    python3 tools/fetch_real_art.py --only cars/1327  # one car / folder prefix
    python3 tools/fetch_real_art.py --limit 20       # first N
    python3 tools/fetch_real_art.py --all --out source/fbgamesweb/swflib
                                     # full mirror: every asset we know (not only generated ones)

Resumable: done files are skipped. Polite: one request per --delay seconds (default 0.7); stops on 403/429.
Log: source/overrides/real_art_log.jsonl (one line per asset: status, files, bytes).
"""
import argparse, json, os, sys, time, urllib.request, urllib.error

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
BASE = os.path.join(ROOT, 'source', 'original', 'swflib')
OUT = os.path.join(ROOT, 'source/overrides', 'swflib')
LOG = os.path.join(ROOT, 'source/overrides', 'real_art_log.jsonl')
REMOTE = 'https://cartown.fbgamesweb.com/swflib/'
UA = {'User-Agent': 'Mozilla/5.0 (Macintosh) CarTownHD-art-restore'}


class Blocked(Exception):
    pass


import threading
STOP = threading.Event()        # set on 403: the site is blocking us, stop everything
SLOW = {'until': 0.0}           # after a 429/503/slow reply: every worker waits extra for a while


def get(url, delay):
    if STOP.is_set():
        raise Blocked('stopped')
    extra = 2.0 if time.time() < SLOW['until'] else 0.0
    time.sleep(delay + extra)
    req = urllib.request.Request(url, headers=UA)
    last = b''
    for attempt in range(3):
        t0 = time.time()
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                data = r.read()
            if time.time() - t0 > 8:                     # site struggling: brake for a minute
                SLOW['until'] = time.time() + 60
            return r.status, data
        except urllib.error.HTTPError as e:
            if e.code == 403:
                STOP.set()
                raise Blocked(f'403 on {url}')
            if e.code in (429, 503):
                SLOW['until'] = time.time() + 120
                time.sleep(15 * (attempt + 1))
                continue
            return e.code, b''
        except Exception as e:  # network hiccup
            time.sleep(3 * (attempt + 1))
            last = str(e).encode()
    return 0, last


def generated_assets(everything=False):
    out = []
    roots = [os.path.join(BASE, 'cdn'), os.path.join(BASE, 'main')] if everything else [os.path.join(BASE, 'cdn', 'data', '6')]
    for root in roots:
      for dirpath, _, files in os.walk(root):
        if 'library.json' not in files:
            continue
        if everything:
            out.append(os.path.relpath(dirpath, BASE))
            continue
        p = os.path.join(dirpath, 'library.json')
        try:
            with open(p, encoding='utf-8') as f:
                if '"sintetica"' in f.read():
                    out.append(os.path.relpath(dirpath, BASE))   # e.g. cdn/data/6/wheels/3293_a_a.swf
        except Exception:
            pass
    return sorted(set(out))


def expected_assets():
    """Every car / wheel asset the catalog implies, in the engine's own naming
    (CarAssetsRetriever): cars/<id>/<view>/basic/<layer>.swf, cars/<id>/<view>/<part>_<n>/<layer>_<n>.swf,
    cars/<id>/ca_<id>_th.swf, wheels/<asset>_{a_a,i_a,i_b}.swf, wheels/w_<asset>_th.swf."""
    import re
    cat = open(os.path.join(ROOT, 'source', 'original', 'catalog', 'US.xml'), encoding='utf-8', errors='ignore').read()
    cars = re.findall(r'<c\s[^>]*?\bid="(\d+)"[^>]*?\bdwh=', cat)
    parts = {}   # car id -> {cpid: set(asset ids)}
    wheels = set()
    for m in re.finditer(r'<cp\s([^>]*)>', cat):
        at = dict(re.findall(r'(\w+)="([^"]*)"', m.group(1)))
        cpid, cid, ai = at.get('cpid'), at.get('cid'), at.get('ai')
        if not ai or ai == '0':
            continue
        if cpid == '1':
            wheels.add(ai)
        elif cid:
            parts.setdefault(cid, {}).setdefault(cpid, set()).add(ai)
    out = []
    base = ['body', 'body_np', 'body_np_f', 'shadow', 'windshields_np', 'windshields_np_f']
    layers = {'4': ('bodykit', ['bodykit_{n}', 'bodykit_np_{n}', 'bodykit_under_{n}']),
              '5': ('wing', ['wing_{n}', 'wing_np_{n}']),
              '6': ('hood', ['hood_{n}', 'hood_np_{n}', 'hood_np_f_{n}'])}
    for c in cars:
        out.append(f'cdn/data/6/cars/{c}/ca_{c}_th.swf')
        for v in ('angle', 'front', 'rear'):
            out += [f'cdn/data/6/cars/{c}/{v}/basic/{b}.swf' for b in base]
            for cpid, (folder, names) in layers.items():
                for n in sorted(parts.get(c, {}).get(cpid, ())):
                    out += [f'cdn/data/6/cars/{c}/{v}/{folder}_{n}/{x.format(n=n)}.swf' for x in names]
    for w in sorted(wheels, key=int):
        out += [f'cdn/data/6/wheels/{w}_{s}.swf' for s in ('a_a', 'i_a', 'i_b')] + [f'cdn/data/6/wheels/w_{w}_th.swf']
    return sorted(set(out))


def save(rel, data):
    dst = os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    with open(dst, 'wb') as f:
        f.write(data)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', default='')
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--delay', type=float, default=0.7)
    ap.add_argument('--workers', type=int, default=1, help='parallel downloads (auto-brakes on 429/503/slow replies, stops on 403)')
    ap.add_argument('--all', action='store_true', help='mirror every known asset, not only generated ones')
    ap.add_argument('--expected', action='store_true',
                    help='build every car/wheel path the catalog implies (views, parts, wheels) and fetch the ones we lack')
    ap.add_argument('--liveries', action='store_true',
                    help="fetch cars' default designs (catalog dg) as cdn/ugg/d/<dg>_<1..6>.swf; we had none")
    ap.add_argument('--stickers', action='store_true',
                    help='fetch the custom graphics stickers cdn/ugg/st/<1..60>.swf (+ <n>_th.png thumbnails into ../cdn/ugg/st/)')
    ap.add_argument('--out', default='', help='output swflib folder (default source/overrides/swflib)')
    a = ap.parse_args()
    global OUT, LOG
    if a.out:
        OUT = os.path.abspath(os.path.join(ROOT, a.out))
        LOG = os.path.join(os.path.dirname(OUT), 'fetch_log.jsonl')

    if a.expected:
        assets = expected_assets()
        assets = [x for x in assets if not a.only or a.only in x]
    elif a.liveries:
        import re
        cat = open(os.path.join(ROOT, 'source', 'original', 'catalog', 'US.xml'), encoding='utf-8', errors='ignore').read()
        dgs = sorted({int(m) for m in re.findall(r'<c\s[^>]*?\bdg="(\d+)"', cat) if int(m) > 0})
        assets = [f'cdn/ugg/d/{g}_{n}.swf' for g in dgs for n in range(1, 7)]   # 6 = mirrored shop view
        assets = [x for x in assets if not a.only or a.only in x]
    elif a.stickers:
        # the catalog's sticker list <sts> is empty on every copy, but the files are on fbgamesweb (ids 1..52 in
        # Nov 2026); thumbnails are plain PNGs at /cdn/ugg/st/<n>_th.png
        assets = [f'cdn/ugg/st/{n}.swf' for n in range(1, 61)]
        thdir = os.path.join(os.path.dirname(OUT), 'cdn', 'ugg', 'st')
        os.makedirs(thdir, exist_ok=True)
        for n in range(1, 61):
            dst = os.path.join(thdir, f'{n}_th.png')
            if os.path.exists(dst):
                continue
            code, data = get(REMOTE.replace('/swflib/', '/') + f'cdn/ugg/st/{n}_th.png', a.delay)
            if code == 200 and data[:4] == b'\x89PNG':
                open(dst, 'wb').write(data)
    else:
        assets = [x for x in generated_assets(a.all) if not a.only or a.only in x]
    if a.limit:
        assets = assets[:a.limit]
    os.makedirs(os.path.dirname(LOG), exist_ok=True)
    stats = {'replaced': 0, 'skipped_done': 0, 'remote_generated': 0, 'missing': 0, 'errors': 0, 'bytes': 0}
    print(f'{len(assets)} generated assets to check', flush=True)
    log = open(LOG, 'a', encoding='utf-8')
    lock = threading.Lock()
    counter = {'n': 0}

    def one(asset):
        if STOP.is_set():
            return
        if os.path.exists(os.path.join(OUT, asset, 'library.json')):
            with lock:
                stats['skipped_done'] += 1
            return
        code, body = get(REMOTE + asset + '/library.json', a.delay)
        entry = {'asset': asset, 'code': code}
        key = None
        if code != 200:
            key = 'missing'; entry['status'] = 'missing'
        elif b'"sintetica"' in body and not (a.all or a.liveries or a.expected or a.stickers):
            key = 'remote_generated'; entry['status'] = 'remote_generated'
        else:
            try:
                lib = json.loads(body)
            except Exception:
                lib = None
            if lib is None:
                key = 'errors'; entry['status'] = 'bad_json'
            else:
                files = {}
                for ch in (lib.get('characters') or {}).values():
                    for k in ('src', 'svg'):
                        if ch.get(k):
                            files[ch[k]] = None
                ok = True
                for rel in files:
                    c2, data = get(REMOTE + asset + '/' + rel, a.delay)
                    if c2 != 200:
                        ok = False
                        break
                    files[rel] = data
                if not ok:
                    key = 'errors'; entry['status'] = 'part_missing'
                else:
                    c3, fs = get(REMOTE + asset + '/framescripts.json', a.delay)
                    for rel, data in files.items():
                        save(f'{asset}/{rel}', data)
                    if c3 == 200:
                        save(f'{asset}/framescripts.json', fs)
                    lib['restored_from'] = REMOTE + asset          # provenance
                    # library.json last: its presence marks the asset as done (resume)
                    save(f'{asset}/library.json', json.dumps(lib, separators=(',', ':')).encode())
                    n = sum(len(d) for d in files.values()) + len(body)
                    key = 'replaced'
                    entry.update(status='replaced', files=len(files), bytes=n)
                    with lock:
                        stats['bytes'] += n
        with lock:
            stats[key] += 1
            log.write(json.dumps(entry) + '\n')
            log.flush()
            counter['n'] += 1
            if counter['n'] % 50 == 0:
                print(f"{counter['n']}/{len(assets)} {stats}{' SLOW' if time.time() < SLOW['until'] else ''}", flush=True)

    from concurrent.futures import ThreadPoolExecutor
    try:
        with ThreadPoolExecutor(max_workers=max(1, a.workers)) as ex:
            for f in [ex.submit(one, x) for x in assets]:
                try:
                    f.result()
                except Blocked as e:
                    pass
                except Exception as e:
                    with lock:
                        stats['errors'] += 1
    finally:
        log.close()
    if STOP.is_set():
        print('STOPPED, site is blocking (403). Re-run later to resume.', flush=True)
    print('done', stats, flush=True)


if __name__ == '__main__':
    sys.exit(main())
