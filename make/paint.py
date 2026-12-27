"""Colours, worked out for every dot of the skin from the place on the bike where it lies. All names, numbers and designs are invented."""
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import map_coordinates
import rider as R
from shape import A, norm

FONT = '../fonts/saira.woff2'
hexa = lambda s: ((np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)]) / 255) ** 2.2).astype(np.float32)          # light, not screen values
PETROL, DEEP, WHITE, LIME, BLACK, GREY = map(hexa, ('#0f5a5e', '#0a3035', '#e9e7df', '#cbe036', '#121416', '#4a5052'))
step = lambda d, w=.0009: np.clip(.5 - d / w, 0, 1)                      # 1 inside, a soft edge one dot wide


def words(text, slant=0., size=220, wide=1.0, weight=800):
    f = ImageFont.truetype(FONT, size)
    try: f.set_variation_by_axes([weight, 100] if len(f.get_variation_axes()) > 1 else [weight])
    except Exception: pass
    b = f.getbbox(text); im = Image.new('L', (b[2] - b[0] + 24, b[3] - b[1] + 24)); ImageDraw.Draw(im).text((12 - b[0], 12 - b[1]), text, font=f, fill=255)
    if slant: im = im.transform((im.width + int(im.height * slant), im.height), Image.AFFINE, (1, slant, -im.height * slant, 0, 1, 0), Image.BICUBIC)
    if wide != 1: im = im.resize((int(im.width * wide), im.height), Image.BICUBIC)
    return np.array(im, np.float32) / 255


def stamp(im, u, v, w, turn=0.):
    """How much of a drawing lies at (u to the right, v up), centred, w metres wide."""
    c, s = np.cos(turn), np.sin(turn); a, b = u * c + v * s, -u * s + v * c; H, W = im.shape; return map_coordinates(im, [H / 2 - b / w * W, W / 2 + a / w * W], order=1, cval=0)


class Coat:
    def __init__(s, P, N): s.P, s.N = P, N; s.x, s.y, s.z = P.T; s.c = np.zeros((len(P), 3), np.float32); s.r = np.full(len(P), .30, np.float32)
    def lay(s, a, col, rough=None, only=None):
        a = a if only is None else a * only; s.c = s.c * (1 - a[:, None]) + np.asarray(col) * a[:, None]
        if rough is not None: s.r = s.r * (1 - a) + rough * a
    def side(s, im, z, y, w, turn, col, sides=(1, -1), only=None):
        """Lettering on the flanks. It reads forwards on the right and backwards on the left, so it is never mirrored."""
        for k in sides: s.lay(stamp(im, -(s.z - z) * k, s.y - y, w, turn * k) * (s.x * k > .02), col, only=only)


