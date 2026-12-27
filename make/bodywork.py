"""The painted and carbon skins: fairing, screen, tank, seat unit, mudguards and wings."""
from shape import *
from scipy.interpolate import RectBivariateSpline

FRONT, REAR = A(0, .300, -.715), A(0, .322, .705)       # wheel axles, standing on the springs
_ys = [.08, .20, .35, .50, .65, .80, .90, 1.00, 1.15]; _zs = [-.96, -.86, -.73, -.58, -.42, -.25, -.05, .15, .38]
_wide = [[.030, .030, .040, .060, .085, .095, .095, .085, .060],
         [.050, .060, .090, .120, .138, .142, .138, .118, .085],
         [.060, .090, .140, .190, .198, .202, .193, .168, .125],
         [.070, .110, .165, .212, .230, .233, .224, .198, .150],
         [.080, .125, .178, .216, .232, .236, .226, .200, .150],
         [.075, .122, .176, .210, .226, .230, .218, .190, .140],
         [.045, .080, .140, .184, .203, .206, .195, .170, .120],
         [.010, .030, .076, .140, .170, .176, .165, .140, .100],
         [.002, .006, .016, .054, .092, .100, .095, .080, .060]]
_W = RectBivariateSpline(_ys, _zs, np.array(_wide), kx=3, ky=3, s=2e-4)

COWL = [(-.930, .790), (-.905, .845), (-.840, .900), (-.740, .962), (-.600, 1.055), (-.455, 1.138), (-.340, 1.150), (.10, 1.12), (.34, .85), (.34, .30), (.330, .150), (.06, .112), (-.24, .125), (-.355, .205), (-.408, .35), (-.455, .49), (-.545, .625), (-.660, .690), (-.800, .705), (-.905, .735)]
BACK = [(-.430, 1.30), (-.425, 1.12), (-.452, 1.03), (-.500, .955), (-.512, .880), (-.480, .800), (-.395, .752), (-.250, .728), (-.06, .700), (.100, .655), (.215, .565), (.232, .480), (.165, .395), (.120, .300), (.158, .205), (.115, .06), (1, .06), (1, 1.4)]
SCREEN = [(-.790, .940), (-.690, .935), (-.575, .962), (-.480, 1.005), (-.30, 1.09), (-.25, 1.3), (-.95, 1.3), (-.95, .97)]
VENT = [(-.300, .628), (-.060, .592), (.062, .520), (.098, .428), (.048, .430), (.004, .498), (-.082, .546), (-.300, .580)]

def cowl(h=.005):
    """The whole front skin as one solid, cut into fairing and screen."""
    v = Vol((-.27, .08, -.96), (.27, 1.19, .44), h); z, y = np.meshgrid(v.ax[2], v.ax[1]); w = _W(v.ax[1], v.ax[2]); g = np.sqrt(1 + np.gradient(w, h, axis=0) ** 2 + np.gradient(w, h, axis=1) ** 2)
    edge = lambda at, w: np.maximum(0, 1 - np.abs(y - at) / w); crease = (.013 * edge(.700 - .10 * (z + .5), .085) + .010 * edge(.300 + .06 * z, .10)) * 1.0 * np.clip((z + .75) / .2, 0, 1) * np.clip((.3 - z) / .3, 0, 1)   # a line of light along the side
    side = (np.abs(v.X) - (w + crease)[None]) / g[None]; v.d = smax(side, v.side(around(COWL)), .062).astype(np.float32); return v


