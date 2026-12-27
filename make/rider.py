"""The rider: leathers, boots, gloves and helmet, modelled sitting on the bike. Right half; the left is its mirror image."""
from shape import *

LEN = dict(upper=.285, fore=.262, thigh=.430, shin=.425)
GRIP = A(.284, .812, -.431); ALONG = norm(A(.245, -.052, .078)); WRIST = A(.293, .868, -.352)
SHOULDER, HIP, ANKLE, BALL, TOE = A(.182, 1.218, -.085), A(.096, .918, .272), A(.170, .548, .388), A(.178, .489, .290), A(.186, .476, .212)
SPINE = A([0, .915, .290], [0, 1.020, .185], [0, 1.128, .068], [0, 1.200, -.035], [0, 1.268, -.122]); HEAD = A(0, 1.372, -.225)


def bend(a, b, la, lb, pole):
    """Where an elbow or a knee is, for a joint pulled towards pole."""
    d = b - a; L = min(np.linalg.norm(d), (la + lb) * .999); u = norm(d); x = (la * la - lb * lb + L * L) / (2 * L); p = norm(pole - u * (pole @ u)); return a + u * x + p * np.sqrt(max(la * la - x * x, 0))


ELBOW = bend(SHOULDER, WRIST, LEN['upper'], LEN['fore'], A(1.1, -.55, .15)); KNEE = bend(HIP, ANKLE, LEN['thigh'], LEN['shin'], A(.30, .12, -1))
JOINTS = dict(pelvis=SPINE[0], waist=SPINE[1], chest=SPINE[3], neck=SPINE[4], head=HEAD, shoulder=SHOULDER, elbow=ELBOW, wrist=WRIST, grip=GRIP, hip=HIP, knee=KNEE, ankle=ANKLE, ball=BALL, toe=TOE)
BONES = [('pelvis', 'pelvis', 'waist'), ('belly', 'waist', 'chest'), ('chest', 'chest', 'neck'), ('head', 'neck', 'head'), ('upper', 'shoulder', 'elbow'), ('fore', 'elbow', 'wrist'), ('hand', 'wrist', 'grip'), ('thigh', 'hip', 'knee'), ('shin', 'knee', 'ankle'), ('foot', 'ankle', 'toe')]


class Body(Vol):
    """A volume that only works out each piece where the piece is."""
    def near(s, a, b, r):
        lo, hi = np.minimum(a, b) - r, np.maximum(a, b) + r; i = [slice(max(0, int((lo[k] - s.lo[k]) / s.h)), min(s.n[k], int((hi[k] - s.lo[k]) / s.h) + 2)) for k in range(3)]; q = object.__new__(Vol); q.X, q.Y, q.Z = s.X[i[0]], s.Y[:, i[1]], s.Z[:, :, i[2]]; return tuple(i), q

    def grow(s, d, a, b, ra, rb, k=.02):
        a, b = A(*a), A(*b); i, q = s.near(a, b, max(ra, rb) + .05 + k); d[i] = smin(d[i], q.rod(a, b, ra, rb), k)

    def lump(s, d, c, r, k=.02, R=None):
        c = A(*c); r = np.broadcast_to(A(*np.ravel(r)) if np.ndim(r) else r, 3).astype(float); i, q = s.near(c, c, max(r) + .05 + k)
        if R is None: e = q.ball(c, r)
        else: P = np.stack(np.broadcast_arrays(q.X - c[0], q.Y - c[1], q.Z - c[2]), -1) @ R / r; e = (np.sqrt((P ** 2).sum(-1)) - 1) * min(r)
        d[i] = smin(d[i], e, k)


def axes(up, out):
    """A frame whose second axis is up and whose first leans towards out; for lumps that lie on a limb."""
    y = norm(up); x = norm(out - y * (out @ y)); return np.stack([x, y, np.cross(x, y)], -1)


