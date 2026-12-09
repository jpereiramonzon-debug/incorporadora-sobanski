import numpy as np, json, sys, collections
from PIL import Image, ImageDraw

src, words, dims, out = sys.argv[1:5]
ox, oy = float(sys.argv[5]), float(sys.argv[6])
bx0, by0, bx1, by1 = [int(v) for v in sys.argv[7].split(',')]  # building bbox px
im = np.array(Image.open(src).convert('RGB')).astype(int)
r, g, b = im[..., 0], im[..., 1], im[..., 2]
dark = (r < 140) & (g < 140) & (b < 140)
k = 300 / 72
for x0, y0, x1, y1, t in json.load(open(words)):
    a, c = int((x0 - ox) * k - 2), int((x1 - ox) * k + 2)
    bb, d = int((y0 - oy) * k - 2), int((y1 - oy) * k + 2)
    dark[max(bb, 0):d, max(a, 0):c] = False
D = json.load(open(dims))
H = collections.defaultdict(set); V = collections.defaultdict(set)
for x, y in D['dots']:
    H[round(y / 3)].add(round(x)); V[round(x / 3)].add(round(y))


def pairs(groups):
    res = set()
    for key, vs in groups.items():
        vs = sorted(vs)
        for i in range(len(vs) - 1):
            d = vs[i + 1] - vs[i]
            if 12 <= d <= 30:
                res.add((vs[i], vs[i + 1]))
    # merge near-duplicates
    out_ = []
    for p in sorted(res):
        if out_ and abs(p[0] - out_[-1][0]) <= 3 and abs(p[1] - out_[-1][1]) <= 3:
            continue
        out_.append(p)
    return out_


def edge(m, c):
    return m[:, max(c - 2, 0):c + 3].any(axis=1)


def scan(m, a, b, lo, hi):
    """m indexed [along, across]; wall band across [a,b]. returns segments."""
    A = edge(m[:, :], a) if True else None
    band = m[:, a + 3:b - 2]
    ea = m[:, max(a - 2, 0):a + 3].any(axis=1)
    eb = m[:, max(b - 3, 0):b + 2].any(axis=1)
    mid = band.mean(axis=1) if band.shape[1] else np.zeros(m.shape[0])
    solid = mid > 0.85
    outline = ea & eb
    ok = solid | outline
    ok[:lo] = False; ok[hi:] = False
    segs = []
    y = lo
    while y < hi:
        if ok[y]:
            s = y
            while y < hi and ok[y]: y += 1
            if y - s >= 18:
                mm = mid[s:y]
                kind = 'solid' if (mm > 0.85).mean() > 0.6 else ('win' if ((mm > 0.04) & (mm < 0.85)).mean() > 0.5 else 'wall')
                segs.append((s, y, kind))
        else:
            y += 1
    return segs


res = []
for a, b_ in pairs(H):  # vertical walls: x in [a,b]
    if a < bx0 - 5 or b_ > bx1 + 5: continue
    for s, e, kd in scan(dark, a, b_, by0, by1):
        res.append(dict(o='v', x0=a, x1=b_, y0=s, y1=e, k=kd))
for a, b_ in pairs(V):  # horizontal walls: y in [a,b]
    if a < by0 - 5 or b_ > by1 + 5: continue
    for s, e, kd in scan(dark.T, a, b_, bx0, bx1):
        res.append(dict(o='h', x0=s, x1=e, y0=a, y1=b_, k=kd))
json.dump(res, open(out + '.json', 'w'))
I = Image.open(src).convert('RGB')
Dr = ImageDraw.Draw(I, 'RGBA')
col = {'solid': (220, 0, 0, 140), 'wall': (0, 170, 0, 140), 'win': (0, 90, 255, 140)}
for q in res:
    Dr.rectangle((q['x0'], q['y0'], q['x1'], q['y1']), fill=col[q['k']])
I.save(out + '.png')
print(len(res), pairs(H), pairs(V))
