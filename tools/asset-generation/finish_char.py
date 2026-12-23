import bpy,sys,os,math,mathutils,numpy as np
who=sys.argv[sys.argv.index('--')+1]; S=os.environ.get('ASSET_WORK') or os.path.join(os.path.dirname(os.path.abspath(__file__)),'work')
rng=np.random.default_rng(7)
def px(img):
    a=np.empty(len(img.pixels),np.float32); img.pixels.foreach_get(a); return a.reshape(img.size[1],img.size[0],4)
def newimg(name,a,data=False):
    i=bpy.data.images.new(name,a.shape[1],a.shape[0],alpha=True); 
    if data: i.colorspace_settings.name='Non-Color'
    i.pixels.foreach_set(np.clip(a,0,1).astype(np.float32).ravel()); i.pack(); return i
def noise(h,w,oct=5,seed=1):
    r=np.random.default_rng(seed); o=np.zeros((h,w),np.float32); amp=1;t=0
    for k in range(oct):
        n=4*2**k; g=r.random((n+1,n+1)); y=np.linspace(0,n-1e-3,h);x=np.linspace(0,n-1e-3,w); yi=y.astype(int);xi=x.astype(int);fy=(y-yi)[:,None];fx=(x-xi)[None,:]
        fy=fy*fy*(3-2*fy);fx=fx*fx*(3-2*fx)
        o+=amp*((g[yi][:,xi]*(1-fx)+g[yi][:,xi+1]*fx)*(1-fy)+(g[yi+1][:,xi]*(1-fx)+g[yi+1][:,xi+1]*fx)*fy); t+=amp; amp*=.55
    return o/t
def lum(a): return (a[...,:3]*[.3,.59,.11]).sum(-1,keepdims=True)
def recol(kind,part,a):
    b=a.copy(); L=lum(a)
    if who=='ghost':
        if kind=='Body': b[...,:3]=(a[...,:3]*.3+L*.7)*np.array([.80,.86,.84]); n=noise(*a.shape[:2],6,3)[...,None]; b[...,:3]*=.72+.42*n
        elif kind=='Clothes':
            n=noise(*a.shape[:2],6,5)[...,None]; l=L/max(1e-3,float(np.percentile(L,85))); b[...,:3]=np.clip(l,0,1.1)*np.array([.66,.62,.53])*(.55+.7*n)
            m=np.clip((noise(*a.shape[:2],7,11)-.60)*11,0,1)[...,None]; b[...,:3]=b[...,:3]*(1-m*.85)+np.array([.16,.012,.01])*m*.85
        elif kind=='Hair': b[...,:3]=L*np.array([.10,.10,.11])
        elif kind=='Eyes': b[...,:3]=np.clip(L*.55+.33,0,1)*np.array([.88,.93,.92])
        elif kind in('Eyebrows','Eyelashes'): b[...,:3]=.02
    else:
        if part=='female_sportsuit01': b[...,:3]=np.clip(.52+L*1.1,.4,.86)*np.array([1,.975,.93])
        if kind=='Hair': b[...,:3]=np.clip(L*np.array([.42,.29,.22])*(1.1 if part=='ponytail01' else 1.3),0,1)
        if part=='male_casualsuit05': b[...,:3]=a[...,:3]*.82
        if part=='cortu_cargo_pants': b[...,:3]=np.clip(a[...,:3]*1.25,0,1)
    return b
