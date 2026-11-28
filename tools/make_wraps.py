#!/usr/bin/env python3
"""
Make ready-made wraps for the custom graphics editor's Wraps tab, /cartown-hd.

The original wraps were player-submitted designs and are lost (see HIDDEN_CONTENT.md). A wrap is a 1024x1024
picture laid over the car's paint template (transparent where the paint should show). This draws six designs
per car from its 3D model (source/cdn-dump/LoPoly/<id>_lopoly_dae.zip): every texture pixel is mapped back to
its spot on the car (side to side, height, front to back, which way the surface faces), so stripes run over
hood and roof, the two-tone follows the body line, and so on.

Designs: 1 white racing stripes, 2 black racing stripes, 3 black centre stripe, 4 black two-tone (lower body),
5 white side stripes, 6 black checkers.

Writes (served to /cartown-hd only by server.js):
  source/overrides/swflib/cdn/ugg/s/hd<car>x<n>.swf/   converted wrap (library.json + images/1.png)
  source/overrides/ugg/s/hd<car>x<n>_th.png             thumbnail (car preview)
  source/overrides/ugg/wraps.json                       {car id: [wrap ids]} -> catalog <cws>

    python3 tools/make_wraps.py              # every car with a model (parallel)
    python3 tools/make_wraps.py 1278 85      # some cars
"""
import json, math, os, re, struct, sys, zipfile, zlib
from multiprocessing import Pool

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
LOPOLY = os.path.join(ROOT, 'source/cdn-dump', 'LoPoly')
OUT_SWF = os.path.join(ROOT, 'source/overrides', 'swflib', 'cdn', 'ugg', 's')
OUT_TH = os.path.join(ROOT, 'source/overrides', 'ugg', 's')
INDEX = os.path.join(ROOT, 'source/overrides', 'ugg', 'wraps.json')
SIZE = 1024
WHITE, BLACK = (245, 245, 245), (24, 24, 26)
DESIGNS = 6
TH_W, TH_H = 76, 52


# ---------- Collada ----------
def floats(xml, src_id):
    m = re.search(r'<source id="%s"[^>]*>.*?<float_array[^>]*>([^<]*)</float_array>.*?stride="(\d+)"' % re.escape(src_id),
                  xml, re.S)
    if not m:
        return [], 3
    return [float(v) for v in m.group(1).split()], int(m.group(2))


