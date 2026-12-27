"""Shapes for the bike and the rider. Metres; x right, y up, z towards the back, like the game. The road is y = 0."""
import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
from skimage import measure

norm = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
A = lambda *p: np.array(p, float)


# ---- distances
def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def poly(px, py, P):
    """Signed distance from points to a closed outline, negative inside."""
    P = np.array(P, float); d = np.full(np.shape(px), 1e9); s = np.ones(np.shape(px))
    for i in range(len(P)):
        a, b = P[i], P[i - 1]; ex, ey = b - a; wx, wy = px - a[0], py - a[1]
        h = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey + 1e-12), 0, 1); d = np.minimum(d, (wx - ex * h) ** 2 + (wy - ey * h) ** 2)
        c1, c2, c3 = py >= a[1], py < b[1], ex * wy > ey * wx; s = np.where((c1 & c2 & c3) | (~c1 & ~c2 & ~c3), -s, s)
    return s * np.sqrt(d)


def around(P, n=160):
    """A smooth closed outline through a few points."""
    P = np.array(P, float); Q = np.vstack([P, P[:1]]); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1) ** .6)]
    return CubicSpline(d, Q, bc_type='periodic')(np.linspace(0, d[-1], n, endpoint=False))


def rounded(P, r, n=5):
    """An outline with its corners rounded. r: one radius, or one for every corner."""
    P = np.array(P, float); r = np.broadcast_to(r, len(P)); out = []
    for i in range(len(P)):
        a, b, c = P[i - 1], P[i], P[(i + 1) % len(P)]; u, v = norm(a - b), norm(c - b); k = min(r[i], .48 * np.linalg.norm(a - b), .48 * np.linalg.norm(c - b)); t = np.linspace(0, 1, n)[:, None]
        out.append(b + u * k * (1 - t) ** 2 + v * k * t ** 2)
    return np.vstack(out)


class Vol:
    """A box of space, filled with the distance to a solid."""
    def __init__(s, lo, hi, h):
        s.lo, s.h = np.array(lo, float), h; s.n = tuple(int(np.ceil((b - a) / h)) + 1 for a, b in zip(lo, hi)); s.ax = [(s.lo[k] + np.arange(s.n[k]) * h).astype(np.float32) for k in range(3)]
        s.X, s.Y, s.Z = np.meshgrid(*s.ax, indexing='ij', sparse=True); s.d = np.full(s.n, 9., np.float32)

    def side(s, P):
        """Distance to an outline given in (z, y), the same for every x."""
        y, z = np.meshgrid(s.ax[1], s.ax[2], indexing='ij'); return np.broadcast_to(poly(z, y, P)[None], s.n)

    def top(s, P):
        x, z = np.meshgrid(s.ax[0], s.ax[2], indexing='ij'); return np.broadcast_to(poly(z, x, P)[:, None], s.n)

    def front(s, P):
        x, y = np.meshgrid(s.ax[0], s.ax[1], indexing='ij'); return np.broadcast_to(poly(x, y, P)[:, :, None], s.n)

    def ball(s, c, r):
        r = np.broadcast_to(r, 3); return (np.sqrt(((s.X - c[0]) / r[0]) ** 2 + ((s.Y - c[1]) / r[1]) ** 2 + ((s.Z - c[2]) / r[2]) ** 2) - 1) * min(r)

    def rod(s, a, b, ra, rb=None):
        a, b = A(*a), A(*b); rb = ra if rb is None else rb; d = b - a; t = np.clip(((s.X - a[0]) * d[0] + (s.Y - a[1]) * d[1] + (s.Z - a[2]) * d[2]) / (d @ d), 0, 1)
        return np.sqrt((s.X - a[0] - t * d[0]) ** 2 + (s.Y - a[1] - t * d[1]) ** 2 + (s.Z - a[2] - t * d[2]) ** 2) - (ra + (rb - ra) * t)

    def box(s, c, half, r=.004):
        q = [np.abs(g - c[k]) - half[k] + r for k, g in enumerate((s.X, s.Y, s.Z))]; return np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r

    def mesh(s, d=None, soft=.7, want=None):
        """The skin of the solid: corners, triangles, and the true direction of the surface at each corner."""
        d = np.pad(np.array(d if d is not None else s.d, np.float32), 1, constant_values=.02); d = gaussian_filter(d, soft) if soft else d
        V, F, _, _ = measure.marching_cubes(d, 0); F = F[:, ::-1]; lo = s.lo - s.h; G = [np.gradient(d, axis=k) for k in range(3)]
        s.dir = lambda P: norm(np.stack([map_coordinates(g, ((P - lo) / s.h).T, order=1, mode='nearest') for g in G], -1)); V = V * s.h + lo
        n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); F = F if (n * s.dir(V[F[:, 0]])).sum() > 0 else F[:, ::-1]
        if want: V, F = thin(V, F, want)
        return V, F, s.dir(V)


