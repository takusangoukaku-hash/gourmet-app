# 筋トレ: 3D の体のデータを作る（Anny = MakeHuman 系の人体モデル, Apache 2.0）
#   av/bin/python export.py <出力 body.bin>
# 細い体（土台）と、部位ごとの「太くなる分」（頂点のずれ）を書き出す。
import sys, json, struct, math
import numpy as np
import torch
import anny

OUT = sys.argv[1]
ARM_X = float(sys.argv[2]) if len(sys.argv) > 2 else 0.30      # 手の位置（体の中心からの横の距離 m）。もとは腕を斜め前に開いた姿勢
LOCAL = float(sys.argv[3]) if len(sys.argv) > 3 else 1.25        # 部位ごとの筋肉の形の強さ
GLOBAL = float(sys.argv[4]) if len(sys.argv) > 4 else 1.25       # 全身の筋肉量の強さ（部位の範囲だけに掛ける）

m = anny.Anny(local_changes='all', extrapolate_phenotypes=True)
LBL = list(m.bone_labels)
T = lambda v: torch.tensor([v], dtype=torch.float64)

# 部位（並びはアプリの PARTS と同じ: 胸・背中・肩・腕・腹筋・脚）と、効かせる形
PARTS = [
    ('chest', {'torso-muscle-pectoral-incr': 1.0, 'measure-frontchest-dist-incr': 0.25}),
    ('back', {'torso-muscle-dorsi-incr': 1.0, 'torso-vshape-incr': 0.8}),
    ('shoulder', {'l-upperarm-shoulder-muscle-incr': 1.0, 'r-upperarm-shoulder-muscle-incr': 1.0, 'measure-shoulder-dist-incr': 0.35}),
    ('arm', {'l-upperarm-muscle-incr': 1.0, 'r-upperarm-muscle-incr': 1.0, 'l-lowerarm-muscle-incr': 1.0, 'r-lowerarm-muscle-incr': 1.0}),
    ('abs', {'stomach-tone-incr': 1.6}),
    ('leg', {'l-upperleg-muscle-incr': 1.0, 'r-upperleg-muscle-incr': 1.0, 'l-lowerleg-muscle-incr': 1.0, 'r-lowerleg-muscle-incr': 1.0,
             'buttocks-volume-incr': 0.5, 'pelvis-tone-incr': 0.6}),
]

THIN = dict(gender=0.0, age=0.55, muscle=0.0, weight=0.0, height=0.55, proportions=0.5)
BUFF = dict(THIN, muscle=GLOBAL, weight=0.42)

def rot(axis, deg):
    a = math.radians(deg); c, s_ = math.cos(a), math.sin(a)
    M = torch.eye(4, dtype=torch.float64)
    i, j = [(1, 2), (2, 0), (0, 1)][axis]
    M[i, i] = c; M[i, j] = -s_; M[j, i] = s_; M[j, j] = c
    return M

ANG = [0.0, 0.0]   # 上腕の回し方（下ろす・後ろへ引く）。下で手の位置から決める
def pose():
    P = torch.eye(4, dtype=torch.float64).repeat(1, len(LBL), 1, 1)
    P[0, LBL.index('upperarm01.L')] = rot(1, ANG[0]) @ rot(0, ANG[1])
    P[0, LBL.index('upperarm01.R')] = rot(1, -ANG[0]) @ rot(0, ANG[1])
    return P

def gen(ph, local=None):
    lc = {k: T(v) for k, v in (local or {}).items()}
    out = m(pose_parameters=pose(), phenotype_kwargs={k: T(v) for k, v in ph.items()}, local_changes_kwargs=lc or None)
    return out['vertices'][0].numpy()

_vb = m.vertex_bone_indices.numpy(); _vw = m.vertex_bone_weights.numpy()
_hand = [i for i, l in enumerate(LBL) if l.startswith('finger') and l.endswith('.L')]
_wh = (_vw * np.isin(_vb, _hand)).sum(axis=1)
_r = gen(THIN); _midy = float(np.median(_r[np.abs(_r[:, 0]) < 0.05, 1]))   # 胴の奥行きの真ん中
best = None
for a1 in range(0, 46, 3):
    for a0 in range(0, 46, 3):
        ANG[:] = [a1, a0]
        h = (gen(THIN) * _wh[:, None]).sum(0) / _wh.sum()
        e = (abs(h[0]) - ARM_X) ** 2 + (h[1] - (_midy - 0.03)) ** 2
        if best is None or e < best[0]: best = (e, a1, a0, h)
