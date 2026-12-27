"""Wheels: forged rims, carbon brake discs and slick tyres. Built round their own axle; the same for every angle, so they can spin."""
from shape import *


def tyre(R, r, bead, n=96):
    """Round tread, straight walls. R and r are the numbers the physics uses."""
    q = R - r; a = np.linspace(-1.72, 1.72, 27); P = [(r * np.sin(t), q + r * np.cos(t)) for t in a]; w = P[-1]; k = bead; P = [(-k, .2165), (-k - .004, .2225)] + P + [(k + .004, .2225), (k, .2165)]
    m = facet(*lathe(P, n=n), 60); return outface(m)


def outface(m):
    """Normals of a wheel part point away from the ring's own middle."""
    V, F, N = m; r = np.hypot(V[:, 1], V[:, 2]); c = V.copy(); c[:, 0] = 0; c[:, 1:] *= (.24 / np.maximum(r, 1e-6))[:, None]; return m if ((V - c) * N).sum() > 0 else (V, F[:, ::-1], -N)


def rim(half, n=96):
    """The barrel, from lip to lip and back underneath."""
    h = half; P = [(-h, .2180), (-h - .002, .2235), (-h + .003, .2240), (-h + .006, .2170), (-h + .022, .2100), (-.018, .1985), (.018, .1985), (h - .022, .2100), (h - .006, .2170), (h - .003, .2240), (h + .002, .2235), (h, .2180), (h - .010, .2050), (h - .026, .2010), (.020, .1905), (-.020, .1905), (-h + .026, .2010), (-h + .010, .2050)]
    V, F = lathe(P, n=n, closed=True); m = facet(V, F, 40); a = m[0][m[1]]; return m if np.einsum('ij,ij', a[:, 0], np.cross(a[:, 1], a[:, 2])) > 0 else (m[0], m[1][:, ::-1], -m[2])


def spokes(n, half, hub, dish):
    """Forked arms from hub to rim, thick at the root and thin in the middle."""
    v = Vol((-half - .012, -.205, -.205), (half + .012, .205, .205), .0032); d = np.full(v.n, 9., np.float32); r = np.sqrt(v.Y ** 2 + v.Z ** 2)
    for i in range(n):
        a = 2 * np.pi * i / n; e = lambda t, q: (0, q * np.cos(a + t), q * np.sin(a + t))
        for t in (.145, -.145): d = np.minimum(d, smin(v.rod(e(t * .35, .035), e(t, .120), .0150, .0105), v.rod(e(t, .120), e(t * 1.55, .205), .0105, .0145), .004))
    thick = np.interp(r, [.03, .10, .19], [dish, .017, .015]); d = smax(d, np.abs(v.X) - thick, .007); d = smin(d, smax(r - hub, np.abs(v.X) - half * .72, .004), .010); d = smax(d, .013 - r, .002); d = smax(d, r - .1965, .003); v.d = d.astype(np.float32); return v.mesh(want=5500)


def disc(x, out, inn, t, bobbins, carrier):
    """A ventilated carbon disc on a light carrier."""
    s = np.sign(x); P = [(x - t / 2, inn), (x - t / 2, out - .001), (x - t / 2 + .001, out), (x + t / 2 - .001, out), (x + t / 2, out - .001), (x + t / 2, inn)]; V, F = lathe(P, n=88, closed=True); m = facet(V, F, 40); q = m[0][m[1]]; m = m if np.einsum('ij,ij', q[:, 0], np.cross(q[:, 1], q[:, 2])) > 0 else (m[0], m[1][:, ::-1], -m[2]); o = [('disc', m)]
    v = Vol((x - .006, -inn - .01, -inn - .01), (x + .006, inn + .01, inn + .01), .003); r = np.sqrt(v.Y ** 2 + v.Z ** 2); a = np.arctan2(v.Z, v.Y); d = np.maximum(r - inn - .002, inn - .016 - r); w = np.abs(((a / (2 * np.pi) * bobbins) % 1) - .5) * 2 * np.pi / bobbins * r
    d = np.minimum(d, np.maximum(w - .0075, np.maximum(r - inn - .004, carrier - r))); d = np.minimum(d, np.maximum(r - carrier - .008, carrier - .010 - r)); v.d = smax(d, np.abs(v.X - x) - .0032, .001).astype(np.float32); o.append(('black', v.mesh(want=1500)))
    for i in range(bobbins): t_ = 2 * np.pi * (i + .5) / bobbins; o.append(('steel', facet(*rod((x - .0065, inn * np.cos(t_), inn * np.sin(t_)), (x + .0065, inn * np.cos(t_), inn * np.sin(t_)), .0062, n=10, bevel=.001))))
    return o


def front():
    o = [('rubber', tyre(.300, .060, .048)), ('rim', rim(.050)), ('rim', spokes(5, .050, .034, .030))]
    for s in (1, -1): o += disc(s * .075, .170, .117, .0078, 10, .062)
    return o


def rear():
    o = [('rubber', tyre(.322, .092, .080, 104)), ('rim', rim(.082)), ('rim', spokes(5, .078, .046, .040))] + disc(.104, .108, .072, .005, 8, .044)
    n = 42; q = np.linspace(0, 2 * np.pi, n * 4, endpoint=False); r = .0975 + .0035 * np.sign(np.sin(q * n)) ; P = np.stack([r * np.sin(q), r * np.cos(q)], -1); o.append(('alu', facet(*slab(P, .0055, .0006, -.104)))); o += [('steel', facet(*rod((-.110, .062 * np.cos(a), .062 * np.sin(a)), (-.100, .062 * np.cos(a), .062 * np.sin(a)), .006, n=6))) for a in np.linspace(0, 6.283, 6, endpoint=False)]
    return o
