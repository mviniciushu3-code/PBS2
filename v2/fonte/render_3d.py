# Gera os renders 3D da v2 (Blender/Cycles). Uso: python render_3d.py <cena> <saida.png> <escala%> <amostras>
# cenas: logo | logo-mini | hero-dark | hero-light | versus-dark | versus-light
import bpy, sys, math, os
scene_name, out, pct, spp = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
IMG=os.environ['IMG']; FONT=os.environ['FONT']
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene; S.render.engine='CYCLES'; S.cycles.device='CPU'; S.cycles.samples=spp
S.cycles.use_denoising=True; S.cycles.max_bounces=6; S.view_settings.view_transform='Standard'
S.render.resolution_percentage=pct; S.cycles.transparent_max_bounces=16; S.cycles.sample_clamp_indirect=4
W=bpy.data.worlds.new('w'); S.world=W; W.use_nodes=True
def lin(h):
    h=h.lstrip('#'); r=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4 for c in r)+(1,)
def world(stops,strength=1):
    n=W.node_tree.nodes; l=W.node_tree.links; bg=n.get('Background') or n.new('ShaderNodeBackground')
    o=n.get('World Output') or n.new('ShaderNodeOutputWorld'); l.new(bg.outputs[0],o.inputs[0])
    tc=n.new('ShaderNodeTexCoord'); sx=n.new('ShaderNodeSeparateXYZ'); mr=n.new('ShaderNodeMapRange'); cr=n.new('ShaderNodeValToRGB')
    mr.inputs[1].default_value=-1; mr.inputs[2].default_value=1
    l.new(tc.outputs['Generated'],sx.inputs[0]); l.new(sx.outputs[2],mr.inputs[0]); l.new(mr.outputs[0],cr.inputs[0]); l.new(cr.outputs[0],bg.inputs[0])
    e=cr.color_ramp.elements
    while len(e)<len(stops): e.new(.5)
    for el,(p,c) in zip(e,stops): el.position=p; el.color=lin(c)
    bg.inputs[1].default_value=strength
