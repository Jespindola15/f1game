import bpy,glob,os
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
for pattern in ['*w11.glb','*tyres*.glb']:
 bpy.ops.import_scene.gltf(filepath=os.path.abspath(glob.glob('../input/'+pattern)[0]))
for o in list(bpy.context.scene.objects):
 if o.type!='MESH':continue
 if not ('wheel_lp' in o.name or o.name in ['Object_4','Object_5','Object_6','Object_7','Object_8']):bpy.data.objects.remove(o,do_unlink=True);continue
 mat=o.matrix_world.copy();o.parent=None;o.matrix_world=mat
 print('MODEL',o.name, [list(round(x,4)for x in mat@Vector(c))for c in o.bound_box[:2]])
 o.select_set(True);bpy.context.view_layer.objects.active=o
 if len(o.data.polygons)>12000:
  mod=o.modifiers.new('LOD','DECIMATE');mod.ratio=.31 if 'wheel' in o.name else .18
  bpy.ops.object.modifier_apply(modifier=mod.name)
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.context.scene.objects:
 if o.type=='MESH':o.select_set(True)
for im in bpy.data.images:
 if im.size[0]>1024:im.scale(1024,1024)
bpy.ops.export_scene.gltf(filepath='/tmp/components.glb',use_selection=True,export_image_format='JPEG',export_jpeg_quality=86,export_apply=True)
