"""Puts the parts together: unwraps the painted skins, colours them, bakes the shade in the corners, ties the rider to the skeleton, writes one GLB.
build.py folder out.glb [size of the pictures]"""
import sys, pickle, json, struct, io, math, time
import bpy
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, map_coordinates
import paint, rider as R, chassis as C
from shape import A, norm

OUT, FILE = sys.argv[1:3]; SZ = int(sys.argv[3]) if len(sys.argv) > 3 else 2048; T0 = time.time(); say = lambda *a: print(round(time.time() - T0, 1), *a, flush=True)
# material: colour in light, roughness, metal, carbon weave
MAT = dict(dark=((.010, .010, .011), .75, 0, 0), carbon=((.020, .020, .022), .30, 0, 1), black=((.013, .013, .014), .42, .35, 0), rubber=((.017, .017, .018), .78, 0, 0), alu=((.50, .51, .52), .36, 1, 0), steel=((.46, .46, .47), .26, 1, 0), chrome=((.60, .58, .54), .14, 1, 0),
           gold=((.70, .40, .10), .26, 1, 0), nickel=((.40, .39, .37), .32, 1, 0), brass=((.48, .32, .12), .4, 1, 0), titan=((.40, .34, .30), .30, 1, 0), case=((.075, .077, .080), .46, .75, 0), fins=((.018, .018, .019), .6, .5, 0), chain=((.42, .33, .19), .36, 1, 0), disc=((.060, .060, .063), .52, .25, 0),
           rim=((.018, .019, .021), .30, .55, 0), seat=((.014, .014, .015), .92, 0, 0), red=((.45, .02, .015), .4, 0, 0), lime=((.42, .62, .03), .4, 0, 0), blue=((.02, .12, .45), .35, .6, 0), visor=((.012, .018, .022), .05, .75, 0), glass=((.5, .5, .5), .05, 0, 0), dash=((1, 1, 1), .3, 0, 0))
RIDER = ['suit', 'glove', 'boot', 'knee', 'elbow', 'cap', 'helmet']; AT = dict(wheelF=(0, .300, -.715), wheelR=(0, .322, .705), helmet=tuple(R.HEAD)); ZERO = A(0, 0, 0)
order = ['skin', 'tank', 'top', 'low', 'frame', 'engine', 'rest', 'swing', 'front', 'rear', 'suit', 'head']; L = []
for k in order:
    node, parts = pickle.load(open(f'{OUT}/part-{k}.pkl', 'rb')); n = 0
    for m, V, F, N in parts:
        g = 'bike' if m == 'paint' else 'rider' if m in RIDER else None; pid = 0
        if m == 'paint': pid = {'skin': [0, 4, 4, 5, 4, 4, 5, 6, 6, 6], 'tank': [1, 2], 'low': [3]}[k][n]; n += 1
        elif g: pid = RIDER.index(m)
        L.append(dict(node=node, mat=m, V=np.array(V, float), F=np.array(F, int), N=np.array(N, float), g=g, pid=pid))
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; toB = lambda V: np.c_[V[:, 0], -V[:, 2], V[:, 1]].tolist()


def put(p, name):
    me = bpy.data.meshes.new(name); me.from_pydata(toB(p['V'] + A(*AT.get(p['node'], (0, 0, 0)))), [], p['F'].tolist()); me.shade_smooth(); o = bpy.data.objects.new(name, me); S.collection.objects.link(o); return o


def unwrap(ps, margin=.0018):
    """One picture for several parts: cut where they bend, laid out side by side at the same scale."""
    obs = [p['ob'] for p in ps]; bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.data.uv_layers.new(name='uv'); o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=margin, area_weight=.3, correct_aspect=False, scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=margin, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
    for p in ps: u = np.empty(len(p['F']) * 6, np.float32); p['ob'].data.uv_layers['uv'].data.foreach_get('uv', u); p['uv'] = u.reshape(-1, 3, 2)


