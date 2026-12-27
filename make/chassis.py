"""Everything that carries the bike: frame, engine, fork, bars, swinging arm, exhausts, controls."""
from shape import *
from bodywork import FRONT, REAR

RAKE = np.radians(23.5); AXIS = A(0, np.cos(RAKE), np.sin(RAKE)); BEFORE = A(0, np.sin(RAKE), -np.cos(RAKE))    # up the steering axis, and square to it, forwards
HEAD = A(0, .860, -.810 + .860 * np.tan(RAKE)); PIVOT = A(0, .392, .125)
on = lambda up, fwd=0., x=0.: HEAD + AXIS * up + BEFORE * fwd + A(x, 0, 0)          # a point given from the steering head
OFF = float((FRONT - HEAD) @ BEFORE); LOW = float((FRONT - HEAD) @ AXIS)             # the axle, in the same terms
both = lambda M: [M, flip(M)]


def bolt(p, d, r=.006, t=.005): d = norm(A(*d)); return facet(*rod(p, A(*p) + d * t, r, n=6))


def fork_top():
    """What turns with the bars and rides on the springs. Lists of (material, mesh)."""
    o = []; leg = .106
    for s in (1, -1):
        x = s * leg; o += [('gold', facet(*rod(on(-.335, OFF, x), on(.062, OFF, x), .0275, n=28, bevel=.002))), ('black', facet(*rod(on(-.352, OFF, x), on(-.322, OFF, x), .0300, n=28, bevel=.003))), ('alu', facet(*rod(on(.060, OFF, x), on(.074, OFF, x), .0235, n=24, bevel=.002))), ('blue', facet(*rod(on(.072, OFF, x), on(.084, OFF, x), .0120, n=6)))]
        for up in (-.128, .034):                                       # clamps
            o.append(('black', facet(*rod(on(up - .017, OFF, x), on(up + .017, OFF, x), .0360, n=28, bevel=.003)))); o += [('steel', bolt(on(up + k, OFF - .036, x - s * .020), -BEFORE + A(0, 0, 0)))for k in (-.009, .009)]
        # Bars: a clamp under the top yoke, then a tube outwards, down and back.
        a, b = on(-.030, OFF + .012, x), on(-.030, OFF + .012, x) + A(s * .245, -.052, .078); d = norm(b - a); o += [('black', facet(*rod(on(-.046, OFF, x), on(-.012, OFF, x), .0365, n=28, bevel=.002))), ('alu', facet(*rod(a, b, .0110, n=14))), ('rubber', facet(*rod(a + d * .118, b, .0170, n=20, bevel=.002))), ('black', facet(*rod(b, b + d * .016, .0150, .0190, n=20))), ('black', facet(*rod(a + d * .100, a + d * .120, .0230, n=20, bevel=.002)))]
        # Lever, its pump and its guard.
        f = norm(np.cross(d, A(0, 1, 0)) * -s); f = f if f[2] < 0 else -f; p = a + d * .082; o += [('black', facet(*rod(p - f * .004, p + f * .032, .0125, n=14, bevel=.002))), ('alu', facet(*sweep(curve([p + f * .034, p + f * .056 + d * .050, p + f * .058 + d * .110, p + f * .050 + d * .165], 14), lambda t: oval(12, .0085 - .0030 * t, .0045), (0, 1, 0)))), ('carbon', facet(*sweep(curve([b + d * .012, b + d * .010 + f * .055, b - d * .020 + f * .088, b - d * .055 + f * .092], 14), oval(12, .0030, .0100), (0, 1, 0))))]
        q = a + d * .070 + A(0, .012, .006); o += [('black', facet(*cube(q, (.018, .013, .014), .004)))] + [(c, facet(*rod(q + A(k, .004, .014), q + A(k, .004, .019), .0042, n=10, bevel=.001))) for c, k in (('red', -.010), ('lime', 0.), ('blue', .010))]
        if s > 0: o += [('black', facet(*rod(p + f * .030 + A(0, .006, 0), p + f * .030 + A(0, .046, 0), .0140, n=18, bevel=.003)))]
    for up, t, c in ((-.128, .024, 'black'), (.034, .018, 'black')):    # yokes
        P = np.array([(-leg - .004, OFF + .026), (-.045, OFF + .040), (.045, OFF + .040), (leg + .004, OFF + .026), (leg + .004, OFF - .026), (.034, -.034), (-.034, -.034), (-leg - .004, OFF - .026)]); P = rounded(P, .012, 4); n = len(P); R = [[on(up + h, q[1], q[0]) for q in P] for h in (-t / 2, t / 2)]; V, F = loft(R); o.append((c, facet(V, F)))
    o += [('alu', facet(*rod(on(.040), on(.056), .0200, n=8))), ('black', facet(*rod(on(-.14), on(.04), .0240, n=24)))]
    return o