def meshes(xml):
    """yield (geometry id, positions, uvs, [(p0,p1,p2,t0,t1,t2)])"""
    for g in re.finditer(r'<geometry id="([^"]+)"[^>]*>(.*?)</geometry>', xml, re.S):
        gid, body = g.group(1), g.group(2)
        vpos = {}
        for v in re.finditer(r'<vertices id="([^"]+)"[^>]*>(.*?)</vertices>', body, re.S):
            src = re.search(r'semantic="POSITION" source="#([^"]+)"', v.group(2))
            if src:
                vpos[v.group(1)] = src.group(1)
        for m in re.finditer(r'<(triangles|polylist)([^>]*)>(.*?)</\1>', body, re.S):
            inputs = re.findall(r'<input([^>]*)/>', m.group(3))
            def inp(sem):
                for i in inputs:
                    if 'semantic="%s"' % sem in i:
                        return int(re.search(r'offset="(\d+)"', i).group(1)), re.search(r'source="#([^"]+)"', i).group(1)
                return None, None
            stride = 1 + max(int(re.search(r'offset="(\d+)"', i).group(1)) for i in inputs)
            po, psrc = inp('VERTEX')
            to, tsrc = inp('TEXCOORD')
            if po is None or to is None:
                continue
            pos, pst = floats(xml, vpos.get(psrc, psrc))
            uv, ust = floats(xml, tsrc)
            pm = re.search(r'<p>([^<]*)</p>', m.group(3))
            if not pm or not pos or not uv:
                continue
            p = [int(v) for v in pm.group(1).split()]
            corners = [(p[k + po], p[k + to]) for k in range(0, len(p) - stride + 1, stride)]
            vcm = re.search(r'<vcount>([^<]*)</vcount>', m.group(3))
            tris = []
            if m.group(1) == 'polylist' and vcm:
                k = 0
                for n in (int(v) for v in vcm.group(1).split()):
                    poly = corners[k:k + n]
                    k += n
                    tris += [(poly[0], poly[j], poly[j + 1]) for j in range(1, n - 1)]
            else:
                tris = [tuple(corners[k:k + 3]) for k in range(0, len(corners) - 2, 3)]
            P = [tuple(pos[i * pst:i * pst + 3]) for i in range(len(pos) // pst)]
            T = [tuple(uv[i * ust:i * ust + 2]) for i in range(len(uv) // ust)]
            yield gid, P, T, tris


# ---------- designs ----------
def soft(d, w=0.012):
    """alpha from signed distance inside a band (d > 0 inside), soft edge of width w (normalized units)"""
    return 0.0 if d <= 0 else (1.0 if d >= w else d / w)


def design_alphas(X, H, Z, nx, ny, nz, cell):
    """X: side to side (-1..1, 0 = centre), H: height (0 bottom .. 1 top), Z: length (-1..1),
    n*: surface direction. Returns alpha (0..1) for designs 1..6 (colour is fixed per design)."""
    ax = abs(X)
    top = abs(ny) > 0.45 and H > 0.35
    end = abs(nz) > 0.55 and H > 0.3
    side = abs(nx) > 0.5
    over = top or end
    a_rs = soft(min(ax - 0.07, 0.22 - ax)) if over else 0.0                       # dual racing stripes
    a_cs = soft(0.16 - ax) if over else 0.0                                         # centre stripe
    a_tt = soft(0.40 - H, 0.02)                                                     # two-tone (lower body)
    a_ss = (max(soft(min(H - 0.40, 0.48 - H), 0.008), soft(min(H - 0.52, 0.55 - H), 0.006))
            if side and H < 0.75 else 0.0)                                          # side stripes
    cx, cy, cz = math.floor(X * cell[0]), math.floor(H * cell[1]), math.floor(Z * cell[2])
    a_ck = 1.0 if (cx + cy + cz) & 1 else 0.0                                       # checkers
    return (a_rs, a_rs, a_cs, a_tt, a_ss, a_ck)


COLORS = (WHITE, BLACK, BLACK, BLACK, WHITE, BLACK)


# ---------- raster ----------
def make_car(cid):
    zpath = os.path.join(LOPOLY, f'{cid}_lopoly_dae.zip')
    with zipfile.ZipFile(zpath) as z:
        xml = z.read([n for n in z.namelist() if n.endswith('.dae')][0]).decode('utf-8', 'ignore')
    ms = list(meshes(xml))
    if not ms:
        return cid, 'no mesh'
    body = [m for m in ms if 'body' in m[0].lower()] or ms[:1]
    rest = [m for m in ms if m not in body]
    bp = [p for m in body for p in m[1]]
    xs, ys, zs = [p[0] for p in bp], [p[1] for p in bp], [p[2] for p in bp]
    W = max(abs(min(xs)), abs(max(xs))) or 1.0
    y0, y1 = min(ys), max(ys)
    z0, z1 = min(zs), max(zs)
    Hs, Ls = (y1 - y0) or 1.0, (z1 - z0) or 1.0
    cell = (W / (Ls / 12) , Hs / (Ls / 12), 6.0)      # ~12 checker squares along the car, square-ish
    N = SIZE * SIZE
    alpha = [bytearray(N) for _ in range(DESIGNS)]
    filled = bytearray(N)
    samples = []                                       # thumbnail points: (x, y, z, shade, alphas)
    for meshes_pass in (body, rest):
        for gid, P, T, tris in meshes_pass:
            for (pa, ta), (pb, tb), (pc, tc) in tris:
                A, B, C = P[pa], P[pb], P[pc]
                ua, ub, uc = T[ta], T[tb], T[tc]
                ax_, ay_ = ua[0] * SIZE, (1 - ua[1]) * SIZE
                bx_, by_ = ub[0] * SIZE, (1 - ub[1]) * SIZE
                cx_, cy_ = uc[0] * SIZE, (1 - uc[1]) * SIZE
                den = (by_ - cy_) * (ax_ - cx_) + (cx_ - bx_) * (ay_ - cy_)
                if abs(den) < 1e-9:
                    continue
                # face direction
                e1 = (B[0] - A[0], B[1] - A[1], B[2] - A[2]); e2 = (C[0] - A[0], C[1] - A[1], C[2] - A[2])
                n = (e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0])
                nl = math.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2) or 1.0
                nx, ny, nz = n[0] / nl, n[1] / nl, n[2] / nl
                shade = 0.55 + 0.45 * abs(0.3 * nx + 0.8 * ny + 0.5 * nz)
                minx, maxx = max(0, int(min(ax_, bx_, cx_))), min(SIZE - 1, int(max(ax_, bx_, cx_)) + 1)
                miny, maxy = max(0, int(min(ay_, by_, cy_))), min(SIZE - 1, int(max(ay_, by_, cy_)) + 1)
                for py in range(miny, maxy + 1):
                    fy = py + 0.5
                    row = py * SIZE
                    for px in range(minx, maxx + 1):
                        if filled[row + px]:
                            continue
                        fx = px + 0.5
                        w0 = ((by_ - cy_) * (fx - cx_) + (cx_ - bx_) * (fy - cy_)) / den
                        w1 = ((cy_ - ay_) * (fx - cx_) + (ax_ - cx_) * (fy - cy_)) / den
                        w2 = 1 - w0 - w1
                        if w0 < -0.01 or w1 < -0.01 or w2 < -0.01:
                            continue
                        x = w0 * A[0] + w1 * B[0] + w2 * C[0]
                        y = w0 * A[1] + w1 * B[1] + w2 * C[1]
                        z = w0 * A[2] + w1 * B[2] + w2 * C[2]
                        al = design_alphas(x / W, (y - y0) / Hs, 2 * (z - z0) / Ls - 1, nx, ny, nz, cell)
                        i = row + px
                        filled[i] = 1
                        for d in range(DESIGNS):
                            alpha[d][i] = int(al[d] * 255)
                        if (px % 3 == 0) and (py % 3 == 0):
                            samples.append((x, y, z, shade, al))
    # grow each island by 2 px so texture filtering at panel seams does not show paint lines
    for _ in range(2):
        grow = []
        for i in range(N):
            if filled[i]:
                continue
            py, px = divmod(i, SIZE)
            for j in (i - 1 if px > 0 else -1, i + 1 if px < SIZE - 1 else -1, i - SIZE, i + SIZE):
                if 0 <= j < N and filled[j]:
                    grow.append((i, j))
                    break
        for i, j in grow:
            filled[i] = 1
            for d in range(DESIGNS):
                alpha[d][i] = alpha[d][j]
    os.makedirs(OUT_SWF, exist_ok=True)
    os.makedirs(OUT_TH, exist_ok=True)
    wids = []
    for d in range(DESIGNS):
        if not any(alpha[d]):
            continue
        wid = f'hd{cid}x{d + 1}'
        r, g, b = COLORS[d]
        raw = bytearray()
        a = alpha[d]
        for py in range(SIZE):
            raw.append(0)
            for px in range(SIZE):
                v = a[py * SIZE + px]
                raw += bytes((r, g, b, v)) if v else b'\0\0\0\0'
        write_swf(wid, png(SIZE, SIZE, raw))
        write_thumb(wid, samples, d, COLORS[d], W, y0, Hs, z0, Ls)
        wids.append(wid)
    return cid, wids


def png(w, h, raw):
    def chunk(t, dat):
        return struct.pack('>I', len(dat)) + t + dat + struct.pack('>I', zlib.crc32(t + dat) & 0xffffffff)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(bytes(raw), 6)) + chunk(b'IEND', b''))