def torso(v):
    y, z = np.meshgrid(v.ax[1], v.ax[2], indexing='ij'); P = curve(SPINE, 60)[:, 1:]; best = np.full(y.shape, 9.); at, off, end = np.zeros(y.shape), np.zeros(y.shape), np.zeros(y.shape)
    for i in range(59):
        a, d = P[i], P[i + 1] - P[i]; L = np.hypot(*d); u = d / L; t = (y - a[0]) * u[0] + (z - a[1]) * u[1]; c = np.clip(t, 0, L); e = np.hypot(y - a[0] - c * u[0], z - a[1] - c * u[1]); k = e < best; best = np.where(k, e, best); at = np.where(k, (i + c / L) / 59, at); off = np.where(k, -(y - a[0]) * u[1] + (z - a[1]) * u[0], off); end = np.where(k, np.maximum(np.abs(t - c), 0), end)
    wide, thick = np.interp(at, [0, .22, .45, .70, .88, 1], [.158, .136, .140, .158, .132, .072]), np.interp(at, [0, .22, .45, .70, .88, 1], [.108, .098, .106, .118, .098, .070]); shift = np.interp(at, [0, .3, .7, 1], [0, -.004, -.012, 0])
    return (np.sqrt((v.X / wide[None]) ** 2 + ((off + shift) / thick)[None] ** 2 * 1.0 + (end / thick)[None] ** 2) - 1) * np.minimum(wide, thick)[None]


def leathers(h=.0042):
    v = Body((-.022, .56, -.50), (.44, 1.42, .50), h); d = torso(v).astype(np.float32); r = np.random.default_rng(5)
    v.lump(d, (.078, .902, .335), (.092, .098, .100), .05); v.grow(d, (0, 1.272, .052), (0, 1.358, -.062), .034, .046, .045); v.lump(d, (.085, 1.180, -.110), (.080, .070, .055), .05)
    arm = np.full(v.n, 9., np.float32); v.lump(arm, SHOULDER + A(.006, .004, 0), .070, .03); v.grow(arm, (.085, 1.235, -.065), SHOULDER, .066, .066, .04); v.grow(arm, SHOULDER, ELBOW, .062, .048, .03); m = ELBOW + (WRIST - ELBOW) * .30; v.grow(arm, ELBOW, m, .047, .049, .02); v.grow(arm, m, WRIST, .049, .034, .02)
    leg = np.full(v.n, 9., np.float32); a = HIP + (KNEE - HIP) * .35; v.grow(leg, HIP, a, .092, .088, .03); v.grow(leg, a, KNEE, .088, .063, .03); v.lump(leg, KNEE, .064, .02); v.grow(leg, KNEE, ANKLE + (KNEE - ANKLE) * .2, .060, .050, .02); v.lump(leg, KNEE + (ANKLE - KNEE) * .34 + A(0, -.012, .022), (.050, .095, .052), .04)
    # Leather folds where it bends.
    n = lambda s: (lambda q: q / q.std())(gaussian_filter(r.standard_normal(v.n).astype(np.float32), s)); f1 = 1 - np.minimum(1, np.abs(n((4.5, 3.0, 4.5))) * .9); near = lambda p, w: np.exp(-((v.X - p[0]) ** 2 + (v.Y - p[1]) ** 2 + (v.Z - p[2]) ** 2) / w ** 2)
    fold = near(ELBOW, .085) + .9 * near(SHOULDER + A(-.05, -.05, 0), .08) + near(KNEE + A(0, -.02, .05), .085) + 1.1 * near(HIP + A(0, .03, -.05), .11) + .8 * near((0, 1.0, .10), .10) + .12
    d = smin(smin(d, arm, .032), leg, .030); d = d - np.clip(fold, 0, 1.2) * (.0085 * f1 - .0030); v.d = d.astype(np.float32); m = v.mesh(want=17000); half = clip(m[0], m[1], -m[0][:, 0]); return whole((*half, v.dir(half[0])))