ANG[:] = best[1:3]
print('arm angles', ANG, 'hand', best[3].round(3))
base = gen(THIN)
buff = gen(BUFF) - base
loc = [gen(THIN, {k: v * LOCAL for k, v in d.items()}) - base for _, d in PARTS]

# 部位の範囲 = その部位の形が動かす頂点。全身の筋肉量のずれは、この範囲の割合で各部位に分ける
mag = np.stack([np.linalg.norm(d, axis=1) for d in loc], axis=1)          # (V, 6)
mag = mag / np.maximum(mag.max(axis=0, keepdims=True), 1e-9)              # 部位ごとに 0〜1
tot = mag.sum(axis=1, keepdims=True)
share = mag / np.maximum(tot, 1e-9) * np.clip(tot / 0.15, 0, 1)           # 合計は 1 以下。どの部位でもない所（顔・手足の先）は 0
delta = [loc[i] + share[:, i:i + 1] * buff for i in range(len(PARTS))]

faces = m.get_triangular_faces().numpy().astype(np.int64)

# 向きをそろえる: 上 = +Y、正面 = +Z（もとは 上 = +Z。つま先の向きで正面を決める）
vb = m.vertex_bone_indices.numpy(); vw = m.vertex_bone_weights.numpy()
toe = [i for i, l in enumerate(LBL) if l.startswith('toe')]
heel = [LBL.index('foot.L'), LBL.index('foot.R')]
wt = lambda ids: (vw * np.isin(vb, ids)).sum(axis=1)
front = np.sign((base[:, 1] * wt(toe)).sum() / wt(toe).sum() - (base[:, 1] * wt(heel)).sum() / wt(heel).sum())
def conv(a, point=False):
    r = np.stack([a[:, 0] * front, a[:, 2], a[:, 1] * front], axis=1)
    return r
base = conv(base); delta = [conv(d) for d in delta]
if front < 0: pass  # x と z の両方を反転しているので面の向きは変わらない
base[:, 1] -= base[:, 1].min()   # 足の裏を y = 0 に

# 書き出し: [uint32 見出しの長さ][見出し JSON][本体]
V = base.shape[0]
assert V < 65536
body = bytearray()
def put(arr):
    off = len(body); b = arr.tobytes(); body.extend(b)
    if len(body) % 4: body.extend(b'\0' * (4 - len(body) % 4))
    return off
ps = float(np.abs(base).max()) / 32767
head = {'height': float(base[:, 1].max()), 'v': V, 'f': int(faces.shape[0]), 'posScale': ps, 'pos': put(np.round(base / ps).astype('<i2')), 'idx': put(faces.astype('<u2')), 'parts': []}
for (name, _), d in zip(PARTS, delta):
    n = np.linalg.norm(d, axis=1)
    keep = np.nonzero(n > 0.0012)[0]   # 1.2mm より小さいずれは捨てる
    ds = float(np.abs(d[keep]).max()) / 32767
    head['parts'].append({'name': name, 'n': int(len(keep)), 'scale': ds, 'max': float(n.max()),
                          'ids': put(keep.astype('<u2')), 'd': put(np.round(d[keep] / ds).astype('<i2'))})
hj = json.dumps(head, separators=(',', ':')).encode()
hj += b' ' * ((4 - len(hj) % 4) % 4)
with open(OUT, 'wb') as f:
    f.write(struct.pack('<I', len(hj))); f.write(hj); f.write(body)
print('verts', V, 'tris', faces.shape[0], 'bytes', 4 + len(hj) + len(body), 'front', front)
print('bbox', base.min(0).round(3), base.max(0).round(3))
for p in head['parts']: print(p['name'], 'verts', p['n'], 'max shift (m)', round(p['max'], 4))