def write_swf(wid, data):
    swf = f'{wid}.swf'
    d = os.path.join(OUT_SWF, swf)
    os.makedirs(os.path.join(d, 'images'), exist_ok=True)
    os.makedirs(os.path.join(d, 'shapes'), exist_ok=True)
    open(os.path.join(d, 'images', '1.png'), 'wb').write(data)
    open(os.path.join(d, 'shapes', '2.svg'), 'w').write(
        '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n<svg xmlns:ffdec="https://www.free-decompiler.com/flash" '
        'xmlns:xlink="http://www.w3.org/1999/xlink" ffdec:objectType="shape" height="1024.0px" width="1024.0px" '
        'xmlns="http://www.w3.org/2000/svg">\n  <g transform="matrix(1.0, 0.0, 0.0, 1.0, 0.0, 0.0)">\n    '
        '<pattern height="1024" id="PatternID_2_1" overflow="visible" patternTransform="matrix(1.0, 0.0, 0.0, 1.0, 0.0, 0.0)" '
        'patternUnits="userSpaceOnUse" viewBox="0 0 1024 1024" width="1024">\n      <image height="1024" '
        'style="image-rendering:optimizeQuality" width="1024" xlink:href="../images/1.png"/>\n    </pattern>\n    '
        '<path d="M0.0 0.0 L1024.0 0.0 1024.0 1024.0 0.0 1024.0 0.0 0.0" ffdec:fill-bitmapId="1" fill-rule="evenodd" '
        'style="fill:url(#PatternID_2_1)"/>\n  </g>\n</svg>\n')
    open(os.path.join(d, 'framescripts.json'), 'w').write(json.dumps({'swf': swf, 'symbols': {}, 'version': 1}))
    open(os.path.join(d, 'library.json'), 'w').write(json.dumps({
        'backgroundColor': '#ffffff', 'bases': {}, 'classes': {}, 'documentClass': None, 'exports': {}, 'frameRate': 24,
        'characters': {'1': {'type': 'bitmap', 'src': 'images/1.png', 'width': SIZE, 'height': SIZE},
                       '2': {'type': 'shape', 'bitmaps': [1], 'bounds': [0, 0, SIZE, SIZE], 'svg': 'shapes/2.svg'}},
        'root': {'frames': [[{'depth': 1, 'id': 2, 'matrix': [1, 0, 0, 1, 0, 0], 'op': 'place'}]], 'labels': [],
                 'totalFrames': 1, 'type': 'sprite'},
        'scenes': [], 'swf': swf, 'swfVersion': 9, 'version': 1, 'width': SIZE, 'height': SIZE, 'hd_wrap': True},
        separators=(',', ':')))


