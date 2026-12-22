import bpy as b, math
from mathutils import Vector
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene
s.render.engine='CYCLES';s.cycles.samples=14;s.cycles.use_denoising=False;s.render.film_transparent=True
s.render.resolution_x=1500;s.render.resolution_y=630;s.render.resolution_percentage=100
s.render.filepath='//trajectory.png'
s.world=b.data.worlds.new("Sky");s.world.color=(0.24,0.25,0.28)
b.ops.object.camera_add(location=(0,0,15));s.camera=b.context.object;s.camera.data.type='ORTHO';s.camera.data.ortho_scale=12
m=b.data.materials.new('Obsidian');m.use_nodes=True
p=m.node_tree.nodes.get('Principled BSDF')
for k,v in [('Base Color',(0.026,0.03,0.038,1)),('Roughness',.19),('Metallic',.73),('Coat Weight',.6),('Coat Roughness',.16)]:p.inputs[k].default_value=v
def tube(points,r=.365):
 c=b.data.curves.new('t','CURVE');c.dimensions='3D';c.resolution_u=50;c.bevel_depth=r;c.bevel_resolution=10
 sp=c.splines.new('BEZIER');sp.bezier_points.add(len(points)-1)
 for pt,xyz in zip(sp.bezier_points,points):
  pt.co=xyz;pt.handle_left_type='AUTO';pt.handle_right_type='AUTO'
 o=b.data.objects.new('flow',c);s.collection.objects.link(o);o.data.materials.append(m)
 for xyz in (points[0],points[-1]):
  b.ops.mesh.primitive_uv_sphere_add(radius=r,location=xyz,segments=64,ring_count=32);b.context.object.data.materials.append(m);b.ops.object.shade_smooth()
tube([(-6.3,-2.8,-1),(-4,-1.7,-.85),(-1.3,-1.2,-.7),(.35,.52,-.65),(-.38,1.56,-.1),(-1.65,.53,.55),(-.93,-1.14,.91),(1.2,-1.44,.78),(4.94,1.63,.65)])
tube([(2.63,1.25,.65),(4.97,1.72,.65),(5.16,-.6,.65)])
def light(x,y,z,energy,w,h,color=(1,1,1)):
 b.ops.object.light_add(type='AREA',location=(x,y,z));o=b.context.object;o.rotation_euler=Vector((-x,-y,-z)).to_track_quat('-Z','Y').to_euler()
 o.data.shape='RECTANGLE';o.data.size=w;o.data.size_y=h;o.data.energy=energy;o.data.color=color
light(-2,4,4,1100,14,1.1)
light(1,-5,-.4,1550,13,2,(.71,1,.1))
light(6,1,1,700,7,.6)
light(-6,-1,1,700,7,.5)
light(-2,1,-2,1200,12,2)
b.ops.render.render(write_still=True)