def fairing():
    v = cowl(); V, F, _ = v.mesh(want=26000); P = lambda p: poly(V[:, 2], V[:, 1], p)
    keep = np.maximum(-P(rounded(BACK, .03)), -P(rounded(VENT, .014)))
    # Open in front between the side panels, where the fork, the wheel and the radiator are.
    x, y, z = V.T; ahead = np.interp(y, [.10, .205, .35, .49, .625, .69], [-.265, -.335, -.388, -.435, -.525, -.612]); keep = np.maximum(keep, np.where(y < .70, np.minimum(ahead - z, .012 - (y - .70)) * 1.0, -1)); keep = np.where((y < .70) & (z < ahead) & (z > -.615) , np.maximum(keep, .002), keep)
    hole = poly(x, y, rounded([(-.070, .772), (.070, .772), (.056, .826), (-.056, .826)], .016)); keep = np.maximum(keep, np.where(z < -.80, -hole, -1)); s = -P(rounded(SCREEN, .02))
    body = clip(V, F, np.maximum(keep, s)); N = v.dir(body[0]); body, inside = shell(*body, N, .0035); glass = clip(V, F, np.maximum(-P(rounded(BACK, .03)), -s)); glass = (*glass, v.dir(glass[0]))
    return body, inside, glass, intake()


def intake():
    """The mouth of the air box: a tube that narrows behind the opening in the nose, closed at the back."""
    o = np.array(rounded([(-.074, .769), (.074, .769), (.059, .829), (-.059, .829)], .016)); c = o.mean(0); n = len(o); R = []
    for z, k in ((None, 1.), (-.80, .94), (-.72, .80), (-.66, .62)): p = c + (o - c) * k; R.append(np.c_[p, -.900 + 3.3 * np.abs(p[:, 0]) ** 1.6 if z is None else np.full(n, z)])
    V = np.vstack(R + [R[-1].mean(0)[None]]); F = []
    for r in range(3):
        for i in range(n): a, b = r * n + i, r * n + (i + 1) % n; F += [(a, b, b + n), (a, b + n, a + n)]
    F = np.array(F + [(3 * n + i, 3 * n + (i + 1) % n, 4 * n) for i in range(n)]); m = V[F]; f = np.cross(m[:, 1] - m[:, 0], m[:, 2] - m[:, 0]); inward = A(c[0], c[1], -.90) - m.mean(1)
    if (f * inward).sum() < 0: F = F[:, ::-1]
    return facet(V, F, 50)


def solid(outline, wide, lo, hi, k, h=.004, want=9000, more=None):
    """A solid from its outline seen from the side and its half width. wide(y, z)."""
    v = Vol(lo, hi, h); y, z = np.meshgrid(v.ax[1], v.ax[2], indexing='ij'); w = wide(y, z); g = np.sqrt(1 + np.gradient(w, h, axis=0) ** 2 + np.gradient(w, h, axis=1) ** 2); d = smax((np.abs(v.X) - w[None]) / g[None], v.side(around(outline)), k)
    v.d = (more(v, d) if more else d).astype(np.float32); return v, v.mesh(want=want)


def tank():
    plan = table([[-.34, .105], [-.24, .150], [-.12, .176], [.0, .160], [.09, .122], [.18, .090], [.26, .080]])
    wide = lambda y, z: plan(z)[..., 0] * (1 - .55 * np.clip((y - .84) / .16, 0, 1) ** 1.7) * (1 - .22 * np.clip((.80 - y) / .1, 0, 1))
    line = [(-.325, .800), (-.300, .885), (-.225, .952), (-.10, .978), (.02, .962), (.115, .905), (.180, .845), (.225, .800), (.13, .742), (-.08, .700), (-.29, .730)]
    dish = lambda v, d: smax(smax(d, -v.ball((0, 1.150, -.14), (.115, .205, .27)), .02), -smax(np.abs(v.Z) - .13, .118 - np.abs(v.X) + .25 * np.abs(v.Y - .82), .03), .02)
    return solid(line, wide, (-.20, .67, -.36), (.20, 1.02, .26), .034, .004, 5500, dish)[1]