def write_thumb(wid, samples, d, color, W, y0, Hs, z0, Ls):
    """small 3/4 view of the car (light grey body + this design) made from the texture points"""
    yaw, pitch = math.radians(35), math.radians(22)
    cy, sy, cp, sp = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch)
    pts = []
    for x, y, z, shade, al in samples:
        zc = z - (z0 + Ls / 2)
        yc = y - (y0 + Hs / 2)
        X = x * cy + zc * sy
        Zr = -x * sy + zc * cy
        Y = yc * cp - Zr * sp
        D = yc * sp + Zr * cp
        pts.append((X, Y, D, shade, al[d]))
    if not pts:
        return
    mnx, mxx = min(p[0] for p in pts), max(p[0] for p in pts)
    mny, mxy = min(p[1] for p in pts), max(p[1] for p in pts)
    sc = min((TH_W - 6) / ((mxx - mnx) or 1), (TH_H - 6) / ((mxy - mny) or 1))
    zb = [-1e9] * (TH_W * TH_H)
    img = bytearray(TH_W * TH_H * 4)
    for X, Y, D, shade, a in pts:
        px = int(3 + (X - mnx) * sc)
        py = int(TH_H - 3 - (Y - mny) * sc)
        for qx, qy in ((px, py), (px + 1, py), (px, py + 1), (px + 1, py + 1)):
            if 0 <= qx < TH_W and 0 <= qy < TH_H:
                k = qy * TH_W + qx
                if D <= zb[k]:
                    continue
                zb[k] = D
                base = 200
                r = int((base * (1 - a) + color[0] * a) * shade)
                g = int((base * (1 - a) + color[1] * a) * shade)
                b = int((base * (1 - a) + color[2] * a) * shade)
                img[k * 4:k * 4 + 4] = bytes((min(r, 255), min(g, 255), min(b, 255), 255))
    raw = bytearray()
    for py in range(TH_H):
        raw.append(0)
        raw += img[py * TH_W * 4:(py + 1) * TH_W * 4]
    open(os.path.join(OUT_TH, f'{wid}_th.png'), 'wb').write(png(TH_W, TH_H, raw))


def main():
    ids = sys.argv[1:] or sorted((f.split('_')[0] for f in os.listdir(LOPOLY) if f.endswith('_lopoly_dae.zip')), key=int)
    index = json.load(open(INDEX)) if os.path.exists(INDEX) else {}
    with Pool(max(1, (os.cpu_count() or 2) - 1)) as pool:
        for k, (cid, res) in enumerate(pool.imap_unordered(make_car, ids), 1):
            if isinstance(res, list) and res:
                index[cid] = res
            else:
                print(cid, res, flush=True)
            if k % 25 == 0:
                print(f'{k}/{len(ids)} cars', flush=True)
                json.dump(index, open(INDEX, 'w'))
    json.dump(index, open(INDEX, 'w'))
    print(f'{len(index)} cars with wraps, {sum(len(v) for v in index.values())} wraps')


if __name__ == '__main__':
    main()
