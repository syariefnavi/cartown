#!/usr/bin/env python3
"""
Convert an original Car Town .swf into the engine's converted folder format (what /swflib serves):

  <name>.swf/library.json      characters (bitmap / shape / sprite / button), root timeline, classes, scenes
  <name>.swf/framescripts.json frame scripts the runtime runs (only stop() / play() are needed by item art)
  <name>.swf/images/<id>.png   bitmaps (JPEG / JPEG+alpha / lossless), straight alpha
  <name>.swf/shapes/<id>.svg   shapes as SVG in the same layout the existing converted files use

Used for in-garage item art missing from our copy (the "Stone" boxes in Edit Garage): the original CDN dump has
the real files (source/cdn-dump/Items/items_<id>.swf, flatPosters/flatPosters<id>.swf). Pure Python, plus
ffmpeg for JPEG / PNG / GIF decoding.

    python3 tools/swf2lib.py <in.swf> <out_dir/it_123.swf>
    python3 tools/swf2lib.py --items            # every catalog item whose art we lack -> overrides
"""
import json, math, os, re, struct, subprocess, sys, zlib
from collections import defaultdict

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
FFMPEG = 'ffmpeg'


# ---------------------------------------------------------------- bit / byte reading
class Reader:
    def __init__(self, data, pos=0):
        self.d = data
        self.bp = pos * 8

    # bits
    def ub(self, n):
        v = 0
        d, bp = self.d, self.bp
        for _ in range(n):
            v = (v << 1) | ((d[bp >> 3] >> (7 - (bp & 7))) & 1)
            bp += 1
        self.bp = bp
        return v

    def sb(self, n):
        v = self.ub(n)
        if n and v & (1 << (n - 1)):
            v -= 1 << n
        return v

    def fb(self, n):
        return self.sb(n) / 65536.0

    def align(self):
        self.bp = (self.bp + 7) & ~7

    # bytes (always aligned first)
    @property
    def pos(self):
        self.align()
        return self.bp >> 3

    def skip(self, n):
        self.align()
        self.bp += n * 8

    def u8(self):
        p = self.pos
        self.bp += 8
        return self.d[p]

    def u16(self):
        p = self.pos
        self.bp += 16
        return struct.unpack_from('<H', self.d, p)[0]

    def s16(self):
        p = self.pos
        self.bp += 16
        return struct.unpack_from('<h', self.d, p)[0]

    def u32(self):
        p = self.pos
        self.bp += 32
        return struct.unpack_from('<I', self.d, p)[0]

    def fixed(self):
        p = self.pos
        self.bp += 32
        return struct.unpack_from('<i', self.d, p)[0] / 65536.0

    def fixed8(self):
        p = self.pos
        self.bp += 16
        return struct.unpack_from('<h', self.d, p)[0] / 256.0

    def f32(self):
        p = self.pos
        self.bp += 32
        return struct.unpack_from('<f', self.d, p)[0]

    def eu32(self):
        v = 0
        for i in range(5):
            b = self.u8()
            v |= (b & 0x7f) << (7 * i)
            if not b & 0x80:
                break
        return v

    def cstr(self):
        p = self.pos
        e = self.d.index(0, p)
        self.bp = (e + 1) * 8
        return self.d[p:e].decode('utf-8', 'replace')

    def rest(self):
        return self.d[self.pos:]

    def rect(self):
        self.align()
        n = self.ub(5)
        r = [self.sb(n), self.sb(n), self.sb(n), self.sb(n)]  # xmin xmax ymin ymax (twips)
        self.align()
        return r

    def matrix(self):
        self.align()
        a = d = 1.0
        b = c = 0.0
        if self.ub(1):
            n = self.ub(5)
            a, d = self.fb(n), self.fb(n)
        if self.ub(1):
            n = self.ub(5)
            b, c = self.fb(n), self.fb(n)
        n = self.ub(5)
        tx, ty = self.sb(n), self.sb(n)
        self.align()
        return [a, b, c, d, tx, ty]

    def cxform(self, alpha=True):
        self.align()
        has_add, has_mult = self.ub(1), self.ub(1)
        n = self.ub(4)
        k = 4 if alpha else 3
        mult = [256] * 4
        add = [0] * 4
        if has_mult:
            for i in range(k):
                mult[i] = self.sb(n)
        if has_add:
            for i in range(k):
                add[i] = self.sb(n)
        self.align()
        return [round(m / 256.0, 4) for m in mult] + add

    def rgb(self):
        return (self.u8(), self.u8(), self.u8(), 255)

    def rgba(self):
        return (self.u8(), self.u8(), self.u8(), self.u8())

    def argb(self):
        a = self.u8()
        return (self.u8(), self.u8(), self.u8(), a)


