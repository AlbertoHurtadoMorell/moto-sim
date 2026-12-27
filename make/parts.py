"""Makes every part once and keeps it. node -> list of (material, corners, triangles, directions)."""
import sys, pickle, time
import bpy
import numpy as np
from shape import *
import bodywork as B, chassis as C, wheels as W, rider as R

OUT = sys.argv[1]                                        # a folder outside the repository
which = sys.argv[2:] or ['skin', 'tank', 'top', 'low', 'frame', 'engine', 'rest', 'swing', 'front', 'rear', 'suit', 'head']
bpy.ops.wm.read_factory_settings(use_empty=True); t0 = time.time()


def make(k):
    if k == 'skin':
        a, b, g, d = B.fairing(); w, f = B.wings(); return 'body', [('paint', a), ('dark', b), ('glass', g), ('dark', d)] + [('paint', m) for m in w + [flip(m) for m in w]] + [('paint', f[0]), ('paint', flip(f[0])), ('paint', f[1])]
    if k == 'tank': return 'body', [('paint', B.tank()), ('paint', B.tail()), ('seat', B.pad())]
    if k == 'top': return 'steer', C.fork_top()
    if k == 'low':
        a, b = B.guard(B.FRONT, .3135, -.62, .86, .074, lambda a: .030 + .040 * np.exp(-((a + .05) / .30) ** 2), nose=.42, wave=.002); return 'legs', C.fork_low() + [('paint', a), ('dark', b)]
    if k == 'frame': return 'body', C.frame()
    if k == 'engine': return 'body', C.engine()
    if k == 'rest': o, dash = C.controls(); return 'body', o + C.exhaust() + [('dash', dash[:3])]
    if k == 'swing': a, b = B.guard(B.REAR, .334, .20, 1.15, .092, .050, nose=.35); return 'swing', C.swing() + [('carbon', a), ('dark', b)]
    if k == 'front': return 'wheelF', W.front()
    if k == 'rear': return 'wheelR', W.rear()
    if k == 'suit': g, b, p = R.glove(), R.boot(), R.pucks(); return 'rider', [('suit', R.leathers())] + [(n, q) for n, m in (('glove', g), ('boot', b), ('knee', p['knee']), ('elbow', p['elbow']), ('cap', p['cap'])) for q in (m, flip(m))]
    if k == 'head': return 'helmet', list(zip(('helmet', 'visor'), R.helmet()))


for k in which:
    node, L = make(k); pickle.dump((node, [(m, *(np.asarray(q) for q in g[:3])) for m, g in L]), open(f'{OUT}/part-{k}.pkl', 'wb')); print(k, node, len(L), sum(len(g[1]) for _, g in L), round(time.time() - t0, 1), flush=True)
