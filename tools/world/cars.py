# Adapta carrocerías de alta resolución a los ejes del RB22: quita las ruedas, escala por distancia
# entre ejes, separa pintura de carbono y deja un GLB intermedio para process.mjs.
# Uso: python3 cars.py salida nombre=archivo.glb ...
import sys,json,struct,io
import numpy as np
from PIL import Image,ImageFilter
from scipy.sparse import coo_matrix
from scipy.ndimage import binary_closing,binary_dilation,binary_opening,binary_fill_holes
from scipy.sparse.csgraph import connected_components
Image.MAX_IMAGE_PIXELS=None
FRONT,REAR,Y=-1.801,1.601,.35
CARS={
 # skin: conserva su pintura original; el canal alfa guarda qué es pintura.
 'amr23':{'front':1,'skin':True},
 'a523':{'front':1,'skin':True},
 # drop: volante, calcos minúsculos y texturas sin autor claro. paint: piezas pintadas. mask: pintura según su textura.
 'theo':{'front':1,'drop':['material','Steer','brake','tyres','rims','Material'],'paint':['Livery','Material.003','Material.004','Material.005','Material.006'],'mask':['Livery_Wings']},
}
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def load(path):
 b=open(path,'rb').read();n=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+n]);B=b[28+n:]
 def acc(i):
  a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];t=CT[a['componentType']];c=NC[a['type']];o=v.get('byteOffset',0)+a.get('byteOffset',0);sz=np.dtype(t).itemsize*c;st=v.get('byteStride',sz)
  if st==sz:r=np.frombuffer(B,t,a['count']*c,o).reshape(-1,c)
  else:r=np.ndarray((a['count'],c),t,B,o,(st,np.dtype(t).itemsize)).copy()
  return r.astype(np.float64)/np.iinfo(t).max if a.get('normalized') else r
 def img(i):
  v=j['bufferViews'][j['images'][j['textures'][i]['source']]['bufferView']];o=v.get('byteOffset',0);return Image.open(io.BytesIO(B[o:o+v['byteLength']])).convert('RGB')
 out=[]
 def walk(i,M):
  n=j['nodes'][i]
  if 'matrix' in n:L=np.array(n['matrix']).reshape(4,4).T
  else:
   x,y,z,w=n.get('rotation',[0,0,0,1]);R=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]);L=np.eye(4);L[:3,:3]=R*np.array(n.get('scale',[1,1,1]));L[:3,3]=n.get('translation',[0,0,0])
  M=M@L
  if 'mesh' in n:
   for p in j['meshes'][n['mesh']]['primitives']:
    P=acc(p['attributes']['POSITION'])@M[:3,:3].T+M[:3,3];N=acc(p['attributes']['NORMAL'])@np.linalg.inv(M[:3,:3]);N=N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
    U=acc(p['attributes']['TEXCOORD_0']) if 'TEXCOORD_0' in p['attributes'] else np.zeros((len(P),2));I=acc(p['indices']).reshape(-1,3).astype(np.int64) if 'indices' in p else np.arange(len(P)).reshape(-1,3)
    if np.linalg.det(M[:3,:3])<0:I=I[:,::-1]
    out.append([P,N,U,I,j['materials'][p['material']]])
  for c in n.get('children',[]):walk(c,M)
 for r in j['scenes'][j.get('scene',0)]['nodes']:walk(r,np.eye(4))
 return j,out,img