# ---- meshes
def thin(V, F, want):
    """Fewer triangles, spent where the surface bends."""
    import bpy
    if len(F) <= want: return V, F
    me = bpy.data.meshes.new('m'); me.from_pydata(V.tolist(), [], F.tolist()); o = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = want / len(F); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles()
    v = np.array([q.co[:] for q in e.vertices]); f = np.array([t.vertices[:] for t in e.loop_triangles]); bpy.data.objects.remove(o); return v, f


def clip(V, F, c):
    """Cuts a mesh along c = 0 and keeps the side where c < 0. The edge comes out clean, whatever the triangles."""
    V = list(map(tuple, V)); c = list(map(float, c)); memo, out = {}, []
    def cut(a, b):
        k = (min(a, b), max(a, b))
        if k not in memo:
            t = c[a] / (c[a] - c[b]); memo[k] = len(V); V.append(tuple(np.array(V[a]) * (1 - t) + np.array(V[b]) * t)); c.append(0.)
        return memo[k]
    for f in F.tolist():
        i = [c[k] < 0 for k in f]; n = sum(i)
        if n == 3: out.append(f)
        elif n == 1:
            k = i.index(True); a, b, d = f[k], f[(k + 1) % 3], f[(k + 2) % 3]; out.append([a, cut(a, b), cut(a, d)])
        elif n == 2:
            k = i.index(False); a, b, d = f[k], f[(k + 1) % 3], f[(k + 2) % 3]; p, q = cut(a, b), cut(a, d); out += [[p, b, d], [p, d, q]]
    return tidy(np.array(V), np.array(out, int).reshape(-1, 3))


def tidy(V, F):
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; u, i = np.unique(F, return_inverse=True); return V[u], i.reshape(-1, 3)


def rim(F):
    """The open edges of a mesh, each as (from, to) with the surface on its left."""
    E = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); have = set(map(tuple, E.tolist())); return np.array([e for e in E.tolist() if (e[1], e[0]) not in have], int).reshape(-1, 2)


def shell(V, F, N, t):
    """Gives a skin its thickness. Returns the outside, and the inside with the rim as a second mesh."""
    n = len(V); e = rim(F); I = V - N * t; a, b = V[e[:, 0]], V[e[:, 1]]; c, d = I[e[:, 0]], I[e[:, 1]]; m = len(e); R = np.vstack([a, b, c, d]); k = np.arange(m)
    q = np.vstack([np.c_[k + m, k, k + 2 * m], np.c_[k + m, k + 2 * m, k + 3 * m]]); w = norm(np.cross(a - b, c - b)); return (V, F, N), (np.vstack([I, R]), np.vstack([F[:, ::-1], q + n]), np.vstack([-N, w, w, w, w]))


def facet(V, F, angle=38):
    """Directions for mechanical parts: smooth across gentle bends, sharp across edges."""
    V, F = np.array(V, float), np.array(F, int); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); ok = np.linalg.norm(fn, axis=1) > 1e-14; F, fn = F[ok], fn[ok]; un = norm(fn)
    _, same = np.unique(np.round(V * 2e5).astype(np.int64), axis=0, return_inverse=True); c = same.reshape(-1)[F].reshape(-1); f = np.repeat(np.arange(len(F)), 3); o = np.argsort(c, kind='stable'); start = np.r_[0, np.flatnonzero(np.diff(c[o])) + 1, len(o)]; N = np.zeros((len(F) * 3, 3)); lim = np.cos(np.radians(angle))
    for a, b in zip(start[:-1], start[1:]):
        i = o[a:b]; u = un[f[i]]; N[i] = ((u @ u.T) > lim) @ fn[f[i]]
    N = norm(N); P = V[F].reshape(-1, 3); key = np.round(np.c_[P * 2e5, N * 500]).astype(np.int64); _, i, j = np.unique(key, axis=0, return_index=True, return_inverse=True); return P[i], j.reshape(-1, 3), N[i]


def rows(m, n, closed):
    i, j = np.meshgrid(np.arange(m if closed else m - 1), np.arange(n - 1)); a, b = (j * m + i).ravel(), (j * m + (i + 1) % m).ravel(); return np.vstack([np.c_[a, a + m, b], np.c_[b, a + m, b + m]])


def loft(R, closed=True, caps=True):
    """A skin over rings of points."""
    R = np.array(R, float); n, m = R.shape[:2]; V = R.reshape(-1, 3); F = [rows(m, n, closed)]
    for j in (0, n - 1) if caps else ():
        c = len(V); V = np.vstack([V, R[j].mean(0)]); i = np.arange(m); q = np.c_[j * m + i, j * m + (i + 1) % m, np.full(m, c)]; F.append(q if j == 0 else q[:, ::-1])
    return outward(V, np.vstack(F)) if caps and closed else (V, np.vstack(F))


def outward(V, F):
    a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; return (V, F) if np.einsum('ij,ij', a, np.cross(b, c)) > 0 else (V, F[:, ::-1])


def curve(P, n):
    """Points evenly spaced along a smooth curve."""
    P = np.array(P, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1) ** .6)]; q = (CubicSpline(d, P, bc_type='natural') if len(P) > 2 else lambda u: P[0] + (P[1] - P[0]) * (u / d[-1])[:, None])(np.linspace(0, d[-1], 400)); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    return np.stack([np.interp(np.linspace(0, L[-1], n), L, q[:, k]) for k in range(3)], -1)


