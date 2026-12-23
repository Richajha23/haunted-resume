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
    b=a.copy(); L=lum(a); h,w=a.shape[:2]
    if kind=='Body':
        n=noise(h,w,6,3)[...,None]; g=noise(h,w,7,9)[...,None]
        tone={'girl':(.86,.90,.92),'shadow':(.5,.5,.52),'widow':(.84,.86,.80)}[who]; sat={'girl':.22,'shadow':.05,'widow':.25}[who]
        b[...,:3]=(a[...,:3]*sat+L*(1-sat))*np.array(tone)*(.72+.42*n)
        v=np.clip(1-abs(g-.5)*26,0,1)*(.35 if who!='shadow' else 0); b[...,:3]=b[...,:3]*(1-v)+b[...,:3]*np.array([.52,.60,.72])*v
    elif kind=='Hair':
        b[...,:3]=np.clip(L*np.array([.16,.15,.15]),0,1) if who=='girl' else np.clip(.28+L*1.7,0,.82)*np.array([.93,.93,.90])
    elif kind=='Eyes':
        b[...,:3]=np.clip(L*.10,0,.06) if who=='girl' else np.clip(L*.35+.45,0,.9)*np.array([.86,.92,.95])
    elif kind in('Eyebrows','Eyelashes'): b[...,:3]=.02 if who=='girl' else .5
    elif kind=='Teeth': b[...,:3]=a[...,:3]*np.array([.62,.52,.38])
    elif part=='aethelraed_flapper_dress':
        n=noise(h,w,6,5)[...,None]; m=noise(h,w,7,21)[...,None]; b[...,:3]=np.array([.88,.87,.83])*(.70+.45*n); s=np.clip((m-.56)*7,0,1); b[...,:3]=b[...,:3]*(1-s*.30)+np.array([.20,.15,.09])*s*.30
    elif kind=='Clothes':
        n=noise(h,w,6,5)[...,None]; l=L/max(1e-3,float(np.percentile(L,90))); base=np.array([.030,.030,.034]) if who=='shadow' else np.array([.036,.031,.034])
        b[...,:3]=base*(.55+.5*np.clip(l,0,1.2))*(.7+.8*n)
        if 'shoes' in part or 'flats' in part: b[...,:3]=np.array([.035,.03,.027])*(.5+l*.5)
    return b
R={'Body':.52,'Clothes':.86,'Hair':.42,'Eyes':.08,'Teeth':.3,'Eyebrows':.7,'Eyelashes':.6}
for o in [o for o in bpy.data.objects if o.type=='MESH' and o.get('kind')]:
    kind,part=o['kind'],o['part']; old=o.data.materials[0]; ims=[n.image for n in old.node_tree.nodes if n.type=='TEX_IMAGE' and n.image]
    dif=[i for i in ims if not any(k in i.name.lower() for k in('nrm','norm','_ao'))][0]; nor=[i for i in ims if any(k in i.name.lower() for k in('nrm','norm'))]; ao=[i for i in ims if '_ao' in i.name.lower()]
    lim=1024
    if max(dif.size)>lim: dif.scale(int(dif.size[0]*lim/max(dif.size)),int(dif.size[1]*lim/max(dif.size)))
    a=px(dif); a=recol(kind,part,a)
    if ao:
        ai=ao[0]; ai.scale(a.shape[1],a.shape[0]); a[...,:3]*=.45+.55*px(ai)[...,:1]
    im=newimg(f'{who}_{part}',a)
    m=bpy.data.materials.new(f'{who}_{kind}_{part}'); m.use_nodes=True; nt=m.node_tree; p=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0]
    t=nt.nodes.new('ShaderNodeTexImage'); t.image=im; p.inputs['Roughness'].default_value=.5 if 'shoes' in part or 'flats' in part else R[kind]
    nt.links.new(t.outputs['Color'],p.inputs['Base Color'])
    if kind in('Hair','Eyebrows','Eyelashes') or (kind=='Eyes' and a[...,3].min()<.5): 
        nt.links.new(t.outputs['Alpha'],p.inputs['Alpha'])
        if kind in('Hair',): m.use_backface_culling=False
    if nor and kind!='Body':
        nn=nor[0]; 
        if max(nn.size)>1024: nn.scale(1024,1024)
        nn.colorspace_settings.name='Non-Color'; nt2=nt.nodes.new('ShaderNodeTexImage'); nt2.image=nn; nm=nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(nt2.outputs['Color'],nm.inputs['Color']); nt.links.new(nm.outputs['Normal'],p.inputs['Normal'])
    o.data.materials.clear(); o.data.materials.append(m)
    for f in o.data.polygons: f.use_smooth=True; f.material_index=0
