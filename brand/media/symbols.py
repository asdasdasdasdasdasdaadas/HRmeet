# Blender 4.3 • hr:meet 
import bpy as b, math, os
from mathutils import Vector
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene
s.render.engine='CYCLES';s.cycles.samples=22;s.cycles.use_denoising=False;s.render.film_transparent=True
s.render.resolution_x=400;s.render.resolution_y=400;s.render.resolution_percentage=100
s.world=b.data.worlds.new("Sky");s.world.color=(0.6,0.64,0.7)
s.view_settings.view_transform='Khronos PBR Neutral'
b.ops.object.camera_add(location=(0,0,15));s.camera=b.context.object;s.camera.data.type='ORTHO';s.camera.data.ortho_scale=5.1
def mat(n,c,metal=0,rough=.32):
 m=b.data.materials.new(n);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF')
 for k,v in [('Base Color',(*c,1)),('Roughness',rough),('Metallic',metal),('Coat Weight',.23),('Coat Roughness',.21)]:p.inputs[k].default_value=v
 return m
ink=mat("Graphite",(.015,.018,.024),.55,.21)
chrome=mat("Steel",(.38,.4,.44),.96,.14)
paper=mat("Ice",(.86,.88,.92))
lime=mat("Lime",(.61,.91,.018),.18)
lilac=mat("Iris",(.40,.27,.92),.08)
orange=mat("Mandarin",(1,.27,.05),.06)
def soft(o,m,r):
 o.data.materials.append(m)
 if r:
  mod=o.modifiers.new('radius','BEVEL');mod.width=r;mod.segments=9
  mod=o.modifiers.new('normal','WEIGHTED_NORMAL');mod.keep_sharp=True
 for p in o.data.polygons:p.use_smooth=True
 o.parent=root
 return o
def slab(x,y,z,w,h,d,m,r=.1,angle=0):
 b.ops.mesh.primitive_cube_add(size=1,location=(x,y,z));o=b.context.object;o.scale=(w,h,d);b.ops.object.transform_apply(location=False,rotation=False,scale=True)
 o.rotation_euler.z=angle
 return soft(o,m,r)
def dot(x,y,z,r,m):
 b.ops.mesh.primitive_uv_sphere_add(radius=r,location=(x,y,z),segments=40,ring_count=24);o=b.context.object;o.scale.z=.55;return soft(o,m,0)
def light(x,y,z,energy,w,h):
 b.ops.object.light_add(type='AREA',location=(x,y,z));o=b.context.object;o.rotation_euler=Vector((-x,-y,-z)).to_track_quat('-Z','Y').to_euler()
 o.data.shape='RECTANGLE';o.data.size=w;o.data.size_y=h;o.data.energy=energy
light(-4,5,6,550,6,3)
light(5,2,2,310,5,1.3)
light(0,-5,1,100,6,1)
light(-2,1,-4,350,8,2)
for i,n in enumerate(['resume','dialogue','work']):
 root=b.data.objects.new(n,None);s.collection.objects.link(root)
 root.rotation_euler=[(.26,-.37,.19),(.17,.33,-.12),(.39,-.43,.14)][i]
 if i==0:
  slab(.09,.08,-.28,2.85,3.54,.34,ink,.16,-.26)
  slab(-.09,-.02,.08,2.89,3.58,.38,lime,.18)
  dot(-.68,.78,.28,.32,ink)
  slab(-.68,.27,.31,.98,.31,.19,ink,.094)
  for y in [.86,.48]:slab(.56,y,.286,.87,.115,.1,ink,.047)
  for y,w in [(-.39,2.14),(-.81,2.14),(-1.23,1.32)]:slab(-1.17+w/2,y,.29,w,.15,.13,ink,.062)
 if i==1:
  slab(.34,.44,-.44,3.39,2.45,.88,ink,.42,.18)
  slab(1.38,-.55,-.45,.54,1,.46,ink,.18,.52)
  slab(-.27,-.28,.45,3.42,2.51,.99,lilac,.48)
  slab(-1.13,-1.47,.45,.69,1.09,.49,lilac,.21,-.54)
  for x in [-1.04,-.27,.50]:dot(x,-.29,.94,.226,paper)
 if i==2:
  slab(0,1.36,-.06,1.59,.32,.4,ink,.14)
  for x in [-.63,.63]:slab(x,1.04,-.06,.33,.79,.39,ink,.145)
  slab(0,-.34,0,3.81,2.68,1.12,orange,.39)
  slab(0,.27,.41,3.81,1.44,.65,orange,.28)
  for x in [-1.13,1.13]:
   slab(x,-.42,.67,.41,.69,.19,ink,.09)
   slab(x,-.53,.78,.27,.24,.14,chrome,.067)
 s.render.filepath=os.path.join(os.getcwd(),'brand/media/'+n+'.png')
 b.ops.render.render(write_still=True)
 for obj in list(s.objects):
  if obj.parent==root:b.data.objects.remove(obj,do_unlink=True)
