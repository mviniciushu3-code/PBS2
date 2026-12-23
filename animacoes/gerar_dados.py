# Gera os dados.js das duas animacoes: python3 gerar_dados.py <esta pasta> (precisa de pillow, numpy e scipy; baixa as artes para raw/)
import os,sys,io,json,base64,colorsys,urllib.request,numpy as np
from PIL import Image
from scipy.optimize import linear_sum_assignment
from concurrent.futures import ThreadPoolExecutor
S=sys.argv[1]; N=384
F=[('Rotom',[('Rotom',479,.80),('Heat',10008,.95),('Wash',10009,.95),('Frost',10010,.95),('Fan',10011,.95),('Mow',10012,.95)]),
('Aegislash',[('Shield',681,1),('Blade',10026,1)]),
('Palafin',[('Zero',964,.80),('Hero',10256,1)]),
('Castform',[('Normal',351,.8),('Sunny',10013,.85),('Rainy',10014,.85),('Snowy',10015,.85)]),
('Giratina',[('Altered',487,1),('Origin',10007,1)]),
('Meloetta',[('Aria',648,.95),('Pirouette',10018,.95)]),
('Wishiwashi',[('Solo',746,.5),('School',10127,1)]),
('Morpeko',[('Full Belly',877,.85),('Hangry',10187,.85)])]
M=[('Froslass',478,10285),('Charizard Y',6,10035),('Charizard X',6,10034),('Raichu X',26,10304),('Raichu Y',26,10305),('Garchomp',445,10058),('Lucario',448,10059),('Gardevoir',282,10051),('Gengar',94,10038)]
os.makedirs(f'{S}/raw',exist_ok=True)
ids={i for _,f in F for _,i,_ in f}|{i for _,a,b in M for i in(a,b)}
def get(i):
    p=f'{S}/raw/{i}.png'
    if not os.path.exists(p):
        d=urllib.request.urlopen(f'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/home/{i}.png').read(); open(p,'wb').write(d)
with ThreadPoolExecutor(8) as ex: list(ex.map(get,ids))
def prep(i,sc):
    im=Image.open(f'{S}/raw/{i}.png').convert('RGBA'); im=im.crop(im.getchannel('A').point(lambda v:255*(v>20)).getbbox())
    k=N*.86*sc/max(im.size); im=im.resize((max(1,round(im.width*k)),max(1,round(im.height*k))),Image.LANCZOS)
    c=Image.new('RGBA',(N,N)); c.paste(im,((N-im.width)//2,round(N*.94)-im.height)); return c
def uri(im):
    b=io.BytesIO(); im.save(b,'WEBP',quality=86,alpha_quality=90,method=6); return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
G=25
def pts(im,n,seed):   # amostragem quase uniforme da silhueta
    a=np.asarray(im).astype(float); ys,xs=np.nonzero(a[...,3]>128); r=np.random.default_rng(seed); st=np.sqrt(len(xs)/n); m={}
    for k in r.permutation(len(xs)): m.setdefault((int(xs[k]/st),int(ys[k]/st)),k)
    k=np.array(list(m.values())); k=k[r.permutation(len(k))[:n]]
    return np.c_[xs[k],ys[k]]/N, a[ys[k],xs[k],:3]/255
def sm(at,p,d,s):
    w=np.exp(-((at[:,None]-p[None])**2).sum(-1)/(2*s*s))+1e-12; return w@d/w.sum(1,keepdims=True)
gx,gy=np.meshgrid(np.linspace(0,1,G),np.linspace(0,1,G)); grid=np.c_[gx.ravel(),gy.ravel()]
def field(A,B):       # deslocamento suave que leva a silhueta A ate a B
    p,cp=pts(A,620,1); q,cq=pts(B,620,2); n=min(len(p),len(q)); p,cp,q,cq=p[:n],cp[:n],q[:n],cq[:n]
    lo,hi=p.min(0),p.max(0); l2,h2=q.min(0),q.max(0); aff=lambda x:(x-lo)/(hi-lo)*(h2-l2)+l2
    off=np.zeros_like(p); go=np.zeros_like(grid)
    for s,lam in((.11,.10),(.08,.05),(.06,.03),(.045,.02)):
        cur=aff(p)+off; C=((cur[:,None]-q[None])**2).sum(-1)+lam*((cp[:,None]-cq[None])**2).sum(-1)
        i,j=linear_sum_assignment(C); res=np.zeros_like(p); res[i]=q[j]-cur[i]
        go+=sm(grid,p,res,s); off+=sm(p,p,res,s)
    g=np.clip(grid,lo-.06,hi+.06); return (np.clip(aff(g)-g+go,-.99,.99)*127).round().astype(np.int8)
b64=lambda a:base64.b64encode(a.tobytes()).decode()
def accent(im):       # cor saturada predominante
    a=np.asarray(im).astype(float).reshape(-1,4); a=a[a[:,3]>200][::7,:3]/255; s=a.max(1)-a.min(1)
    h=(np.array([colorsys.rgb_to_hsv(*c)[0] for c in a])*18).astype(int); k=np.bincount(h,weights=s**2,minlength=19).argmax()
    m=h==k; c=a[m][s[m]>=np.quantile(s[m],.6)].mean(0); return '#%02x%02x%02x'%tuple((c/c.max()*.95*255).astype(int))
COR={10008:'#ff5a3c',10010:'#a99cf0',10011:'#ffd23f',10012:'#7ed63a',681:'#c98be6',10026:'#f2dc6a',351:'#cfcbe8',487:'#e23a4e',10007:'#f2cc22',648:'#8fe08a',10285:'#8fd8ff',10034:'#25a7f7',10058:'#f2553e'}
cor=lambda i,im:COR.get(i) or accent(im)
allim=[]; out=[]; mo=[]
for name,fs in F:
    ims=[prep(i,s) for _,i,s in fs]; allim+=ims; R=range(len(ims))
    out.append(dict(name=name,forms=[dict(name=f[0],color=cor(f[1],im),img=uri(im)) for f,im in zip(fs,ims)],fields={f'{a}-{b}':b64(field(ims[a],ims[b])) for a in R for b in R if a!=b}))
for name,a,b in M:
    A,B=prep(a,.88),prep(b,1); allim+=[A,B]
    mo.append(dict(name=name,forms=[dict(name='Base',color=cor(a,A),img=uri(A)),dict(name='Mega',color=cor(b,B),img=uri(B))],fields={'0-1':b64(field(A,B)),'1-0':b64(field(B,A))}))
for d,o in(("transicao-formas",out),("mega-evolucao",mo)): open(f'{S}/{d}/dados.js','w').write('window.DADOS = [\n'+',\n'.join(map(json.dumps,o))+'\n];\n')
