"""Texturas de detalle del suelo a escala real (2 m, 2048 px). Canal R: brillo relativo; G y B: normal.
Asfalto y grava salen de Poly Haven (CC0); el césped se dibuja hoja por hoja.
Uso: python3 ground.py carpeta_con_jpg carpeta_salida"""
import sys,cv2,numpy as np
src,out=sys.argv[1:];W=2048
def pack(L,N,name,gain=1.0,span=90):
    L=L.astype(np.float32);low=cv2.GaussianBlur(np.tile(L,(3,3))[W-512:2*W+512,W-512:2*W+512],(0,0),span)[512:-512,512:-512]
    r=np.clip(127.5*(1+(L/np.maximum(low,1e-3)-1)*gain),0,255)
    cv2.imwrite(f'{out}/{name}.png',cv2.merge([N[...,1].astype(np.uint8),N[...,0].astype(np.uint8),r.astype(np.uint8)]))
    print(name,r.mean().round(1),r.std().round(1))
def photo(a,name,gain):
    d=cv2.imread(f'{src}/{a}_d.jpg').astype(np.float32)/255;n=cv2.imread(f'{src}/{a}_n.jpg')[...,::-1];ao=cv2.imread(f'{src}/{a}_a.jpg',0).astype(np.float32)/255
    L=(d**2.2)@np.array([.07,.72,.21],np.float32)*(.45+.55*ao);pack(L,n[...,:2],name,gain)
photo('asphalt_track','asphalt',.62);photo('gravel_floor_02','gravel',.75)
rng=np.random.default_rng(7);img=np.full((W,W),34,np.uint8);h=np.zeros((W,W),np.uint8);N=62000
for i in range(N):
    t=i/N;x,y=rng.random(2)*W;a=rng.random()*6.283;l=rng.uniform(26,70);w=rng.uniform(1.5,3.2);bend=rng.normal(0,.5);p=[]
    for k in range(5):
        f=k/4;p.append((x+np.cos(a+bend*f)*l*f,y+np.sin(a+bend*f)*l*f))
    p=np.array(p);d=np.gradient(p,axis=0);nrm=np.stack([-d[:,1],d[:,0]],1);nrm/=np.linalg.norm(nrm,axis=1)[:,None]+1e-6;ww=w*np.array([.8,1,.9,.6,.1])[:,None]
    poly=np.concatenate([p+nrm*ww,(p-nrm*ww)[::-1]]);c=int(np.clip(45+95*t**1.2+rng.normal(0,17),20,215));z=int(40+200*t)
    for ox in(-W,0,W):
        for oy in(-W,0,W):
            q=poly+[ox,oy]
            if q[:,0].max()<0 or q[:,1].max()<0 or q[:,0].min()>W or q[:,1].min()>W:continue
            s=np.round(q*16).astype(np.int32);cv2.fillPoly(img,[s],c,cv2.LINE_AA,4);cv2.fillPoly(h,[s],z,cv2.LINE_AA,4)
            m=np.round((p+[ox,oy])*16).astype(np.int32);cv2.polylines(img,[m],False,min(255,int(c*1.22)),1,cv2.LINE_AA,4)
H=cv2.GaussianBlur(h.astype(np.float32),(0,0),1.2)/255;gx=(np.roll(H,1,1)-np.roll(H,-1,1))*4;gy=(np.roll(H,1,0)-np.roll(H,-1,0))*4;k=1/np.sqrt(gx*gx+gy*gy+1)
pack((img/255.)**1.6,np.stack([127.5+127.5*gx*k,127.5+127.5*gy*k],-1),'grass',.62)
