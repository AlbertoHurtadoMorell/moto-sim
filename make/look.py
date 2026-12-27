"""A quick picture of the parts, to check them. look.py folder name view [parts...]"""
import sys, pickle, math, glob
import bpy
import numpy as np
OUT, name, view = sys.argv[1:4]; which = sys.argv[4:]
VIEW = {'right': ((3.6, .75, .05), (0, .60, .03), 60), 'left': ((-3.6, .75, .05), (0, .60, .03), 60), 'front': ((.9, .95, -3.4), (0, .60, -.1), 60), 'q': ((2.3, 1.15, -2.5), (0, .58, -.02), 58), 'back': ((1.9, 1.4, 2.7), (0, .62, .1), 58), 'dash': ((0, 1.36, .22), (0, .90, -.62), 24), 'fork': ((1.0, .55, -1.35), (0, .42, -.62), 50), 'tail': ((1.0, .9, 1.7), (0, .62, .45), 50), 'low': ((1.7, .25, -.7), (0, .4, -.05), 45), 'man': ((1.9, 1.5, -1.5), (.05, .95, -.02), 60), 'manb': ((1.7, 1.75, 1.7), (0, .98, .02), 60), 'hand': ((.95, 1.05, -1.0), (.27, .85, -.42), 80), 'hel': ((.62, 1.50, -1.05), (0, 1.36, -.21), 70), 'helb': ((-.75, 1.55, .55), (0, 1.36, -.20), 70), 'boot': ((1.05, .75, -.15), (.17, .56, .30), 60), 'arm': ((1.1, 1.2, -.05), (.2, 1.05, -.2), 62), 'top': ((0, 4, .02), (0, .5, 0), 60)}
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
M = {'paint': ((.05, .16, .17), .25, 0), 'dark': ((.012,) * 3, .7, 0), 'glass': ((.6, .65, .7), .05, 0), 'carbon': ((.03, .03, .033), .3, .2), 'black': ((.015,) * 3, .4, .3), 'rubber': ((.018,) * 3, .75, 0), 'alu': ((.55, .56, .57), .35, 1), 'steel': ((.5,) * 3, .25, 1), 'chrome': ((.62, .60, .56), .12, 1), 'gold': ((.72, .42, .10), .25, 1), 'nickel': ((.42, .41, .39), .3, 1), 'brass': ((.5, .33, .12), .4, 1), 'titan': ((.42, .36, .32), .3, 1), 'case': ((.10, .10, .105), .45, .7), 'fins': ((.02,) * 3, .6, .4), 'chain': ((.45, .36, .2), .35, 1), 'disc': ((.055, .055, .058), .5, .2), 'rim': ((.02, .02, .022), .3, .6), 'seat': ((.02,) * 3, .9, 0), 'dash': ((.05, .3, .28), .3, 0), 'red': ((.5, .02, .02), .4, 0), 'lime': ((.4, .6, .02), .4, 0), 'blue': ((.02, .12, .5), .4, .4),
     'suit': ((.75, .75, .73), .5, 0), 'glove': ((.03,) * 3, .6, 0), 'boot': ((.03,) * 3, .45, 0), 'knee': ((.7, .75, .1), .5, 0), 'elbow': ((.7, .75, .1), .5, 0), 'cap': ((.05,) * 3, .35, .3), 'helmet': ((.75, .75, .72), .2, 0), 'visor': ((.02, .03, .04), .04, .6)}
def mat(k):
    c, r, m = M.get(k, ((1, 0, 1), .5, 0)); q = bpy.data.materials.new(k); q.use_nodes = True; b = q.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = m
    if k == 'glass': b.inputs['Alpha'].default_value = .25
    if k == 'paint': b.inputs['Coat Weight'].default_value = .6
    return q
mats, tris = {}, 0; AT = {'wheelF': (0, .3, -.715), 'wheelR': (0, .322, .705), 'helmet': (0, 1.372, -.225)}
for f in sorted(glob.glob(f'{OUT}/part-*.pkl')):
    if which and f.split('part-')[1][:-4] not in which: continue
    node, L = pickle.load(open(f, 'rb'))
    for m, V, F, N in L:
        V = V + np.array(AT.get(node, (0, 0, 0))); me = bpy.data.meshes.new(m); me.from_pydata(np.c_[V[:, 0], -V[:, 2], V[:, 1]].tolist(), [], F.tolist()); me.shade_smooth(); me.normals_split_custom_set_from_vertices(np.c_[N[:, 0], -N[:, 2], N[:, 1]].tolist()); me.materials.append(mats.setdefault(m, None) or mats.__setitem__(m, mat(m)) or mats[m]); S.collection.objects.link(bpy.data.objects.new(m, me)); tris += len(F)
bpy.ops.mesh.primitive_plane_add(size=30); g = bpy.data.materials.new('g'); g.use_nodes = True; g.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.20, .21, .21, 1); bpy.context.object.data.materials.append(g)
(p, t, mm) = VIEW[view]; cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); S.collection.objects.link(cam); S.camera = cam; from mathutils import Vector
P, T = Vector((p[0], -p[2], p[1])), Vector((t[0], -t[2], t[1])); cam.location = P; cam.rotation_euler = (T - P).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = mm
w = bpy.data.worlds.new('w'); w.use_nodes = True; S.world = w; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.62, .70, .80, 1); bg.inputs[1].default_value = .55
for loc, e, s in (((3, -4, 5), 420, 2.5), ((-4, 2, 4), 260, 3), ((0, 0, 6), 200, 5)): l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = s; o = bpy.data.objects.new('l', l); o.location = loc; o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(o)
S.render.engine = 'CYCLES'; S.cycles.samples = 12; S.cycles.use_denoising = True; S.cycles.max_bounces = 4; S.render.resolution_x, S.render.resolution_y = 1150, 720; S.render.threads_mode = 'FIXED'; S.render.threads = 2; S.view_settings.view_transform = 'AgX'; S.render.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True); print(name, tris)