def fork_low():
    """What goes up and down with the front wheel."""
    o = []; leg = .106; a = FRONT
    for s in (1, -1):
        x = s * leg; ax = lambda u, f=0., k=0.: on(LOW + u, OFF + f, x + s * k); o += [('chrome', facet(*rod(ax(.040), ax(.330), .0215, n=24))), ('black', facet(*rod(ax(.012), ax(.066), .0290, .0250, n=22, bevel=.003))), ('black', facet(*cube(a + A(x, .004, 0), (.013, .030, .030), .008)))]
        o += [('black', facet(*sweep([ax(.050, -.010), ax(.105, -.055), ax(.165, -.070)], oval(12, .011, .014), (1, 0, 0))))]
        # Brake: a caliper of two halves behind the leg, with its bolts and hose.
        c = ax(.118, -.098, -.030); u, f = AXIS, BEFORE; box = lambda p, h, m, b=.005: (m, (lambda q: facet(turn(q[0], rot((1, 0, 0), RAKE), p), q[1]))(cube(p, h, b)))
        o += [box(c + A(s * .017, 0, 0), (.0125, .058, .030), 'nickel', .009), box(c - A(s * .021, 0, 0), (.0110, .056, .028), 'nickel', .009), box(c - f * .024 - A(s * .001, 0, 0), (.020, .034, .008), 'nickel'), box(c + A(-s * .001, 0, 0), (.0045, .040, .022), 'brass', .001)]
        for k in (-.030, .0, .030): o.append(('steel', facet(*rod(c + u * k + A(s * .029, 0, 0), c + u * k + A(s * .032, 0, 0), .0125, n=20, bevel=.0012))))
        o += [('steel', bolt(c + u * k + f * .022 + A(s * .010, 0, 0), (0, 0, 0) - f * -1., .0055, .010)) for k in (-.050, .050)]
        o.append(('black', facet(*pipe([c + u * .055 + A(s * .017, 0, 0), ax(.235, -.052, .006), ax(.330, -.046, .010), ax(.450, -.045, -.010), on(-.10, OFF - .045, x * .75)], .0042, 8, 30))))
        # The scoop that feeds air to the brake.
        V, F = sweep(curve([ax(.075, .072, -.028), ax(.105, .020, -.034), ax(.120, -.030, -.036), ax(.110, -.062, -.034)], 12), lambda t: oval(16, .030 - .006 * t, .034 + .018 * t, 3), (1, 0, 0), False); m = facet(V, F, 60); o += [('carbon', m), ('dark', (m[0], m[1][:, ::-1], -m[2]))]
    o += [('steel', facet(*rod(a - A(.132, 0, 0), a + A(.132, 0, 0), .0140, n=20, bevel=.002))), ('red', facet(*rod(a + A(.130, 0, 0), a + A(.142, 0, 0), .0165, n=6))), ('black', facet(*rod(a - A(.142, 0, 0), a - A(.130, 0, 0), .0165, n=6)))]
    return o


