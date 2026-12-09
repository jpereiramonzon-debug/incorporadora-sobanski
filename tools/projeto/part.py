import json, sys
import numpy as np
from scipy import ndimage as nd
f = sys.argv[1]; hallname = sys.argv[2] if len(sys.argv) > 2 else 'CIRCULAÇÃO:15,98'
d = json.load(open(f)); G = 0.05
W, D = int(d['w'] / G) + 1, int(d['d'] / G) + 1
blk = np.zeros((D, W), bool); lint = []
def cells(b):
    return slice(max(int(b[1] / G), 0), int(np.ceil(b[3] / G)) + 1), slice(max(int(b[0] / G), 0), int(np.ceil(b[2] / G)) + 1)
for b in d['boxes']:
    blk[cells(b)] = True
    if b[6] == 'lintel': lint.append(b)
for g in d['glass']: blk[cells(g)] = True
for g in d['gaps']: blk[cells(g)] = True; lint.append(list(g) + [0, 0, 'gap'])
lint = [b for i, b in enumerate(lint) if not any(abs(b[0]-c[0]) < 0.01 and abs(b[1]-c[1]) < 0.01 and abs(b[2]-c[2]) < 0.01 for c in lint[:i])]
lab, n = nd.label(~blk)
# fora do prédio: componentes que tocam a borda
edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
def at(x, z):
    i, j = int(z / G), int(x / G)
    for r in range(0, 8):
        sub = lab[max(i - r, 0):i + r + 1, max(j - r, 0):j + r + 1]
        v = [u for u in np.unique(sub) if u and u not in edge]
        if v: return int(v[0])
    return 0
for r in d['rooms']: r['c'] = at(r['x'], r['z'])
# portas: lado a lado de cada verga
doors = []
for b in lint:
    x0, z0, x1, z1 = b[:4]; cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    if x1 - x0 > z1 - z0:  # parede horizontal: vizinhos acima/abaixo
        a, c = at(cx, z0 - 0.15), at(cx, z1 + 0.15)
    else:
        a, c = at(x0 - 0.15, cz), at(x1 + 0.15, cz)
    doors.append(dict(b=b[:4], a=a, c=c))
hn, ha = hallname.split(':')
hall = next(r['c'] for r in d['rooms'] if r['name'] == hn and r['area'] == ha)
core = {hall} | {r['c'] for r in d['rooms'] if r['name'] in ('ESCADA', 'ELEVADOR')}
par = {}
def F(x):
    while par.get(x, x) != x: x = par[x]
    return x
for dr in doors:
    if dr['a'] and dr['c'] and dr['a'] not in core and dr['c'] not in core and dr['a'] not in edge:
        par[F(dr['a'])] = F(dr['c'])
groups = {}
for dr in doors:
    if hall in (dr['a'], dr['c']):
        o = dr['c'] if dr['a'] == hall else dr['a']
        if not o or o in core: continue
        cx, cz = (dr['b'][0] + dr['b'][2]) / 2, (dr['b'][1] + dr['b'][3]) / 2
        ap = min(d['aps'], key=lambda a: (a['x'] - cx) ** 2 + (a['z'] - cz) ** 2)
        groups[F(o)] = dict(ap=ap['ap'], door=[round(cx, 3), round(cz, 3)])
for r in d['rooms']:
    g = groups.get(F(r['c'])) if r['c'] not in core else None
    r['ap'] = g['ap'] if g else ('hall' if r['c'] in core else '?')
    ys, xs = np.where(lab == r['c'])
    r['box'] = [round(float(xs.min()) * G, 2), round(float(ys.min()) * G, 2), round(float(xs.max() + 1) * G, 2), round(float(ys.max() + 1) * G, 2)] if len(xs) else None
d['entries'] = {g['ap']: g['door'] for g in groups.values()}
for r in d['rooms']: r.pop('c')
json.dump(d, open(f, 'w'), ensure_ascii=False)
for r in sorted(d['rooms'], key=lambda r: r['ap']): print(r['ap'], r['name'], r['area'], r['box'])
print(d['entries'])
# grupos conferidos com as plantas de cada tipo (PLANTAS/*.jpg) e os rótulos AP do pavimento
APS = {'01': ['8,38', '1,73', '2,60', '7,82', '7,96', '4,59', '7,71', '2,49'],
       '02': ['2,62', '8,51', '6,92', '2,75', '7,72', '7,89', '2,87'],
       '04': ['2,64', '4,27', '9,32', '8,57'],
       '03': ['8,98', '9,29', '3,08', '1,76'],
       '05': ['9,25', '8,73', '1,86', '8,34', '2,90']}
def raybox(x, z):
    def free(px, pz):
        i, j = int(pz / G), int(px / G)
        return 0 <= i < D and 0 <= j < W and not blk[i, j]
    ext = []
    for dx, dz in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        t = 0
        while t < 8 and free(x + dx * (t + G), z + dz * (t + G)): t += G
        ext.append(t)
    return [round(x - ext[0], 2), round(z - ext[2], 2), round(x + ext[1], 2), round(z + ext[3], 2)]
for r in d['rooms']:
    if r['name'] in ('ESCADA', 'ELEVADOR') or r['area'] == '15,98': r['ap'] = 'hall'
    else:
        r['ap'] = next((a for a, L_ in APS.items() if r['area'] in L_), '?')
        if r['area'] == '7,76': r['ap'] = '03'
        if r['area'] == '7,74': r['ap'] = '05'
    b = r['box']
    if not b or (b[2] - b[0]) * (b[3] - b[1]) > 45: r['box'] = raybox(r['x'], r['z'] + 0.3)
json.dump(d, open(f, 'w'), ensure_ascii=False)
print('---')
for r in sorted(d['rooms'], key=lambda r: r['ap']): print(r['ap'], r['name'], r['area'], r['box'])
# piso = tudo que não é lado de fora (o contorno do prédio tem recuos: não é um retângulo)
outside = np.isin(lab, list(edge))
fl = ~outside
fl = nd.binary_closing(fl, np.ones((3, 3)))
rects, open_ = [], {}
for i in range(D):
    row = fl[i]; dd = np.diff(np.concatenate([[0], row.astype(np.int8), [0]]))
    runs = list(zip(np.where(dd == 1)[0], np.where(dd == -1)[0]))
    nopen = {}
    for s_, e_ in runs:
        k_ = (int(s_), int(e_))
        nopen[k_] = open_.pop(k_, i)
    for (s_, e_), i0 in open_.items(): rects.append([s_ * G, i0 * G, e_ * G, i * G])
    open_ = nopen
for (s_, e_), i0 in open_.items(): rects.append([s_ * G, i0 * G, e_ * G, D * G])
d['floor'] = [[round(min(v, d['w'] if j % 2 == 0 else d['d']), 3) for j, v in enumerate(r)] for r in rects]
json.dump(d, open(f, 'w'), ensure_ascii=False)
print('floor rects', len(rects), 'area', round(sum((r[2]-r[0])*(r[3]-r[1]) for r in rects), 1))
