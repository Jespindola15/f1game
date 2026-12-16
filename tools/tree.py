import bpy,os
from mathutils import Vector
s=bpy.context.scene
for ob in s.objects:ob.hide_render=ob.name!='tree_small_02_LOD1'
tree=bpy.data.objects['tree_small_02_LOD1'];tree.hide_render=False
for col in tree.users_collection:col.hide_render=False
for image in bpy.data.images:
 if image.source=='FILE':
  image.filepath=os.path.abspath('../input/textures/'+os.path.basename(image.filepath));image.reload()
bpy.ops.object.camera_add(location=(10,3,2.28))
cam=bpy.context.object;cam.rotation_euler=(Vector((0,0,2.28))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type='ORTHO';cam.data.ortho_scale=4.9;s.camera=cam
s.world=bpy.data.worlds.new('ambient');s.world.color=(.72,.81,.92)
bpy.ops.object.light_add(type='SUN',rotation=(.3,.5,.4));bpy.context.object.data.energy=3.4
s.render.engine='CYCLES';s.cycles.samples=4;s.cycles.use_denoising=False;s.render.film_transparent=True
s.render.resolution_x=s.render.resolution_y=768;s.render.resolution_percentage=100
s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGBA';s.render.filepath='/tmp/tree.png'
bpy.ops.render.render(write_still=True)
