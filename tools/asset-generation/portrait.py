import bpy,sys,os,importlib,mathutils,gzip,numpy as np
i=int(sys.argv[sys.argv.index('--')+1]); S=os.environ.get('ASSET_WORK') or os.path.join(os.path.dirname(os.path.abspath(__file__)),'work')
pk='bl_ext.user_default.mpfb'; bpy.ops.preferences.addon_enable(module=pk)
def svc(m,c): return getattr(importlib.import_module(pk+'.services.'+m),c)
H=svc('humanservice','HumanService'); D=os.path.expanduser('~/Library/Application Support/Blender/5.3/extensions/.user/user_default/mpfb/data')
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
def asset(kind,name,ext='.mhclo'):
    d=os.path.join(D,kind,name); return os.path.join(d,sorted(x for x in os.listdir(d) if x.endswith(ext))[0])
P={4:dict(g=1,age=.92,w=.55,skin='old_caucasian_male',hair='short04',cl='male_elegantsuit01',yaw=.5),
 9:dict(g=0,age=.55,w=.4,skin='young_caucasian_female2',hair='rehmanpolanski_hair_bun_brown',cl='female_elegantsuit01',yaw=-.45),
 13:dict(g=0,age=.85,w=.35,skin='old_caucasian_female',hair='elvs_50s_updo',cl='female_elegantsuit01',yaw=.12),
 21:dict(g=1,age=.62,w=.45,skin='middleage_caucasian_male',hair='short02',cl='male_elegantsuit01',yaw=-.4),
 27:dict(g=0,age=.24,w=.4,skin='young_caucasian_female',hair='braid01',cl='female_elegantsuit01',yaw=.3)}[i]
b=H.create_human(scale=0.1,macro_detail_dict=dict(gender=P['g'],age=P['age'],muscle=.45,weight=P['w'],proportions=.6,height=.5,cupsize=.4,firmness=.5,race=dict(asian=.05,caucasian=.93,african=.02)),feet_on_ground=True)
H.set_character_skin(asset('skins',P['skin'],'.mhmat'),b,skin_type='GAMEENGINE')
parts=[('eyes','high-poly','Eyes'),('teeth','teeth_base','Teeth'),('eyebrows','eyebrow001','Eyebrows'),('eyelashes','eyelashes02','Eyelashes'),('hair',P['hair'],'Hair'),('clothes',P['cl'],'Clothes')]
for k,n,t in parts:
    try: o=H.add_mhclo_asset(asset(k,n),b,asset_type=t,subdiv_levels=0,material_type='MAKESKIN'); o['kind']=t
    except Exception as e: print('SKIP',n,e)
bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get()
eyes=[o for o in bpy.data.objects if o.get('kind')=='Eyes'][0]
ev=np.array([eyes.matrix_world@v.co for v in eyes.data.vertices]); c=mathutils.Vector(ev.mean(0))
sc=bpy.context.scene; sc.render.engine='BLENDER_EEVEE'; sc.render.resolution_x,sc.render.resolution_y=448,576; sc.view_settings.view_transform='AgX'
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.010,.007,.004,1); w.node_tree.nodes['Background'].inputs[1].default_value=1
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera=cam; cam.data.lens=85
y=P['yaw']; cam.location=c+mathutils.Vector((np.sin(y)*1.75,-np.cos(y)*1.75,.02)); cam.rotation_euler=((c+mathutils.Vector((0,0,-.10)))-cam.location).to_track_quat('-Z','Y').to_euler()
def light(off,e,s,col):
    l=bpy.data.objects.new('l',bpy.data.lights.new('l','AREA')); l.data.energy=e; l.data.size=s; l.data.color=col; l.location=c+mathutils.Vector(off); l.rotation_euler=(c-l.location).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(l)