def mat(name,col,metal=0,rough=.4,emit=0,coat=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value=lin(col); b.inputs['Metallic'].default_value=metal; b.inputs['Roughness'].default_value=rough
    b.inputs['Coat Weight'].default_value=coat
    if emit: b.inputs['Emission Color'].default_value=lin(col); b.inputs['Emission Strength'].default_value=emit
    return m
def add(o,m,smooth=True):
    o.data.materials.clear(); o.data.materials.append(m)
    if smooth and o.type=='MESH':
        for p in o.data.polygons: p.use_smooth=True
    return o
def cyl(r,h,loc,m,bev=.04):
    bpy.ops.mesh.primitive_cylinder_add(vertices=160,radius=r,depth=h,location=loc); o=bpy.context.object
    b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=4; b.limit_method='ANGLE'
    add(o,m,False); return o
def torus(R,r,loc,rot,m):
    bpy.ops.mesh.primitive_torus_add(major_radius=R,minor_radius=r,major_segments=220,minor_segments=28,location=loc,rotation=rot); return add(bpy.context.object,m)
def ball(r,loc,m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64,ring_count=32,radius=r,location=loc); return add(bpy.context.object,m)
def light(loc,target,size,power,col='#ffffff',sy=None):
    d=bpy.data.lights.new('a','AREA'); d.energy=power; d.color=lin(col)[:3]; d.size=size
    if sy: d.shape='RECTANGLE'; d.size_y=sy
    o=bpy.data.objects.new('a',d); S.collection.objects.link(o); o.location=loc; aim(o,target); return o
def aim(o,t):
    from mathutils import Vector
    o.rotation_euler=(Vector(t)-Vector(loc_of(o))).to_track_quat('-Z','Y').to_euler()
def loc_of(o): return o.location
def cam(loc,target,lens,rx,ry):
    c=bpy.data.cameras.new('c'); c.lens=lens; o=bpy.data.objects.new('c',c); S.collection.objects.link(o); o.location=loc; aim(o,target); S.camera=o
    S.render.resolution_x=rx; S.render.resolution_y=ry
def poke(file,size,loc,gain=1.0,rot=0,shadow=True):
    """modelo HOME pre-renderizado num plano emissivo: conserva a cor e reflete no piso"""
    bpy.ops.mesh.primitive_plane_add(size=size,location=loc,rotation=(math.radians(90),rot,0)); o=bpy.context.object
    m=bpy.data.materials.new(file); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; n.clear()
    t=n.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(os.path.join(IMG,file)); t.interpolation='Cubic'; t.extension='CLIP'
    e=n.new('ShaderNodeEmission'); e.inputs[1].default_value=gain; tr=n.new('ShaderNodeBsdfTransparent'); mx=n.new('ShaderNodeMixShader'); u=n.new('ShaderNodeOutputMaterial')
    l.new(t.outputs[0],e.inputs[0]); l.new(t.outputs[1],mx.inputs[0]); l.new(tr.outputs[0],mx.inputs[1]); l.new(e.outputs[0],mx.inputs[2]); l.new(mx.outputs[0],u.inputs[0])
    o.data.materials.append(m); o.visible_shadow=False
    return o
def blob(r,loc):
    o=ball(1,loc,mat('sh','#000000')); o.scale=r; o.visible_camera=False; o.visible_glossy=False; return o

GOLD=mat('gold','#f0b93a',1,.2); GOLD2=mat('gold2','#b97f14',1,.3)

def text(body,size,ext,bev,m,loc,shear=0,space=1,font=FONT,off=0,tilt=0):
    f=bpy.data.fonts.load(font,check_existing=True); c=bpy.data.curves.new(body,'FONT'); c.body=body; c.font=f; c.size=size; c.extrude=ext; c.bevel_depth=bev; c.bevel_resolution=4
    c.space_character=space; c.shear=shear; c.offset=off; c.align_x='CENTER'; c.align_y='CENTER'; c.materials.append(m)
    o=bpy.data.objects.new(body,c); S.collection.objects.link(o); o.rotation_euler=(math.radians(90),0,tilt); o.location=loc; return o
def prism(pts,y0,y1,m,bev=.03):
    n=len(pts); v=[(x,y0,z) for x,z in pts]+[(x,y1,z) for x,z in pts]
    fs=[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)]
    me=bpy.data.meshes.new('p'); me.from_pydata(v,[],fs); me.update(); o=bpy.data.objects.new('p',me); S.collection.objects.link(o); me.materials.append(m)
    bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(False)
    if bev: b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=3
    return o