def sweep(path, sec, up=(0, 1, 0), caps=True):
    """Pulls a section along a path. sec: an outline, or a function of the part travelled."""
    P = np.array(path, float); T = norm(np.gradient(P, axis=0)); u = np.broadcast_to(np.array(up, float), P.shape); S = norm(np.cross(T, u)); U = np.cross(S, T); out = []
    for i in range(len(P)): o = sec(i / (len(P) - 1)) if callable(sec) else sec; out.append(P[i] + S[i] * o[:, :1] + U[i] * o[:, 1:])
    return loft(out, True, caps)


def oval(n, a, b=None, e=2.):
    q = np.linspace(0, 2 * np.pi, n, endpoint=False); c, s = np.cos(q), np.sin(q); b = a if b is None else b; return np.stack([np.sign(c) * abs(c) ** (2 / e) * a, np.sign(s) * abs(s) ** (2 / e) * b], -1)


def rod(a, b, r, r2=None, n=16, bevel=0):
    a, b = A(*a), A(*b); r2 = r if r2 is None else r2; up = (0, 1, 0) if abs(norm(b - a)[1]) < .9 else (0, 0, 1)
    if not bevel: return sweep([a, b], lambda t: oval(n, r + (r2 - r) * t), up)
    d = norm(b - a) * bevel; k = [r - bevel, r, r2, r2 - bevel]; return sweep([a, a + d, b - d, b], lambda t: oval(n, k[round(t * 3)]), up)


def pipe(P, r, n=10, m=None): P = np.array(P, float); return sweep(curve(P, m or 8 * len(P)), oval(n, r) if not callable(r) else lambda t: oval(n, r(t)), (.13, .3, .9) if abs(norm(P[-1] - P[0])[1]) > .8 else (0, 1, .1))


def lathe(prof, at=(0, 0, 0), n=64, closed=False):
    """Turns a profile [(x along the axle, radius)] round an axle that lies across the bike."""
    p = np.array(prof, float); q = np.linspace(0, 2 * np.pi, n, endpoint=False); R = np.stack([np.stack([np.full(n, x), r * np.cos(q), r * np.sin(q)], -1) for x, r in p]); R = np.concatenate([R, R[:1]]) if closed else R; V, F = loft(R, True, False); return V + A(*at), F


def slab(P, t, bevel=.0015, at=0.):
    """A flat plate of any outline [(z, y)], standing across x."""
    from mathutils.geometry import tessellate_polygon
    from mathutils import Vector
    P = np.array(P, float); area = np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]); P = P if area > 0 else P[::-1]; d1, d2 = norm(P - np.roll(P, 1, 0)), norm(np.roll(P, -1, 0) - P); n1, n2 = (np.c_[-d[:, 1], d[:, 0]] for d in (d1, d2)); k = np.maximum(1 + (n1 * n2).sum(1), .4)[:, None]; Q = P + (n1 + n2) / k * bevel; n = len(P)
    V = np.vstack([np.c_[np.full(n, x), q[:, 1], q[:, 0]] for q, x in ((Q, -t / 2), (P, -t / 2 + bevel), (P, t / 2 - bevel), (Q, t / 2))]); F = rows(n, 4, True); T = np.array(tessellate_polygon([[Vector((a, b, 0)) for a, b in Q]]))
    w = np.array([np.linalg.det(np.c_[Q[q], np.ones(3)]) for q in T]); T[w < 0] = T[w < 0][:, ::-1]; V[:, 0] += at; return outward2(V, np.vstack([F, T, T[:, ::-1] + 3 * n]))


def outward2(V, F): c = V.mean(0); V0, F = outward(V - c, F); return V, F


def cube(c, half, bevel=.002):
    """A box with broken edges."""
    c, h = A(*c), A(*half); b = min(bevel, .45 * min(half)); V, F = slab(rounded([(-h[2], -h[1]), (h[2], -h[1]), (h[2], h[1]), (-h[2], h[1])], b, 3), 2 * h[0], b); return V + c, F


def turn(V, R, c=(0, 0, 0)): return (np.array(V) - A(*c)) @ np.array(R).T + A(*c)


def rot(axis, a):
    k = norm(A(*axis)); K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K


def flip(m): return (m[0] * [-1, 1, 1], m[1][:, ::-1], *((m[2] * [-1, 1, 1],) if len(m) > 2 else ()))


def join(*M):
    V, F, N, n = [], [], [], 0
    for m in M: V.append(m[0]); F.append(m[1] + n); n += len(m[0]); N.append(m[2] if len(m) > 2 else None)
    return (np.vstack(V), np.vstack(F), *((np.vstack(N),) if N[0] is not None else ()))


def table(rows_, smooth=.0):
    """Smooth columns against the first one."""
    t = np.array(rows_, float); f = PchipInterpolator(t[:, 0], t[:, 1:], axis=0); return lambda z: f(np.clip(z, t[0, 0], t[-1, 0]))