def tags(data, pos, end=None):
    end = len(data) if end is None else end
    while pos + 2 <= end:
        h = struct.unpack_from('<H', data, pos)[0]
        pos += 2
        code, ln = h >> 6, h & 0x3f
        if ln == 0x3f:
            ln = struct.unpack_from('<I', data, pos)[0]
            pos += 4
        yield code, data[pos:pos + ln]
        pos += ln
        if code == 0:
            break


# ---------------------------------------------------------------- images
def png_bytes(w, h, rgba):
    def chunk(t, dat):
        return struct.pack('>I', len(dat)) + t + dat + struct.pack('>I', zlib.crc32(t + dat) & 0xffffffff)
    stride = w * 4
    raw = b''.join(b'\0' + bytes(rgba[y * stride:(y + 1) * stride]) for y in range(h))
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b''))


def image_size(data):
    if data[:8] == b'\x89PNG\r\n\x1a\n':
        return struct.unpack('>II', data[16:24]), 'png_pipe'
    if data[:3] == b'GIF':
        return struct.unpack('<HH', data[6:10]), 'gif'
    i = 2
    while i < len(data) - 9:
        if data[i] != 0xff:
            i += 1
            continue
        m = data[i + 1]
        if m in (0xd8, 0x01) or 0xd0 <= m <= 0xd7 or m == 0xff:
            i += 1 if m == 0xff else 2
            continue
        ln = struct.unpack('>H', data[i + 2:i + 4])[0]
        if m in (0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf):
            h, w = struct.unpack('>HH', data[i + 5:i + 9])
            return (w, h), 'jpeg_pipe'
        i += 2 + ln
    return None, 'jpeg_pipe'


def clean_jpeg(data):
    # SWF JPEG quirks: an erroneous header FF D9 FF D8 at the start, or tables and image as two streams
    if data[:4] == b'\xff\xd9\xff\xd8':
        data = data[4:]
    k = data.find(b'\xff\xd9\xff\xd8')
    if k > 0:
        data = data[:k] + data[k + 4:]
    return data


def decode_image(data):
    (wh, fmt) = image_size(data)
    if not wh:
        raise ValueError('no image size')
    w, h = wh
    p = subprocess.run([FFMPEG, '-loglevel', 'error', '-f', fmt, '-i', 'pipe:0', '-frames:v', '1',
                        '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1'], input=data, capture_output=True)
    if p.returncode or len(p.stdout) < w * h * 4:
        raise ValueError('ffmpeg: ' + p.stderr.decode('utf-8', 'replace')[:200])
    return w, h, bytearray(p.stdout[:w * h * 4])


