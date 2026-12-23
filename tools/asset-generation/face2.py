import bpy,sys,os,mathutils
who=sys.argv[sys.argv.index('--')+1]; S=os.environ.get('ASSET_WORK') or os.path.join(os.path.dirname(os.path.abspath(__file__)),'work')
sc=bpy.context.scene; sc.render.engine='BLENDER_EEVEE'; sc.render.resolution_x=240; sc.render.resolution_y=300
rig=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]; h=rig.matrix_world@rig.data.bones['mixamorig:Head'].head_local
for o in [o for o in bpy.data.objects if o.type in('CAMERA','LIGHT')]: bpy.data.objects.remove(o)
c=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera=c; c.data.lens=70; c.location=h+mathutils.Vector((.12,-.95,.08)); d=(h+mathutils.Vector((0,0,.07)))-c.location; c.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
l=bpy.data.objects.new('l',bpy.data.lights.new('l','AREA')); l.data.energy=25; l.data.size=1; l.location=h+mathutils.Vector((.7,-1.2,.6)); l.rotation_euler=((h-l.location).to_track_quat('-Z','Y')).to_euler(); sc.collection.objects.link(l)
for k in sys.argv[-1].split(',') if ',' in sys.argv[-1] else ['basis','blink','scream','fear','sad','smile','rage','jaw']:
    for o in bpy.data.objects:
        if o.type=='MESH' and o.data.shape_keys:
            for b in o.data.shape_keys.key_blocks[1:]: b.value=1 if b.name==k else 0
    sc.render.filepath=f'{S}/chars/g_{who}_{k}.png'; bpy.ops.render.render(write_still=True)
