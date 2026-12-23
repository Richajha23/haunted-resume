import bpy,sys,os,math,random,numpy as np,mathutils
from mathutils import Vector as V
S=os.environ.get('ASSET_WORK') or os.path.join(os.path.dirname(os.path.abspath(__file__)),'work'); A=sys.argv[sys.argv.index('--')+1:]
random.seed(7); R=random.random
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc=bpy.context.scene
# ---------------- mesh helpers
class M:
    def __init__(s): s.v=[]; s.f=[]
    def quadbox(s,c,sz,rot=None):
        n=len(s.v); x,y,z=[q/2 for q in sz]
        for a in(-1,1):
            for b in(-1,1):
                for d in(-1,1):
                    p=V((a*x,b*y,d*z)); 
                    if rot: p=rot@p
                    s.v.append(p+V(c))
        s.f+=[tuple(n+i for i in q) for q in((0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3))]
    def poly(s,pts): n=len(s.v); s.v+=[V(p) for p in pts]; s.f.append(tuple(range(n,n+len(pts))))
    def tube(s,pts,rad,k=7):
        n=len(s.v)
        for i,p in enumerate(pts):
            d=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized(); a=d.orthogonal().normalized(); b=d.cross(a)
            for j in range(k):
                t=j/k*math.tau; s.v.append(p+(a*math.cos(t)+b*math.sin(t))*rad[i])
        for i in range(len(pts)-1):
            for j in range(k): s.f.append((n+i*k+j,n+i*k+(j+1)%k,n+(i+1)*k+(j+1)%k,n+(i+1)*k+j))
    def lathe(s,c,prof,k=20):
        n=len(s.v)
        for r,z in prof:
            for j in range(k): t=j/k*math.tau; s.v.append(V((c[0]+r*math.cos(t),c[1]+r*math.sin(t),c[2]+z)))
        for i in range(len(prof)-1):
            for j in range(k): s.f.append((n+i*k+j,n+i*k+(j+1)%k,n+(i+1)*k+(j+1)%k,n+(i+1)*k+j))
    def obj(s,name,mat,smooth=False):
        me=bpy.data.meshes.new(name); me.from_pydata(s.v,[],s.f); me.update()
        if smooth: me.shade_smooth()
        o=bpy.data.objects.new(name,me); sc.collection.objects.link(o); me.materials.append(mat); return o
# ---------------- materials
P=S+'/dl/polyhaven/'
def tx(i,k):
    d=P+i+'/textures/'; fs=os.listdir(d); f=[f for f in fs if k in f] or [f for f in fs if 'arm' not in f and 'nor' not in f]; return bpy.data.images.load(d+f[0],check_existing=True)
def mat(name,tid=None,col=(1,1,1),scale=.4,rough=None,bump=None,nor=1.,metal=0,base=None):
    m=bpy.data.materials.new(name); m.use_nodes=True; N=m.node_tree; b=N.nodes['Principled BSDF']; b.inputs['Metallic'].default_value=metal
    co=N.nodes.new('ShaderNodeTexCoord')
    if tid:
        mp=N.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(scale,)*3; N.links.new(co.outputs['Object'],mp.inputs[0])
        def im(k,cs):
            t=N.nodes.new('ShaderNodeTexImage'); t.image=tx(tid,k); t.projection='BOX'; t.projection_blend=.1; t.image.colorspace_settings.name=cs; N.links.new(mp.outputs[0],t.inputs[0]); return t
        mx=N.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; mx.inputs[7].default_value=(*col,1); N.links.new(im('diff','sRGB').outputs[0],mx.inputs[6]); N.links.new(mx.outputs[2],b.inputs['Base Color'])
        if rough is None: sp=N.nodes.new('ShaderNodeSeparateColor'); N.links.new(im('arm','Non-Color').outputs[0],sp.inputs[0]); N.links.new(sp.outputs[1],b.inputs['Roughness'])
        nm=N.nodes.new('ShaderNodeNormalMap'); nm.inputs[0].default_value=nor; N.links.new(im('nor','Non-Color').outputs[0],nm.inputs[1]); last=nm.outputs[0]
    else: b.inputs['Base Color'].default_value=(*col,1); last=None
    if rough is not None: b.inputs['Roughness'].default_value=rough
    if bump=='clap':
        xyz=N.nodes.new('ShaderNodeSeparateXYZ'); N.links.new(co.outputs['Object'],xyz.inputs[0]); ma=N.nodes.new('ShaderNodeMath'); ma.operation='MULTIPLY'; ma.inputs[1].default_value=1/.17; N.links.new(xyz.outputs[2],ma.inputs[0]); fr=N.nodes.new('ShaderNodeMath'); fr.operation='FRACT'; N.links.new(ma.outputs[0],fr.inputs[0]); iv=N.nodes.new('ShaderNodeMath'); iv.operation='SUBTRACT'; iv.inputs[0].default_value=1; N.links.new(fr.outputs[0],iv.inputs[1])
        bp=N.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=1; bp.inputs['Distance'].default_value=.05; N.links.new(iv.outputs[0],bp.inputs['Height'])
        if last: N.links.new(last,bp.inputs['Normal'])
        last=bp.outputs[0]
    if last: N.links.new(last,b.inputs['Normal'])
    return m
