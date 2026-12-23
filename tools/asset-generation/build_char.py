import bpy, sys, os, importlib, math, mathutils
import numpy as np
who=sys.argv[sys.argv.index('--')+1]; S=os.environ.get('ASSET_WORK') or os.path.join(os.path.dirname(os.path.abspath(__file__)),'work')
pk='bl_ext.user_default.mpfb'
bpy.ops.preferences.addon_enable(module=pk)
def svc(m,c): return getattr(importlib.import_module(pk+'.services.'+m),c)
H=svc('humanservice','HumanService'); T=svc('targetservice','TargetService'); L=svc('locationservice','LocationService')
D=L.get_user_data(); D=D if os.path.isdir(os.path.join(D,'clothes')) else os.path.expanduser('~/Library/Application Support/Blender/5.3/extensions/.user/user_default/mpfb/data')
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
def asset(kind,name,ext='.mhclo'):
    d=os.path.join(D,kind,name); f=[x for x in os.listdir(d) if x.endswith(ext)]; return os.path.join(d,sorted(f)[0])
race=lambda a,c,f:{'asian':a,'caucasian':c,'african':f}
C={
 'player':dict(m=dict(gender=0,age=.5,muscle=.56,weight=.45,proportions=.75,height=.55,cupsize=.42,firmness=.6,race=race(.3,.6,.1)),skin='cutoff3d_indian_female_skin',hair='ponytail01',clothes=['male_casualsuit05','mindfront_shoes_biker_boots_female'],brow='eyebrow010'),
 'richa':dict(m=dict(gender=0,age=.48,muscle=.5,weight=.42,proportions=.8,height=.5,cupsize=.45,firmness=.6,race=race(.4,.55,.05)),skin='cutoff3d_indian_female_skin',hair='punkduck_alpha7_long',clothes=['female_sportsuit01','cortu_cargo_pants','mindfront_shoes_biker_boots_female'],brow='eyebrow010'),
 'ghost':dict(m=dict(gender=0,age=.62,muscle=.3,weight=.12,proportions=.6,height=.72,cupsize=.3,firmness=.4,race=race(.35,.6,.05)),skin='onlytheghosts_old_eurasian_female',hair='punkduck_alpha7_long2',clothes=['mindfront_kimono'],brow='eyebrow002'),
 'girl':dict(m=dict(gender=0,age=.17,muscle=.35,weight=.3,proportions=.5,height=.45,cupsize=.0,firmness=.5,race=race(.15,.85,.0)),skin='young_caucasian_female2',hair='long01',clothes=['aethelraed_flapper_dress','toigo_ballet_flats'],brow='eyebrow002'),
 'shadow':dict(m=dict(gender=1,age=.62,muscle=.42,weight=.2,proportions=.7,height=.93,cupsize=.4,firmness=.5,race=race(.1,.9,.0)),skin='old_caucasian_male',hair=None,clothes=['male_elegantsuit01','shoes01'],brow=None),
 'widow':dict(m=dict(gender=0,age=.97,muscle=.35,weight=.3,proportions=.5,height=.5,cupsize=.4,firmness=.4,race=race(.05,.95,.0)),skin='old_caucasian_female',hair='rehmanpolanski_hair_bun_brown',clothes=['female_elegantsuit01','shoes01'],brow='eyebrow002'),
}[who]
base=H.create_human(scale=0.1,macro_detail_dict=C['m'],feet_on_ground=True)
H.set_character_skin(asset('skins',C['skin'],'.mhmat'),base,skin_type='GAMEENGINE')
rig=H.add_builtin_rig(base,'mixamo')
def add(kind,name,t):
    o=H.add_mhclo_asset(asset(kind,name),base,asset_type=t,subdiv_levels=0,material_type='MAKESKIN'); o['part']=name; o['kind']=t; return o
add('eyes','high-poly','Eyes')
add('teeth','teeth_base','Teeth')
if C['brow']: add('eyebrows',C['brow'],'Eyebrows'); add('eyelashes','eyelashes02','Eyelashes')
if C['hair']: add('hair',C['hair'],'Hair')
for c in C['clothes']: add('clothes',c,'Clothes')
base['part']='body'; base['kind']='Body'
bpy.context.view_layer.update()
for o in bpy.data.objects:
    if o.type=='MESH': print('OBJ',o.name,o.get('kind'),o.get('part'),len(o.data.polygons),[m.name for m in o.data.materials],[m.type for m in o.modifiers],[n.image.name for m in o.data.materials if m and m.use_nodes for n in m.node_tree.nodes if n.type=='TEX_IMAGE' and n.image])
bpy.ops.wm.save_as_mainfile(filepath=f'{S}/chars/{who}_raw.blend')