R={'Body':.52,'Clothes':.86,'Hair':.42,'Eyes':.08,'Teeth':.3,'Eyebrows':.7,'Eyelashes':.6}
for o in [o for o in bpy.data.objects if o.type=='MESH' and o.get('kind')]:
    kind,part=o['kind'],o['part']; old=o.data.materials[0]; ims=[n.image for n in old.node_tree.nodes if n.type=='TEX_IMAGE' and n.image]
    dif=[i for i in ims if not any(k in i.name.lower() for k in('nrm','norm','_ao'))][0]; nor=[i for i in ims if any(k in i.name.lower() for k in('nrm','norm'))]; ao=[i for i in ims if '_ao' in i.name.lower()]
    lim=2048 if kind=='Body' else 1024
    if max(dif.size)>lim: dif.scale(int(dif.size[0]*lim/max(dif.size)),int(dif.size[1]*lim/max(dif.size)))
    a=px(dif); a=recol(kind,part,a)
    if ao:
        ai=ao[0]; ai.scale(a.shape[1],a.shape[0]); a[...,:3]*=.45+.55*px(ai)[...,:1]
    im=newimg(f'{who}_{part}',a)
    m=bpy.data.materials.new(f'{who}_{kind}_{part}'); m.use_nodes=True; nt=m.node_tree; p=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0]
    t=nt.nodes.new('ShaderNodeTexImage'); t.image=im; p.inputs['Roughness'].default_value=.55 if 'boots' in part else R[kind]
    nt.links.new(t.outputs['Color'],p.inputs['Base Color'])
    if kind in('Hair','Eyebrows','Eyelashes') or (kind=='Eyes' and a[...,3].min()<.5): 
        nt.links.new(t.outputs['Alpha'],p.inputs['Alpha'])
        if kind in('Hair',): m.use_backface_culling=False
    if nor:
        nn=nor[0]; 
        if max(nn.size)>1024: nn.scale(1024,1024)
        nn.colorspace_settings.name='Non-Color'; nt2=nt.nodes.new('ShaderNodeTexImage'); nt2.image=nn; nm=nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(nt2.outputs['Color'],nm.inputs['Color']); nt.links.new(nm.outputs['Normal'],p.inputs['Normal'])
    o.data.materials.clear(); o.data.materials.append(m)
    for f in o.data.polygons: f.use_smooth=True; f.material_index=0
import bmesh
def cut(o,test):
    bm=bmesh.new(); bm.from_mesh(o.data); mw=o.matrix_world; d=[f for f in bm.faces if test(mw@f.calc_center_median())]; bmesh.ops.delete(bm,geom=d,context='FACES'); bm.to_mesh(o.data); bm.free(); print('cut',o.name,len(d))
get=lambda s:[o for o in bpy.data.objects if o.get('part')==s]
if who=='richa': cut(get('female_sportsuit01')[0],lambda c:c.z<1.10)
if who=='ghost':
    k=get('mindfront_kimono')[0]; z0=min((k.matrix_world@v.co).z for v in k.data.vertices)
    cut(k,lambda c:c.z<z0+.05+.13*max(0,math.sin(math.atan2(c.y,c.x)*7)*.6+math.sin(math.atan2(c.y,c.x)*17+1)*.4))
    ca=k.data.color_attributes.new('Col','FLOAT_COLOR','POINT')
    for i,v in enumerate(k.data.vertices):
        z=(k.matrix_world@v.co).z-z0; g=min(1,max(0,z/.75))**.8; ca.data[i].color=(.22+.78*g,.17+.83*g,.13+.87*g,1)
    b=get('body')[0]; e=get('high-poly')[0]; ev=np.array([e.matrix_world@v.co for v in e.data.vertices]); cs=[mathutils.Vector(ev[ev[:,0]>0].mean(0)),mathutils.Vector(ev[ev[:,0]<0].mean(0))]
    ca=b.data.color_attributes.new('Col','FLOAT_COLOR','POINT')
    for i,v in enumerate(b.data.vertices):
        w=b.matrix_world@v.co; d=min((w-c).length for c in cs); q=min(1,max(0,(d-.012)/.028)); q=.10+.90*q; ca.data[i].color=(q,q*.97 if q<1 else 1,q*.98 if q<1 else 1,1)
    for o in(k,b):
        nt=o.data.materials[0].node_tree; p=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0]; src=p.inputs['Base Color'].links[0].from_socket
        vc=nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name='Col'; mx=nt.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1
        nt.links.new(src,mx.inputs[6]); nt.links.new(vc.outputs[0],mx.inputs[7]); nt.links.new(mx.outputs[2],p.inputs['Base Color'])
bpy.ops.wm.save_as_mainfile(filepath=f'{S}/chars/{who}.blend')