def spread(ps, n):
    """For every dot of the picture: the place, the direction and the part it shows."""
    pos, nor, part = np.full((n, n, 3), np.nan, np.float32), np.zeros((n, n, 3), np.float32), np.zeros((n, n), np.int8)
    for p in ps:
        for f, q in zip(p['F'], p['uv'] * n - .5):
            x0, y0 = np.maximum(np.floor(q.min(0)).astype(int) - 1, 0); x1, y1 = np.minimum(np.ceil(q.max(0)).astype(int) + 2, n); X, Y = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1)); a, b, c = q; d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(d) < 1e-9: continue
            u = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / d; v = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / d; w = 1 - u - v; e = 1.1 / max(1, math.sqrt(abs(d))); ok = (u > -e) & (v > -e) & (w > -e)
            if ok.any(): B = np.stack([u, v, w], -1)[ok]; pos[Y[ok], X[ok]] = B @ p['V'][f]; nor[Y[ok], X[ok]] = B @ p['N'][f]; part[Y[ok], X[ok]] = p['pid']
    return pos, nor, part


for i, p in enumerate(L): p['ob'] = put(p, f'p{i}')
bike, man = [p for p in L if p['g'] == 'bike'], [p for p in L if p['g'] == 'rider']; unwrap(bike); unwrap(man); say('unwrapped')


def shade(ps, others, n=0):
    """Ambient occlusion. n: size of the picture, or 0 to keep it at the corners."""
    S.render.engine = 'CYCLES'; S.cycles.samples = 40; S.render.bake.margin = 5; S.render.bake.use_clear = True; W = bpy.data.worlds.get('w') or bpy.data.worlds.new('w'); S.world = W; W.light_settings.distance = .32
    shown = {id(q) for q in ps} | {id(q) for q in others}
    for q in L: q['ob'].hide_render = id(q) not in shown
    bpy.ops.object.select_all(action='DESELECT'); m = bpy.data.materials.new('m'); m.use_nodes = True
    if n: im = bpy.data.images.new('ao', n, n, float_buffer=True); t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; m.node_tree.nodes.active = t; S.render.bake.target = 'IMAGE_TEXTURES'
    else: S.render.bake.target = 'VERTEX_COLORS'
    for p in ps:
        p['ob'].data.materials.clear(); p['ob'].data.materials.append(m); p['ob'].select_set(True)
        if not n: p['ob'].data.color_attributes.new('ao', 'FLOAT_COLOR', 'CORNER')
    bpy.context.view_layer.objects.active = ps[0]['ob']; bpy.ops.object.bake(type='AO')
    if n: return np.array(im.pixels[:], np.float32).reshape(n, n, 4)[..., 0]
    for p in ps:
        c = np.empty(len(p['F']) * 12, np.float32); p['ob'].data.color_attributes['ao'].data.foreach_get('color', c); c = c.reshape(-1, 4)[:, 0]; f = p['F'].reshape(-1); s = np.bincount(f, c, len(p['V'])) / np.maximum(np.bincount(f, minlength=len(p['V'])), 1); p['ao'] = np.clip(s, 0, 1)