def emit(name,c1,c2,st):
    m=bpy.data.materials.new(name); m.use_nodes=True; N=m.node_tree; N.nodes.clear(); o=N.nodes.new('ShaderNodeOutputMaterial'); e=N.nodes.new('ShaderNodeEmission'); g=N.nodes.new('ShaderNodeTexCoord'); n=N.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=1.3; r=N.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.33; r.color_ramp.elements[1].position=.72; r.color_ramp.elements[0].color=(*c1,1); r.color_ramp.elements[1].color=(*c2,1)
    N.links.new(g.outputs['Object'],n.inputs[0]); N.links.new(n.outputs[0],r.inputs[0]); N.links.new(r.outputs[0],e.inputs[0]); e.inputs[1].default_value=st; N.links.new(e.outputs[0],o.inputs[0]); return m
siding=mat('siding','dark_wooden_planks',(.62,.6,.62),.35,bump='clap',nor=.6)
trim=mat('trim','dark_wooden_planks',(.95,.92,.9),.8,nor=.8)
roofm=mat('roof','concrete_wall_006',(.17,.17,.2),.9,rough=.55)
stone=mat('stone','concrete_wall_006',(.5,.48,.46),.5)
iron=mat('iron',None,(.012,.012,.014),rough=.42,metal=.8)
bark=mat('bark','dead_quiver_trunk' if os.path.isdir(P+'dead_quiver_trunk') else None,(.35,.32,.3),.8)
doorm=mat('door','dark_wooden_planks',(1.0,.72,.5),.7,rough=.42)
glass=mat('glass',None,(.01,.013,.02),rough=.12)
lit=emit('lit',(.35,.012,.004),(1.,.13,.02),1.35); dim=emit('dim',(.03,.002,.001),(.35,.03,.008),1.0); fan=emit('fan',(.7,.05,.012),(1,.27,.05),2.2)
# ---------------- roofs from single slates
slates=M(); walls=M(); tr=M(); st=M()
def roofplane(a,b,c,d):   # a-b eave, d-c ridge
    a,b,c,d=map(V,(a,b,c,d)); L=((d-a).length+(c-b).length)/2; rows=int(L/.3); n=(b-a).cross(d-a).normalized()
    slates.poly([a,b,c,d])
    for i in range(rows):
        t0=i/rows; l=a.lerp(d,t0); r=b.lerp(c,t0); w=(r-l).length; k=max(1,int(w/.27)); up=((d-a)/rows)
        for j in range(k):
            if R()<.022: continue
            p=l.lerp(r,(j+.5+(.5 if i%2 else 0)*.9)/(k+.5)); e=(r-l).normalized()*(w/k*.47*(.9+R()*.12)); u=up*(1.25+R()*.12); lift=n*(.03+R()*.035); sag=-up*.06*R()
            q=[p-e+sag+lift*1.5,p+e+sag+lift*1.5,p+e+u+lift*.3,p-e+u+lift*.3]; slates.poly(q); slates.poly([q[0]-lift*1.5,q[1]-lift*1.5,q[1],q[0]])