import bmesh
def cut(o,test):
    bm=bmesh.new(); bm.from_mesh(o.data); mw=o.matrix_world; d=[f for f in bm.faces if test(mw@f.calc_center_median())]; bmesh.ops.delete(bm,geom=d,context='FACES'); bm.to_mesh(o.data); bm.free(); print('cut',o.name,len(d))

get=lambda s:[o for o in bpy.data.objects if o.get('part')==s][0]
rig=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]; RI=rig.matrix_world.inverted(); V=mathutils.Vector
J=lambda n:rig.matrix_world@rig.data.bones['mixamorig:'+n].head_local
ss=lambda x,a,b:(lambda t:t*t*(3-2*t))(min(1,max(0,(x-a)/(b-a))))
body=get('body')
bpy.context.view_layer.objects.active=body
for x in bpy.data.objects: x.select_set(x is body)
if body.data.shape_keys: bpy.ops.object.shape_key_remove(all=True,apply_mix=True)
def material(name,img,rough,alpha=None,normal=None):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; p=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0]; p.inputs['Roughness'].default_value=rough
    t=nt.nodes.new('ShaderNodeTexImage'); t.image=img; nt.links.new(t.outputs['Color'],p.inputs['Base Color'])
    if alpha: nt.links.new(t.outputs['Alpha'],p.inputs['Alpha'])
    return m
def make(part,kind,verts,faces,uvs,weights,mat):
    me=bpy.data.meshes.new(part); me.from_pydata([RI@V(v) for v in verts],[],faces); me.update(); o=bpy.data.objects.new(part,me); bpy.context.scene.collection.objects.link(o); o.parent=rig
    u=me.uv_layers.new(name='UVMap')
    for l in me.loops: u.data[l.index].uv=uvs[l.vertex_index]
    gs={}
    for i,w in enumerate(weights):
        for b,k in w.items():
            if k>.004: gs.setdefault(b,o.vertex_groups.get('mixamorig:'+b) or o.vertex_groups.new(name='mixamorig:'+b)).add([i],k,'REPLACE')
    o.modifiers.new('a','ARMATURE').object=rig; me.materials.append(mat); o['kind']=kind; o['part']=part
    for f in me.polygons: f.use_smooth=True
    return o
def lathe(part,kind,prof,seg,c,shape,wt,mat,a0=0,a1=2*math.pi,urep=1):
    """prof: [(r,z)], shape(a,t,r)->(x,y,dz)"""
    vs=[];uv=[];ws=[];fs=[]; n=len(prof)
    for i,(r,z) in enumerate(prof):
        t=i/(n-1)
        for j in range(seg+1):
            a=a0+(a1-a0)*j/seg; x,y,dz=shape(a,t,r); p=(c[0]+x,c[1]+y,z+dz); vs.append(p); uv.append((j/seg*urep,1-t)); ws.append(wt(p,t))
    for i in range(n-1):
        for j in range(seg):
            k=i*(seg+1)+j; fs.append((k,k+1,k+seg+2,k+seg+1))
    return make(part,kind,vs,fs,uv,ws,mat)
hipz=J('LeftUpLeg').z; kneez=J('LeftLeg').z; waist=J('Spine').z; HP=J('Hips'); headp=J('Head'); neck=J('Neck')
def skirtw(p,t):
    dn=1-ss(p[2],kneez-.02,hipz+.03); lg=dn*.86; lo=(1-ss(p[2],kneez-.25,kneez+.05))*.55; r=ss(p[0],-.09,.09); w={'Hips':1-lg}
    for s,k in(('Left',r),('Right',1-r)): w[s+'UpLeg']=lg*k*(1-lo); w[s+'Leg']=lg*k*lo
    return w