light((-1.0,-1.1,.75),26,.5,(1,.78,.52)); light((1.3,-.4,.1),2.2,1,(.8,.62,.5)); light((.5,1.1,.8),7,.5,(.9,.7,.5))
for o in bpy.data.objects:
    if o.get('kind')=='Clothes':
        for m in o.data.materials:
            for n in m.node_tree.nodes:
                if n.type=='BSDF_PRINCIPLED' and n.inputs['Base Color'].links:
                    s=n.inputs['Base Color'].links[0].from_socket; mx=m.node_tree.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; mx.inputs[7].default_value=(.16,.12,.11,1); m.node_tree.links.new(s,mx.inputs[6]); m.node_tree.links.new(mx.outputs[2],n.inputs['Base Color'])
rng=np.random.default_rng(i)
def paint(path,scream):
    im=bpy.data.images.load(path); W,HH=im.size; a=np.empty(W*HH*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(HH,W,4)[...,:3]
    r=3; pad=np.pad(a,((r,r),(r,r),(0,0)),'edge'); lum=pad.mean(2)
    from numpy.lib.stride_tricks import sliding_window_view as sw
    best=None;bv=None
    A=np.stack([sw(pad[...,k],(r+1,r+1)).mean((2,3)) for k in range(3)],-1); V=sw(lum,(r+1,r+1)).var((2,3))
    for dy in(0,r):
        for dx in(0,r):
            m=A[dy:dy+HH,dx:dx+W]; v=V[dy:dy+HH,dx:dx+W]
            if best is None: best,bv=m.copy(),v.copy()
            else: k=v<bv; best[k]=m[k]; bv=np.minimum(bv,v)
    a=best; L=(a*[.3,.59,.11]).sum(2,keepdims=True)
    a=(a*.55+L*.45)*np.array([1.12,.94,.66])+np.array([.018,.012,.005])
    yy,xx=np.mgrid[0:HH,0:W]; d=np.hypot((xx-W/2)/(W/2),(yy-HH*.55)/(HH/2)); a*=np.clip(1.25-d[...,None]**2*.75,.12,1.2)
    pts=rng.random((1500,2))*[W,HH]; best2=np.full((2,HH,W),1e9)
    for p in pts:
        q=np.hypot(xx-p[0],yy-p[1]); m=q<best2[0]; best2[1]=np.where(m,best2[0],np.minimum(best2[1],q)); best2[0]=np.where(m,q,best2[0])
    crack=np.clip(1-(best2[1]-best2[0])/.9,0,1)[...,None]; a*=1-.26*crack
    a*=.9+.2*rng.random((HH//4,W//4)).repeat(4,0).repeat(4,1)[:HH,:W,None] if HH%4==0 and W%4==0 else 1
    o=np.ones((HH,W,4),np.float32); o[...,:3]=np.clip(a,0,1); im.pixels.foreach_set(o.ravel()); im.filepath_raw=path; im.save()
f=f'{S}/portraits/p{i}.png'; sc.render.filepath=f; bpy.ops.render.render(write_still=True); paint(f,0)
if i==13:
    T=os.path.expanduser('~/Library/Application Support/Blender/5.3/extensions/user_default/mpfb/data/targets/expression/units/caucasian/')
    dsp={}
    for n,wt in dict(mouth_open=1.6,mouth_depression=.6,eye_left_opened_up=1,eye_right_opened_up=1,eyebrows_left_inner_up=1,eyebrows_right_inner_up=1).items():
        for l in gzip.open(T+n.replace('_','-')+'.target.gz','rt'):
            q=l.split()
            if len(q)==4 and q[0][0]!='#': v=dsp.setdefault(int(q[0]),np.zeros(3)); v+=np.array([float(q[1]),-float(q[3]),float(q[2])])*.1*wt
    if not b.data.shape_keys: b.shape_key_add(name='Basis')
    k=b.shape_key_add(name='scream',from_mix=False)
    for j,v in dsp.items(): k.data[j].co+=mathutils.Vector(v)
    k.value=1
    for m in eyes.data.materials:
        for n in m.node_tree.nodes:
            if n.type=='BSDF_PRINCIPLED':
                for l in list(n.inputs['Base Color'].links): m.node_tree.links.remove(l)
                n.inputs['Base Color'].default_value=(0,0,0,1); n.inputs['Roughness'].default_value=.1
    f=f'{S}/portraits/p{i}s.png'; sc.render.filepath=f; bpy.ops.render.render(write_still=True); paint(f,1)