def gable(x0,x1,y0,y1,h,rh,ov=.55):
    cx=(x0+x1)/2; walls.quadbox((cx,(y0+y1)/2,h/2),(x1-x0,y1-y0,h)); walls.poly([(x0,y0,h),(x1,y0,h),(cx,y0,h+rh)])
    s=rh/((x1-x0)/2); e=h-ov*s
    roofplane((x0-ov,y1,e),(x0-ov,y0-ov,e),(cx,y0-ov,h+rh),(cx,y1,h+rh)); roofplane((x1+ov,y0-ov,e),(x1+ov,y1,e),(cx,y1,h+rh),(cx,y0-ov,h+rh))
    for sg in(-1,1):  # carved barge boards with scallops
        a=V((cx+sg*((x1-x0)/2+ov),y0-ov-.04,e-.1)); b=V((cx,y0-ov-.04,h+rh-.1)); L=(b-a).length; ang=math.atan2((b-a).z,(b-a).x); rot=mathutils.Matrix.Rotation(-ang,3,'Y'); tr.quadbox((a+b)/2,(L,.09,.28),rot)
        k=int(L/.42)
        for i in range(k): p=a.lerp(b,(i+.5)/k); tr.quadbox(p-V((0,0,.24)),(.17,.05,.17),mathutils.Matrix.Rotation(math.pi/4,3,'Y')@mathutils.Matrix.Identity(3))
    tr.quadbox((cx,y0-ov-.05,h+rh-.5),(.1,.1,1.5)); tr.lathe((cx,y0-ov-.05,h+rh+.25),[(.05,0),(.09,.1),(.03,.2),(.07,.35),(.01,.8)],8)
    tr.quadbox((cx,y0-.06,h-.02),(x1-x0+.2,.16,.24)); 
    for i in range(int((x1-x0)/.5)): tr.quadbox((x0+.25+i*.5,y0-.2,h-.22),(.1,.32,.22))
    for x in(x0,x1): tr.quadbox((x,y0-.03,h/2),(.26,.14,h))
    st.quadbox((cx,y0+.0,.3),(x1-x0+.24,.3,.6))
gable(-11.4,-4,1.2,10,6.6,4.4); gable(-4,4,0,10,7.6,5.4); gable(7.4,13.8,1.8,10,5.7,3.9)
# tower
tx0,tx1,ty0,ty1,th=4,7.6,-.9,3,12.2; tcx=5.8; tcy=1.05
walls.quadbox((tcx,tcy,th/2),(tx1-tx0,ty1-ty0,th)); st.quadbox((tcx,tcy,.35),(tx1-tx0+.25,ty1-ty0+.25,.7))
for z in(4.1,8.0,th): tr.quadbox((tcx,tcy,z),(tx1-tx0+.42,ty1-ty0+.42,.22)); 
for x in(tx0,tx1): tr.quadbox((x,ty0,th/2),(.28,.28,th))
for i in range(9): tr.quadbox((tx0+.2+i*.4,ty0-.2,th-.24),(.11,.34,.3))
c=[(tx0-.65,ty0-.65),(tx1+.65,ty0-.65),(tx1+.65,ty1+.65),(tx0-.65,ty1+.65)]; mid=[(tcx+(x-tcx)*.52,tcy+(y-tcy)*.52) for x,y in c]
for i in range(4):
    a,b=c[i],c[(i+1)%4]; ma,mb=mid[i],mid[(i+1)%4]; roofplane((*a,th-.05),(*b,th-.05),(*mb,th+1.5),(*ma,th+1.5)); roofplane((*ma,th+1.5),(*mb,th+1.5),(tcx,tcy,th+7),(tcx,tcy,th+7))
ir=M(); ir.lathe((tcx,tcy,th+6.7),[(.1,0),(.05,.4),(.14,.6),(.03,.8),(.03,1.9),(0,2.2)],8); ir.quadbox((tcx,tcy,th+8.1),(.9,.03,.03))
# chimneys
for x,y,h in((-8.9,5,12.6),(1.9,6.5,14.6),(11.8,6,11)):
    st.quadbox((x,y,h/2),(.95,.75,h)); st.quadbox((x,y,h),(1.2,1,.25)); st.quadbox((x,y,h-.5),(1.08,.88,.12))
    for d in(-.22,.22): st.lathe((x+d,y,h+.1),[(.13,0),(.11,.5),(.14,.55),(.14,.6)],10)