def frame():
    """Two aluminium beams from the steering head to the pivot of the swinging arm, and the rear frame under the seat."""
    v = Vol((-.19, .28, -.52), (.19, .93, .26), .004); d = v.rod(on(-.150), on(.020), .036)
    for s in (1, -1):
        P = curve([on(-.065, -.02, s * .030), (s * .105, .815, -.360), (s * .155, .735, -.215), (s * .158, .640, -.060), (s * .140, .520, .080), (s * .128, .392, .130), (s * .118, .310, .140)], 22); w = np.interp(np.linspace(0, 1, 22), [0, .3, .6, .8, 1], [.050, .060, .055, .062, .046])
        for a, b, ra, rb in zip(P[:-1], P[1:], w[:-1], w[1:]): d = np.minimum(d, v.rod(a, b, ra, rb))
    d = smax(d, np.minimum(np.abs(np.abs(v.X) - np.interp(v.Z, [-.48, -.36, -.215, -.06, .08, .16], [.040, .098, .142, .146, .130, .122])) - .018, np.sqrt((v.Y - HEAD[1] + .06) ** 2 + (v.Z - HEAD[2] + .03) ** 2) - .075), .010)
    d = smin(d, v.rod((-.13, .392, .125), (.13, .392, .125), .038), .02); d = smax(d, -v.rod((-.2, .392, .125), (.2, .392, .125), .020), .003)
    for z, y in ((-.19, .735), (-.02, .600)): d = smax(d, -smax(np.sqrt((v.Z - z) ** 2 + (v.Y - y) ** 2) - .028, .150 - np.abs(v.X), .004), .006)      # pockets milled into the beams
    v.d = d.astype(np.float32); o = [('alu', v.mesh(want=6000))]
    for s in (1, -1): o += [('carbon', facet(*rod((s * .105, .660, .080), (s * .070, .800, .420), .013, n=12))), ('carbon', facet(*rod((s * .115, .520, .150), (s * .072, .800, .440), .011, n=12))), ('steel', facet(*rod((s * .150, .392, .125), (s * .160, .392, .125), .017, n=6)))]
    return o


def engine():
    v = Vol((-.21, .17, -.32), (.21, .72, .20), .005); g = v.box((0, .345, -.045), (.150, .110, .170), .045); g = smin(g, v.box((0, .250, -.04), (.095, .055, .130), .03), .03)
    tilt = lambda c, a, h: (lambda y, z: np.sqrt(np.maximum(np.abs(v.X) - h[0], 0) ** 2 + np.maximum(np.abs(np.cos(a) * y + np.sin(a) * z) - h[1], 0) ** 2 + np.maximum(np.abs(-np.sin(a) * y + np.cos(a) * z) - h[2], 0) ** 2) - .016)(v.Y - c[0], v.Z - c[1])
    f, r = tilt((.470, -.205), -.95, (.112, .100, .060)), tilt((.555, -.005), .30, (.105, .110, .058)); fin = .0035 * np.sin(v.Y * 260); g = smin(smin(g, f, .012), r, .012)
    g = smin(g, v.rod((.08, .315, .040), (.140, .315, .040), .078), .006); g = smin(g, v.rod((-.08, .325, -.130), (-.138, .325, -.130), .070), .006); g = smin(g, v.rod((.08, .325, -.150), (.134, .325, -.150), .055), .006); g = smin(g, v.rod((-.1, .360, .070), (-.175, .360, .070), .045), .006)
    v.d = g.astype(np.float32); o = [('case', v.mesh(want=6000))]
    for x, y, z, r, n in ((.140, .315, .040, .066, 9), (-.138, .325, -.130, .058, 7), (.134, .325, -.150, .043, 5)):
        s = np.sign(x); o.append(('case', facet(*lathe([(x - s * .004, r), (x + s * .006, r - .003), (x + s * .008, r - .010), (x + s * .004, r * .55), (x + s * .010, r * .50), (x + s * .010, 0)][:: 1 if s < 0 else -1], (0, y, z), 32)))); o += [('steel', bolt((x + s * .002, y + (r + .006) * np.cos(a), z + (r + .006) * np.sin(a)), (s, 0, 0), .0048, .008)) for a in np.linspace(0, 6.283, n, endpoint=False)]
    # Radiator behind the front wheel, oil cooler under it.
    for (y, z), (w, h), a in (((.520, -.372), (.168, .115), .34), ((.300, -.330), (.110, .062), .20)):
        c = A(0, y, z); R = rot((1, 0, 0), a); m = facet(*cube((0, 0, 0), (w, h, .014), .004)); o.append(('fins', (turn(m[0], R) + c, m[1], m[2] @ R.T)))
        for s in (1, -1): m = facet(*cube((s * (w + .010), 0, 0), (.012, h + .004, .018), .006)); o.append(('alu', (turn(m[0], R) + c, m[1], m[2] @ R.T)))
    return o