plain = [p for p in L if not p['g'] and p['mat'] not in ('glass', 'dash', 'visor')]; machine = [p for p in L if p['g'] != 'rider' and p['mat'] not in ('glass', 'visor')]; shade(plain, machine); ao1 = shade(bike, machine, SZ // 2); ao2 = shade(man, [], SZ // 2); say('shade')
PIC = {}
for name, ps, ao, how in (('bike', bike, ao1, paint.bike), ('rider', man, ao2, paint.rider)):
    pos, nor, part = spread(ps, SZ); bad = ~np.isfinite(pos[..., 0]); ok = ~bad; c = how(pos[ok].astype(np.float32), norm(nor[ok]).astype(np.float32), part[ok]); im = np.zeros((SZ, SZ, 3), np.float32); im[ok] = c.c; rough = np.full((SZ, SZ), .4, np.float32); rough[ok] = c.r
    Y, X = np.nonzero(ok); a = np.ones((SZ, SZ), np.float32); a[ok] = map_coordinates(ao, [(Y + .5) / 2 - .5, (X + .5) / 2 - .5], order=1, mode='nearest'); im *= (1 - .72 * (1 - np.clip(a * 1.08, 0, 1)))[..., None]; j = distance_transform_edt(bad, return_distances=False, return_indices=True); im = im[j[0], j[1]]; rough = rough[j[0], j[1]]
    out = np.round(np.clip(im, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)[::-1]; b = io.BytesIO(); Image.fromarray(out).save(b, 'WEBP', quality=90, method=5); PIC[name] = b.getvalue(); Image.fromarray(out).resize((1024, 1024)).save(f'{OUT}/skin-{name}.png'); say(name, 'filled', round(float(ok.mean()), 2), len(b.getvalue()) // 1024, 'kB')
    for p in ps: V, F, N, uv = p['V'][p['F']].reshape(-1, 3), np.arange(len(p['F']) * 3), p['N'][p['F']].reshape(-1, 3), p['uv'].reshape(-1, 2); k = np.round(np.c_[p['F'].reshape(-1), uv * 16384]).astype(np.int64); _, i, j = np.unique(k, axis=0, return_index=True, return_inverse=True); p['V'], p['N'], p['uv'], p['F'] = V[i], N[i], uv[i], j.reshape(-1, 3); q = np.clip((p['uv'] * SZ).astype(int), 0, SZ - 1); p['rough'] = rough[q[:, 1], q[:, 0]]

# ---- the rider's skeleton: every corner follows one bone, or two near a joint
NAMES = [b[0] for b in R.BONES[:4]] + [b[0] + s for s in ('R', 'L') for b in R.BONES[4:]]
def ties(p):
    V = p['V']; right = V[:, 0] >= 0; M = V * np.c_[np.where(right, 1, -1), np.ones(len(V)), np.ones(len(V))]; J = R.JOINTS; W = np.zeros((len(V), 10)); t = lambda k: next(((M - J[a]) @ (J[b] - J[a])) / ((J[b] - J[a]) @ (J[b] - J[a])) for n, a, b in R.BONES if n == k); ramp = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
    if p['mat'] == 'suit':
        rad = dict(pelvis=.125, belly=.115, chest=.125, head=.06, upper=.056, fore=.044, hand=.03, thigh=.080, shin=.054, foot=.04); D = np.full((len(V), 10), 9.)
        for i, (n, a, b) in enumerate(R.BONES):
            if n in ('hand', 'foot', 'head'): continue
            d = J[b] - J[a]; s = np.clip(((M - J[a]) @ d) / (d @ d), 0, 1); q = M - J[a] - s[:, None] * d; q = q * [.62, 1, 1] if i < 3 else q; D[:, i] = np.linalg.norm(q, axis=1) - rad[n]
        D[:, 4] += .03 * np.clip((.165 - M[:, 0]) / .06, 0, 1); near = D.argmin(1); link = {0: (0, 1, 7), 1: (0, 1, 2), 2: (1, 2, 4), 4: (2, 4, 5), 5: (4, 5), 7: (0, 7, 8), 8: (7, 8)}; E = np.exp(-(D - D.min(1)[:, None]) / .017)
        for i, l in link.items(): k = near == i; W[np.ix_(k, l)] = E[np.ix_(k, l)]
        W *= W > .02 * W.max(1)[:, None]
    elif p['mat'] == 'glove': g = (M - J['grip']) @ norm(J['wrist'] - J['grip']); W[:, 6] = 1 - ramp(g, .080, .118); W[:, 5] = 1 - W[:, 6]
    elif p['mat'] == 'boot': k = ramp(t('shin'), .80, .97); W[:, 9] = k; W[:, 8] = 1 - k
    else: W[:, {'knee': 8, 'elbow': 5, 'cap': 4}[p['mat']]] = 1; W[:, 2] += .45 * (p['mat'] == 'cap')
    W /= W.sum(1)[:, None]; o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w /= w.sum(1)[:, None]; return np.where((o >= 4) & ~right[:, None], o + 6, o).astype(np.uint8), w


# ---- one file
blob, views, acc, meshes = bytearray(), [], [], []
def view(b, target=None):
    while len(blob) % 4: blob.append(0)
    views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(b), **({'target': target} if target else {})}); blob.extend(b); return len(views) - 1
def give(a, kind, comp, normal=False, target=34962, box=False): acc.append({'bufferView': view(a.tobytes(), target), 'componentType': comp, 'count': len(a) if kind != 'SCALAR' else a.size, 'type': kind, **({'normalized': True} if normal else {}), **({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if box else {})}); return len(acc) - 1
KIND = ['bike', 'plain', 'glass', 'dash', 'rider']; count = {}
for node in ('body', 'steer', 'legs', 'wheelF', 'swing', 'wheelR', 'rider', 'helmet'):
    prims = []
    for kind in KIND:
        ps = [p for p in L if p['node'] == node and (p['g'] or {'glass': 'glass', 'dash': 'dash'}.get(p['mat'], 'plain')) == kind]
        if not ps: continue
        P, N, U, C4, E, J4, W4, I, n = [], [], [], [], [], [], [], [], 0
        for p in ps:
            k = len(p['V']); col, ro, me, we = MAT.get(p['mat'], ((1, 1, 1), .4, 0, 0)); ao = p.get('ao', np.ones(k)); P.append(p['V']); N.append(norm(p['N'])); U.append(p.get('uv', A([0, 0], [1, 0], [1, 1], [0, 1]) if kind == 'dash' else np.zeros((k, 2)))); C4.append(np.c_[np.tile(np.array(col) ** .5, (k, 1)), ao]); E.append(np.c_[p.get('rough', np.full(k, ro)), np.full(k, me), np.full(k, we), np.full(k, 1. * (p['mat'] == 'disc'))]); I.append(p['F'] + n); n += k
            if node == 'rider': j, w = ties(p); J4.append(j); W4.append(w)
        P, N, U, C4, E, I = map(np.vstack, (P, N, U, C4, E, I)); q8 = lambda a: np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)
        a = {'POSITION': give(P.astype(np.float32), 'VEC3', 5126, box=True), 'NORMAL': give(np.c_[np.round(N * 127), np.zeros(len(N))].astype(np.int8), 'VEC3', 5120, True), 'COLOR_0': give(q8(C4), 'VEC4', 5121, True), '_RM': give(q8(E), 'VEC4', 5121, True)}
        views[acc[a['NORMAL']]['bufferView']]['byteStride'] = 4
        if kind in ('bike', 'rider', 'dash'): U = U.copy(); U[:, 1] = 1 - U[:, 1]; a['TEXCOORD_0'] = give(np.round(np.clip(U, 0, 1) * 65535).astype(np.uint16), 'VEC2', 5123, True)
        if node == 'rider': w = np.round(np.vstack(W4) * 255).astype(int); w[:, 0] += 255 - w.sum(1); a['JOINTS_0'] = give(np.vstack(J4), 'VEC4', 5121); a['WEIGHTS_0'] = give(w.astype(np.uint8), 'VEC4', 5121, True)
        small = len(P) < 65536; prims.append({'attributes': a, 'indices': give(I.reshape(-1).astype(np.uint16 if small else np.uint32), 'SCALAR', 5123 if small else 5125, target=34963), 'material': KIND.index(kind)}); count[node] = count.get(node, 0) + len(I)
    meshes.append({'name': node, 'primitives': prims})
pic = [{'bufferView': view(PIC[k]), 'mimeType': 'image/webp'} for k in ('bike', 'rider')]
points = {k: np.round(v, 5).tolist() for k, v in dict(head=C.HEAD, axis=C.AXIS, before=C.BEFORE, pivot=C.PIVOT, front=C.FRONT, rear=C.REAR, along=R.ALONG).items()}; bones = [[n, a, b] for n, a, b in R.BONES]
head = {'asset': {'version': '2.0', 'generator': 'moto-sim make/build.py'}, 'extensionsUsed': ['EXT_texture_webp', 'KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': list(range(len(meshes))), 'extras': {'points': points, 'joints': {k: np.round(v, 5).tolist() for k, v in R.JOINTS.items()}, 'len': R.LEN, 'bones': bones, 'names': NAMES}}],
        'nodes': [{'name': m['name'], 'mesh': i} for i, m in enumerate(meshes)], 'meshes': meshes, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': 0}], 'images': pic, 'samplers': [{'magFilter': 9729, 'minFilter': 9987}], 'textures': [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': i}}} for i in range(2)],
        'materials': [{'name': k, 'pbrMetallicRoughness': {**({'baseColorTexture': {'index': {'bike': 0, 'rider': 1}[k]}} if k in ('bike', 'rider') else {}), 'metallicFactor': 0, 'roughnessFactor': .35}} for k in KIND]}
while len(blob) % 4: blob.append(0)
head['buffers'][0]['byteLength'] = len(blob); h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(FILE, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(h) + len(blob)) + struct.pack('<I4s', len(h), b'JSON') + h + struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob)); say(count, sum(count.values()), 'triangles', (28 + len(h) + len(blob)) // 1024, 'kB')
