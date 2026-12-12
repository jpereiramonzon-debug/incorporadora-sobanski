import bpy, sys, json, time, os
a=sys.argv[sys.argv.index('--')+1:]; RES=int(a[0]); SPP=int(a[1]); OUT=a[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='plain.glb')
names=[t[0] for t in json.load(open('targets.json'))]
objs=[o for o in bpy.data.objects if o.type=='MESH']
print('meshobjs',len(objs))
T=[bpy.data.objects[n] for n in names if n in bpy.data.objects]
print('targets',len(T),[o.name for o in T])
for o in bpy.data.objects:
    if o.type in ('LIGHT','CAMERA'): bpy.data.objects.remove(o)
# o gramado do lote não escurece as paredes: ele corta a base em diagonal e, na resolução da
# textura, a linha vira escadinha de blocos (a sombra em tempo real cuida do contato com o chão)
NOOCC={'_00_-_GRAMA_02','Grass_Dark_Green'}
for o in [o for o in bpy.data.objects if o.type=='MESH']:
    if any(m and m.name.split('.')[0] in NOOCC for m in o.data.materials): o.hide_render=True; print('sem oclusao',o.name)
bpy.ops.object.select_all(action='DESELECT')
for o in T:
    if o.data.users>1: o.data=o.data.copy()
    o.data.uv_layers.new(name='lm'); o.data.uv_layers['lm'].active=True
    o.select_set(True)
bpy.context.view_layer.objects.active=T[0]
t=time.time()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.0, area_weight=0.0, scale_to_bounds=False)
bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.average_islands_scale()
bpy.ops.uv.pack_islands(rotate=True, margin=0.003)
bpy.ops.object.mode_set(mode='OBJECT'); print('UV',round(time.time()-t,1))
img=bpy.data.images.new('ao',RES,RES,alpha=False); img.generated_color=(1,1,1,1)
for o in T:
    for m in o.data.materials:
        if not m.use_nodes: m.use_nodes=True
        n=m.node_tree.nodes.new('ShaderNodeTexImage'); n.image=img; m.node_tree.nodes.active=n
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=SPP; sc.cycles.use_adaptive_sampling=False
w=bpy.data.worlds.new('w'); sc.world=w; w.light_settings.distance=float(os.environ.get('AOD','2.5'))
sc.render.bake.margin=6; sc.render.bake.use_clear=True
t=time.time(); bpy.ops.object.bake(type='AO'); print('BAKE',round(time.time()-t,1))
img.filepath_raw=OUT+'.png'; img.file_format='PNG'; img.save()
bpy.ops.object.select_all(action='DESELECT')
for o in T: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT+'.glb', use_selection=True, export_format='GLB', export_texcoords=True, export_normals=True, export_materials='NONE', export_apply=False, export_yup=True)
print('DONE')
if os.environ.get('VIEW'):
    exec(open('view.py').read()); view(img, OUT+'-view.png', az=float(os.environ.get('VAZ','-0.72')))
