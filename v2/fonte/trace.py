# vetoriza a logo original (560x394): contornos e cores -> logo_trace.json (coordenadas em px da original)
import cv2, numpy as np, json, potrace
from PIL import Image
S='/tmp/claude-0/s/235177632521/scratchpad/'
rgb=np.array(Image.open(S+'q/logo0.webp').convert('RGB')).astype(np.float32); K=8
up=cv2.resize(rgb,None,fx=K,fy=K,interpolation=cv2.INTER_CUBIC); up=cv2.GaussianBlur(up,(0,0),2.2)
lum=up@np.array([.35,.5,.15],np.float32)
def paths(mask,alpha=1.0,opt=.6):
    bm=potrace.Bitmap(mask.astype(bool)); pl=bm.trace(turdsize=60,alphamax=alpha,opticurve=True,opttolerance=opt); out=[]
    P=lambda p:[p.x/K,p.y/K]
    for c in pl:
        segs=[]; 
        for s in c.segments: segs.append(['L',P(s.c),P(s.end_point)] if s.is_corner else ['C',P(s.c1),P(s.c2),P(s.end_point)])
        o=dict(start=P(c.start_point),segs=segs); q=[o['start']]+[g[-1] for g in segs]; xs=[v[0] for v in q]
        if max(xs)-min(xs)<540: out.append(o)   # sem a moldura da imagem
    return out
# faces das letras: claro, dentro da area das letras
m=(lum>128).astype(np.uint8); m[:int(107*K)]=0; m[int(248*K):]=0
n,lab,st,cen=cv2.connectedComponentsWithStats(m,connectivity=4)
big=[(i,[round(v/K,1) for v in st[i][:4]],int(st[i][4]/K/K),[round(v/K,1) for v in cen[i]]) for i in range(1,n) if st[i][4]>300*K*K/4]
for b in big: print(b)
np.save(S+'q/lab.npy',lab.astype(np.int16))
cv2.imwrite(S+'q/lab.png',cv2.resize((lab%7*36).astype(np.uint8),None,fx=.25,fy=.25,interpolation=cv2.INTER_AREA))
from shapely.geometry import Polygon
from shapely.ops import unary_union
ids=dict(P1=6,P2=10,B1=4,B2=9,S1=5,S2=8); J=dict(faces={},ramps={},body=[],text=[])
def flat(c,n=14):
    pts=[c['start']]
    for s in c['segs']:
        if s[0]=='L': pts+=[s[1],s[2]]
        else:
            a=np.array(pts[-1]);b,cc,d=map(np.array,s[1:])
            for t in np.linspace(0,1,n+1)[1:]: pts.append(list((1-t)**3*a+3*(1-t)**2*t*b+3*(1-t)*t*t*cc+t**3*d))
    return pts
def ramp(mask,n=9):
    e=cv2.erode(mask.astype(np.uint8),np.ones((17,17),np.uint8))>0; ys=np.where(e.any(1))[0]; y0,y1=ys[0],ys[-1]; R=[]
    for t in np.linspace(0,1,n):
        y=int(y0+t*(y1-y0)); a=max(y0,y-10); b=min(y1,y+10)+1; px=up[a:b][e[a:b]]; R.append([float(t),[float(v)/255 for v in np.clip(np.median(px,0),0,255)]])
    return dict(y0=y0/K,y1=y1/K,stops=R)
polys=[]
for k,i in ids.items():
    M=lab==i; p=paths(M,alpha=.9); J['faces'][k]=p; J['ramps'][k]=ramp(M); polys+= [Polygon(flat(c)).buffer(0) for c in p[:1]]
M=lab==7; J['ramps']['badge']=ramp(M,5); ys,xs=np.where(M); J['badge']=[float(xs.mean()/K),float(ys.mean()/K),float(np.sqrt(M.sum()/np.pi)/K)]
# furo do botao no B: raio do anel preto
up_b=lab==4; lo_b=lab==9; cx,cy=J['badge'][:2]; ang=np.radians(range(0,360)); rs=[]
for a in ang:
    for r in np.arange(8,30,.1):
        x=int((cx+r*np.cos(a))*K);y=int((cy+r*np.sin(a))*K)
        if up_b[y,x] or lo_b[y,x]: rs.append(r);break
J['ring']=float(np.median(rs))
U=unary_union(polys).buffer(5).buffer(-5)   # letras inteiras, com o risco fechado
def ext(g): return [[list(p) for p in q.exterior.coords] for q in (g.geoms if g.geom_type=='MultiPolygon' else [g])]
J['body']=ext(U.buffer(7.2,join_style='mitre',mitre_limit=2.2).simplify(.05)); J['rim']=ext(U.buffer(9.3,join_style='mitre',mitre_limit=2.2).simplify(.05))
t=(lum>95).astype(np.uint8); z=np.zeros_like(t); z[int(269*K):int(297*K),int(44*K):int(513*K)]=1; T=t*z; J['text']=paths(T,alpha=1.0,opt=.4); J['ramps']['text']=ramp(cv2.dilate(T,np.ones((25,25),np.uint8)),3)
r=[];yy=np.where(T.any(1))[0]
for f in (.12,.5,.88): y=int(yy[0]+(yy[-1]-yy[0])*(.2+.8*f)); q=up[y-6:y+6][T[y-6:y+6]>0]; r.append([f,[float(v)/255 for v in np.percentile(q,70,axis=0)]])
J['ramps']['text']=dict(y0=yy[0]/K,y1=yy[-1]/K,stops=r)
def clean(cs):
    g=Polygon()
    for c in sorted(cs,key=lambda c:-abs(Polygon(flat(c)).buffer(0).area)): g=g.symmetric_difference(Polygon(flat(c,18)).buffer(0))
    g=g.buffer(.35).buffer(-.35).simplify(.02); out=[]
    for q in (g.geoms if g.geom_type=='MultiPolygon' else [g]):
        if q.area>1.2: out+= [[list(p) for p in q.exterior.coords]]+[[list(p) for p in h.coords] for h in q.interiors]
    return out
J['facep']={k:clean(v) for k,v in J['faces'].items()}; J['textp']=clean(J['text'])
json.dump(J,open(S+'logo_trace.json','w'))
print('botao',J['badge'],'anel',J['ring']); b=[p for c in J['faces']['B1']+J['faces']['B2'] for p in flat(c)]; xs=[p[0] for p in b]; ys=[p[1] for p in b]; print('B x',min(xs),max(xs),'meio',(min(xs)+max(xs))/2,'y',min(ys),max(ys),'meio',(min(ys)+max(ys))/2)
print('corpo',len(J['body']),'texto',len(J['text'])); h=lambda c:'#%02x%02x%02x'%tuple(int(v*255) for v in c)
for k,v in J['ramps'].items(): print(k,[h(s[1]) for s in v['stops']])
# conferencia: tracado por cima da original
im=cv2.cvtColor(np.clip(up,0,255).astype(np.uint8),cv2.COLOR_RGB2BGR)
for k,p in list(J['faces'].items())+[('t',J['text'])]:
    for c in p: cv2.polylines(im,[(np.array(flat(c))*K).astype(np.int32)],True,(255,60,0),5)
for q in J['body']: cv2.polylines(im,[(np.array(q)*K).astype(np.int32)],True,(80,255,80),5)
cv2.imwrite(S+'q/trace.png',cv2.resize(im[int(90*K):int(320*K)],None,fx=.32,fy=.32,interpolation=cv2.INTER_AREA))
