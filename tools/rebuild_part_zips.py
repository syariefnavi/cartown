#!/usr/bin/env python3
"""
Rebuild car part zips for /cartown-hd so their pointers lead to real art.

The engine loads car parts from zips (cdn/data/6/cars/<id>/<view>/<group>.zip). Each entry is a tiny pointer
file:  b'CTLIB1\\n{"lib":"/swflib/.../<entry>.swf/library.json"}'. In our first download (old revival) every
part it lacked points to an empty placeholder (cars/_vacio.swf), so the engine draws nothing there even after
we downloaded the real art (e.g. Javelin 1275: grille/bumper missing -> hole in the nose).

This writes HD-only zips into source/fbgamesweb/cdn/... (server.js serves them to /cartown-hd):
  * entries = every <entry>.swf the group has in the mirror or the original converted tree, plus the
    original zip's entries;
  * pointer -> real (non-generated) converted art if it exists; else a generated stand-in if one exists
    (better than nothing: e.g. bodies borrowed from Car Town Streets); else the old zip's target; else the
    empty placeholder;
  * coords.xml (basic zips) copied from the original zip, or from source/cdn-dump/Basic.
Original files are never modified.

    python3 tools/rebuild_part_zips.py            # all cars
    python3 tools/rebuild_part_zips.py 1275 1392  # some cars
"""
import io, json, os, sys, zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
ORIG_ZIPS = os.path.join(ROOT, 'source', 'original', 'cdn', 'data', '6', 'cars')
ORIG_LIB = os.path.join(ROOT, 'source', 'original', 'swflib', 'cdn', 'data', '6', 'cars')
MIRROR_LIB = os.path.join(ROOT, 'source', 'fbgamesweb', 'swflib', 'cdn', 'data', '6', 'cars')
OUT_ZIPS = os.path.join(ROOT, 'source', 'fbgamesweb', 'cdn', 'data', '6', 'cars')
DUMP_BASIC = os.path.join(ROOT, 'source/cdn-dump', 'Basic')
EMPTY = '/swflib/cdn/data/6/cars/_vacio.swf/library.json'
VIEWS = ('angle', 'front', 'rear')


def pointer(path):
    return b'CTLIB1\n' + json.dumps({'lib': path}, separators=(',', ':')).encode()


def is_real(libdir):
    p = os.path.join(libdir, 'library.json')
    if not os.path.isfile(p):
        return False
    with open(p, encoding='utf-8', errors='ignore') as f:
        return '"sintetica"' not in f.read()


def groups_for(car, view):
    g = set()
    for base in (MIRROR_LIB, ORIG_LIB):
        d = os.path.join(base, car, view)
        if os.path.isdir(d):
            g |= {x for x in os.listdir(d) if os.path.isdir(os.path.join(d, x))}
    d = os.path.join(ORIG_ZIPS, car, view)
    if os.path.isdir(d):
        g |= {x[:-4] for x in os.listdir(d) if x.endswith('.zip')}
    return sorted(g)


def rebuild(car):
    made = fixed = 0
    for view in VIEWS:
        for group in groups_for(car, view):
            orig_zip = os.path.join(ORIG_ZIPS, car, view, group + '.zip')
            orig_entries, coords = {}, None
            if os.path.isfile(orig_zip):
                try:
                    with zipfile.ZipFile(orig_zip) as z:
                        for n in z.namelist():
                            data = z.read(n)
                            if n == 'coords.xml':
                                coords = data
                            elif n.endswith('.swf'):
                                orig_entries[n] = data
                except zipfile.BadZipFile:
                    pass
            if group == 'basic' and coords is None:
                dump = os.path.join(DUMP_BASIC, f'basic_{view}{car}.zip')
                if os.path.isfile(dump):
                    with zipfile.ZipFile(dump) as z:
                        if 'coords.xml' in z.namelist():
                            coords = z.read('coords.xml')
            names = set(orig_entries)
            for base in (MIRROR_LIB, ORIG_LIB):
                d = os.path.join(base, car, view, group)
                if os.path.isdir(d):
                    names |= {x for x in os.listdir(d) if x.endswith('.swf')}
            if not names:
                continue
            buf = io.BytesIO()
            with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
                if coords is not None:
                    z.writestr('coords.xml', coords)
                for n in sorted(names):
                    rel = f'/swflib/cdn/data/6/cars/{car}/{view}/{group}/{n}/library.json'
                    old = orig_entries.get(n, b'')
                    exists = any(os.path.isfile(os.path.join(base, car, view, group, n, 'library.json'))
                                 for base in (MIRROR_LIB, ORIG_LIB))
                    if is_real(os.path.join(MIRROR_LIB, car, view, group, n)) or \
                       is_real(os.path.join(ORIG_LIB, car, view, group, n)):
                        target = rel                       # real art
                    elif exists:
                        target = rel                       # only a generated stand-in exists: keep it
                    elif old and EMPTY.encode() not in old:
                        target = json.loads(old.split(b'\n', 1)[1])['lib']   # whatever the old zip used
                    else:
                        target = EMPTY
                    if target != EMPTY and EMPTY.encode() in old:
                        fixed += 1
                    z.writestr(n, pointer(target))
            dst = os.path.join(OUT_ZIPS, car, view, group + '.zip')
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            with open(dst, 'wb') as f:
                f.write(buf.getvalue())
            made += 1
    return made, fixed


def main():
    cars = sys.argv[1:] or sorted(set(os.listdir(MIRROR_LIB)) | set(os.listdir(ORIG_LIB)) | set(os.listdir(ORIG_ZIPS)))
    cars = [c for c in cars if c.isdigit()]
    total = fixed = 0
    for c in cars:
        m, f = rebuild(c)
        total += m
        fixed += f
    print(f'{len(cars)} cars, {total} zips written, {fixed} placeholder pointers now lead to real art')


if __name__ == '__main__':
    main()