def whole(m):
    """Both halves of something that crosses the middle."""
    V, F, N = m; V = V.copy(); N = N.copy(); mid = np.abs(V[:, 0]) < 1e-6; V[mid, 0] = 0; N[mid, 0] = 0; N[mid] = norm(N[mid]); V2, F2 = np.vstack([V, V * [-1, 1, 1]]), np.vstack([F, F[:, ::-1] + len(V)]); j = np.arange(len(V2)); j[len(V):][mid] = np.flatnonzero(mid); return tidy3(V2, j[F2], np.vstack([N, N * [-1, 1, 1]]))


def tidy3(V, F, N): u, i = np.unique(F, return_inverse=True); return V[u], i.reshape(-1, 3), N[u]


def glove(h=.0025):
    """A hand closed round the grip."""
    e1 = norm((WRIST - GRIP) - ALONG * ((WRIST - GRIP) @ ALONG)); e2 = np.cross(ALONG, e1); e2 = e2 if e2[1] > 0 else -e2; v = Body(GRIP - .115, np.maximum(GRIP + .10, WRIST + .10), h); d = np.full(v.n, 9., np.float32); at = lambda i, a, r: GRIP + ALONG * i + e1 * (r * np.cos(a)) + e2 * (r * np.sin(a))
    v.lump(d, GRIP + e1 * .034 + e2 * .014, (.043, .030, .021), .01, np.stack([ALONG, e1, e2], -1)); v.grow(d, GRIP + e1 * .040 + e2 * .008, WRIST, .030, .033, .02); f = ELBOW - WRIST; v.grow(d, WRIST - norm(f) * .004, WRIST + f * .34, .0410, .0520, .008)
    for k in range(4):
        i = (k - 1.5) * .0215; s = 1 - .06 * abs(k - 1.2); P = [at(i, a, r_) for a, r_ in ((.50, .046), (1.35, .040 * s), (2.35, .034), (3.35, .032), (4.05, .031))]; q = np.full(v.n, 9., np.float32)
        for a, b, w in zip(P[:-1], P[1:], (.0118, .0112, .0106, .0100)): v.grow(q, a, b, w, w - .0004, .004)
        d = smin(d, q, .0035); v.lump(d, at(i, .72, .054), (.0100, .0085, .0060), .003, np.stack([ALONG, e1, e2], -1))
    T = [GRIP + ALONG * -.030 + e1 * .044 - e2 * .004, GRIP + ALONG * -.050 + e1 * .020 - e2 * .026, GRIP + ALONG * -.036 - e1 * .012 - e2 * .032]
    for a, b in zip(T[:-1], T[1:]): v.grow(d, a, b, .0135, .0118, .006)
    d = smax(d, -Vol.rod(v, GRIP - ALONG * .2, GRIP + ALONG * .2, .0165), .001); v.d = d.astype(np.float32); return v.mesh(want=3000)


def boot(h=.0032):
    v = Body((.085, .43, .13), (.27, .80, .50), h); d = np.full(v.n, 9., np.float32); up = KNEE - ANKLE; top = ANKLE + up * .46; heel = A(.169, .512, .425)
    v.grow(d, ANKLE + A(0, .006, 0), ANKLE + up * .22, .0440, .0530, .02); v.grow(d, ANKLE + up * .20, top, .0530, .0600, .02); d = smax(d, ((v.X - top[0]) * up[0] + (v.Y - top[1]) * up[1] + (v.Z - top[2]) * up[2]) / np.linalg.norm(up), .006)
    v.grow(d, ANKLE + A(0, -.012, 0), BALL, .041, .036, .03); v.grow(d, BALL, TOE, .037, .029, .02); v.grow(d, heel, BALL, .031, .034, .02); v.lump(d, heel, .036, .015)
    n = np.cross(TOE - heel, A(1, 0, 0)); n = norm(n if n[1] < 0 else -n); s = BALL + n * .032; d = smax(d, (v.X - s[0]) * n[0] + (v.Y - s[1]) * n[1] + (v.Z - s[2]) * n[2], .005)
    out = axes(up, A(1, 0, 0)); v.lump(d, ANKLE + A(.034, .006, -.004), (.014, .030, .026), .004); f = axes(up, A(0, .3, -1)); v.lump(d, ANKLE + up * .28 + f[:, 0] * .046, (.016, .090, .034), .006, f); v.lump(d, heel + A(0, .012, .018), (.028, .034, .020), .006); v.lump(d, TOE + A(.022, .0, .012), (.014, .012, .030), .004)
    v.d = d.astype(np.float32); return v.mesh(want=3000)


