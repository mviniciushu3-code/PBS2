# Solrock dourado+preto e Lunatone dourado+branco, a partir do sprite (PokeSprite 68x56) e do HOME
import numpy as np
from PIL import Image
S='/tmp/claude-0/s/235177632521/scratchpad/'
DEX=dict(solrock=338,lunatone=337); sheet=Image.open(S+'sheet.png').convert('RGBA')
def cell(n): i=DEX[n]; X=i%12*40; Y=i//12*30; c=sheet.crop((X,Y,X+40,Y+30)); return c.crop(c.getbbox())
def duo(im,stops):
    a=np.array(im).astype(float); l=(a[...,:3]@[.3,.59,.11])/255; al=a[...,3:]; v=l[a[...,3]>120]; lo,hi=np.percentile(v,[3,97]); l=np.clip((l-lo)/(hi-lo),0,1)
    p=[s[0] for s in stops]; c=np.array([[int(s[1][i:i+2],16) for i in (1,3,5)] for s in stops],float); o=np.stack([np.interp(l,p,c[:,k]) for k in range(3)],-1); return Image.fromarray(np.concatenate([o,al],-1).round().astype(np.uint8),'RGBA')
SOL=[(0,'#0b0804'),(.3,'#0b0804'),(.42,'#8a5c08'),(.62,'#e9ae25'),(1,'#ffd95f')]; LUN=[(0,'#a87408'),(.28,'#d99f1d'),(.45,'#f3c448'),(.62,'#fff3cf'),(1,'#ffffff')]
o=Image.new('RGB',(1000,520),'#15130e'); o.paste(Image.new('RGB',(1000,260),'#fcfaf4'),(0,0))
for k,(n,st) in enumerate((('solrock',SOL),('lunatone',LUN))):
    px=duo(cell(n),st); print(n,px.size); hd=Image.open(S+f'img/w_{n}.png').convert('RGBA'); hd=duo(hd.crop(hd.getbbox()),st); px.save(S+f'img/d_{n}_px.png'); hd.save(S+f'img/d_{n}_hd.png')
    for r in (0,260):
        a=px.resize((px.width*6,px.height*6),0); o.paste(a,(20+k*500,20+r),a); b=hd.resize((160,round(hd.height*160/hd.width))); o.paste(b,(250+k*500,30+r),b); c=px.resize((px.width*2,px.height*2),0); o.paste(c,(420+k*500,20+r),c); d=hd.resize((40,round(hd.height*40/hd.width)),1); o.paste(d,(425+k*500,120+r),d)
o.save(S+'q/duo.png')