if scene_name.startswith('logo'):
    # logo 3D sobre o tracado vetorial da logo original (logo_trace.json): 75 px = 1 unidade
    import json
    J=json.load(open(os.environ['TRACE'])); mini=scene_name=='logo-mini'; S.render.film_transparent=True
    X=lambda p:((p[0]-280)/75,(197-p[1])/75); Z=lambda y:(197-y)/75
    world([(0,'#2a1c06'),(.42,'#8a6114'),(.5,'#fff4cf'),(.58,'#c9962f'),(1,'#fff8e2')],.8)
    def N(m): return m.node_tree.nodes, m.node_tree.links
    def ramp_front(name,R,emit,edge='#ffd257',flat=False):
        """frente = degrade medido na original; quina e lateral = metal dourado"""
        m=bpy.data.materials.new(name); m.use_nodes=True; n,l=N(m); n.clear(); g=n.new('ShaderNodeNewGeometry'); sp=n.new('ShaderNodeSeparateXYZ'); l.new(g.outputs['Position'],sp.inputs[0])
        mr=n.new('ShaderNodeMapRange'); mr.inputs[1].default_value=Z(R['y0']); mr.inputs[2].default_value=Z(R['y1']); l.new(sp.outputs[2],mr.inputs[0]); cr=n.new('ShaderNodeValToRGB'); l.new(mr.outputs[0],cr.inputs[0]); e=cr.color_ramp.elements; st=[(t,c) for t,c in R['stops'] if t<1 or len(R['stops'])<5]
        while len(e)<len(st): e.new(.5)
        L=lambda v:v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4
        for el,(t,c) in zip(e,st): el.position=t; el.color=tuple(L(v) for v in c)+(1,)
        f=n.new('ShaderNodeBsdfPrincipled'); dk=n.new('ShaderNodeVectorMath'); dk.operation='SCALE'; dk.inputs['Scale'].default_value=.16; l.new(cr.outputs[0],dk.inputs[0]); l.new(dk.outputs[0],f.inputs['Base Color']); l.new(cr.outputs[0],f.inputs['Emission Color']); f.inputs['Emission Strength'].default_value=emit; f.inputs['Roughness'].default_value=.38; f.inputs['Specular IOR Level'].default_value=.12
        k=n.new('ShaderNodeBsdfPrincipled'); k.inputs['Base Color'].default_value=lin(edge); k.inputs['Metallic'].default_value=1; k.inputs['Roughness'].default_value=.2; k.inputs['Emission Color'].default_value=lin(edge); k.inputs['Emission Strength'].default_value=.18
        s2=n.new('ShaderNodeSeparateXYZ'); l.new(g.outputs['Normal'],s2.inputs[0]); a=n.new('ShaderNodeMath'); a.operation='ABSOLUTE'; l.new(s2.outputs[1],a.inputs[0]); q=n.new('ShaderNodeMapRange'); q.inputs[1].default_value=.86; q.inputs[2].default_value=.985; l.new(a.outputs[0],q.inputs[0])
        mx=n.new('ShaderNodeMixShader'); o=n.new('ShaderNodeOutputMaterial'); l.new(q.outputs[0],mx.inputs[0]); l.new(k.outputs[0],mx.inputs[1]); l.new(f.outputs[0],mx.inputs[2]); l.new(mx.outputs[0],o.inputs[0]); return m
    def curve(cs,y0,y1,m,bev,name='c',poly=False):
        """contornos (px) -> peca extrudada entre y0 (frente) e y1, com quina arredondada"""
        c=bpy.data.curves.new(name,'CURVE'); c.dimensions='2D'; c.fill_mode='BOTH'; c.extrude=(y1-y0)/2-bev; c.bevel_depth=bev; c.bevel_resolution=5; c.offset=-bev; c.resolution_u=24
        for q in cs:
            if poly:
                P=[X(p) for p in q[:-1]] if q[0]==q[-1] else [X(p) for p in q]; sp=c.splines.new('POLY'); sp.points.add(len(P)-1)
                for t,p in zip(sp.points,P): t.co=(*p,0,1)
            else:
                K=[[q['start'],q['start'],q['start']]]   # [alca entra, ponto, alca sai]
                for g in q['segs']:
                    if g[0]=='L': K.append([g[1],g[1],g[1]]); K.append([g[2],g[2],g[2]])
                    else: K[-1][2]=g[1]; K.append([g[2],g[3],g[3]])
                if abs(K[-1][1][0]-K[0][1][0])+abs(K[-1][1][1]-K[0][1][1])<.01: K[0][0]=K[-1][0]; K.pop()
                sp=c.splines.new('BEZIER'); sp.bezier_points.add(len(K)-1)
                for t,(a,p,b) in zip(sp.bezier_points,K): t.handle_left_type=t.handle_right_type='FREE'; t.co=(*X(p),0); t.handle_left=(*X(a),0); t.handle_right=(*X(b),0)
            sp.use_cyclic_u=True
        c.materials.append(m); o=bpy.data.objects.new(name,c); S.collection.objects.link(o); o.rotation_euler=(math.radians(90),0,0); o.location=(0,(y0+y1)/2,0); return o
    G=mat('G','#ffcb45',1,.2,.42); INK=mat('INK','#060503',0,.42); next(n for n in INK.node_tree.nodes if n.type=='BSDF_PRINCIPLED').inputs['Specular IOR Level'].default_value=.1
    EM=float(os.environ.get('EM','.86'))
    for k,p in J['facep'].items(): curve(p,-.34,.02,ramp_front('F'+k,J['ramps'][k],EM),.035,k,True)
    curve(J['body'],-.13,.75,INK,.03,'body',True); curve(J['rim'],-.02,.10,mat('RIM','#e9ad33',1,.25,.25),.02,'rim',True)
    # botao no centro exato do furo do B
    bx,by,br=J['badge']; cz=X((bx,by)); rr=J['ring']/75; br=br/75
    cyl(rr*.985,.30,(cz[0],-.22,cz[1]),INK,.03).rotation_euler=(math.radians(90),0,0)
    cyl(br,.26,(cz[0],-.32,cz[1]),ramp_front('BT',J['ramps']['badge'],EM),.045).rotation_euler=(math.radians(90),0,0)
    if not mini:
        bc=X((280,196)); m=bpy.data.materials.new('ball'); m.use_nodes=True; n,l=N(m); b=next(x for x in n if x.type=='BSDF_PRINCIPLED'); g=n.new('ShaderNodeNewGeometry'); mp=n.new('ShaderNodeMapping'); t=n.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(os.environ['BALL']); t.extension='EXTEND'
        w=320/75; mp.inputs['Location'].default_value=(-X((120,0))[0]/w,-Z(356)/w,0); mp.inputs['Scale'].default_value=(1/w,1/w,1); cx=n.new('ShaderNodeSeparateXYZ'); cm=n.new('ShaderNodeCombineXYZ'); l.new(g.outputs['Position'],cx.inputs[0]); l.new(cx.outputs[0],cm.inputs[0]); l.new(cx.outputs[2],cm.inputs[1]); l.new(cm.outputs[0],mp.inputs[0]); l.new(mp.outputs[0],t.inputs[0])
        l.new(t.outputs[0],b.inputs['Base Color']); l.new(t.outputs[0],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=.72; b.inputs['Roughness'].default_value=.3; b.inputs['Coat Weight'].default_value=.35
        o=ball(157/75,(bc[0],1.55,bc[1]),m); o.scale=(1,.36,1)
        cyl(168/75,.2,(bc[0],1.75,bc[1]),INK,.02).rotation_euler=(math.radians(90),0,0)
        def ring(r0,r1,y0,y1,m):
            pts=lambda r:[[280+r*math.cos(a*math.pi/180),196+r*math.sin(a*math.pi/180)] for a in range(0,360,2)]; curve([pts(r1),pts(r0)],y0,y1,m,.03,'ring',True).data.resolution_u=1
        ring(165.5,175,1.05,1.75,G); ring(184,189,1.35,1.6,mat('G2','#b98320',1,.3))
        hexa=[[8.3,291],[30,260],[525,260],[546.7,291],[532.7,310],[26,310]]; inner=[[11.6,291],[31.6,263],[523.4,263],[543.2,291],[531,306.8],[27.6,306.8]]
        curve([hexa],-.42,.55,mat('GP','#ffcf4a',1,.2,.12),.03,'plate',True); curve([inner],-.47,-.2,INK,.012,'plate2',True)
        curve(J['textp'],-.56,-.44,ramp_front('TX',J['ramps']['text'],.92),.004,'text',True)
        q=lambda P:[[x/3,y/3+250] for x,y in P]; SG=ramp_front('ST',dict(y0=320,y1=347,stops=[[0,[1,.86,.40]],[1,[.95,.71,.17]]]),.7)
        for P in ([(126,213),(430,213),(453,240),(153,240)],[(188,264),(480,264),(502,289),(214,289)],[(1250,213),(1548,213),(1520,240),(1225,240)],[(1203,264),(1487,264),(1460,289),(1177,289)]): curve([q(P)],-.25,.05,SG,.012,'st',True)
        poke('w_porygon-z-shiny.png',3.05,(3.12,-1.3,1.16)); cam((-1.1,-15,-1.9),(.40,0,-.02),57,2200,1300)
    else:
        poke('w_porygon-z-shiny.png',2.7,(3.12,-1.2,.62)); cam((-1.1,-15,-1.7),(.55,0,.32),64,1500,620)
    light((-4,-8,6),(0,0,0),4,520,'#fff4da'); light((5,-6,-3),(0,0,0),3,140,'#ffcf7a')
else:
    dark=scene_name.endswith('dark')
    if dark:
        world([(0,'#030303'),(.5,'#0b0906'),(.56,'#1b1408'),(1,'#050505')],1)
        floor=mat('floor','#0a0908',0,.16,coat=.4); base=mat('base','#12100c',.2,.28,coat=.6)
    else:
        world([(0,'#efe6d0'),(.5,'#fffefb'),(.6,'#fffaf0'),(1,'#ffffff')],.97)
        floor=mat('floor','#fdfaf3',0,.22,coat=.3); base=mat('base','#fbf8f1',0,.25,coat=.6)
    bpy.ops.mesh.primitive_plane_add(size=120); add(bpy.context.object,floor)
    def podium(x,y,r):
        cyl(r*1.18,.16,(x,y,.08),base); torus(r*1.18,.035,(x,y,.16),(0,0,0),GOLD)
        cyl(r,.24,(x,y,.28),base); torus(r,.045,(x,y,.40),(0,0,0),GOLD); torus(r*.72,.018,(x,y,.405),(0,0,0),GOLD)
    if scene_name.startswith('hero'):
        px=3.9; podium(px,0,1.75)
        torus(2.35,.10,(px,1.5,2.45),(math.radians(90),0,0),GOLD); torus(2.72,.03,(px,1.6,2.45),(math.radians(90),0,0),GOLD)
        if dark:
            # aneis do Umbreon: halo aceso atras dele
            torus(2.05,.035,(px,1.35,2.45),(math.radians(90),0,0),mat('glow','#ffcf4a',0,.4,6))
        else:
            for i in range(24):
                a=i/24*math.tau; R=3.1 if i%2 else 3.25; L=.34 if i%2 else .66
                bpy.ops.mesh.primitive_cone_add(vertices=4,radius1=.11,radius2=0,depth=L,location=(px+math.cos(a)*R,1.6,2.45+math.sin(a)*R),rotation=(0,math.pi/2-a,0)); add(bpy.context.object,GOLD,False)
        for r,l in ((.17,(.9,.6,.17)),(.3,(7.3,1.2,.3)),(.11,(1.5,-1.0,.11)),(.13,(6.5,-1.1,.13)),(.2,(-.4,2.6,.2))): ball(r,l,GOLD)
        f='w_umbreon.png' if dark else 'w_metagross-shiny.png'
        if dark: poke(f,3.7,(px,-.1,2.12)); blob((.95,.6,.3),(px,-.1,.75))
        else: poke(f,4.5,(px,-.1,2.02)); blob((1.7,.8,.35),(px,-.1,.85))
        cam((0,-12.5,2.2),(0,0,1.98),32,2400,780)
    else:
        X=5.0
        for x in (-X,X):
            podium(x,0,1.6); torus(2.2,.085,(x,1.5,2.2),(math.radians(90),0,0),GOLD); torus(2.52,.028,(x,1.6,2.2),(math.radians(90),0,0),GOLD)
        torus(1.92,.03,(-X,1.35,2.2),(math.radians(90),0,0),mat('glow','#ffcf4a',0,.4,6 if dark else 1.2))
        poke('w_umbreon.png',3.3,(-X,-.1,1.93)); blob((.85,.55,.3),(-X,-.1,.72))
        poke('w_metagross-shiny.png',4.0,(X,-.1,1.86)); blob((1.5,.7,.35),(X,-.1,.8))
        for r,l in ((.16,(-2.3,-.6,.16)),(.1,(2.0,-1.2,.1)),(.24,(2.6,1.6,.24)),(.13,(-7.6,-.8,.13)),(.2,(7.8,.6,.2)),(.12,(-1.4,2.4,.12))): ball(r,l,GOLD)
        cam((0,-13.5,2.3),(0,0,1.85),29,2400,640)
    if dark:
        light((-5,-5,8),(2 if scene_name.startswith('hero') else -4,0,0),4,520,'#ffe2a0'); light((8,3,6),(3,0,1),3,420,'#ffbf4d'); light((0,-10,3),(0,0,1),6,90,'#ffffff')
    else:
        light((-6,-6,9),(2,0,0),5,620,'#fff6e2'); light((8,2,7),(3,0,1),4,260,'#ffe0a0')
S.render.image_settings.file_format='PNG'; S.render.image_settings.color_mode='RGBA'; S.render.filepath=os.path.abspath(out)
bpy.ops.render.render(write_still=True)
