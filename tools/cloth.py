# Blender -b -P cloth.py -- <name|plain> <out.npy> <grid> <frames>
# A real cloth simulation. "name": a sheet falls over solid letters. "plain": a sheet hangs from a line.
import bpy, sys, math, numpy as np, time
from mathutils import Vector
kind, out, N, F = sys.argv[sys.argv.index('--')+1:]; N=int(N); F=int(F)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.frame_end=F; SIZE=4.0
def grid():
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=N,y_subdivisions=N,size=SIZE); return bpy.context.object
if kind=='name':
    import os; here=os.path.dirname(os.path.abspath(__file__))
    font=bpy.data.fonts.load(here+'/../node_modules/@fontsource-variable/familjen-grotesk/files/familjen-grotesk-latin-wght-normal.woff2')
    for txt,y in (('Moth',-.02),):
        cu=bpy.data.curves.new(txt,'FONT'); cu.body=txt; cu.font=font; cu.size=1.25; cu.align_x='CENTER'; cu.align_y='CENTER'; cu.offset=.02; cu.extrude=.055; cu.bevel_depth=.014; cu.bevel_resolution=2; cu.resolution_u=6; cu.space_character=1.05
        o=bpy.data.objects.new(txt,cu); sc.collection.objects.link(o); o.location=(0,y,.06)
        bpy.context.view_layer.update(); print('SIZE',txt,tuple(round(v,3) for v in o.dimensions))
        bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.convert(target='MESH'); o=bpy.context.object
        r=o.modifiers.new('r','REMESH'); r.mode='VOXEL'; r.voxel_size=.011
        o.modifiers.new('c','COLLISION'); o.collision.thickness_outer=.004; o.collision.cloth_friction=5; o.select_set(False)
    bpy.ops.mesh.primitive_plane_add(size=6); f=bpy.context.object; f.modifiers.new('c','COLLISION'); f.collision.thickness_outer=.006; f.collision.cloth_friction=20
    s=grid(); s.location.z=.15
    import random; random.seed(4)
    for v in s.data.vertices: v.co.z+=.018*math.sin(v.co.x*3.1+v.co.y*1.7)+.014*math.sin(v.co.y*4.3-v.co.x*2.2+1)
else:
    s=grid(); g=s.vertex_groups.new(name='pin')
    for v in s.data.vertices:
        t=v.co.y
        if v.co.y>SIZE/2-.02: g.add([v.index],1,'REPLACE')
        v.co.z=.05*math.sin(v.co.x*5.2)+.03*math.sin(v.co.x*11.3+2)+.015*math.sin(v.co.y*2+v.co.x)
        v.co.x*=.93
c=s.modifiers.new('cloth','CLOTH'); st=c.settings; st.quality=6; st.mass=.25; st.tension_stiffness=18; st.compression_stiffness=18; st.shear_stiffness=6; st.bending_stiffness=.02 if kind=='name' else .08; st.air_damping=2.5; st.shrink_min=-.035 if kind=='name' else -.02
c.collision_settings.collision_quality=3; c.collision_settings.distance_min=.006; c.point_cache.frame_end=F
if kind!='name': st.vertex_group_mass='pin'; sc.gravity=(0,-9.8,0); c.collision_settings.use_collision=False
else: c.collision_settings.use_self_collision=False; st.use_pressure=False; sc.gravity=(0,0,-70)
t=time.time()
for f in range(1,F+1): sc.frame_set(f); bpy.context.evaluated_depsgraph_get(); print('FRAME',f,round(time.time()-t,1),flush=True)
sub=s.modifiers.new('s','SUBSURF'); sub.levels=1
dg=bpy.context.evaluated_depsgraph_get(); ob=s.evaluated_get(dg); from mathutils.bvhtree import BVHTree
me=ob.to_mesh(); vs=[ob.matrix_world@v.co for v in me.vertices]; bv=BVHTree.FromPolygons(vs,[tuple(p.vertices) for p in me.polygons]); R=1024; H=np.zeros((R,R),np.float32); W=3.7
for j in range(R):
    y=(0.5-(j+.5)/R)*W
    for i in range(R):
        h=bv.ray_cast(Vector((((i+.5)/R-.5)*W,y,2)),Vector((0,0,-1)))[0]; H[j,i]=h.z if h else np.nan
np.save(out,H); print('DONE',float(np.nanmin(H)),float(np.nanmax(H)),'holes',int(np.isnan(H).sum()),round(time.time()-t,1))
