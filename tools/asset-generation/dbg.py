import bpy
r=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]
print('DBG rig',r.matrix_world.to_scale(),r.matrix_world.translation)
for n in('Hips','Neck','Head','HeadTop_End','LeftLeg'):
    b=r.data.bones.get('mixamorig:'+n); print('DBG',n,b and (r.matrix_world@b.head_local)[:])
for o in bpy.data.objects:
    if o.type=='MESH':
        z=[(o.matrix_world@v.co) for v in o.data.vertices]
        if z: print('DBG',o.name,o.get('part'),len(z),'z',round(min(v.z for v in z),3),round(max(v.z for v in z),3),'y',round(min(v.y for v in z),3),round(max(v.y for v in z),3),o.matrix_world.to_scale()[0])
