# Bakes masks, removes helper geometry, adds face morphs (blink / scream / fear), exports a skinned GLB.
import bpy,sys,os,gzip,mathutils,numpy as np
from mathutils.kdtree import KDTree
who=sys.argv[sys.argv.index('--')+1]; S=os.environ.get('ASSET_WORK') or os.path.join(os.path.dirname(os.path.abspath(__file__)),'work')
pk='bl_ext.user_default.mpfb'; bpy.ops.preferences.addon_enable(module=pk)
T=os.path.expanduser('~/Library/Application Support/Blender/5.3/extensions/user_default/mpfb/data/targets/expression/units/caucasian/')
def target(n):
    d={}
    for l in gzip.open(T+n+'.target.gz','rt'):
        p=l.split()
        if len(p)==4 and p[0][0]!='#': d[int(p[0])]=(float(p[1])*.1,-float(p[3])*.1,float(p[2])*.1)
    return d
def mix(**k):
    o={}
    for n,w in k.items():
        for i,v in target(n.replace('_','-')).items():
            a=o.get(i,(0,0,0)); o[i]=tuple(a[j]+v[j]*w for j in range(3))
    return o
MORPH={'blink':mix(eye_left_closure=1,eye_right_closure=1),
 'scream':mix(mouth_open=1.35 if who=='ghost' else 1,mouth_depression=.5,mouth_retraction=.3,eye_left_opened_up=1,eye_right_opened_up=1,eyebrows_left_inner_up=.8,eyebrows_right_inner_up=.8,neck_platysma=.8),
 'fear':mix(mouth_open=.22,mouth_retraction=.4,eye_left_opened_up=.8,eye_right_opened_up=.8,eyebrows_left_inner_up=1,eyebrows_right_inner_up=1)}
rig=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]
meshes=[o for o in bpy.data.objects if o.type=='MESH']; body=[o for o in meshes if o.get('kind')=='Body'][0]
sc=rig.matrix_world.to_scale()[0]
at=body.data.attributes.new('orig','INT','POINT')
for i in range(len(body.data.vertices)): at.data[i].value=i
for o in meshes:
    bpy.context.view_layer.objects.active=o
    for x in bpy.data.objects: x.select_set(x is o)
    if o.data.shape_keys: bpy.ops.object.shape_key_remove(all=True,apply_mix=True)
    for m in list(o.modifiers):
        if m.type!='ARMATURE': bpy.ops.object.modifier_apply(modifier=m.name)
    keep={b.name for b in rig.data.bones}
    for g in [g for g in o.vertex_groups if g.name not in keep]: o.vertex_groups.remove(g)
    if o.vertex_groups:
        bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL',limit=4); bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL',lock_active=False)
    r=.25 if o.get('kind')=='Teeth' else .4 if 'boots' in str(o.get('part')) else 0
    if r:
        d=o.modifiers.new('d','DECIMATE'); d.ratio=r; bpy.ops.object.modifier_move_to_index(modifier='d',index=0); bpy.ops.object.modifier_apply(modifier='d')
orig=[a.value for a in body.data.attributes['orig'].data]
co=np.array([v.co for v in body.data.vertices])
off={k:np.array([m.get(i,(0,0,0)) for i in orig]) for k,m in MORPH.items()}
for k in off: print(who,k,'moved',int((abs(off[k]).sum(1)>1e-6).sum()),'max',abs(off[k]).max())
def keys(o,arr):
    o.shape_key_add(name='Basis',from_mix=False)
    for k,a in arr.items():
        s=o.shape_key_add(name=k,from_mix=False)
        for i,v in enumerate(o.data.vertices): s.data[i].co=v.co+mathutils.Vector(a[i])
K=.72 if who=='girl' else 1
for k in off: off[k]=off[k]*K
if who!='shadow': keys(body,off)
moved=np.where(sum(abs(off[k]).sum(1) for k in off)>1e-6)[0]
kd=KDTree(len(co)); [kd.insert(c,i) for i,c in enumerate(co)]; kd.balance()
jaw={k:off[k][np.argmin(off[k][:,2])] for k in off}
for o in meshes:
    k=o.get('kind')
    if who=='shadow': continue
    if k in('Eyelashes','Eyebrows'):
        a={m:np.zeros((len(o.data.vertices),3)) for m in off}
        for i,v in enumerate(o.data.vertices):
            n=kd.find_n(v.co,3); w=np.array([1/(d+1e-4) for _,_,d in n]); w/=w.sum()
            for m in off: a[m][i]=sum(w[j]*off[m][n[j][1]] for j in range(3))
        keys(o,a)
    if k=='Teeth':
        z=np.array([v.co.z for v in o.data.vertices]); mid=(z.min()+z.max())/2
        a={m:np.where((z<mid)[:,None],jaw[m]*(0 if m=='blink' else .8),0) for m in off}; keys(o,a)
if 'orig' in body.data.attributes: body.data.attributes.remove(body.data.attributes['orig'])
bpy.ops.wm.save_as_mainfile(filepath=f'{S}/chars/{who}_rigged.blend')
for x in bpy.data.objects: x.select_set(x.type in('MESH','ARMATURE'))
bpy.ops.export_scene.gltf(filepath=f'{S}/chars/{who}_raw.glb',use_selection=True,export_format='GLB',export_animations=False,export_yup=True,export_skins=True,export_image_format='AUTO',export_def_bones=False,export_vertex_color='MATERIAL',export_morph=True,export_morph_normal=False)
