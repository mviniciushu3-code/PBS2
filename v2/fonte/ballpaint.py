# pinta a pokebola de tras (mesmas partes e cores da original) em alta: r/ball.png, 320x320 px da original x8
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
S='/tmp/claude-0/s/235177632521/scratchpad/'; K=8; o=Image.open(S+'q/logo0.webp').convert('RGB'); X0,Y0=120,36
g=lambda x,y:o.getpixel((x,y))
print({n:'#%02x%02x%02x'%g(*p) for n,p in dict(esq=(195,62),esq2=(180,95),dir=(355,70),dir2=(375,100),escuro=(250,60),escuro2=(320,70),creme=(270,103),baixo=(270,335),baixo2=(230,325),sombra=(335,320),pb=(170,235)).items()})
N=320*K; yy,xx=np.mgrid[0:N,0:N].astype(np.float32); px=xx/K+X0; py=yy/K+Y0
def H(c): return np.array([int(c[i:i+2],16) for i in (1,3,5)],np.float32)
def grad(a,b,t): t=np.clip(t,0,1)[...,None]; return H(a)*(1-t)+H(b)*t
left=grad('#fff0a4','#efb62f',(px-150)/75*.5+(py-45)/110*.6); right=grad('#ffd84e','#e5a71c',(px-330)/70*.5+(py-50)/100*.6)
dark=grad('#3b2f17','#191510',np.hypot(px-228,py-62)/60)
creme=grad('#f1e3bb','#d9c795',(py-200)/150)
img=left.copy(); img[px>281]=right[px>281]
sL=np.interp(py,[36,53,80,120,196],[232,222,209,200,196]); sR=np.interp(py,[36,46,80,120,196],[326,330,343,351,356])
m=(px>sL)&(px<sR); img[m]=dark[m]
low=py>196; img[low]=creme[low]; band=(py>184)&(py<208); img[band]=H('#0a0805')
sh=low&(np.hypot(px-255,py-180)>150); img[sh]=H('#c3b080')
r=np.hypot(px-281,py-141); b=r<56; img[b]=H('#060503'); c=r<45; img[c]=grad('#fffdf0','#e9d9a4',(py-97)/88)[c]
e=np.hypot(px-280,py-196); rim=(e>151)&(e<158); t=np.where(py<196,1,.75)[...,None]; img[rim]=(img*(1-.55*t)+H('#fff2b8')*.55*t)[rim]
Image.fromarray(np.clip(img,0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3)).save(S+'r/ball.png')