def exhaust():
    o = []; q = lambda P, r, m=26: ('titan', facet(*pipe(P, r, 16, m), 60))
    for s in (1, -1): o.append(q([(s * .060, .690, .060), (s * .085, .725, .160), (s * .070, .775, .330), (s * .052, .835, .520), (s * .050, .872, .660), (s * .050, .898, .770)], lambda t: .019 + .004 * t, 34)); o += can((s * .050, .898, .770), (s * .050, .938, .925), .0265, .0290)
    for k, x in enumerate((-.085, -.030, .030, .085)): o.append(q([(x, .430, -.262), (x * 1.0, .350, -.300), (x * .9, .230, -.250), (x * .55, .180, -.100), (x * .25 + .02, .172, .030)], .0175, 24))
    o.append(q([(.02, .172, .02), (.055, .178, .120), (.118, .235, .210), (.150, .300, .275)], .0260, 24)); o += can((.150, .300, .275), (.172, .372, .420), .0300, .0335); return o


def can(a, b, r0, r1):
    """An open end pipe with a wall you can see into."""
    a, b = A(*a), A(*b); d = norm(b - a); L = np.linalg.norm(b - a); up = (0, 1, 0); V = sweep([a, a + d * .012, a + d * (L - .004), b, b - d * .001, b - d * .07], lambda t: oval(24, [r0 - .006, r0, r1, r1 + .0015, r1 - .002, r1 - .004][round(t * 5)]), up, False)
    m = facet(*V, 40); e = facet(*rod(b - d * .072, b - d * .070, r1 - .003, n=20)); return [('titan', m), ('dark', e)]