def on(b): return lambda p,t:{b:1}
def cloth(name,col,seed,sz=512,al=None):
    n=noise(sz,sz,6,seed)[...,None]; y,x=np.mgrid[0:sz,0:sz]; weave=(.9+.1*np.sin(x*2.1)*np.sin(y*2.1))[...,None]; a=np.ones((sz,sz,4),np.float32); a[...,:3]=np.array(col)*(.5+1.0*n)*weave
    if al is not None: a[...,3]=al
    return newimg(name,a)
def lace(sz=512):
    y,x=np.mgrid[0:sz,0:sz]/sz; al=np.zeros((sz,sz)); n=8
    u=(x*n)%1-.5; 
    edge=.10+.09*abs(np.cos(x*n*math.pi)); body_=(y>edge)           # scalloped lower edge (v=0 at the bottom)
    net=(abs(np.sin(x*sz*.20)*np.sin(y*sz*.20))<.34)
    r=np.hypot(u,(y-.42)*3); ang=np.arctan2((y-.42)*3,u); flower=r<.30+.12*np.cos(ang*6); core=(r<.09); r2=np.hypot(((x*n+.5)%1)-.5,(y-.72)*3); f2=r2<.2+.08*np.cos(np.arctan2((y-.72)*3,((x*n+.5)%1)-.5)*5)
    rim=(y>edge)&(y<edge+.05); al=(body_&(net|flower|f2)&~core)|rim|(y>.93); return al.astype(float)
def facedark(rad=.028,mn=.10):
    e=get('high-poly'); ev=np.array([e.matrix_world@v.co for v in e.data.vertices]); cx=ev[:,0].mean(); cs=[V(ev[ev[:,0]>cx].mean(0)),V(ev[ev[:,0]<cx].mean(0))]; k=(cs[0]-cs[1]).length/.064
    ca=body.data.color_attributes.new('Col','FLOAT_COLOR','POINT')
    for i,v in enumerate(body.data.vertices):
        w=body.matrix_world@v.co; d=min((w-c).length for c in cs)/k; q=mn+(1-mn)*min(1,max(0,(d-.012)/rad)); ca.data[i].color=(q,q,q,1)
    vcol(body)
def vcol(o):
    nt=o.data.materials[0].node_tree; p=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0]; src=p.inputs['Base Color'].links[0].from_socket
    vc=nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name='Col'; mx=nt.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1
    nt.links.new(src,mx.inputs[6]); nt.links.new(vc.outputs[0],mx.inputs[7]); nt.links.new(mx.outputs[2],p.inputs['Base Color'])
if who=='girl':
    facedark(.030,.07)
    hr=get('long01')
    for v in hr.data.vertices:
        w=hr.matrix_world@v.co
        if w.y>.0 and w.z<neck.z+.03: v.co.y+=.022*ss(w.y,0,.04)*(1-ss(w.z,neck.z-.03,neck.z+.03))
    k=get('aethelraed_flapper_dress'); zs=[(k.matrix_world@v.co).z for v in k.data.vertices]; z0=min(zs)
    cut(k,lambda c:c.z<z0+.012+.05*max(0,math.sin(math.atan2(c.y,c.x)*9)*.6+math.sin(math.atan2(c.y,c.x)*23+1)*.4))
    ca=k.data.color_attributes.new('Col','FLOAT_COLOR','POINT')
    for i,v in enumerate(k.data.vertices):
        g=ss((k.matrix_world@v.co).z,z0-.05,z0+.34); ca.data[i].color=(.34+.66*g,.28+.72*g,.21+.79*g,1)
    vcol(k)
