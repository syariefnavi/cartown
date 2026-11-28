#!/usr/bin/env python3
"""
Make paint templates (uvguide.png) for the custom graphics editor, /cartown-hd.

The editor (GraphicsEditor.loadUV) loads cars/<id>/uvguide.png: a 1024x1024 transparent PNG with grey outlines of
every paint panel, so players see where their picture lands. The original CDN dump has 308 of them
(source/cdn-dump/uvGuide/). For the other cars that have a 3D model (source/cdn-dump/LoPoly/<id>_lopoly_dae.zip)
this draws the same kind of outline from the model itself: the UV-space edges that belong to only one textured
triangle are the panel borders.

Writes source/overrides/uvguide/<id>.png (server.js serves the original first, then these).

    python3 tools/make_uvguides.py           # every car with a model but no original template
    python3 tools/make_uvguides.py 1278      # some cars (also overwrites)
"""
import os, re, struct, sys, zipfile, zlib

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
LOPOLY = os.path.join(ROOT, 'source/cdn-dump', 'LoPoly')
ORIG = os.path.join(ROOT, 'source/cdn-dump', 'uvGuide')
OUT = os.path.join(ROOT, 'source/overrides', 'uvguide')
SIZE = 1024
LINE = (128, 128, 128, 255)      # the originals use mid grey


def floats(xml, src_id):
    m = re.search(r'<source id="%s"[^>]*>.*?<float_array[^>]*>([^<]*)</float_array>.*?stride="(\d+)"' % re.escape(src_id),
                  xml, re.S)
    if not m:
        return [], 2
    return [float(v) for v in m.group(1).split()], int(m.group(2))


def uv_triangles(xml):
    tris = []
    for m in re.finditer(r'<(triangles|polylist)([^>]*)>(.*?)</\1>', xml, re.S):
        body = m.group(3)
        inputs = re.findall(r'<input([^>]*)/>', body)
        stride_idx = 1 + max(int(re.search(r'offset="(\d+)"', i).group(1)) for i in inputs)
        tex = [i for i in inputs if 'TEXCOORD' in i]
        if not tex:
            continue
        off = int(re.search(r'offset="(\d+)"', tex[0]).group(1))
        src = re.search(r'source="#([^"]+)"', tex[0]).group(1)
        uv, st = floats(xml, src)
        p = [int(v) for v in (re.search(r'<p>([^<]*)</p>', body) or re.search(r'<p>()', '<p>')).group(1).split()]
        idx = [p[k + off] for k in range(0, len(p), stride_idx)]
        vcm = re.search(r'<vcount>([^<]*)</vcount>', body)
        if m.group(1) == 'polylist' and vcm:
            vc = [int(v) for v in vcm.group(1).split()]
            k = 0
            for n in vc:
                poly = idx[k:k + n]
                k += n
                tris += [(poly[0], poly[j], poly[j + 1]) for j in range(1, n - 1)]
        else:
            tris += [tuple(idx[k:k + 3]) for k in range(0, len(idx) - 2, 3)]
        yield uv, st, tris
        tris = []


def outline(xml):
    edges = {}
    for uv, st, tris in uv_triangles(xml):
        def pt(i):
            u, v = uv[i * st], uv[i * st + 1]
            return (round(u * SIZE, 1), round((1 - v) * SIZE, 1))   # texture y runs down
        for a, b, c in tris:
            for e in ((a, b), (b, c), (c, a)):
                pa, pb = pt(e[0]), pt(e[1])
                key = (pa, pb) if pa <= pb else (pb, pa)
                edges[key] = edges.get(key, 0) + 1
    return [k for k, n in edges.items() if n == 1]


def draw(lines):
    px = bytearray(SIZE * SIZE * 4)
    def dot(x, y):
        for dx in (0, 1):
            for dy in (0, 1):
                xi, yi = int(x) + dx, int(y) + dy
                if 0 <= xi < SIZE and 0 <= yi < SIZE:
                    o = (yi * SIZE + xi) * 4
                    px[o:o + 4] = bytes(LINE)
    for (x0, y0), (x1, y1) in lines:
        n = int(max(abs(x1 - x0), abs(y1 - y0))) + 1
        for i in range(n + 1):
            t = i / n
            dot(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)
    return px


def png(px):
    raw = b''.join(b'\x00' + bytes(px[y * SIZE * 4:(y + 1) * SIZE * 4]) for y in range(SIZE))
    def chunk(t, d):
        return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', SIZE, SIZE, 8, 6, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


def main():
    os.makedirs(OUT, exist_ok=True)
    have = {f.split('_')[0] for f in os.listdir(ORIG)}
    models = {f.split('_')[0]: f for f in os.listdir(LOPOLY) if f.endswith('_lopoly_dae.zip')}
    ids = sys.argv[1:] or sorted((set(models) - have), key=int)
    made = 0
    for cid in ids:
        if cid not in models:
            print(cid, 'no 3D model')
            continue
        try:
            with zipfile.ZipFile(os.path.join(LOPOLY, models[cid])) as z:
                xml = z.read([n for n in z.namelist() if n.endswith('.dae')][0]).decode('utf-8', 'ignore')
            lines = outline(xml)
        except Exception as e:
            print(cid, 'failed:', e)
            continue
        if not lines:
            print(cid, 'no UV data')
            continue
        with open(os.path.join(OUT, cid + '.png'), 'wb') as f:
            f.write(png(draw(lines)))
        made += 1
    print(f'{made} templates written to {os.path.relpath(OUT, ROOT)}')


if __name__ == '__main__':
    main()