def swing():
    """The rear arm: two carbon boxes joined ahead of the wheel, a brace below, chain and sprocket."""
    v = Vol((-.18, .20, .06), (.18, .60, .80), .0045); d = v.rod((-.105, .392, .125), (.105, .392, .125), .040); d = smin(d, v.box((0, .410, .215), (.088, .052, .060), .025), .04)
    for s in (1, -1):
        P = curve([(s * .098, .400, .150), (s * .124, .400, .300), (s * .132, .378, .480), (s * .130, .342, .640), (s * .128, .322, .735)], 16); h = np.interp(np.linspace(0, 1, 16), [0, .3, .7, 1], [.052, .062, .046, .036])
        for a, b, ra, rb in zip(P[:-1], P[1:], h[:-1], h[1:]): d = np.minimum(d, v.rod(a, b, ra, rb))
    wide = np.interp(v.Z, [.06, .20, .30, .48, .64, .80], [.0, .0, .124, .132, .130, .128]); d = smax(d, np.where(v.Z > .255, np.abs(np.abs(v.X) - wide) - .016, -1), .008)
    from_axle = np.sqrt((v.Y - REAR[1]) ** 2 + (v.Z - REAR[2]) ** 2); d = smax(d, -smax(from_axle - .372, np.abs(v.X) - .108, .02), .006)      # room for the wheel
    v.d = d.astype(np.float32); o = [('carbon', v.mesh(want=5000))]
    for s in (1, -1):
        o += [('carbon', facet(*sweep(curve([(s * .100, .345, .190), (s * .108, .255, .330), (s * .122, .275, .520), (s * .128, .315, .660)], 20), oval(14, .010, .018, 3), (0, 1, 0)))), ('alu', facet(*cube((s * .128, .322, .712), (.0185, .030, .046), .006))), ('steel', facet(*rod((s * .146, .322, .705), (s * .156, .322, .705), .021, n=6))), ('black', facet(*cube((s * .128, .322, .768), (.012, .016, .012), .004)))]
    # Chain on the left, brake on the right.
    x = -.104; P = REAR + A(0, 0, 0); c, r = (.392, .070), .034; L = []; big = .098
    top = [(P[1] + big * np.cos(a), P[2] + big * np.sin(a)) for a in np.linspace(-.12, np.pi + .12, 26)]; small = [(c[0] + r * np.cos(a), c[1] + r * np.sin(a)) for a in np.linspace(np.pi + .12, 2 * np.pi - .12, 12)]; line = np.array(top + small); m = np.array([(x, q[0], q[1]) for q in np.vstack([line, line[:1]])]); d_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(m, axis=0), axis=1))]; n = 104; u = np.linspace(0, d_[-1], n, endpoint=False); C = np.stack([np.interp(u, d_, m[:, k]) for k in range(3)], -1)
    for i in range(n): a, b = C[i], C[(i + 1) % n]; e = norm(b - a); L.append(sweep([a - e * .003, b + e * .003], oval(6, .0058 if i % 2 else .0036, .0062), np.cross(e, (1, 0, 0))))
    o.append(('chain', facet(*join(*L), 30))); o += [('black', facet(*cube((.106, .372, .640), (.016, .026, .034), .008))), ('steel', facet(*rod((.120, .372, .640), (.124, .372, .640), .013, n=16)))]
    return o


def controls():
    """Foot rests, levers, the dash and its stay."""
    o = []
    for s in (1, -1):
        p = A(s * .128, .430, .285); o += [('alu', facet(*slab(rounded([(.205, .565), (.250, .560), (.300, .450), (.330, .405), (.300, .385), (.262, .410), (.215, .500)], .010, 4), .008, .001, s * .136))), ('alu', facet(*rod(p + A(s * .010, 0, 0), p + A(s * .092, .008, 0), .0100, n=12, bevel=.001))), ('steel', facet(*rod(p + A(s * .020, 0, 0), p + A(s * .088, .008, 0), .0118, n=9)))]
        o += [('carbon', facet(*slab(rounded([(.285, .455), (.345, .465), (.365, .560), (.330, .600), (.290, .560)], .014, 4), .003, .0008, s * .128))), ('alu', facet(*sweep(curve([(s * .146, .425, .262), (s * .148, .405, .190), (s * .150, .398, .130)], 10), oval(10, .0045, .0075), (0, 1, 0)))), ('rubber', facet(*rod((s * .148, .399, .128), (s * .186, .402, .128), .0072, n=12, bevel=.001)))]
    c, R = A(0, 1.000, -.585), rot((1, 0, 0), .50); put = lambda m: (turn(m[0], R) + c, m[1], m[2] @ R.T); o += [('black', put(facet(*cube((0, 0, 0), (.120, .072, .012), .007)))), ('carbon', facet(*rod((-.05, .945, -.610), (-.13, .860, -.690), .008, n=8))), ('carbon', facet(*rod((.05, .945, -.610), (.13, .860, -.690), .008, n=8))), ('black', facet(*pipe([(.02, .960, -.570), (.03, .890, -.530), (.02, .840, -.430)], .007, 8, 14)))]
    q = A([-.110, -.057, .0122], [.110, -.057, .0122], [.110, .061, .0122], [-.110, .061, .0122]); dash = (turn(q, R) + c, np.array([[0, 1, 2], [0, 2, 3]]), np.tile(A(0, 0, 1) @ R.T, (4, 1)), A([0, 0], [1, 0], [1, 1], [0, 1])); return o, dash