# ---------------- windows
pl,pd,pg=M(),M(),M()
def win(x,y,z,w,h,s='lit',arch=True,shut=False):
    t={'lit':pl,'dim':pd,'dark':pg,'board':pg}[s]; t.quadbox((x,y-.02,z),(w,.03,h))
    if arch:
        n=12; pts=[(x+math.cos(math.pi*i/n)*w/2,y-.035,z+h/2+math.sin(math.pi*i/n)*w/2) for i in range(n+1)]; t.poly(pts)
        for i in range(n):
            a,b=V(pts[i]),V(pts[i+1]); d=b-a; tr.quadbox((a+b)/2+V((0,-.07,0))+((a+b)/2-V((x,y,z+h/2))).normalized()*.07,(d.length*1.25,.16,.16),mathutils.Matrix.Rotation(-math.atan2(d.z,d.x),3,'Y'))
        tr.quadbox((x,y-.12,z+h/2+w/2+.1),(.2,.2,.34))
    else: tr.quadbox((x,y-.1,z+h/2+.1),(w+.5,.22,.2)); tr.quadbox((x,y-.13,z+h/2+.22),(w+.66,.3,.07))
    for g in(-1,1): tr.quadbox((x+g*(w/2+.07),y-.08,z),(.15,.17,h+.05))
    tr.quadbox((x,y-.16,z-h/2-.08),(w+.46,.34,.12))
    tr.quadbox((x,y-.09,z),(.05,.07,h)); tr.quadbox((x,y-.1,z+.08*h),(w,.08,.07))
    for g in(-.25,.25): tr.quadbox((x+g*w,y-.07,z),(.022,.04,h)); tr.quadbox((x,y-.07,z+(g*1.05+.04)*h),(w,.04,.022))
    if s=='board':
        for i,a in enumerate((.12,-.2,.06)): tr.quadbox((x,y-.19,z+(i-1)*h*.3),(w+.5,.04,.2),mathutils.Matrix.Rotation(a,3,'Y'))
    if shut:
        for g in(-1,1):
            r=mathutils.Matrix.Rotation(.07*(R()-.3)*2,3,'Y'); cx=x+g*(w/2+.42); tr.quadbox((cx,y-.09,z),(.5,.06,h),r)
            for i in range(int(h/.11)): tr.quadbox((cx,y-.13,z-h/2+.1+i*.11),(.4,.05,.07),r@mathutils.Matrix.Rotation(.5,3,'X'))
for x,s1,s2 in((-9.6,'dim','board'),(-7.7,'lit','dark'),(-5.8,'dark','dim')): win(x,1.2,2.2,1,1.9,s2,False,True); win(x,1.2,5.0,1,1.5,s1)
win(-7.7,1.2,8.3,.9,.9,'dim')
for x,s in((-2.6,'lit'),(0,'dim'),(2.6,'lit')): win(x,0,5.9,1.05,1.8,s,True,x!=0)
win(0,0,9.6,1.3,1.4,'lit'); 
win(-3.05,0,2.1,.95,1.9,'dim',False); win(3.05,0,2.1,.95,1.9,'lit',False)
win(5.8,-.9,2.3,1.3,2.1,'dark',False); win(5.8,-.9,6.0,1.25,2,'dim'); win(5.8,-.9,9.8,1.45,2.1,'lit')
for x,s1,s2 in((9.1,'dark','lit'),(12.1,'dim','board')): win(x,1.8,2.1,1,1.8,s2,False,True); win(x,1.8,4.55,.95,1.2,s1,False)
win(10.6,1.8,7.2,.85,.8,'lit')
# ---------------- porch
py=-3; tr.quadbox((0,py/2,.62),(9,3.1,.14)); st.quadbox((0,py/2,.28),(8.8,2.9,.56))
for i in range(4): st.quadbox((0,py-.2-i*.36,.55-i*.155),(3.2+i*.16,.44,.16))
for x in(-4.2,-1.75,1.75,4.2):
    tr.lathe((x,py+.15,.68),[(.2,0),(.2,.16),(.12,.22),(.15,.34),(.09,.44),(.085,1.7),(.13,1.8),(.09,1.9),(.17,2.1),(.17,2.3)],14)
    for g in(-1,1): tr.quadbox((x+g*.28,py+.15,2.76),(.5,.06,.08),mathutils.Matrix.Rotation(-g*.7,3,'Y'))
tr.quadbox((0,py+.15,3.08),(8.9,.2,.24)); 
for x0,x1 in((-4.2,-1.75),(1.75,4.2)):
    tr.quadbox(((x0+x1)/2,py+.15,1.55),(x1-x0,.1,.08)); tr.quadbox(((x0+x1)/2,py+.15,.86),(x1-x0,.08,.06))
    for i in range(12):
        if (i*7+int(x0))%11!=3: tr.quadbox((x0+(i+.7)*(x1-x0)/12,py+.15,1.2),(.045,.045,.65))
roofplane((-4.9,py-.35,3.12),(4.9,py-.35,3.12),(4.5,0,4.2),(-4.5,0,4.2))
walls.poly([(-1.9,py-.36,3.2),(1.9,py-.36,3.2),(0,py-.36,4.6)]); 
roofplane((-2.2,-.6,3.1),(-2.2,py-.6,3.1),(0,py-.6,4.75),(0,-.6,4.75)); roofplane((2.2,py-.6,3.1),(2.2,-.6,3.1),(0,-.6,4.75),(0,py-.6,4.75))
# door: pair of panelled leaves, fanlight, side lights
dr=M(); DW,DH=1.75,2.3; z0=.7
for g in(-1,1):
    cx=g*DW/4; dr.quadbox((cx,-.03,z0+DH/2),(DW/2-.015,.07,DH))
    for zz,hh in((.42,.55),(1.12,.6),(1.86,.62)): dr.quadbox((cx,-.075,z0+zz),(DW/2-.24,.03,hh)); dr.quadbox((cx,-.095,z0+zz),(DW/2-.36,.03,hh-.12))
    tr.quadbox((g*(DW/2+.09),-.08,z0+DH/2),(.18,.2,DH)); tr.quadbox((g*(DW/2+.62),-.08,z0+DH/2),(.12,.18,DH))
