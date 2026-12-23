# Mixamo FBX clips -> model-space rotation deltas from the T-pose for 22 body bones, 30 fps, int16.
import bpy,sys,json,os,glob,numpy as np,mathutils
S=os.path.join(os.environ.get('ASSET_WORK') or os.path.join(os.path.dirname(os.path.abspath(__file__)),'work'),'mix')
C=mathutils.Matrix(((1,0,0),(0,0,1),(0,-1,0))) # blender z-up -> three y-up
BODY=['Hips','Spine','Spine1','Spine2','Neck','Head']+[s+b for s in('Left','Right') for b in('Shoulder','Arm','ForeArm','Hand','UpLeg','Leg','Foot','ToeBase')]
REFP=BODY+[s+'Hand'+f+'1' for s in('Left','Right') for f in('Index','Middle','Pinky')]
def load(p):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=p)
    return [o for o in bpy.data.objects if o.type=='ARMATURE'][0]
def nm(a): 
    m={}
    for b in a.pose.bones: m[b.name.split(':')[-1]]=b
    return m
a=load(f'{S}/female/X Bot.fbx'); R={}; P={}
for n,b in nm(a).items():
    M=a.matrix_world@b.bone.matrix_local; R[n]=(C@M.to_3x3().normalized()).to_quaternion(); P[n]=C@M.to_translation()
out={'fps':30,'bones':BODY,'rest':{n:[round(x,5) for x in P[n]] for n in REFP},'clips':{}}; blob=[]; off=0
for p in sorted(glob.glob(f'{S}/*.fbx')+glob.glob(f'{S}/*/*.fbx')):
    n=os.path.basename(p)[:-4]
    if 'bot' in n.lower() or n.lower() in('jump',) or 'copzombie' in n.lower(): continue
    if '/zombie/' in p and n not in('zombie walk','zombie run','zombie idle','running crawl','zombie scream'): continue
    a=load(p); m=nm(a); act=a.animation_data.action; f0,f1=[int(round(x)) for x in act.frame_range]
    dev=max(((C@(a.matrix_world@m[b].bone.matrix_local).to_3x3().normalized()).to_quaternion().rotation_difference(R[b])).angle for b in BODY)
    fr=[];hp=[]
    for f in range(f0,f1+1):
        bpy.context.scene.frame_set(f); row=[]
        for b in BODY:
            M=a.matrix_world@m[b].matrix; q=(C@M.to_3x3().normalized()).to_quaternion()@R[b].inverted(); row.append([q.x,q.y,q.z,q.w])
        fr.append(row); hp.append(list(C@(a.matrix_world@m['Hips'].matrix).to_translation()))
    fr=np.array(fr); hp=np.array(hp); n_=len(fr)
    for i in range(1,n_):
        s=(fr[i]*fr[i-1]).sum(1)<0; fr[i][s]*=-1
    drift=(hp[-1]-hp[0]); loop=float(np.degrees(2*np.arccos(np.clip(abs((fr[0]*fr[-1]).sum(1)),0,1))).max())
    key=('f_' if '/female/' in p else 'z_' if '/zombie/' in p else 's_')+n.lower().replace(' ','_')
    out['clips'][key]={'n':n_,'off':off,'drift':[round(float(x),4) for x in drift],'loop':round(loop,1)}
    hq=(hp/P['Hips'][1]) # units of standing hip height
    arr=np.concatenate([np.round(fr.reshape(n_,-1)*32767),np.round(hq*4096)],1).clip(-32768,32767).astype('<i2'); blob.append(arr.tobytes()); off+=arr.size
    print('CLIP',key,'frames',n_,'drift',np.round(drift,2),'rest dev deg',round(np.degrees(dev),1),'loop',round(loop,1),'hipY',np.round(hp[:,1].min(),2),np.round(hp[:,1].max(),2))
os.makedirs(f'{S}/out',exist_ok=True); open(f'{S}/out/motion.bin','wb').write(b''.join(blob)); json.dump(out,open(f'{S}/out/motion.json','w'),separators=(',',':'))
print('TOTAL',off*2,'hip',P['Hips'][1])
