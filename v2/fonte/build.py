# monta a amostra: v1.10.0 + camada V2. python build.py <saida.html> [pasta_de_imagens]  (com pasta: imagens separadas, para a página publicada)
import sys,re,io,os,base64,json
from PIL import Image
S='/tmp/claude-0/s/235177632521/scratchpad/'; out=sys.argv[1]; ext=sys.argv[2] if len(sys.argv)>2 else None
def enc(name,path,w,q,crop=False):
    c=S+f'v2/{name}.webp'
    if not os.path.exists(c) or os.path.getmtime(c)<os.path.getmtime(path):
        i=Image.open(path); 
        if crop: i=i.convert('RGBA'); i=i.crop(i.getbbox())
        if i.width>w: i=i.resize((w,round(i.height*w/i.width)),Image.LANCZOS)
        i.save(c,'WEBP',quality=q,method=6,alpha_quality=92)
    return c
P=dict(logo=enc('logo',S+'r/logo.png',2000,86,True),mini=enc('mini',S+'r/logo-mini.png',2175,80,True),heroDark=enc('heroDark',S+'r/hero-dark.png',1920,88),heroLight=enc('heroLight',S+'r/hero-light.png',1920,88),
  versusDark=enc('versusDark',S+'r/versus-dark.png',1920,88),versusLight=enc('versusLight',S+'r/versus-light.png',1920,88),solrock=enc('solrock',S+'img/d_solrock.png',400,100),lunatone=enc('lunatone',S+'img/d_lunatone.png',400,100))
D={}
for k,p in P.items():
    b=open(p,'rb').read(); print(k,Image.open(p).size,len(b)//1024,'KB')
    if ext: os.makedirs(ext,exist_ok=True); open(f'{ext}/{k}.webp','wb').write(b); D[k]=f'v2/{k}.webp'
    else: D[k]='data:image/webp;base64,'+base64.b64encode(b).decode()
h=open(S+'v110.html',encoding='utf8').read()
h,n=re.subn(r'<div class="app-logo-banner">.*?</div>','',h,count=1,flags=re.S); assert n==1
h=h.replace('</head>','<style id="v2Styles">\n'+open(S+'v2/layer.css',encoding='utf8').read()+'</style>\n</head>',1)
i=h.rindex('</body>')
h=h[:i]+'<script>window.V2_IMG='+json.dumps(D)+';</script>\n<script id="v2Layer">\n'+open(S+'v2/layer.js',encoding='utf8').read()+'</script>\n'+h[i:]
if ext:
    h=h.replace('https://raw.githubusercontent.com/mviniciushu3-code/PBS2/892faef4bd74b2bfb8ad68402aea9aa412ab8990/sprites/','sprites/').replace('https://raw.githubusercontent.com/mviniciushu3-code/PBS2/70de428949f9e1682cdbb94c4820046149ec44e3/golpes/','golpes/').replace('https://raw.githubusercontent.com/mviniciushu3-code/PBS2/6fd9cffc1436ed36c3da44144b587ed4f18d44d5/sprites/','sprites/').replace('https://play.pokemonshowdown.com/sprites/pokemonicons-sheet.png','sprites/pokemonicons-sheet.png').replace('https://play.pokemonshowdown.com/sprites/types/%3F%3F%3F.png','types/unknown.png').replace('https://play.pokemonshowdown.com/sprites/types/','types/').replace('https://play.pokemonshowdown.com/sprites/substitutes/gen5/substitute.png','types/substitute.png')
h,n=re.subn(r'<title>.*?</title>','<title>Pokémon Battle Studio v2.0.0 (amostra)</title>\n<meta name="claude:search" content="Amostra da versão 2 do Pokémon Battle Studio: simulador de batalhas Pokémon e teambuilder no navegador. Cole times, calcule potencial de dano, configure Singles ou Doubles contra a CPU ou em PvP e jogue. Visual preto e dourado no escuro, branco e dourado no claro, com Umbreon, Metagross shiny e logo 3D com Porygon-Z.">',h,count=1,flags=re.S); assert n==1
open(out,'w',encoding='utf8').write(h); print(out,len(h)//1024,'KB')
