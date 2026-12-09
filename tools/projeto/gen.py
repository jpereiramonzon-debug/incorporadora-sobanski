"""Gera o JSON do pavimento a partir das paredes detectadas (w5.json) + rótulos do PDF."""
import json, re, sys, collections
import numpy as np
from PIL import Image, ImageDraw

wallsf, wordsf, src, out = sys.argv[1:5]
ox, oy = float(sys.argv[5]), float(sys.argv[6])
X0, Y0, X1, Y1 = [int(v) for v in sys.argv[7].split(',')]
REALW, REALD = [float(v) for v in sys.argv[8].split(',')]
extra = json.loads(sys.argv[9]) if len(sys.argv) > 9 else {}
SX = REALW / (X1 - X0); SZ = REALD / (Y1 - Y0)
H = 2.80
k = 300 / 72
segs = json.load(open(wallsf))
for a in extra.get('add', []):
    segs.append(dict(zip(('o', 'x0', 'y0', 'x1', 'y1'), a), k='wall'))
drop = extra.get('drop', [])


def dropped(s):
    for x0, y0, x1, y1 in drop:
        if s['x0'] >= x0 and s['x1'] <= x1 and s['y0'] >= y0 and s['y1'] <= y1:
            return True
    return False


segs = [s for s in segs if not dropped(s)]
# agrupa por linha (orientação + faixa de espessura) e une trechos encostados
lines = collections.defaultdict(list)
for s in segs:
    if s['o'] == 'v':
        lines[('v', s['x0'], s['x1'])].append([s['y0'], s['y1']])
    else:
        lines[('h', s['y0'], s['y1'])].append([s['x0'], s['x1']])
L = []
for (o, a, b), rs in lines.items():
    rs.sort()
    m = []
    for r in rs:
        if m and r[0] <= m[-1][1] + 4:
            m[-1][1] = max(m[-1][1], r[1])
        else:
            m.append(list(r))
    m = [r for r in m if r[1] - r[0] >= 26]
    # guarda-corpos: trechos da linha dentro de um retângulo 'rail' viram vidro
    rails_here = []
    for rx0, ry0, rx1, ry1 in extra.get('rails', []):
        if o == 'v' and rx0 - 4 <= a and b <= rx1 + 4:
            rails_here.append((ry0, ry1))
        if o == 'h' and ry0 - 4 <= a and b <= ry1 + 4:
            rails_here.append((rx0, rx1))
    for c0, c1 in rails_here:
        nm = []
        for r in m:
            if r[1] <= c0 or r[0] >= c1: nm.append(r); continue
            if r[0] < c0: nm.append([r[0], c0])
            if r[1] > c1: nm.append([c1, r[1]])
        m = nm
    if m or rails_here:
        L.append(dict(o=o, a=a, b=b, runs=m, rails=rails_here))
for rx0, ry0, rx1, ry1 in extra.get('rails', []):
    if not any(l['rails'] for l in L if (l['o'] == 'v' and rx0 - 4 <= l['a'] and l['b'] <= rx1 + 4) or (l['o'] == 'h' and ry0 - 4 <= l['a'] and l['b'] <= ry1 + 4)):
        if rx1 - rx0 < ry1 - ry0: L.append(dict(o='v', a=rx0, b=rx1, runs=[], rails=[(ry0, ry1)]))
        else: L.append(dict(o='h', a=ry0, b=ry1, runs=[], rails=[(rx0, rx1)]))

W = json.load(open(wordsf))
P = [((w[0] + w[2]) / 2, (w[1] + w[3]) / 2, w[4]) for w in W]
px = lambda x: (x - ox) * k
py = lambda y: (y - oy) * k
wins = []
for x, y, t in P:
    if re.fullmatch(r'J\d\d', t):
        c = min((q for q in P if 'x' in q[2] and '/' in q[2]), key=lambda q: (q[0] - x) ** 2 + (q[1] - y) ** 2)
        mm = re.fullmatch(r'(\d+)x(\d+)/(\d+),(\d+)', c[2])
        w_, h_, sill = int(mm[1]) / 100, int(mm[2]) / 100, float(mm[3] + '.' + mm[4])
        wins.append(dict(id=t, x=px(x), y=py(y), w=w_, h=h_, sill=sill))
doors_lab = []
for x, y, t in P:
    if re.fullmatch(r'[PC]\d\d', t):
        c = min((q for q in P if re.fullmatch(r'\d+x\d+', q[2])), key=lambda q: (q[0] - x) ** 2 + (q[1] - y) ** 2)
        a_, b_ = c[2].split('x')
        doors_lab.append(dict(id=t, x=px(x), y=py(y), w=int(a_) / 100, h=int(b_) / 100))