fl=M(); n=16; fl.poly([(math.cos(math.pi*i/n)*(DW/2),-.05,z0+DH+.12+math.sin(math.pi*i/n)*.62) for i in range(n+1)])
for g in(-1,1): fl.quadbox((g*(DW/2+.37),-.04,z0+DH*.58),(.34,.02,DH*.72)); [tr.quadbox((g*(DW/2+.37),-.06,z0+.6+i*.42),(.36,.03,.025)) for i in range(5)]
tr.quadbox((0,-.1,z0+DH+.07),(DW+1.4,.22,.13))
for i in range(1,8): a=math.pi*i/8; tr.quadbox((math.cos(a)*.42,-.07,z0+DH+.12+math.sin(a)*.32),(.62,.03,.025),mathutils.Matrix.Rotation(-math.atan2(math.sin(a)*.62,math.cos(a)*DW/2),3,'Y'))
br=M(); 
for g in(-1,1): br.lathe((g*.09,-.17,z0+1.08),[(0,-.05),(.04,-.03),(.045,0),(.04,.03),(0,.05)],12); br.quadbox((g*.43,-.12,z0+1.5),(.14,.02,.02))
walls.obj('walls',siding); tr.obj('trim',trim); slates.obj('slates',roofm); st.obj('stone',stone); ir.obj('iron',iron); pl.obj('pl',lit); pd.obj('pd',dim); pg.obj('pg',glass); dr.obj('door',doorm); fl.obj('fan',fan); br.obj('brass',mat('brass',None,(.5,.32,.12),rough=.35,metal=1))
# ---------------- trees
def tree(seed,H=7.5):
    r=random.Random(seed); m=M()
    def grow(p,d,L,rad,lv):
        n=max(4,int(L/.35)); pts=[p]; rs=[rad]
        for i in range(n):
            d=(d+V((r.uniform(-1,1),r.uniform(-1,1),r.uniform(-.55,.75)))*(.13+.07*lv)).normalized(); p=p+d*L/n; pts.append(p); rs.append(rad*(1-.72*(i+1)/n) if lv<4 else rad*(1-(i+1)/n*.95))
        if lv==0: rs[0]*=1.7; rs[1]*=1.15
        m.tube(pts,rs,[10,7,5,4,3][lv])
        if lv<4:
            for _ in range([7,6,5,4][lv]):
                t=r.uniform(.3,1) if lv else r.uniform(.33,1); i=min(n,int(t*n)); ax=V((r.uniform(-1,1),r.uniform(-1,1),r.uniform(-.1,.9))).normalized(); grow(pts[i],(d*.5+ax).normalized(),L*r.uniform(.42,.68),max(rs[i]*.62,.006),lv+1)
    grow(V((0,0,-.1)),V((.06,0,1)),H*.62,.3,0); return m
if A[0]=='trees':
    for i,s in enumerate((3,11)):
        m=tree(s); o=m.obj('tree'+str(i),bark,True); print('TREE',i,len(m.f)); o.location=(0,0,0)
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); o.data.materials.clear()
        bpy.ops.export_scene.gltf(filepath=f'{S}/house/tree{i}.glb',use_selection=True,export_yup=True,export_materials='NONE')
    sys.exit()
tm=[tree(s) .obj('t%d'%s,bark,True) for s in(3,11,19)]
for o in tm: o.location=(0,300,0)
def put(i,x,y,s,rz):
    o=bpy.data.objects.new('T',tm[i].data); o.location=(x,y,0); o.scale=(s,)*3; o.rotation_euler=(0,0,rz); sc.collection.objects.link(o)
for a in((0,-10.8,-9,1.35,.4),(1,-15.5,-3,1.25,2),(2,13.6,-8.5,1.4,1),(0,17.5,-2,1.3,3.6),(1,-17,9,1.5,4),(2,-23,14,1.7,5),(0,19.5,10,1.7,2),(1,26,16,1.7,1.4),(2,-8,17,1.5,0),(1,9.2,-15.5,.8,3)): put(*a)
# ---------------- ground, path, weeds, fence, graves
g=M(); 
def gh(x,y): 
    e=mathutils.noise.noise(V((x*.13,y*.13,0)))*.5+mathutils.noise.noise(V((x*.6,y*.6,3)))*.1; k=min(1,max(0,(abs(x+math.sin(y*.16)*.5*min(1,max(0,(-4-y)/6)))-1.3)/1.8)); h=min(1,max(0,(-y-3.5)/3)) if abs(x)<16 else 1
    return (e*.8+.12)*k*h-.02