def pucks():
    """What touches the road first: knee and elbow sliders, and the hard caps on the shoulders."""
    o = {}
    def one(name, c, r, R, want=700): v = Body(c - max(r) - .02, c + max(r) + .02, .0028); d = np.full(v.n, 9., np.float32); v.lump(d, c, r, .001, R); v.d = d; o[name] = v.mesh(want=want)
    s, t = norm(ANKLE - KNEE), norm(HIP - KNEE); out = norm(A(1, -.06, -.32)); one('knee', KNEE + (s + t) * .012 + out * .062, (.0225, .058, .046), axes(s - t, out)); u, f = norm(SHOULDER - ELBOW), norm(WRIST - ELBOW); out = -norm(u + f); one('elbow', ELBOW + f * .030 + norm(out + A(.5, -.5, 0)) * .048, (.0170, .046, .026), axes(f, norm(out + A(.5, -.5, 0)))); one('cap', SHOULDER + A(.046, .040, .004), (.030, .060, .046), axes(ELBOW - SHOULDER, A(.6, .8, 0)))
    return o


# ---- helmet, built level round the middle of the head and then tilted to where the rider looks
def helmet(h=.0036):
    v = Vol((-.150, -.175, -.190), (.150, .170, .235), h); X, Y, Z = v.X, v.Y, v.Z; d = v.ball((0, .010, .006), (.128, .134, .150)); d = smin(d, v.ball((0, -.070, -.050), (.090, .078, .112)), .05); d = smin(d, v.ball((0, -.030, .060), (.112, .100, .100)), .06)
    d = smax(d, -.128 - Y - .10 * Z, .02); d = smax(d, -v.ball((0, -.175, .035), (.088, .070, .098)), .008); lip = smax(v.box((0, .036, .150), (.062, .050, .058), .030), (Y - .088) + .42 * (Z - .12), .014); d = smin(d, lip, .045)
    for s in (1, -1): d = smax(d, -v.rod((s * .034, -.074, -.175), (s * .060, -.070, -.158), .0075), .003); d = smax(d, -v.rod((s * .030, .118, -.085), (s * .040, .128, -.050), .0070), .003); d = smin(d, v.ball((s * .124, -.004, -.010), (.010, .030, .030)), .006)
    line = lambda t: rounded([(-.30, -.034 - t), (-.060, -.040 - t), (.004, -.022 - t), (.010 + t, .020), (-.020, .058 + t), (-.30, .064 + t)], .018); y, z = Y, Z; g = np.broadcast_to(poly(*np.broadcast_arrays(Z, Y), line(0)), (1, v.n[1], v.n[2])); deep = d + .0045
    v.d = np.where(g < 0, np.maximum(d, deep), d).astype(np.float32); m = v.mesh(want=6500); visor = Vol((-.150, -.10, -.19), (.150, .12, .05), .0036)
    q = d[:, int((-.10 + .175) / h):int((.12 + .175) / h), :int((.05 + .19) / h)]; visor.lo = A(-.150, v.ax[1][int((-.10 + .175) / h)], -.190); visor.h = h; visor.n = q.shape; visor.ax = [v.ax[0], v.ax[1][int((-.10 + .175) / h):int((.12 + .175) / h)], v.ax[2][:int((.05 + .19) / h)]]; w = visor.mesh(q - .0008); k = poly(w[0][:, 2], w[0][:, 1], line(.003)); cut = thin(*clip(w[0], w[1], np.maximum(k, w[0][:, 2] - .03)), 1500); return m, (*cut, visor.dir(cut[0]))