def bike(P, N, part):
    """part: 0 fairing, 1 tank, 2 seat unit, 3 mudguard, 4 upper wings, 5 lower wings, 6 rear wing."""
    c = Coat(P, N); x, y, z = c.x, c.y, c.z; skin, tank, tail, guard = (part == k for k in range(4)); w = part >= 4; c.lay(np.ones(len(P)), PETROL)
    # The fairing: petrol above, a white blade that comes off the nose and sweeps down to the back, black below with a lime edge.
    up = .742 - .335 * (z + .60) - .22 * np.clip(z + .60, 0, None) ** 2; low = .560 - .52 * (z + .52) + .10 * np.clip(z + .52, 0, None) ** 2; f = skin.astype(float)
    c.lay(step(y - up), WHITE, .28, f); c.lay(step(y - low), BLACK, .34, f); c.lay(step(np.abs(y - low + .006) - .006), LIME, .3, f); c.lay(step(np.abs(y - up - .012) - .0035), LIME, .3, f * (z > -.72))
    c.lay(step(-(z + .30 + .9 * (y - .30))) * step(y - low + .05) * step(np.abs((z * .8 + y * .6) * 30 % 1 - .5) / 30 - .006), DEEP, .34, f)
    # Nose: a white plate for the number.
    q = np.abs(x) - .118 + .55 * np.maximum(.86 - y, 0); plate = step(np.maximum(np.maximum(q, .835 - y), y - .958)) * (z < -.60); c.lay(plate, WHITE, .28, f); c.lay(step(np.abs(np.maximum(np.maximum(q, .835 - y), y - .958) + .003) - .0025) * (z < -.60), LIME, .3, f)
    s = np.hypot(y - .895, (z + .775) * 1.0) * np.sign(y - .895); c.lay(stamp(words('86', .10, 300), x, s, .150) * (z < -.62) * (N[:, 2] < .4), DEEP, None, f)
    c.side(words('GREGAL', .20), -.135, .642, .330, -.24, WHITE, only=f); c.side(words('LLAMP', .20), -.120, .235, .300, 0, LIME, only=f); c.side(words('MONTSEC', .12), -.700, .772, .130, -.10, PETROL, only=f)
    # Tank and seat unit.
    t = tank.astype(float); c.lay(step(-(np.abs(x) - .052 - .16 * (z + .25))) * step(.012 - (y - .845 + .10 * (z + .1))), DEEP, .3, t); c.lay(step(np.abs(np.abs(x) - .052 - .16 * (z + .25)) - .003) * (y > .86), LIME, .3, t); c.side(words('PENYAL', .12), -.060, .800, .180, -.10, WHITE, only=t)
    c.lay(step(z - .060 - .9 * (y - .80)) * step(-(z - .035 - .9 * (y - .80))) * 0, WHITE, .3, t); c.lay(step(y - .765 - .04 * z), BLACK, .4, t)
    t = tail.astype(float); edge = .872 + .20 * (z - .50); c.lay(step(y - edge), WHITE, .28, t); c.lay(step(y - edge + .045 + .06 * (z - .5)), BLACK, .36, t); c.lay(step(np.abs(y - edge) - .0045), LIME, .3, t); c.side(words('MONTSEC', .15), .660, .915, .200, .20, PETROL, only=t)
    c.lay(stamp(words('86', .10, 300), x, -(z - .690), .105) * (N[:, 1] > .5), WHITE, None, t); c.lay(step(z - .30) * step(-(y - .80)) * 0, BLACK, .4, t)
    # Mudguard and wings.
    g = guard.astype(float); a = np.arctan2(-(z + .715), y - .30); c.lay(step((.10 + .30 * np.abs(x) / .07 - a) * .31), WHITE, .28, g); c.lay(step(np.abs((.10 + .30 * np.abs(x) / .07 - a) * .31) - .004), LIME, .3, g); c.lay(step((a + .36) * .31), BLACK, .36, g)
    c.lay(w.astype(float), BLACK, .32); out = np.where(part == 4, np.abs(x) - .272, np.where(part == 5, np.abs(x) - .252, y - 1.092)); c.lay(step(-out), LIME, .30, w.astype(float))
    # Joints between panels, and the quarter-turn screws that hold them.
    for zz, yy in ((-.47, .665), (-.30, .700), (-.12, .672), (.05, .640), (.175, .555), (.128, .335), (.120, .185), (-.26, .175), (-.345, .335), (-.41, .500), (-.60, .725), (-.47, .945)):
        d = np.hypot(z - zz, y - yy); c.lay(step(d - .0068), GREY, .35, f * (np.abs(x) > .05)); c.lay(step(np.abs(d - .0068) - .0008), BLACK, .5, f * (np.abs(x) > .05)); c.lay(step(np.maximum(np.abs(z - zz + (y - yy)) - .0018, d - .0052)), BLACK, .5, f * (np.abs(x) > .05))
    seam = np.minimum(np.abs(y - .690 + .10 * (z + .5)) + (z < -.60), np.abs(z + .205 + .25 * (y - .4)) + 9 * (y > low)); c.lay(step(seam - .0008) * .75, BLACK, .5, f); return c


def limb(P, a, b):
    """For every point: how far along a bone it lies, how far round it, and how far from it."""
    d = b - a; L = np.linalg.norm(d); u = d / L; q = P - a; t = q @ u; return t / L, q - t[:, None] * u, L