def save(path,prims):
 J={'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'meshes':[],'materials':[],'accessors':[],'bufferViews':[],'buffers':[],'images':[],'textures':[]};blob=bytearray()
 def view(raw):
  while len(blob)%4:blob.append(0)
  J['bufferViews'].append({'buffer':0,'byteOffset':len(blob),'byteLength':len(raw)});blob.extend(raw);return len(J['bufferViews'])-1
 def acc(a,t,c):J['accessors'].append({'bufferView':view(a.tobytes()),'componentType':c,'count':len(a),'type':t,**({'min':a.min(0).tolist(),'max':a.max(0).tolist()} if t=='VEC3' else {})});return len(J['accessors'])-1
 for name,P,N,U,I,color,tex in prims:
  m={'name':name,'pbrMetallicRoughness':{'baseColorFactor':color,'metallicFactor':0,'roughnessFactor':.4}}
  if tex is not None:
   q=io.BytesIO();tex.save(q,'PNG');J['images'].append({'bufferView':view(q.getvalue()),'mimeType':'image/png'});J['textures'].append({'source':len(J['images'])-1});m['pbrMetallicRoughness']['baseColorTexture']={'index':len(J['textures'])-1}
  J['materials'].append(m);k=len(J['nodes'])
  J['meshes'].append({'name':name,'primitives':[{'attributes':{'POSITION':acc(P.astype(np.float32),'VEC3',5126),'NORMAL':acc(N.astype(np.float32),'VEC3',5126),'TEXCOORD_0':acc(U.astype(np.float32),'VEC2',5126)},'indices':acc(I.astype(np.uint32).ravel(),'SCALAR',5125),'material':len(J['materials'])-1}]});J['nodes'].append({'name':name,'mesh':k});J['scenes'][0]['nodes'].append(k)
 J['buffers']=[{'byteLength':len(blob)}];t=json.dumps(J).encode();t+=b' '*(-len(t)%4);blob+=b'\0'*(-len(blob)%4)
 open(path,'wb').write(struct.pack('<III',0x46546C67,2,28+len(t)+len(blob))+struct.pack('<II',len(t),0x4E4F534A)+t+struct.pack('<II',len(blob),0x4E4942)+blob)
for arg in sys.argv[2:] if __name__=='__main__' else []:
 name,path=arg.split('=');o=CARS[name];j,prims,img=load(path);off=0;Ps,Ns,Us,Is,Ms=[],[],[],[],[]
 names=[m['name'] for m in j['materials']]
 for P,N,U,I,m in prims:Ps.append(P);Ns.append(N);Us.append(U);Is.append(I+off);Ms.append(np.full(len(I),names.index(m['name'])));off+=len(P)
 P,N,U,I,M=map(np.concatenate,(Ps,Ns,Us,Is,Ms));L=np.ptp(P[:,2])
 _,w=np.unique(np.round(P/L*2e4).astype(np.int64),axis=0,return_inverse=True);w=w.ravel();T=w[I];n=w.max()+1
 C=connected_components(coo_matrix((np.ones(len(T)*2),(np.r_[T[:,0],T[:,0]],np.r_[T[:,1],T[:,2]])),shape=(n,n)),directed=False)[1][T[:,0]]
 k=C.max()+1;lo=np.full((k,3),1e9);hi=-lo
 for a in range(3):
  for q in range(3):np.minimum.at(lo[:,q],C,P[I[:,a],q]);np.maximum.at(hi[:,q],C,P[I[:,a],q])
 D=hi-lo;r=(np.abs(D[:,1]-D[:,2])<.05*D[:,1])&(D[:,1]>.1*L)&(D[:,1]<.2*L);r&=D[:,1]>.9*D[r,1].max();W=np.c_[(lo+hi)/2,D][r]
 f=o['front'];z=W[:,2]*f;zm=(z.max()+z.min())/2;zf,zr=np.median(z[z>zm]),np.median(z[z<zm]);s=(REAR-FRONT)/(zf-zr);mid=(zf+zr)/2;xc=(W[:,0].max()+W[:,0].min())/2;yc=np.median(W[:,1]);R=W[:,4].max()/2*s
 print(name,'triángulos',len(I),'piezas',k,'ruedas',len(W),'escala %.4f radio %.3f'%(s,R))
 V=np.c_[-f*(P[:,0]-xc)*s,(P[:,1]-yc)*s+Y,-f*(P[:,2]*1-mid*f)*s+(FRONT+REAR)/2];N=np.c_[-f*N[:,0],N[:,1],-f*N[:,2]]
 c=V[I].mean(1);kill=np.isin(M,[names.index(x) for x in o.get('drop',[])])
 for zz,side in((FRONT,z>zm),(REAR,z<zm)):
  q=np.argmax(W[side,3]);wide=W[side][q,3]*s;inner=np.abs(W[side][q,0]-xc)*s-wide/2
  kill|=(np.abs(c[:,0])>inner-.015)&(np.hypot(c[:,1]-Y,c[:,2]-zz)<R*(1.26 if zz==FRONT else 1.08));print('  eje',zz,'cara interna %.3f ancho %.3f'%(inner,wide))
 I,M=I[~kill],M[~kill];print('  quedan',len(I),'límites',V[I].min((0,1)).round(2),V[I].max((0,1)).round(2))
 parts={}
 def tex(m):return img(m['pbrMetallicRoughness']['baseColorTexture']['index'])
 def emit(key,sel,color,t):
  q=I[sel]
  if not len(q):return
  u,x=np.unique(q,return_inverse=True);parts.setdefault(key,[]).append((V[u],N[u],U[u],x.reshape(-1,3),color,t))
 if o.get('skin'):
  t=tex(j['materials'][0]);a=np.asarray(t).astype(int);mx,mn=a.max(2),a.min(2);on=(mx-mn>38)|(mx>95);small=np.asarray(Image.fromarray((on*255).astype(np.uint8)).resize((1024,1024),Image.BOX))>110;small=binary_dilation(binary_opening(binary_closing(np.pad(small,20),iterations=4)[20:-20,20:-20],iterations=8),iterations=2);on&=np.asarray(Image.fromarray(small).resize(t.size)) # sin letras sueltas sobre el carbono
  paint=Image.fromarray((on*191+64).astype(np.uint8)).filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.GaussianBlur(1.2));t.putalpha(paint);emit('piel',np.ones(len(I),bool),[1,1,1,1],t)
 else:
  idx=lambda l:np.isin(M,[names.index(x) for x in l]);a=idx(o['paint']);b=idx(o['mask']);emit('pintura',a,[1,1,1,1],None);emit('carbono',~a&~b,[.028,.029,.032,1],None)
  for x in o['mask']:
   t=np.asarray(tex(j['materials'][names.index(x)]).resize((2048,2048),Image.LANCZOS)).astype(int);g=binary_fill_holes(binary_closing(np.pad(t.max(2)-t.min(2)>60,40),iterations=24))[40:-40,40:-40];g=np.where(g,255,45).astype(np.uint8);emit('alas',idx([x]),[1,1,1,1],Image.fromarray(g).filter(ImageFilter.MedianFilter(7)).filter(ImageFilter.GaussianBlur(1)).convert('RGB'))
 save(sys.argv[1]+'/prep_'+name+'.glb',[(k,*p) for k,l in parts.items() for p in l])