nx,ny=200,150; xs=np.linspace(-45,45,nx); ys=np.linspace(-34,30,ny); g.v=[V((x,y,gh(x,y))) for y in ys for x in xs]; g.f=[(j*nx+i,j*nx+i+1,(j+1)*nx+i+1,(j+1)*nx+i) for j in range(ny-1) for i in range(nx-1)]
soil=mat('soil','concrete_wall_006',(.12,.115,.08),.7,rough=.85); g.obj('ground',soil,True)
pa=M(); 
for i in range(15000):
    y=-4.6-R()*27; cx=-math.sin(y*.16)*.5*min(1,max(0,(-4-y)/6)); x=cx+random.gauss(0,.62); sz=.012+R()*R()*.05; pa.quadbox((x,y,gh(x,y)+sz*.2),(sz*1.5,sz*1.2,sz),mathutils.Euler((R()*3,R()*3,R()*3)).to_matrix())
pa.obj('gravel',mat('gravel',None,(.13,.125,.13),rough=.5))
w=M()
for i in range(26000):
    y=-30+R()*32; x=random.uniform(-19,19); cx=-math.sin(y*.16)*.5
    if abs(x-cx)<1.25+R()*.5 or (y>-3.6 and -12<x<14.4): continue
    c=mathutils.noise.noise(V((x*.5,y*.5,9))); 
    if c<-.12: continue
    h=(.1+.4*R()*(c+.4)); a=R()*6.28; b=V((math.cos(a),math.sin(a),0)); p=V((x,y,gh(x,y)-.02)); l=V((R()-.5,R()-.5,0))*h*1.1; w.v+=[p-b*.012,p+b*.012,p+l*.4+V((0,0,h*.6))+b*.008,p+l+V((0,0,h))]; n=len(w.v); w.f+=[(n-4,n-3,n-2),(n-4,n-2,n-1)]
w.obj('weeds',mat('weeds',None,(.075,.07,.035),rough=.9))
fe=M()
for x in np.arange(-17,17.1,.19):
    if abs(x)<2.7: continue
    t=.05*mathutils.noise.noise(V((x*.4,0,0))); fe.quadbox((x+t,-18,.92),(.022,.022,1.85)); fe.lathe((x+t,-18,1.84),[(.012,0),(.045,.06),(.0,.24)],6)
for z in(.35,1.6): 
    for a in(-1,1): fe.quadbox((a*10.2,-18,z),(15,.03,.045))
po=M()
gl=M()
for x in(-2.55,2.55):
    for k in range(9): po.quadbox((x,-18,.15+k*.27),(.62-.03*(k%2),.62-.03*(k%2),.262))
    po.quadbox((x,-18,2.5),(.8,.8,.12)); po.quadbox((x,-18,2.6),(.66,.66,.1)); gl.lathe((x,-18,2.64),[(.13,0),(.12,.06),(.2,.13),(.25,.24),(.26,.33),(.22,.46),(.12,.55),(0,.58)],32)
    g=1 if x<0 else -1    # leaves of the gate hang open
    for k in range(11): t=k/10; q=(x+g*.32+g*.35*t,-18+1.9*t); fe.quadbox((*q,1.15+.35*math.sin(t*1.5)*.5),(.024,.024,2.1+.35*math.sin(t*1.5))); fe.lathe((*q,2.2+.35*math.sin(t*1.5)),[(.012,0),(.045,.06),(0,.22)],6)
    for z in(.25,1.2,2.05): fe.quadbox((x+g*.5,-17.05,z),(.035,1.95,.05),mathutils.Matrix.Rotation(-g*.18,3,'Z'))
def grave(x,y,k,a): 
    r=mathutils.Euler((a*.5,a,a)).to_matrix(); po.quadbox((x,y,.45*k),(.62*k,.14,.95*k),r); po.quadbox((x+a*.4,y,.98*k),(.44*k,.14,.2*k),r)