def rider(P, N, part):
    """part: 0 leathers, 1 gloves, 2 boots, 3 knee, 4 elbow, 5 shoulder caps, 6 helmet (in its own axes)."""
    c = Coat(P, N); side = np.where(P[:, 0] < 0, -1., 1.); M = P * np.stack([side, np.ones(len(P)), np.ones(len(P))], -1); n = N * np.stack([side, np.ones(len(P)), np.ones(len(P))], -1); on = [(part == k).astype(float) for k in range(7)]
    segs = {k: limb(M, R.JOINTS[a], R.JOINTS[b]) for k, a, b in (('upper', 'shoulder', 'elbow'), ('fore', 'elbow', 'wrist'), ('thigh', 'hip', 'knee'), ('shin', 'knee', 'ankle'))}
    dist = {k: np.linalg.norm(M - (R.JOINTS[a] + np.clip(segs[k][0], 0, 1)[:, None] * (R.JOINTS[b] - R.JOINTS[a])), axis=1) - r for k, a, b, r in (('upper', 'shoulder', 'elbow', .055), ('fore', 'elbow', 'wrist', .042), ('thigh', 'hip', 'knee', .078), ('shin', 'knee', 'ankle', .054))}
    sp = R.curve(R.SPINE, 40); from scipy.spatial import cKDTree; dt, it = cKDTree(sp[:, 1:]).query(M[:, 1:]); dt = np.hypot(np.maximum(dt - .10, 0), np.maximum(M[:, 0] - .13, 0)); along = it / 39; K = np.stack([dt] + [dist[k] for k in ('upper', 'fore', 'thigh', 'shin')]); who = K.argmin(0); who = np.where((who == 0) & (M[:, 0] > .172) & (dist['upper'] < .02), 1, who)
    s = on[0]; T, U, F, H, S = (s * (who == k) for k in range(5)); x, y, z = M.T; c.lay(np.ones(len(P)), DEEP, .52)
    outw = lambda k, o: (norm(segs[k][1]) @ norm(A(*o))); back = n[:, 1] * .824 + n[:, 2] * .566; L = segs
    rib = lambda t, L_, k=95: (.5 + .5 * np.cos(t * L_ * 2 * np.pi * k))[:, None]        # stretch panels are pleated
    def pleat(a, t, L_): c.lay(a, BLACK, .72); c.c = np.where((a > .5)[:, None], c.c * (.45 + 1.3 * rib(t, L_)), c.c)
    # Body: white shoulders and back, petrol flanks, a lime line between them.
    e = along - .52 - .9 * np.abs(x) ** 1.1; c.lay(step(-e * .5, .002), WHITE, .5, T); c.lay(step(np.abs(e * .5) - .0035), LIME, .5, T); pleat(step(np.abs(along - .30) * .5 - .038 + .10 * np.abs(x)) * (back > -.2) * T, along, .5); c.lay(step(-(np.abs(x) - .118 + .10 * np.abs(along - .5))) * T * (along > .2) * (along < .80), PETROL, .52)
    t, _, l = L['upper']; o = outw('upper', (1, .5, .2)); c.lay(step((t - .52 + .16 * o) * l), WHITE, .5, U); c.lay(step(np.abs(t - .52 + .16 * o) * l - .0045), LIME, .5, U); c.lay(step(-(t - .56 + .16 * o) * l), PETROL, .5, U); inner = outw('upper', (-1, -.4, .2)); pleat(step((.35 - inner) * .06) * U * (t < .8), t, l); pleat(step((.74 - t) * l) * U * (outw('upper', (0, -.2, -1)) > .1), t, l)
    t, _, l = L['fore']; pleat(step((t - .17) * l) * F * (outw('fore', (0, .8, -1)) > -.1), t, l); c.lay(step((.20 - t) * l), PETROL, .5, F); c.lay(step(np.abs(t - .22) * l - .004), LIME, .5, F)
    t, _, l = L['thigh']; o = outw('thigh', (1, .1, .1)); c.lay(step((.30 - o) * .08), PETROL, .52, H); c.lay(step(np.abs(o - .30) * .08 - .0035), LIME, .5, H); inner = outw('thigh', (-1, -.1, .2)); c.lay(step((.25 - inner) * .08), BLACK, .8, H); pleat(step((.80 - t) * l) * H * (outw('thigh', (.1, 1, .2)) > -.05), t, l); pleat(step((t - .10) * l) * H * (outw('thigh', (0, 1, .1)) > .2), t, l)
    t, _, l = L['shin']; o = outw('shin', (1, 0, -.3)); c.lay(np.ones(len(P)), PETROL, .52, S); c.lay(step((outw('shin', (-1, 0, .3)) * -1 + .1) * .06), BLACK, .8, S); pleat(step((t - .13) * l) * S * (outw('shin', (0, 1, .4)) > -.1), t, l)
    # Seams and names.
    chest = s * (who == 0); c.lay(stamp(words('GREGAL', .0), np.where(True, -P[:, 0], 0), (z - .010) * -.82 + (y - 1.205) * .57, .215) * (back < -.2), DEEP, None, chest)
    up_ = (y - 1.128) * .566 - (z - .068) * .824; c.lay(stamp(words('GREGAL', .0), P[:, 0], up_ + .035, .230) * (back > .3), PETROL, None, chest); c.lay(stamp(words('86', .10, 300), P[:, 0], up_ - .125, .115) * (back > .3), DEEP, None, chest)
    t, q, l = L['upper']; sg = side; w_ = norm(np.cross(R.ELBOW - R.SHOULDER, A(1, .5, .2))); c.lay(stamp(words('LLAMP', .1), -(t - .30) * l * -1 * 1., (q @ w_) * sg, .105) * (outw('upper', (1, .5, .2)) > .2), DEEP, None, U)
    t, q, l = L['thigh']; w_ = norm(np.cross(R.KNEE - R.HIP, A(1, .1, .1))); im = words('MONTSEC', .1); c.lay(stamp(im, (t - .47) * l * sg, -(q @ w_) * 1., .190) * (outw('thigh', (1, .1, .1)) > .3), WHITE, None, H)
    c.lay(step(np.abs(P[:, 0]) - .0012) * (back < 0) * T * .8, BLACK, .5)
    # Gloves, boots, sliders.
    e1 = norm((R.WRIST - R.GRIP) - R.ALONG * ((R.WRIST - R.GRIP) @ R.ALONG)); g = (M - R.GRIP) @ e1; c.lay(np.ones(len(P)), BLACK, .62, on[1]); cuff = step(.108 - g) * on[1]; c.lay(cuff, WHITE, .5); c.lay(step(np.abs(g - .108) - .003), LIME, .5, on[1]); c.lay(step(np.abs(g - .066) - .006) , GREY, .6, on[1]); e2 = np.cross(R.ALONG, e1); e2 = e2 if e2[1] > 0 else -e2; h = (M - R.GRIP) @ e2; c.lay(step(-(h - .046)) * step(np.abs(g - .038) - .018), LIME, .35, on[1])
    t = L['shin'][0]; l = L['shin'][2]; c.lay(np.ones(len(P)), WHITE, .42, on[2]); n_ = norm(np.cross(R.TOE - (R.ANKLE + A(0, -.036, .037)), A(1, 0, 0))); n_ = n_ if n_[1] < 0 else -n_; sole = (M - R.BALL) @ n_; c.lay(step(-(sole - .019)), BLACK, .8, on[2]); fr = norm(L['shin'][1]) @ norm(A(0, .3, -1)); c.lay(step((fr * -1 + .45) * .05) * (t < .90), PETROL, .3, on[2]); c.lay(step(np.abs(t - .58) * l - .012) + step(np.abs(t - .985) * l - .010), BLACK, .6, on[2]); c.lay(step((z - R.BALL[2] + .045)) , LIME, .5, on[2] * (sole < .019)); c.lay(step(np.abs(t - .63) * l - .003), LIME, .5, on[2])
    c.lay(np.ones(len(P)), LIME, .55, on[3]); c.lay(np.ones(len(P)), LIME, .55, on[4]); c.lay(np.ones(len(P)), GREY, .30, on[5])
    # Helmet: white, with petrol flames of wind from the visor back, and a lime crest.
    q = on[6]; ang = np.arctan2(z, -y * 0 + np.hypot(P[:, 0], 0) + 1e-6); c.lay(np.ones(len(P)), WHITE, .16, q); u = z * .9 + .0; wave = y - .052 - .030 * np.sin(z * 26 + .6) + .25 * (z + .02); c.lay(step(-wave) * step(-(y - .02)) , PETROL, .16, q); c.lay(step(np.abs(wave) - .0035) * (y > .02), LIME, .16, q); w2 = y + .062 - .018 * np.sin(z * 30 + 1.2) - .18 * z; c.lay(step(w2), DEEP, .16, q); c.lay(step(np.abs(w2) - .003), LIME, .16, q); c.lay(step(np.abs(P[:, 0]) - .016 - .05 * (z + .05)) * (y > .05), WHITE, .16, q); c.lay(step(np.abs(np.abs(P[:, 0]) - .021 - .05 * (z + .05)) - .002) * (y > .06), LIME, .16, q)
    for k in (1, -1): c.lay(stamp(words('86', .10, 300), -(z - .055) * k, y + .012, .070) * (P[:, 0] * k > .05), PETROL, None, q)
    vis = R.rounded([(-.30, -.034), (-.060, -.040), (.004, -.022), (.010, .020), (-.020, .058), (-.30, .064)], .018); d = R.poly(z, y, vis); c.lay(step(d - .006), BLACK, .5, q); c.lay(step(y + .116 + .10 * z), BLACK, .8, q); return c