SEAT = [(.135, .792), (.20, .806), (.33, .812), (.455, .842), (.492, .905), (.560, .957), (.70, .992), (.86, 1.022), (.965, 1.030), (.992, 1.008), (.955, .975), (.80, .922), (.62, .858), (.46, .775), (.30, .728), (.15, .735)]
def tail():
    plan = table([[.12, .085], [.22, .105], [.36, .132], [.50, .137], [.64, .120], [.80, .088], [.92, .062], [1.0, .050]])
    wide = lambda y, z: plan(z)[..., 0] * (1 - .42 * np.clip((y - (.80 + .20 * (z - .30))) / .13, 0, 1) ** 1.5) * (1 - .30 * np.clip(((.80 + .20 * (z - .30)) - y) / .10, 0, 1))
    return solid(SEAT, wide, (-.16, .70, .10), (.16, 1.06, 1.02), .026, .004, 6500)[1]


def pad():
    """The seat: a thin sheet of foam, and the block the rider sits back against."""
    v = Vol((-.13, .78, .14), (.13, .97, .56), .004); t = v.side(rounded([(.165, .800), (.33, .814), (.452, .842), (.490, .908), (.510, .938), (.498, .950), (.476, .915), (.440, .858), (.33, .831), (.165, .816)], .008, 4)); v.d = smax(t, np.abs(v.X) - (.078 + .10 * (v.Z - .165)), .010); return v.mesh(want=900)


def guard(at, R, a0, a1, half, drop, t=.003, n=40, m=17, nose=.0, wave=0.):
    """A mudguard: a skin wrapped round part of a wheel. Angles from straight up, forwards positive."""
    T, S = np.linspace(a0, a1, n), np.linspace(-1, 1, m); V = []
    for i, a in enumerate(T):
        e = 1 - nose * np.exp(-((a - a1) / .22) ** 2) - .35 * nose * np.exp(-((a - a0) / .16) ** 2); D = drop(a) if callable(drop) else drop
        for s in S: x = s * half * e * (1 - .10 * s * s); r = R + wave * (1 - s * s) - D * abs(s) ** 3.4; V.append((x, at[1] + r * np.cos(a), at[2] - r * np.sin(a)))
    F = rows(m, n, False); V = np.array(V); f = facet(V, F, 80); c = (f[0] - at) * [0, 1, 1]; f = f if (f[2] * c).sum() > 0 else (f[0], f[1][:, ::-1], -f[2]); return shell(*f, t)


def wing(path, chord, thick=.0052, twist=0., n=30):
    """A wing pulled along a line. chord: length front to back, or a function of the part travelled."""
    c = chord if callable(chord) else lambda t: chord; return facet(*sweep(curve(path, n), lambda t: oval(26, thick, c(t) / 2, 2.3) + [0, 0], (0, .10 + twist, 1.)), 50)


def wings():
    top = wing([(.140, .862, -.735), (.205, .858, -.715), (.268, .838, -.694), (.300, .795, -.676), (.296, .742, -.662), (.256, .708, -.650), (.200, .706, -.640)], lambda t: .135 - .040 * np.sin(np.pi * t))
    mid = wing([(.165, .782, -.690), (.225, .784, -.676), (.294, .772, -.666)], .092)
    low = wing([(.200, .405, -.330), (.246, .392, -.318), (.274, .352, -.300), (.270, .296, -.284), (.232, .262, -.272), (.165, .262, -.266)], lambda t: .120 - .035 * np.sin(np.pi * t))
    fin = []
    for x, out in ((.062, .30),):
        V, F = slab(rounded([(.800, 1.002), (.930, 1.022), (.985, 1.108), (.925, 1.112), (.870, 1.060)], .010, 4), .0045, .0015, 0); V = V.copy(); V[:, 0] += x + (V[:, 1] - 1.0) * out; fin.append(facet(V, F))
    bar = wing([(.096, 1.104, .940), (.048, 1.112, .944), (0, 1.114, .946), (-.048, 1.112, .944), (-.096, 1.104, .940)], .085, .0060); return [top, mid, low], [fin[0], bar]