def unpremultiply(px):
    for i in range(0, len(px), 4):
        a = px[i + 3]
        if a and a < 255:
            px[i] = min(255, px[i] * 255 // a)
            px[i + 1] = min(255, px[i + 1] * 255 // a)
            px[i + 2] = min(255, px[i + 2] * 255 // a)
        elif not a:
            px[i] = px[i + 1] = px[i + 2] = 0


def lossless(b, alpha):
    r = Reader(b)
    cid, fmt, w, h = r.u16(), r.u8(), r.u16(), r.u16()
    if fmt == 3:
        ncol = r.u8() + 1
        z = zlib.decompress(r.rest())
        cw = 4 if alpha else 3
        table = [tuple(z[i * cw:(i + 1) * cw]) for i in range(ncol)]
        stride = (w + 3) & ~3
        off = ncol * cw
        px = bytearray(w * h * 4)
        for y in range(h):
            for x in range(w):
                c = table[z[off + y * stride + x]] if z[off + y * stride + x] < ncol else (0, 0, 0, 0)
                o = (y * w + x) * 4
                px[o:o + 3] = bytes(c[:3])
                px[o + 3] = c[3] if alpha else 255
    elif fmt == 4:
        z = zlib.decompress(r.rest())
        stride = (w * 2 + 3) & ~3
        px = bytearray(w * h * 4)
        for y in range(h):
            for x in range(w):
                v = struct.unpack_from('>H', z, y * stride + x * 2)[0]
                o = (y * w + x) * 4
                px[o] = ((v >> 10) & 31) * 255 // 31
                px[o + 1] = ((v >> 5) & 31) * 255 // 31
                px[o + 2] = (v & 31) * 255 // 31
                px[o + 3] = 255
    else:
        z = zlib.decompress(r.rest())
        px = bytearray(w * h * 4)
        for i in range(w * h):
            a, rr, g, bb = z[i * 4:i * 4 + 4]
            px[i * 4:i * 4 + 4] = bytes((rr, g, bb, a if alpha else 255))
    if alpha:
        unpremultiply(px)
    return cid, w, h, px


# ---------------------------------------------------------------- shapes -> svg
def num(v):
    s = ('%.4f' % v).rstrip('0')
    return s + '0' if s.endswith('.') else s


def px(tw):
    return num(tw / 20.0)


def color_hex(c):
    return '#%02x%02x%02x' % c[:3]


def read_gradient(r, ver, focal):
    r.align()
    spread, interp, n = r.ub(2), r.ub(2), r.ub(4)
    stops = []
    for _ in range(n):
        ratio = r.u8()
        c = r.rgba() if ver >= 3 else r.rgb()
        stops.append((ratio, c))
    fp = r.fixed8() if focal else 0.0
    return {'spread': spread, 'interp': interp, 'stops': stops, 'focal': fp}


def read_fill(r, ver):
    t = r.u8()
    f = {'type': t}
    if t == 0x00:
        f['color'] = r.rgba() if ver >= 3 else r.rgb()
    elif t in (0x10, 0x12, 0x13):
        f['matrix'] = r.matrix()
        f['grad'] = read_gradient(r, ver, t == 0x13)
    elif t in (0x40, 0x41, 0x42, 0x43):
        f['bitmap'] = r.u16()
        f['matrix'] = r.matrix()
    return f


def read_fills(r, ver):
    n = r.u8()
    if n == 0xff and ver >= 2:
        n = r.u16()
    return [read_fill(r, ver) for _ in range(n)]


def read_lines(r, ver):
    n = r.u8()
    if n == 0xff and ver >= 2:
        n = r.u16()
    out = []
    for _ in range(n):
        w = r.u16()
        if ver == 4:
            r.align()
            r.ub(2)                     # start cap
            join = r.ub(2)
            has_fill = r.ub(1)
            r.ub(3)                     # no h scale, no v scale, pixel hinting
            r.ub(5)                     # reserved, no close
            r.ub(2)                     # end cap
            if join == 2:
                r.u16()
            if has_fill:
                f = read_fill(r, ver)
                c = f.get('color') or (f['grad']['stops'][0][1] if 'grad' in f else (128, 128, 128, 255))
            else:
                c = r.rgba()
        else:
            c = r.rgba() if ver >= 3 else r.rgb()
        out.append({'width': w, 'color': c})
    return out


def link_paths(edges):
    """edges: (x0,y0,cx,cy,x1,y1). Chain them into contours (fill edges from fillStyle0 already reversed)."""
    by_start = defaultdict(list)
    for i, e in enumerate(edges):
        by_start[(e[0], e[1])].append(i)
    used = [False] * len(edges)
    parts = []
    for i in range(len(edges)):
        if used[i]:
            continue
        used[i] = True
        e = edges[i]
        sx, sy = e[0], e[1]
        seq = [e]
        cx, cy = e[4], e[5]
        while (cx, cy) != (sx, sy):
            nxt = None
            for j in by_start.get((cx, cy), ()):
                if not used[j]:
                    nxt = j
                    break
            if nxt is None:
                break
            used[nxt] = True
            seq.append(edges[nxt])
            cx, cy = edges[nxt][4], edges[nxt][5]
        d = ['M%s %s' % (px(sx), px(sy))]
        for s in seq:
            if s[2] is None:
                d.append('L%s %s' % (px(s[4]), px(s[5])))
            else:
                d.append('Q%s %s %s %s' % (px(s[2]), px(s[3]), px(s[4]), px(s[5])))
        parts.append(' '.join(d))
    return ' '.join(parts)


def rev(e):
    return (e[4], e[5], e[2], e[3], e[0], e[1])


def shape_svg(b, ver, sid_out):
    r = Reader(b)
    sid = r.u16()
    bounds = r.rect()
    if ver == 4:
        r.rect()
        r.u8()
    fills, lines = read_fills(r, ver), read_lines(r, ver)
    r.align()
    nf, nl = r.ub(4), r.ub(4)
    groups = []
    cur = {'fills': fills, 'lines': lines, 'fe': defaultdict(list), 'le': defaultdict(list)}
    x = y = 0
    f0 = f1 = ln = 0
    while True:
        if r.ub(1) == 0:
            flags = r.ub(5)
            if flags == 0:
                break
            if flags & 1:
                n = r.ub(5)
                x, y = r.sb(n), r.sb(n)
            if flags & 2:
                f0 = r.ub(nf)
            if flags & 4:
                f1 = r.ub(nf)
            if flags & 8:
                ln = r.ub(nl)
            if flags & 16:
                groups.append(cur)
                fills, lines = read_fills(r, ver), read_lines(r, ver)
                r.align()
                nf, nl = r.ub(4), r.ub(4)
                cur = {'fills': fills, 'lines': lines, 'fe': defaultdict(list), 'le': defaultdict(list)}
        else:
            straight = r.ub(1)
            n = r.ub(4) + 2
            if straight:
                if r.ub(1):
                    dx, dy = r.sb(n), r.sb(n)
                elif r.ub(1):
                    dx, dy = 0, r.sb(n)
                else:
                    dx, dy = r.sb(n), 0
                e = (x, y, None, None, x + dx, y + dy)
            else:
                cdx, cdy, adx, ady = r.sb(n), r.sb(n), r.sb(n), r.sb(n)
                e = (x, y, x + cdx, y + cdy, x + cdx + adx, y + cdy + ady)
            if f1:
                cur['fe'][f1].append(e)
            if f0:
                cur['fe'][f0].append(rev(e))
            if ln:
                cur['le'][ln].append(e)
            x, y = e[4], e[5]
    groups.append(cur)

    xmin, xmax, ymin, ymax = bounds
    out, bitmaps = [], []
    gid = [0]

    def paint(f):
        t = f['type']
        if t == 0x00:
            c = f['color']
            s = 'fill="%s"' % color_hex(c)
            if c[3] < 255:
                s += ' fill-opacity="%s"' % num(c[3] / 255.0)
            return '', s
        if t in (0x10, 0x12, 0x13):
            a, b_, c_, d_, tx, ty = f['matrix']
            g = f['grad']
            name = 'gradient%d' % gid[0]
            gid[0] += 1
            spread = ['pad', 'reflect', 'repeat', 'pad'][g['spread']]
            tr = 'matrix(%s, %s, %s, %s, %s, %s)' % (num(a), num(b_), num(c_), num(d_), px(tx), px(ty))
            if t == 0x10:
                head = ('<linearGradient gradientTransform="%s" gradientUnits="userSpaceOnUse" id="%s" '
                        'spreadMethod="%s" x1="-819.2" x2="819.2">' % (tr, name, spread))
                tail = '</linearGradient>'
            else:
                fx = ' fx="%s"' % num(g['focal'] * 819.2) if t == 0x13 else ''
                head = ('<radialGradient cx="0" cy="0"%s gradientTransform="%s" gradientUnits="userSpaceOnUse" '
                        'id="%s" r="819.2" spreadMethod="%s">' % (fx, tr, name, spread))
                tail = '</radialGradient>'
            stops = ''.join('<stop offset="%s" stop-color="%s"%s/>' % (
                num(ra / 255.0), color_hex(c), (' stop-opacity="%s"' % num(c[3] / 255.0)) if c[3] < 255 else '')
                for ra, c in g['stops'])
            return head + stops + tail, 'fill="url(#%s)"' % name
        if t in (0x40, 0x41, 0x42, 0x43):
            bid = f['bitmap']
            info = BITMAP_SIZES.get(bid)
            if not info:
                return '', 'fill="none"'
            w, h = info
            if bid not in bitmaps:
                bitmaps.append(bid)
            a, b_, c_, d_, tx, ty = f['matrix']
            name = 'PatternID_%d_%d' % (sid_out, bid)
            q = 'optimizeQuality' if t in (0x40, 0x41) else 'optimizeSpeed'
            pat = ('<pattern height="%d" id="%s" overflow="visible" patternTransform="matrix(%s, %s, %s, %s, %s, %s)" '
                   'patternUnits="userSpaceOnUse" viewBox="0 0 %d %d" width="%d"><image height="%d" '
                   'style="image-rendering:%s" width="%d" xlink:href="../images/%d.png"/></pattern>' % (
                       h, name, num(a / 20), num(b_ / 20), num(c_ / 20), num(d_ / 20), px(tx), px(ty), w, h, w, h, q, w, bid))
            return pat, 'fill="url(#%s)"' % name
        return '', 'fill="none"'

    for g in groups:
        for idx in sorted(g['fe']):
            if idx - 1 >= len(g['fills']):
                continue
            defs, fill = paint(g['fills'][idx - 1])
            d = link_paths(g['fe'][idx])
            if d:
                out.append(defs + '<path d="%s" %s fill-rule="evenodd" stroke="none"/>' % (d, fill))
        for idx in sorted(g['le']):
            if idx - 1 >= len(g['lines']):
                continue
            L = g['lines'][idx - 1]
            parts = []
            last = None
            for e in g['le'][idx]:
                if last != (e[0], e[1]):
                    parts.append('M%s %s' % (px(e[0]), px(e[1])))
                parts.append(('L%s %s' % (px(e[4]), px(e[5]))) if e[2] is None else
                             ('Q%s %s %s %s' % (px(e[2]), px(e[3]), px(e[4]), px(e[5]))))
                last = (e[4], e[5])
            c = L['color']
            op = (' stroke-opacity="%s"' % num(c[3] / 255.0)) if c[3] < 255 else ''
            out.append('<path d="%s" fill="none" stroke="%s"%s stroke-linecap="round" stroke-linejoin="round" '
                       'stroke-width="%s"/>' % (' '.join(parts), color_hex(c), op, num(max(L['width'], 20) / 20.0)))

    w, h = (xmax - xmin) / 20.0, (ymax - ymin) / 20.0
    svg = ('<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n'
           '<svg xmlns:ffdec="https://www.free-decompiler.com/flash" xmlns:xlink="http://www.w3.org/1999/xlink" '
           'ffdec:objectType="shape" height="%spx" width="%spx" xmlns="http://www.w3.org/2000/svg">\n'
           '  <g transform="matrix(1.0, 0.0, 0.0, 1.0, %s, %s)">\n    %s\n  </g>\n</svg>\n' % (
               num(h), num(w), px(-xmin), px(-ymin), '\n    '.join(out)))
    char = {'bounds': [xmin / 20.0, ymin / 20.0, xmax / 20.0, ymax / 20.0], 'svg': 'shapes/%d.svg' % sid, 'type': 'shape'}
    if bitmaps:
        char['bitmaps'] = bitmaps
    return sid, char, svg


BITMAP_SIZES = {}


# ---------------------------------------------------------------- display list
def read_filters(r):
    out = []
    for _ in range(r.u8()):
        fid = r.u8()
        if fid == 0:                                   # drop shadow
            r.rgba(); r.fixed(); r.fixed(); r.fixed(); r.fixed(); r.fixed8(); r.u8()
        elif fid == 1:                                 # blur
            bx, by = r.fixed(), r.fixed()
            q = r.u8() >> 3
            out.append({'blurX': bx, 'blurY': by, 'quality': q or 1, 'type': 'blur'})
        elif fid == 2:                                 # glow
            r.rgba(); r.fixed(); r.fixed(); r.fixed8(); r.u8()
        elif fid == 3:                                 # bevel
            r.rgba(); r.rgba(); r.fixed(); r.fixed(); r.fixed(); r.fixed(); r.fixed8(); r.u8()
        elif fid in (4, 7):                            # gradient glow / bevel
            n = r.u8()
            for _ in range(n):
                r.rgba()
            for _ in range(n):
                r.u8()
            r.fixed(); r.fixed(); r.fixed(); r.fixed(); r.fixed8(); r.u8()
        elif fid == 5:                                 # convolution
            mx, my = r.u8(), r.u8()
            r.f32(); r.f32()
            for _ in range(mx * my):
                r.f32()
            r.rgba(); r.u8()
        elif fid == 6:                                 # colour matrix
            for _ in range(20):
                r.f32()
        else:
            break
    return out


def mat_out(m):
    return [round(m[0], 6), round(m[1], 6), round(m[2], 6), round(m[3], 6), round(m[4] / 20.0, 2), round(m[5] / 20.0, 2)]


def place(b, v3):
    r = Reader(b)
    f1 = r.u8()
    f2 = r.u8() if v3 else 0
    depth = r.u16()
    if v3 and (f2 & 0x08 or (f2 & 0x10 and f1 & 0x02)):
        r.cstr()                                       # class name
    op = {'depth': depth}
    has_char = f1 & 0x02
    move = f1 & 0x01
    if has_char:
        op['id'] = r.u16()
    if f1 & 0x04:
        op['matrix'] = mat_out(r.matrix())
    if f1 & 0x08:
        op['cx'] = r.cxform(True)
    if f1 & 0x10:
        op['ratio'] = r.u16()
    if f1 & 0x20:
        op['name'] = r.cstr()
    if f1 & 0x40:
        op['clipDepth'] = r.u16()
    if v3 and f2 & 0x01:
        flt = read_filters(r)
        if flt:
            op['filters'] = flt
    op['op'] = 'replace' if (move and has_char) else 'move' if move else 'place'
    if op['op'] == 'place' and 'matrix' not in op:
        op['matrix'] = [1, 0, 0, 1, 0.0, 0.0]
    return op


def timeline(data, pos, end, ctx):
    frames, cur, labels = [], [], []
    for code, b in tags(data, pos, end):
        if code == 1:
            frames.append(cur)
            cur = []
        elif code in (26, 70):
            cur.append(place(b, code == 70))
        elif code == 4:                               # PlaceObject (v1)
            r = Reader(b)
            cid, depth = r.u16(), r.u16()
            cur.append({'depth': depth, 'id': cid, 'matrix': mat_out(r.matrix()), 'op': 'place'})
        elif code == 28:
            cur.append({'depth': Reader(b).u16(), 'op': 'remove'})
        elif code == 5:
            r = Reader(b)
            r.u16()
            cur.append({'depth': r.u16(), 'op': 'remove'})
        elif code == 43:
            labels.append({'frame': len(frames) + 1, 'name': Reader(b).cstr()})
        else:
            ctx.define(code, b)
    if cur:
        frames.append(cur)
    return frames, labels


class Ctx:
    def __init__(self, out_dir):
        self.out = out_dir
        self.chars = {}
        self.jpeg_tables = b''
        self.classes = {}
        self.exports = {}
        self.scenes = []
        self.abc = []
        self.bg = '#ffffff'

    def bitmap(self, cid, w, h, rgba):
        os.makedirs(os.path.join(self.out, 'images'), exist_ok=True)
        open(os.path.join(self.out, 'images', '%d.png' % cid), 'wb').write(png_bytes(w, h, rgba))
        self.chars[str(cid)] = {'height': h, 'src': 'images/%d.png' % cid, 'type': 'bitmap', 'width': w}
        BITMAP_SIZES[cid] = (w, h)

    def define(self, code, b):
        if code == 9:
            self.bg = '#%02x%02x%02x' % tuple(b[:3])
        elif code == 8:
            self.jpeg_tables = b
        elif code in (6, 21, 35, 90):
            r = Reader(b)
            cid = r.u16()
            if code == 6:
                t = clean_jpeg(self.jpeg_tables)
                img = r.rest()
                if t.endswith(b'\xff\xd9'):
                    t = t[:-2]
                if img[:4] == b'\xff\xd9\xff\xd8':
                    img = img[4:]
                if img[:2] == b'\xff\xd8' and t:
                    img = img[2:]
                data, alpha = t + img, None
            elif code == 21:
                data, alpha = clean_jpeg(r.rest()), None
            else:
                aoff = r.u32()
                if code == 90:
                    r.u16()
                p = r.pos
                data = b[p:p + aoff]
                alpha = b[p + aoff:]
                if data[:2] != b'\x89P' and data[:3] != b'GIF':
                    data = clean_jpeg(data)
            w, h, px_ = decode_image(data)
            if alpha and data[:2] != b'\x89P' and data[:3] != b'GIF':
                try:
                    a = zlib.decompress(alpha)
                    for i in range(min(len(a), w * h)):
                        px_[i * 4 + 3] = a[i]
                    unpremultiply(px_)                 # JPEG+alpha colour is premultiplied
                except zlib.error:
                    pass
            self.bitmap(cid, w, h, px_)
        elif code in (20, 36):
            cid, w, h, px_ = lossless(b, code == 36)
            self.bitmap(cid, w, h, px_)
        elif code in (2, 22, 32, 83):
            ver = {2: 1, 22: 2, 32: 3, 83: 4}[code]
            sid = struct.unpack_from('<H', b, 0)[0]
            sid, char, svg = shape_svg(b, ver, sid)
            os.makedirs(os.path.join(self.out, 'shapes'), exist_ok=True)
            open(os.path.join(self.out, 'shapes', '%d.svg' % sid), 'w').write(svg)
            self.chars[str(sid)] = char
        elif code == 39:
            r = Reader(b)
            sid, n = r.u16(), r.u16()
            frames, labels = timeline(b, 4, len(b), self)
            self.chars[str(sid)] = {'frames': frames, 'labels': labels, 'totalFrames': max(n, len(frames)), 'type': 'sprite'}
        elif code == 34:                              # DefineButton2
            r = Reader(b)
            bid, fl = r.u16(), r.u8()
            r.u16()
            states = {'up': [], 'over': [], 'down': [], 'hit': []}
            while True:
                f = r.u8()
                if f == 0:
                    break
                cid, depth = r.u16(), r.u16()
                m = mat_out(r.matrix())
                r.cxform(True)
                if f & 0x10:
                    read_filters(r)
                if f & 0x20:
                    r.u8()
                rec = {'depth': depth, 'id': cid, 'matrix': m}
                for bit, k in ((1, 'up'), (2, 'over'), (4, 'down'), (8, 'hit')):
                    if f & bit:
                        states[k].append(rec)
            self.chars[str(bid)] = {'states': states, 'trackAsMenu': bool(fl & 1), 'type': 'button'}
        elif code in (76, 56):
            r = Reader(b)
            for _ in range(r.u16()):
                cid, name = r.u16(), r.cstr()
                if code == 56:
                    self.exports[name] = cid
                else:
                    self.classes[name] = cid
        elif code == 86:
            r = Reader(b)
            for _ in range(r.eu32()):
                off, name = r.eu32(), r.cstr()
                self.scenes.append({'frame': off + 1, 'name': name})
        elif code in (82, 72):
            r = Reader(b)
            if code == 82:
                r.u32()
                r.cstr()
            self.abc.append(r.rest())


# ---------------------------------------------------------------- frame scripts (AS3 bytecode, stop/play only)
def frame_scripts(abc_blobs, classes):
    """{class name: [(frame index, [action])]} for methods named frameN that call stop() / play()."""
    found = defaultdict(list)
    for abc in abc_blobs:
        try:
            found.update(_abc_frames(abc))
        except Exception:
            pass
    return found


def _abc_frames(d):
    r = Reader(d)
    r.u16(); r.u16()
    def cnt():
        n = r.eu32()
        return max(n - 1, 0)
    for _ in range(cnt()):
        r.eu32()                                       # ints
    for _ in range(cnt()):
        r.eu32()                                       # uints
    for _ in range(cnt()):
        r.skip(8)                                      # doubles
    strings = ['']
    for _ in range(cnt()):
        n = r.eu32()
        p = r.pos
        strings.append(d[p:p + n].decode('utf-8', 'replace'))
        r.skip(n)
    ns = [None]
    for _ in range(cnt()):
        r.u8()
        ns.append(r.eu32())
    for _ in range(cnt()):
        for _ in range(r.eu32()):
            r.eu32()
    names = [None]
    for _ in range(cnt()):
        k = r.u8()
        if k in (0x07, 0x0d):
            r.eu32(); names.append(strings[r.eu32()])
        elif k in (0x0f, 0x10):
            names.append(strings[r.eu32()])
        elif k in (0x11, 0x12):
            names.append(None)
        elif k in (0x09, 0x0e):
            n = r.eu32(); r.eu32(); names.append(strings[n])
        elif k in (0x1b, 0x1c):
            r.eu32(); names.append(None)
        elif k == 0x1d:
            r.eu32()
            for _ in range(r.eu32()):
                r.eu32()
            names.append(None)
        else:
            raise ValueError('multiname kind %x' % k)
    nmeth = r.eu32()
    for _ in range(nmeth):
        pc = r.eu32()
        r.eu32()
        for _ in range(pc):
            r.eu32()
        r.eu32()
        fl = r.u8()
        if fl & 0x08:
            for _ in range(r.eu32()):
                r.eu32(); r.u8()
        if fl & 0x80:
            for _ in range(pc):
                r.eu32()
    for _ in range(r.eu32()):                          # metadata
        r.eu32()
        n = r.eu32()
        for _ in range(2 * n):
            r.eu32()

    def traits():
        out = []
        for _ in range(r.eu32()):
            nm = names[r.eu32()]
            kind = r.u8()
            t = kind & 0x0f
            if t in (0, 6):
                r.eu32(); r.eu32()
                if r.eu32():
                    r.u8()
            elif t in (1, 2, 3):
                r.eu32()
                m = r.eu32()
                out.append((nm, m))
            elif t in (4, 5):
                r.eu32(); r.eu32()
            if kind & 0x40:
                for _ in range(r.eu32()):
                    r.eu32()
        return out
    nclass = r.eu32()
    inst = []
    for _ in range(nclass):
        cname = names[r.eu32()]
        r.eu32()
        fl = r.u8()
        if fl & 0x08:
            r.eu32()
        for _ in range(r.eu32()):
            r.eu32()
        r.eu32()
        inst.append((cname, traits()))
    for _ in range(nclass):
        r.eu32()
        traits()
    for _ in range(r.eu32()):                          # scripts
        r.eu32()
        traits()
    bodies = {}
    for _ in range(r.eu32()):
        m = r.eu32()
        r.eu32(); r.eu32(); r.eu32(); r.eu32()
        n = r.eu32()
        p = r.pos
        bodies[m] = d[p:p + n]
        r.skip(n)
        for _ in range(r.eu32()):
            r.eu32(); r.eu32(); r.eu32(); r.eu32(); r.eu32()
        traits()
    out = {}
    for cname, trs in inst:
        for nm, m in trs:
            mt = re.match(r'frame(\d+)$', nm or '')
            if not mt or m not in bodies:
                continue
            code = bodies[m]
            acts = []
            # callpropvoid (0x4f) <u30 multiname> <u30 argc>
            i = 0
            while i < len(code):
                if code[i] == 0x4f:
                    rr = Reader(code, i + 1)
                    mn, argc = rr.eu32(), rr.eu32()
                    nmv = names[mn] if mn < len(names) else None
                    if nmv in ('stop', 'play') and argc == 0:
                        acts.append([nmv])
                    i = rr.pos
                    continue
                i += 1
            if acts:
                out.setdefault(cname, []).append((int(mt.group(1)) - 1, acts))
    return out


# ---------------------------------------------------------------- main conversion
def convert(src, out_dir, swf_name=None):
    BITMAP_SIZES.clear()
    data = open(src, 'rb').read()
    if data[:3] == b'CWS':
        data = data[:8] + zlib.decompress(data[8:])
    elif data[:3] != b'FWS':
        raise ValueError('not an SWF (%r)' % data[:3])
    ver = data[3]
    r = Reader(data, 8)
    xmin, xmax, ymin, ymax = r.rect()
    rate = struct.unpack_from('<H', data, r.pos)[0] / 256.0
    nframes = struct.unpack_from('<H', data, r.pos + 2)[0]
    pos = r.pos + 4
    os.makedirs(out_dir, exist_ok=True)
    ctx = Ctx(out_dir)
    frames, labels = timeline(data, pos, len(data), ctx)
    swf_name = swf_name or os.path.basename(out_dir)
    doc = None
    classes = {}
    for name, cid in ctx.classes.items():
        if cid == 0:
            doc = name
        else:
            classes[name] = cid
    lib = {
        'backgroundColor': ctx.bg, 'bases': {}, 'characters': ctx.chars, 'classes': classes, 'documentClass': doc,
        'exports': ctx.exports, 'frameRate': rate, 'height': round((ymax - ymin) / 20.0, 2),
        'root': {'frames': frames, 'labels': labels, 'totalFrames': max(nframes, len(frames)), 'type': 'sprite'},
        'scenes': ctx.scenes or [{'frame': 1, 'name': 'Scene 1'}], 'swf': swf_name, 'swfVersion': ver, 'version': 1,
        'width': round((xmax - xmin) / 20.0, 2), 'converted_from': os.path.relpath(src, ROOT),
    }
    json.dump(lib, open(os.path.join(out_dir, 'library.json'), 'w'), separators=(',', ':'))
    symbols = {}
    for cname, scripts in frame_scripts(ctx.abc, ctx.classes).items():
        # the bytecode names the class without its package (MainTimeline); SymbolClass has it_284_fla.MainTimeline
        full = next((k for k in ctx.classes if k == cname or k.endswith('.' + cname)), None)
        if full is None:
            continue
        symbols[str(ctx.classes[full])] = {'class': full, 'scripts': [{'actions': a, 'frame': f} for f, a in sorted(scripts)]}
    json.dump({'swf': swf_name, 'symbols': symbols, 'version': 1}, open(os.path.join(out_dir, 'framescripts.json'), 'w'))
    return lib


# ---------------------------------------------------------------- batch: catalog items missing art
def _complete(d):
    lj = os.path.join(d, 'library.json')
    if not os.path.exists(lj):
        return False
    try:
        lib = json.load(open(lj))
    except Exception:
        return False
    if lib.get('sintetica'):
        return False
    for c in lib.get('characters', {}).values():
        for k in ('src', 'svg'):
            if k in c and not os.path.exists(os.path.join(d, c[k])):
                return False
    return True


def _one(job):
    src, out = job
    try:
        convert(src, out)
        return out, None
    except Exception as e:
        import shutil
        shutil.rmtree(out, ignore_errors=True)
        return out, '%s: %s' % (type(e).__name__, e)


def items_batch():
    import zlib as _z
    xml = _z.decompress(open(os.path.join(ROOT, 'source/original/catalog/US'), 'rb').read()).decode('utf-8', 'ignore')
    sec = re.search(r'<is>(.*?)</is>', xml, re.S).group(1)
    items = [dict(re.findall(r'(\w+)="([^"]*)"', m)) for m in re.findall(r'<i\s[^>]*>', sec)]
    dump = os.path.join(ROOT, 'source/cdn-dump')
    over = os.path.join(ROOT, 'source/overrides', 'swflib', 'cdn', 'data', '6', 'items')
    have_dirs = [over, os.path.join(ROOT, 'source/fbgamesweb/swflib/cdn/data/6/items'),
                 os.path.join(ROOT, 'source/original/swflib/cdn/data/6/items')]
    jobs, nosrc = [], []
    for it in items:
        i = it['id']
        # every item has its iso art in items/it_<id>.swf; signage (Item.CAT_SIGNAGE = 13) also has a flat
        # picture in items/flatPosters/it_<id>.swf (posters, collection plaques)
        targets = [('', os.path.join(dump, 'Items', 'items_%s.swf' % i))]
        if it.get('ic') == '13':
            targets.append(('flatPosters', os.path.join(dump, 'flatPosters', 'flatPosters%s.swf' % i)))
        for sub, src in targets:
            if any(_complete(os.path.join(h, sub, 'it_%s.swf' % i)) for h in have_dirs):
                continue
            if not os.path.exists(src):
                nosrc.append(os.path.join(sub, i))
                continue
            jobs.append((src, os.path.join(over, sub, 'it_%s.swf' % i)))
    print('to convert', len(jobs), '| no source in the dump', len(nosrc))
    from multiprocessing import Pool
    ok, bad = 0, []
    with Pool(max(1, (os.cpu_count() or 2) - 1)) as pool:
        for out, err in pool.imap_unordered(_one, jobs):
            if err:
                bad.append((out, err))
            else:
                ok += 1
    print('converted', ok, 'failed', len(bad))
    for out, err in bad[:20]:
        print('  ', os.path.basename(out), err)
    json.dump({'no_source': nosrc, 'failed': bad}, open(os.path.join(over, '_convert_report.json'), 'w'), indent=1)


if __name__ == '__main__':
    if sys.argv[1:2] == ['--items']:
        items_batch()
    elif len(sys.argv) == 3:
        convert(sys.argv[1], sys.argv[2])
        print('ok', sys.argv[2])
    else:
        print(__doc__)