if who=='shadow':
    # a head without a face: the skull's outline sampled from inside, then smoothed until every feature is gone
    from mathutils.bvhtree import BVHTree
    bm=bmesh.new(); bm.from_mesh(body.data); bm.transform(body.matrix_world); T=BVHTree.FromBMesh(bm); bm.free()
    top=max((body.matrix_world@body.data.vertices[i].co).z for i in range(13380)); c=V((headp.x,headp.y-.012,headp.z+(top-headp.z)*.50)); A,Bn=64,40; Rm=np.zeros((Bn+1,A))
    for i in range(Bn+1):
        th=math.pi*i/Bn
        for j in range(A):
            a=2*math.pi*j/A; d=V((math.sin(th)*math.cos(a),math.sin(th)*math.sin(a),math.cos(th))); o=c.copy(); far=0; tr=0
            for _ in range(12):
                h=T.ray_cast(o,d,.32-tr)
                if h[0] is None: break
                tr=(h[0]-c).length; far=tr; o=h[0]+d*.0005
            Rm[i,j]=min(far or .1,.155)
    raw=Rm.copy()
    for _ in range(26):
        Rm=(Rm*2+np.roll(Rm,1,1)+np.roll(Rm,-1,1)+np.vstack([Rm[:1],Rm[:-1]])+np.vstack([Rm[1:],Rm[-1:]]))/6
    Rm=np.clip(Rm+.13*np.clip(raw-Rm,-.02,.0),.05,.14)
    vs=[];fs=[];uv=[]
    for i in range(Bn+1):
        th=math.pi*i/Bn
        for j in range(A+1):
            a=2*math.pi*j/A; r=Rm[i,j%A]; vs.append((c.x+r*math.sin(th)*math.cos(a),c.y+r*math.sin(th)*math.sin(a),c.z+r*math.cos(th))); uv.append((j/A,1-i/Bn))
    for i in range(Bn):
        for j in range(A): k=i*(A+1)+j; fs.append((k,k+A+1,k+A+2,k+1))
    sz=512; y,x=np.mgrid[0:sz,0:sz]/sz; n=noise(sz,sz,6,4); st=noise(sz,sz,6,8); st=np.interp(np.arange(sz),np.arange(sz),st[0])[None,:].repeat(sz,0)*.5+.5*np.roll(st,40,0)
    n2=noise(sz,sz,7,31); vein=np.clip(1-abs(n2-.5)*30,0,1)*.16; pull=.94+.06*np.sin((y*9+n*2.2)*math.pi)
    hd=np.ones((sz,sz,4),np.float32); hd[...,:3]=np.array([.47,.46,.45])*((.62+.55*n)*(1-vein)*pull)[...,None]
    for ex in(.75-.058,.75+.058): hd[...,:3]*=(1-.72*np.exp(-(((x-ex)/.034)**2+((y-.545)/.04)**2)))[...,None]
    hd[...,:3]*=(1-.45*np.exp(-(((x-.75)/.055)**2+((y-.35)/.012)**2)))[...,None]
    cut(body,lambda p:p.z>headp.z-.012)
    make('blankhead','Skin',vs,fs,uv,[{'Head':1}]*len(vs),material('shadow_Skin_blankhead',newimg('blankhead',hd),.62))
    for p in('high-poly','teeth_base'): bpy.data.objects.remove(get(p))
    wool=material('shadow_Clothes_coat',cloth('coat',(.030,.030,.034),5),.93); wool.use_backface_culling=False
    zt=waist+.03; zb=kneez-.17; prof=[(.165,zt),(.172,zt-.05)]+[(.180+.115*(i/16)**1.15,zt-.05-(zt-.05-zb)*i/16) for i in range(1,17)]
    def sh(a,t,r):
        f=1+.055*t*math.sin(a*11)+.03*t*math.sin(a*19+1); rag=-.05*max(0,math.sin(a*13))*(t>.99); return(math.cos(a)*r*f*1.08,math.sin(a)*r*f*.80,rag)
    lathe('coat','Clothes',prof,72,(HP.x,HP.y+.005),sh,skirtw,wool,a0=-math.pi/2+.20,a1=1.5*math.pi-.20,urep=4)
    # shoulder cape + raised collar
    cz=neck.z; lathe('collar','Clothes',[(.115,cz-.075),(.104,cz-.03),(.100,cz+.02),(.112,cz+.062),(.116,cz+.064),(.108,cz+.02)],48,(neck.x,neck.y-.004),lambda a,t,r:(math.cos(a)*r,math.sin(a)*r*.98,.02*math.sin(a)*(t>.5)),lambda p,t:{'Spine2':.55,'Neck':.45},wool,a0=-math.pi/2+.42,a1=1.5*math.pi-.42,urep=2)
    lathe('scarf','Clothes',[(.098,cz-.05),(.092,cz-.01),(.090,cz+.03),(.088,cz+.058),(.080,cz+.066),(.06,cz+.05)],40,(neck.x,neck.y-.012),lambda a,t,r:(math.cos(a)*r*.92*(1+.03*math.sin(a*7+t*5)),math.sin(a)*r*(1+.03*math.sin(a*5+t*7)),.006*math.sin(a*4)),lambda p,t:{'Neck':1},wool,urep=2)
    hz=c.z+.050; felt=material('shadow_Clothes_tophat',cloth('felt',(.026,.026,.029),12),.6)
    lathe('tophat','Clothes',[(.100,hz+.01),(.172,hz-.002),(.186,hz+.010),(.187,hz+.016),(.172,hz+.012),(.114,hz+.020),(.108,hz+.06),(.106,hz+.13),(.114,hz+.20),(.120,hz+.215),(.112,hz+.221),(.0,hz+.219)],56,(c.x,c.y+.004),lambda a,t,r:(math.cos(a)*r*1.03,math.sin(a)*r*1.22,(.022*abs(math.cos(a))**3 if .13<r else 0)),on('Head'),felt)