for a in((-6.2,-13,1,.1),(-8.2,-11.5,1.2,-.12),(-4.6,-10.2,.85,.07),(6.6,-12,1.1,-.1),(8.4,-10.4,.9,.16),(4.9,-9.4,.8,-.05)): grave(*a)
po.obj('posts',stone); gl.obj('balls',stone,True); fe.obj('fence',iron)
# ---------------- sky, light, mist
wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; N=wd.node_tree; bg=N.nodes['Background']; L=N.links.new
moon=V((.27,1,.52)).normalized(); tc=N.nodes.new('ShaderNodeTexCoord'); dt=N.nodes.new('ShaderNodeVectorMath'); dt.operation='DOT_PRODUCT'; dt.inputs[1].default_value=moon; L(tc.outputs['Generated'],dt.inputs[0])
def ramp(src,st):
    r=N.nodes.new('ShaderNodeValToRGB'); e=r.color_ramp.elements
    while len(e)<len(st): e.new(.5)
    for q,(p,c) in zip(e,st): q.position=p; q.color=(*c,1)
    L(src,r.inputs[0]); return r.outputs[0]
mp=N.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1.3,1.3,3.6); L(tc.outputs['Generated'],mp.inputs[0]); ns=N.nodes.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value=2.3; ns.inputs['Detail'].default_value=9; ns.inputs['Roughness'].default_value=.6; ns.inputs['Distortion'].default_value=.4; L(mp.outputs[0],ns.inputs[0])
cl=ramp(ns.outputs[0],[(.36,(1,1,1)),(.66,(.1,.1,.12))]); hal=ramp(dt.outputs['Value'],[(.0,(.004,.006,.011)),(.8,(.012,.019,.034)),(.965,(.05,.075,.12)),(.997,(.24,.32,.45))]); md=N.nodes.new('ShaderNodeMath'); md.operation='GREATER_THAN'; md.inputs[1].default_value=.99925; L(dt.outputs['Value'],md.inputs[0])
mu=N.nodes.new('ShaderNodeMix'); mu.data_type='RGBA'; mu.blend_type='MULTIPLY'; mu.inputs[0].default_value=1; L(hal,mu.inputs[6]); L(cl,mu.inputs[7]); mn=N.nodes.new('ShaderNodeTexNoise'); mn.inputs['Scale'].default_value=60; L(tc.outputs['Generated'],mn.inputs[0]); mc=ramp(mn.outputs[0],[(.35,(.55,.62,.72)),(.6,(1.5,1.55,1.6))])
m2=N.nodes.new('ShaderNodeMix'); m2.data_type='RGBA'; L(md.outputs[0],m2.inputs[0]); L(mu.outputs[2],m2.inputs[6]); L(mc,m2.inputs[7]); L(m2.outputs[2],bg.inputs[0]); bg.inputs[1].default_value=1.25
def lamp(t,loc,to,e,col,size=1,**k):
    l=bpy.data.objects.new(t,bpy.data.lights.new(t,t)); l.data.energy=e; l.data.color=col; l.location=loc; l.rotation_euler=(V(to)-V(loc)).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(l)
    if t=='AREA': l.data.size=size
    if t=='SUN': l.data.angle=.02
    if t=='POINT': l.data.shadow_soft_size=size
    return l