# janela -> linha de parede mais próxima (perpendicular), centrada no rótulo
FORCE = extra.get('winline', {})
for wn in wins:
    best = None
    key = wn['id'] + '@%d,%d' % (wn['x'], wn['y'])
    for fk, (fo, fa) in FORCE.items():
        if fk.split('@')[0] == wn['id'] and abs(int(fk.split('@')[1].split(',')[0]) - wn['x']) < 40 and abs(int(fk.split('@')[1].split(',')[1]) - wn['y']) < 40:
            for l in L:
                if l['o'] == fo and abs(l['a'] - fa) <= 3:
                    wn['line'] = l; wn['al'] = wn['x'] if fo == 'h' else wn['y']
    if 'line' in wn: continue
    for l in L:
        c = (l['a'] + l['b']) / 2
        if l['o'] == 'h':
            d, al = abs(wn['y'] - c), wn['x']
        else:
            d, al = abs(wn['x'] - c), wn['y']
        lo = min(r[0] for r in l['runs']) - 60; hi = max(r[1] for r in l['runs']) + 60
        if lo <= al <= hi and d < 90 and (best is None or d < best[0]):
            best = (d, l, al)
    if best:
        wn['line'] = best[1]; wn['al'] = best[2]
    else:
        print('janela sem parede', wn['id'], wn['x'], wn['y'])

im = np.array(Image.open(src).convert('L')).astype(int)


def winscore(l, s, e):
    a, b = l['a'], l['b']
    band = im[a + 4:b - 3, int(s):int(e)] if l['o'] == 'h' else im[int(s):int(e), a + 4:b - 3].T
    if band.size == 0: return 0
    col = (band < 150).mean(axis=0)
    return float(((col > 0.03) & (col < 0.8)).mean())


for wn in wins:
    if 'line' not in wn: continue
    l = wn['line']; S = SX if l['o'] == 'h' else SZ
    half = wn['w'] / S / 2
    best = (-1, wn['al'])
    for dc in range(-int(half), int(half) + 1, 3):
        c = wn['al'] + dc
        sc = winscore(l, c - half, c + half) - abs(dc) / half * 0.15
        if sc > best[0]: best = (sc, c)
    wn['c'] = best[1]; wn['s0'] = best[1] - half; wn['s1'] = best[1] + half

boxes = []  # [x0,z0,x1,z1,y0,y1,kind]


def tom(o, a, b, s, e):
    if o == 'h':
        return [(s - X0) * SX, (a - Y0) * SZ, (e - X0) * SX, (b - Y0) * SZ]
    return [(a - X0) * SX, (s - Y0) * SZ, (b - X0) * SX, (e - Y0) * SZ]


glass = []
lintels = []
gaps = []
for l in L:
    o, a, b = l['o'], l['a'], l['b']
    S = SX if o == 'h' else SZ
    myw = sorted([w for w in wins if w.get('line') is l], key=lambda w: w['s0'])
    # janelas contam como parede preenchida; frestas < 0,45 m (nenhuma porta é tão estreita) viram parede
    cov = sorted([list(r) for r in l['runs']] + [[w['s0'], w['s1']] for w in myw])
    mg = []
    for r in cov:
        if mg and r[0] - mg[-1][1] < 0.45 / S:
            mg[-1][1] = max(mg[-1][1], r[1])
        else:
            mg.append(list(r))
    l['runs'] = mg
    # trechos de parede sólida = runs menos janelas
    for r in l['runs']:
        cuts = [(w['s0'], w['s1']) for w in myw if w['s1'] > r[0] and w['s0'] < r[1]]
        pos = r[0]
        for c0, c1 in cuts:
            if c0 > pos + 1: boxes.append(tom(o, a, b, pos, c0) + [0, H, 'wall'])
            pos = max(pos, c1)
        if r[1] > pos + 1: boxes.append(tom(o, a, b, pos, r[1]) + [0, H, 'wall'])
    for w in myw:
        R = tom(o, a, b, w['s0'], w['s1'])
        if w['sill'] > 0.01: boxes.append(R + [0, w['sill'], 'sill'])
        top = w['sill'] + w['h']
        if top < H - 0.01: boxes.append(R + [top, H, 'head'])
        glass.append(R + [w['sill'], top, w['id']])
    # vãos entre trechos: portas (verga a 2,10)
    rs = l['runs']
    for i in range(len(rs) - 1):
        g0, g1 = rs[i][1], rs[i + 1][0]
        gm = (g1 - g0) * S
        inwin = any(w['s0'] - 5 <= g0 and g1 <= w['s1'] + 5 for w in myw)
        if inwin: continue
        if gm <= 1.8: gaps.append(tom(o, a, b, g0, g1))
        gc = (g0 + g1) / 2
        lab = [d for d in doors_lab if abs(d['w'] - gm) < 0.3 and (((d['x'] - gc) ** 2 + (d['y'] - (a + b) / 2) ** 2) if o == 'h' else ((d['y'] - gc) ** 2 + (d['x'] - (a + b) / 2) ** 2)) < 160 ** 2]
        if lab or 0.55 <= gm <= 1.02:
            lintels.append(tom(o, a, b, g0, g1) + [2.10, H, 'lintel'])
            if lab and lab[0]['w'] >= 1.3:
                glass.append(tom(o, a, b, g0, g1) + [0, 2.10, lab[0]['id']])
    for c0, c1 in l.get('rails', []):
        R = tom(o, a, b, c0, c1)
        glass.append(R + [0, 1.10, 'GC'])
