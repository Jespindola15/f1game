# Rocketbox (FBX) -> un GLB de animaciones compartidas + un GLB liviano por persona.
import bpy,sys,os,glob,json
SRC,OUT=sys.argv[1],sys.argv[2];os.makedirs(OUT,exist_ok=True)
def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
CLIPS=dict(clap='static/m_claphands_01',cheer='static/m_cheer_01',cheer2='static/m_cheer_03',wave='static/m_wave_01',talk='static/m_gestic_talk_neutral_02',idle='static/m_idle_neutral_01',look='static/m_idle_look_around_01',work='static/m_work_mid',crouch='static/m_crouch_idle',note='static/m_documents_check',phone='static/m_cell_phone_talk_01',walk='xy/m_walk_neutral')
PEOPLE=sys.argv[3].split(',')
def arm():return next(o for o in bpy.data.objects if o.type=='ARMATURE')
if 'clips' in sys.argv[4:]:
    clear();acts={}
    for k,f in CLIPS.items():
        before=set(bpy.data.actions);ob=set(bpy.data.objects)
        bpy.ops.import_scene.fbx(filepath=f'{SRC}/Animations/all_animations_max_motextr_{f}.max.fbx',use_anim=True,ignore_leaf_bones=False)
        new=[a for a in bpy.data.actions if a not in before]
        a=next(a for a in new if a.name.split('|')[0].split('.')[0]=='Bip01');a.name=k;a.use_fake_user=True
        print(k,a.frame_range[:],bpy.context.scene.render.fps,len(new))
        acts[k]=a
        news=[o for o in bpy.data.objects if o not in ob]
        if k!='clap':
            for o in news:bpy.data.objects.remove(o)
    A=arm()
    for o in list(bpy.data.objects):
        if o is not A:bpy.data.objects.remove(o)
    A.animation_data_clear();A.animation_data_create()
    for k,a in acts.items():
        t=A.animation_data.nla_tracks.new();t.name=k;s=t.strips.new(k,1,a);s.name=k
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/_clips.glb',export_format='GLB',export_animation_mode='NLA_TRACKS',export_anim_slide_to_zero=True,export_optimize_animation_size=True,export_frame_step=3,export_force_sampling=True)
for p in PEOPLE:
    clear();d=glob.glob(f'{SRC}/Avatars/*/{p}')[0]
    bpy.ops.import_scene.fbx(filepath=f'{d}/Export/{p}.fbx',use_anim=False,ignore_leaf_bones=False)
    ms=[o for o in bpy.data.objects if o.type=='MESH'];print(p,[(o.name,len(o.data.polygons),[m.name for m in o.data.materials]) for o in ms])
    tex={os.path.basename(f).lower():f for f in glob.glob(d+'/Textures/*_color.tga')}
    # El objeto más detallado es el de alta resolución; el resto son LOD del paquete.
    ms.sort(key=lambda o:-len(o.data.polygons))
    for m in bpy.data.materials:
        m.use_nodes=True;nt=m.node_tree;nt.nodes.clear();b=nt.nodes.new('ShaderNodeBsdfPrincipled');o=nt.nodes.new('ShaderNodeOutputMaterial');nt.links.new(b.outputs[0],o.inputs[0]);b.inputs['Roughness'].default_value=.82
        part=next((x for x in ('head','body','opacity','helmet','tools','mask','tank') if x in m.name.lower()),None)
        f=next((v for k,v in tex.items() if part and part in k),None)
        if not f:f=next(iter(tex.values()))
        t=nt.nodes.new('ShaderNodeTexImage');im=bpy.data.images.load(f,check_existing=True)
        cap=256 if part in('opacity','tools') else 512
        if im.size[0]>cap:im.scale(cap,cap)
        t.image=im;nt.links.new(t.outputs[0],b.inputs['Base Color'])
        if part=='opacity':nt.links.new(t.outputs[1],b.inputs['Alpha']);m.blend_method='CLIP' if hasattr(m,'blend_method') else None
    json.dump([],open('/dev/null','w'))
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{p}.glb',export_format='GLB',export_animations=False,export_image_format='JPEG' if False else 'AUTO',export_all_influences=False)
