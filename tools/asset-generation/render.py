import bpy,sys,math,mathutils
a=sys.argv[sys.argv.index('--')+1:]; out=a[0]; views=a[1:] or ['front','face']
sc=bpy.context.scene
try: sc.render.engine='BLENDER_EEVEE'
except Exception: sc.render.engine='BLENDER_EEVEE_NEXT'
sc.eevee.taa_render_samples=8; sc.view_settings.view_transform='AgX'
w=sc.world or bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True
bg=[n for n in w.node_tree.nodes if n.type=='BACKGROUND']
if bg: bg[0].inputs[0].default_value=(.22,.24,.28,1); bg[0].inputs[1].default_value=.7
def light(l,e,s):
    d=bpy.data.lights.new('l','AREA'); d.energy=e; d.size=s; o=bpy.data.objects.new('l',d); o.location=l; sc.collection.objects.link(o)
    o.rotation_euler=(mathutils.Vector((0,0,1.2))-o.location).to_track_quat('-Z','Y').to_euler()
light((1.6,-2.4,2.6),130,1); light((-2,1.5,2.4),90,1)
top=max((o.matrix_world@mathutils.Vector(c)).z for o in bpy.data.objects if o.type=='MESH' and not o.hide_render for c in o.bound_box)
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera=cam
V={'front':((.5,-4.2,1.2),(0,0,.86),50,(420,760)),'back':((-1.6,3.8,1.4),(0,0,.86),50,(420,760)),'face':((.22,-1.0,top-.12),(0,0,top-.14),62,(560,760))}
for v in views:
    l,t,f,r=V[v]; cam.location=l; cam.data.lens=f; cam.rotation_euler=(mathutils.Vector(t)-cam.location).to_track_quat('-Z','Y').to_euler()
    sc.render.resolution_x,sc.render.resolution_y=r; sc.render.filepath=f'{out}_{v}.png'; bpy.ops.render.render(write_still=True)