boxes += lintels

rooms = []
NAMES = ('QUARTO', 'SALA', 'COZINHA', 'BWC', 'SACADA', 'VARANDA', 'CIRCULAÇÃO', 'ESCADA', 'ELEVADOR', 'HALL',
         'SALÃO', 'KIDS', 'PET', 'GARAGEM', 'ESTACIONAMENTO', 'BICICLETÁRIO', 'RECEPÇÃO', 'DEPÓSITO', 'LIXO', 'GÁS', 'LAVABO', 'ÁREA')
used = set()
for i, (x, y, t) in enumerate(P):
    if t in NAMES and i not in used:
        name = [t]; j = i + 1
        while j < len(P) and abs(P[j][1] - y) < 2 and P[j][0] - x < 120 and P[j][2] not in NAMES and not P[j][2].startswith('A='):
            name.append(P[j][2]); used.add(j); j += 1
        ar = [q for q in P if q[2].startswith('A=') and 4 < q[1] - y < 16 and abs(q[0] - x) < 60]
        area = min(ar, key=lambda q: abs(q[0] - x))[2][2:] if ar else ''
        rx, ry = px(x), py(y)
        if X0 - 10 <= rx <= X1 + 10 and Y0 - 10 <= ry <= Y1 + 10:
            rooms.append(dict(name=' '.join(name), area=area, x=(rx - X0) * SX, z=(ry - Y0) * SZ))
aps = []
for i, (x, y, t) in enumerate(P):
    if t == 'AP' and i + 1 < len(P) and re.fullmatch(r'\d\d', P[i + 1][2]):
        aps.append(dict(ap=P[i + 1][2], x=(px(x) - X0) * SX, z=(py(y) - Y0) * SZ))
r3 = lambda v: round(v, 3) if isinstance(v, float) else v
res = dict(w=REALW, d=REALD, h=H, boxes=[[r3(v) for v in bx] for bx in boxes], glass=[[r3(v) for v in g] for g in glass],
           rooms=[{k_: r3(v) for k_, v in r.items()} for r in rooms], aps=[{k_: r3(v) for k_, v in a.items()} for a in aps],
           gaps=[[r3(v) for v in g] for g in gaps], doors=[dict(id=d['id'], w=d['w'], x=r3((d['x'] - X0) * SX), z=r3((d['y'] - Y0) * SZ)) for d in doors_lab])
json.dump(res, open(out + '.json', 'w'), ensure_ascii=False)
I = Image.open(src).convert('RGB'); D = ImageDraw.Draw(I, 'RGBA')
col = dict(wall=(200, 0, 0, 120), sill=(0, 120, 255, 140), head=(0, 120, 255, 140), lintel=(255, 170, 0, 170))
for bx in boxes:
    x0, z0, x1, z1 = bx[:4]
    D.rectangle((x0 / SX + X0, z0 / SZ + Y0, x1 / SX + X0, z1 / SZ + Y0), fill=col[bx[6]])
for g in glass:
    D.rectangle((g[0] / SX + X0, g[1] / SZ + Y0, g[2] / SX + X0, g[3] / SZ + Y0), outline=(0, 0, 255, 255), width=3)
for r in rooms:
    D.ellipse((r['x'] / SX + X0 - 8, r['z'] / SZ + Y0 - 8, r['x'] / SX + X0 + 8, r['z'] / SZ + Y0 + 8), fill=(255, 0, 255, 255))
I.save(out + '.png')
print(len(boxes), 'boxes', len(glass), 'janelas', len(lintels), 'vergas', len(rooms), 'cômodos', [a['ap'] for a in aps])
