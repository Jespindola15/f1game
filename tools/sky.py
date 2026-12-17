# Convierte los HDRI de Poly Haven (CC0) en lo que usa el juego: fondo 4K de medio cielo y entorno
# chico sin el disco solar, que lo aporta la luz direccional. Uso: python tools/sky.py carpeta_hdr
import sys,os,re,json,numpy as np,cv2
from PIL import Image
SKIES={'fair':'kloofendal_48d_partly_cloudy_puresky','clear':'qwantani_puresky','overcast':'kloofendal_overcast_puresky','dusk':'belfast_sunset_puresky'}
MEAN={'fair':.62,'clear':.56,'overcast':.86,'dusk':.5}
out='public/sky';os.makedirs(out,exist_ok=True);info={}
for key,name in SKIES.items():
    a=cv2.imread(f'{sys.argv[1]}/{name}_4k.hdr',cv2.IMREAD_UNCHANGED)[...,::-1].astype(np.float32);h,w,_=a.shape
    lum=a@np.float32([.2126,.7152,.0722]);blur=cv2.GaussianBlur(lum[:h//2],(0,0),6);y,x=np.unravel_index(blur.argmax(),blur.shape)
    e=np.pi/2-(y+.5)/h*np.pi;u=((x+.5)/w-.5)*2*np.pi;sun=[float(np.cos(e)*np.cos(u)),float(np.sin(e)),float(np.cos(e)*np.sin(u))]
    top=a[:h//2];weight=np.cos(np.linspace(np.pi/2,0,h//2))[:,None];k=MEAN[key]/(np.minimum(lum[:h//2],8)*weight).sum()*(weight.sum()*w);a*=k
    t=np.clip(top,0,60);t=(t/(1+t))**(1/2.2);Image.fromarray((t*255+np.random.rand(*t.shape)*.9).clip(0,255).astype(np.uint8)).save(f'{out}/{key}.webp',quality=94,method=5)
    env=cv2.resize(np.minimum(a,7),(512,256),interpolation=cv2.INTER_AREA)
    # La mitad inferior del cielo puro es un espejo del horizonte: se apaga hacia el suelo.
    g=env[120:128].mean((0,1));s=np.clip((np.arange(256)-128)/40,0,1)[:,None,None];low=g*np.float32([.30,.29,.26]);env=np.where(np.arange(256)[:,None,None]>127,g*(1-s)+low*s,env).astype(np.float32)
    cv2.imwrite(f'{out}/{key}.hdr',env[...,::-1])
    band=a[int(h*.478):int(h*.497)].mean((0,1));info[key]={'sun':[round(v,4) for v in sun],'horizon':[round(float(v),3) for v in band],'zenith':[round(float(v),3) for v in a[:h//8].mean((0,1))]}
json.dump(info,open('src/gfx/skies.json','w'));print(info)