lamp('SUN',moon*50,(0,0,0),1.1,(.6,.75,1)); lamp('SUN',(-26,-22,24),(0,0,3),1.25,(.5,.66,1))
lamp('POINT',(0,-1.6,2.75),(0,0,0),190,(1,.36,.12),.08); lamp('POINT',(0,-4.8,1.0),(0,0,0),14,(1,.12,.05),.4)
for x,z in((-7.7,5),(-2.6,5.9),(2.6,5.9),(5.8,9.8),(9.1,2.1),(3.05,2.1)): lamp('POINT',(x,-1.6 if x<4 and x>-4 else -1.9 if x<7 else .4,z),(0,0,0),70,(1,.12,.03),.4)
la=M(); la.lathe((0,-1.6,2.62),[(.03,0),(.09,.05),(.1,.25),(.05,.33),(.01,.4)],8); la.obj('lantern',fan).visible_shadow=False
bpy.ops.mesh.primitive_cube_add(size=1,location=(0,-2,6)); fo=bpy.context.object; fo.scale=(90,62,12.4); fm=bpy.data.materials.new('fog'); fm.use_nodes=True; N=fm.node_tree; N.nodes.clear(); L=N.links.new; ou=N.nodes.new('ShaderNodeOutputMaterial'); vs=N.nodes.new('ShaderNodeVolumePrincipled'); vs.inputs['Color'].default_value=(.75,.82,1,1); vs.inputs['Anisotropy'].default_value=.35
ge=N.nodes.new('ShaderNodeNewGeometry'); sx=N.nodes.new('ShaderNodeSeparateXYZ'); L(ge.outputs['Position'],sx.inputs[0]); mr=N.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value=0; mr.inputs[2].default_value=4.5; mr.inputs[3].default_value=1; mr.inputs[4].default_value=.07; mr.interpolation_type='SMOOTHERSTEP'; L(sx.outputs[2],mr.inputs[0]); nn=N.nodes.new('ShaderNodeTexNoise'); nn.inputs['Scale'].default_value=.17; nn.inputs['Detail'].default_value=3; L(ge.outputs['Position'],nn.inputs[0]); r1=N.nodes.new('ShaderNodeMapRange'); r1.inputs[1].default_value=.38; r1.inputs[2].default_value=.7; r1.inputs[3].default_value=.15; r1.inputs[4].default_value=1; L(nn.outputs[0],r1.inputs[0]); mm=N.nodes.new('ShaderNodeMath'); mm.operation='MULTIPLY'; L(mr.outputs[0],mm.inputs[0]); L(r1.outputs[0],mm.inputs[1]); m3=N.nodes.new('ShaderNodeMath'); m3.operation='MULTIPLY'; m3.inputs[1].default_value=.042; L(mm.outputs[0],m3.inputs[0]); L(m3.outputs[0],vs.inputs['Density']); L(vs.outputs[0],ou.inputs['Volume']); fo.data.materials.append(fm)
# ---------------- camera & output
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera=cam; cam.location=(0,-27.5,1.75); cam.data.lens=27; cam.rotation_euler=(math.radians(90),0,0); cam.data.shift_y=.155; cam.data.clip_end=400
sc.render.engine='BLENDER_EEVEE'; E=sc.eevee; E.taa_render_samples=48; E.use_raytracing=False; E.volumetric_tile_size='4'; E.volumetric_samples=64; E.volumetric_end=75; E.use_volumetric_shadows=True; E.use_shadows=True
sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=1.0
def shot(name,W,box=None):
    sc.render.resolution_x=W; sc.render.resolution_y=int(W*.6); sc.render.use_border=sc.render.use_crop_to_border=bool(box)
    if box: sc.render.border_min_x,sc.render.border_max_x,sc.render.border_min_y,sc.render.border_max_y=box[0]/1000,box[1]/1000,1-box[3]/600,1-box[2]/600
    sc.render.filepath=f'{S}/house/{name}.png'; bpy.ops.render.render(write_still=True)
bpy.context.view_layer.update()
from bpy_extras.object_utils import world_to_camera_view as wc
def uv(p): q=wc(sc,cam,V(p)); return round(q.x*1000,1),round((1-q.y)*600,1)
sc.render.resolution_x=1000; sc.render.resolution_y=600
print('DOOR',uv((-.88,0,.7)),uv((.88,0,3.0)),'TOWERWIN',uv((5.0,-1,8.7)),uv((6.6,-1,11.6)))
for j in A:
    if j=='test': shot('test',1000)
    if j=='ghost':
        with bpy.data.libraries.load(S+'/chars/ghost_rigged.blend') as (a,b): b.objects=a.objects
        got=[o for o in b.objects if o and o.type in('MESH','ARMATURE')]
        for o in got: sc.collection.objects.link(o)
        rig=[o for o in got if o.type=='ARMATURE'][0]; print('BONES',[b.name for b in rig.data.bones if 'Arm' in b.name or b.name.endswith('Head') or 'Shoulder' in b.name],rig.dimensions[:],rig.location[:],rig.scale[:])
        bpy.context.view_layer.update()
        for b in rig.pose.bones:
            sg=1 if 'Left' in b.name else -1
            if b.name.endswith('Arm') and 'Fore' not in b.name:
                w=(rig.matrix_world@b.matrix); d=(w.to_3x3()@V((0,1,0))).normalized(); q=d.rotation_difference(V((sg*.12,-.05,-1))); m=q.to_matrix().to_4x4(); h=w.translation; b.matrix=rig.matrix_world.inverted()@mathutils.Matrix.Translation(h)@m@mathutils.Matrix.Translation(-h)@w; bpy.context.view_layer.update()
            if b.name.endswith('Head'): b.rotation_mode='XYZ'; b.rotation_euler=(.12,0,.32)
        rt=bpy.data.objects.new('gr',None); sc.collection.objects.link(rt)
        for o in got:
            if o.parent is None or o.parent not in got: mw=o.matrix_world.copy(); o.parent=rt; o.matrix_world=mw
        rt.location=(5.72,-1.0,8.05); rt.scale=(1.55,.1,1.55)
        lamp('POINT',(5.5,-3.2,9.3),(0,0,0),55,(.75,.85,1),.3)
        shot('ghost',5000,(632,696,162,272))
    if j=='wide': shot('wide',2000)
    if j=='door': shot('door',9000,(436,564,372,502))