if who=='widow':
    facedark(.034,.10)
    bl=get('female_elegantsuit01'); cut(bl,lambda p:p.z<waist+.035 and abs(p.x)<.24)
    velvet=material('widow_Clothes_gown',cloth('gown',(.034,.029,.033),5),.86); velvet.use_backface_culling=False
    lc=material('widow_Lace_trim',cloth('lace',(.050,.045,.050),8,512,lace()),.8,alpha=1); lc.use_backface_culling=False
    zt=waist+.075; zb=.018; H=zt-zb; N=26
    pr=lambda t:.118+.05*ss(t,0,.06)+.10*t**.55+.235*t**1.7
    prof=[(pr(i/N),zt-H*i/N) for i in range(N+1)]
    def sh(a,t,r):
        k=ss(t,.03,.5); f=1+k*(.050*math.sin(a*14)+.028*math.sin(a*23+2)+.02*math.sin(a*5)); back=1+.16*k*max(0,math.sin(a)); return(math.cos(a)*r*f,math.sin(a)*r*f*.90*back,0)
    lathe('gown','Clothes',prof,112,(HP.x,HP.y+.004),sh,skirtw,velvet,urep=5)
    for q,(t0,dr) in enumerate([(.50,.012),(.80,.014)]):
        t1=t0+.17; pf=[(pr(t0+(t1-t0)*i/5)+dr*(i/5)**.6+.004,zt-H*(t0+(t1-t0)*i/5)) for i in range(6)]
        def s2(a,t,r,t0=t0,t1=t1): x,y,_=sh(a,t0+(t1-t0)*t,r); f=1+.012*t*math.sin(a*60); return(x*f,y*f,0)
        lathe(f'flounce{q}','Lace',pf,168,(HP.x,HP.y+.004),s2,skirtw,lc,urep=8)
    # high lace collar, cuffs, bertha across the shoulders
    cz=neck.z; lathe('lacecollar','Lace',[(.066,cz+.045),(.063,cz+.015),(.074,cz-.02),(.105,cz-.045),(.135,cz-.075)],48,(neck.x,neck.y-.006),lambda a,t,r:(math.cos(a)*r*(1+.35*t),math.sin(a)*r*(1-.05*t),-.05*t*max(0,-math.sin(a))),lambda p,t:{'Neck':1-t,'Spine2':t},lc,urep=2)
    for s in('Left','Right'):
        e=J(s+'ForeArm'); w=J(s+'Hand'); d=(w-e).normalized(); up=V((0,1,0)); x_=d.cross(up).normalized(); y_=x_.cross(d); vs=[];uv=[];fs=[];ws=[]; seg=40
        for i in range(6):
            t=i/5; p0=w-d*.085+d*.12*t; r=.036+.045*t**1.4
            for j in range(seg+1): a=2*math.pi*j/seg; rr=r*(1+.09*t*math.sin(a*9)); vs.append(tuple(p0+x_*math.cos(a)*rr+y_*math.sin(a)*rr)); uv.append((j/seg*2,1-t)); ws.append({s+'ForeArm':1-.45*t,s+'Hand':.45*t})
        for i in range(5):
            for j in range(seg): k=i*(seg+1)+j; fs.append((k,k+1,k+seg+2,k+seg+1))
        make('cuff'+s,'Lace',vs,fs,uv,ws,lc)
    # pearls and jet buttons
    pl=np.ones((8,8,4),np.float32); pl[...,:3]=(.70,.66,.58); pm=material('widow_Clothes_pearls',newimg('pearl',pl),.22); bm=bmesh.new()
    from mathutils.bvhtree import BVHTree
    b2=bmesh.new(); b2.from_mesh(bl.data); b2.transform(bl.matrix_world); b3=bmesh.new(); b3.from_mesh(body.data); b3.transform(body.matrix_world); T1=BVHTree.FromBMesh(b2); T2=BVHTree.FromBMesh(b3)
    for row,(rx,dz,cnt) in enumerate([(.075,.075,26),(.088,.125,32)]):
        for i in range(cnt):
            a=math.pi*(1.0+i/(cnt-1)); x=math.cos(a)*rx; z=cz-.03-dz*max(0,-math.sin(a))**1.2; hits=[h[0].y for h in(T.ray_cast(V((neck.x+x,-.6,z)),V((0,1,0))) for T in(T1,T2)) if h[0]]
            if hits: bmesh.ops.create_icosphere(bm,subdivisions=1,radius=.0058,matrix=mathutils.Matrix.Translation((neck.x+x,min(hits)-.006,z)))
    vs=[tuple(v.co) for v in bm.verts]; bm.verts.index_update(); fs=[tuple(v.index for v in f.verts) for f in bm.faces]; make('pearls','Clothes',vs,fs,[(.5,.5)]*len(vs),[{'Spine2':1}]*len(vs),pm)
    top=max((get('rehmanpolanski_hair_bun_brown').matrix_world@v.co).z for v in get('rehmanpolanski_hair_bun_brown').data.vertices); hz=top-.028; felt=material('widow_Clothes_hat',cloth('felt',(.030,.026,.029),12),.75); hc=(headp.x+.018,headp.y-.022)
    tilt=lambda x,y:-.22*x+.16*y
    lathe('hat','Clothes',[(.060,hz+.004),(.140,hz-.004),(.158,hz+.006),(.157,hz+.012),(.139,hz+.004),(.078,hz+.010),(.072,hz+.035),(.066,hz+.062),(.045,hz+.072),(0,hz+.074)],56,hc,lambda a,t,r:(math.cos(a)*r,math.sin(a)*r*.96,tilt(math.cos(a)*r,math.sin(a)*r)+(.016*math.sin(a*3+1) if r>.1 else 0)),on('Head'),felt)
    lathe('hatlace','Lace',[(.081,hz+.036),(.095,hz+.024),(.125,hz+.018),(.150,hz+.022)],64,hc,lambda a,t,r:(math.cos(a)*r*(1+.05*math.sin(a*12)),math.sin(a)*r*(1+.05*math.sin(a*12)),tilt(math.cos(a)*r,math.sin(a)*r)+.012*math.sin(a*12)*t),on('Head'),lc,urep=3)
    # plumes
    fv=[];ff=[];fu=[]
    for q,(a0,ln,ht) in enumerate([(2.2,.20,.085),(2.6,.23,.06),(1.8,.17,.075)]):
        for sd in(-1,1):
            b=len(fv)
            for i in range(13):
                t=i/12; px=hc[0]+math.cos(a0)*.05+math.cos(a0+.9*t)*ln*t; py=hc[1]+math.sin(a0)*.05+math.sin(a0+.9*t)*ln*t; pz=hz+.05+tilt(math.cos(a0)*.05,math.sin(a0)*.05)+ht*math.sin(t*2.5); wd=.032*math.sin(math.pi*min(1,t*.9+.08))*(.8+.3*((i%2)))
                nx,ny=-math.sin(a0+.9*t),math.cos(a0+.9*t); fv+= [(px,py,pz+.006*math.sin(t*3)),(px+nx*wd*sd,py+ny*wd*sd,pz-.016)]; fu+=[(t,.5),(t,.9)]
            for i in range(12): k=b+2*i; ff.append((k,k+1,k+3,k+2) if sd>0 else (k,k+2,k+3,k+1))
    make('plumes','Clothes',fv,ff,fu,[{'Head':1}]*len(fv),velvet)
bpy.ops.wm.save_as_mainfile(filepath=f'{S}/chars/{who}.blend')
