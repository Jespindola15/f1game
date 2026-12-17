# Cierra las manos del modelo sobre las empuñaduras del volante y separa guante y manga.
# Uso: python3 hands.py gloves.glb salida.glb   (marco del volante en metros: x derecha, y arriba, z hacia el piloto)
import sys,json,struct,io
import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from cars import save
b=open(sys.argv[1],'rb').read();n=struct.unpack('<I',b[12:16])[0];J=json.loads(b[20:20+n]);B=b[28+n:]
CT={5121:np.uint8,5123:np.uint16,5125:np.uint32,5126:np.float32};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def acc(i):
 a=J['accessors'][i];v=J['bufferViews'][a['bufferView']];t=np.dtype(CT[a['componentType']]);c=NC[a['type']];o=v.get('byteOffset',0)+a.get('byteOffset',0);return np.ndarray((a['count'],c),t,B,o,(v.get('byteStride',t.itemsize*c),t.itemsize)).copy()
def img(i):
 v=J['bufferViews'][J['images'][J['textures'][i]['source']]['bufferView']];o=v.get('byteOffset',0);return Image.open(io.BytesIO(B[o:o+v['byteLength']])).convert('RGB')
N=J['nodes'];par={c:i for i,q in enumerate(N) for c in q.get('children',[])}
def local(q):
 if 'matrix' in q:return np.array(q['matrix']).reshape(4,4).T
 x,y,z,w=q.get('rotation',[0,0,0,1]);M=np.eye(4);M[:3,:3]=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])*np.array(q.get('scale',[1,1,1]));M[:3,3]=q.get('translation',[0,0,0]);return M
W={};THUMB=(-34,-16,-20);GRIP=(1.35,1.2) # ajuste del pulgar, y distancia del nudillo al centro de la empuñadura (cm del modelo)
SPLIT=.062 # metros desde la muñeca: ahí termina el puño del guante
def world(i):
 if i not in W:W[i]=(world(par[i]) if i in par else np.eye(4))@local(N[i])
 return W[i]
rot=lambda a,t:(lambda K:np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K)(np.array([[0,-a[2],a[1]],[a[2],0,-a[0]],[-a[1],a[0],0]]))
unit=lambda v:v/np.linalg.norm(v)
name={q.get('name'):i for i,q in enumerate(N)}
def joint(k):return next(i for s,i in name.items() if s and s.startswith('joint%d_'%k))
def build(side):
 R=side>0 # la mano derecha del modelo es la de x negativo
 # Los huesos de cada mano llevan numeración distinta.
 jt=lambda k:joint(MAP[k])
 MAP={k:k for k in range(1,24)} if not R else {**{k:k+23 for k in range(1,6)},18:29,19:30,20:31,**{k:k+26 for k in range(6,18)},21:44,22:45,23:46}
 node=next(q for q in N if 'mesh' in q and J['meshes'][q['mesh']]['name'].startswith('R' if R else 'L'));p=J['meshes'][node['mesh']]['primitives'][0];at={k:acc(v) for k,v in p['attributes'].items()};I=acc(p['indices']).reshape(-1,3).astype(int);skin=J['skins'][node['skin']];inv=acc(skin['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)
 chains={'index':(18,19,20),'middle':(6,7,8),'ring':(10,11,12),'pinky':(14,15,16),'thumb':(21,22,23)}
 pos=lambda k:world(jt(k))[:3,3]
 wrist=pos(4);mcp=[pos(k) for k in (18,7,11,15)];D=unit(sum(mcp)/4-wrist);A=unit(pos(15)-pos(18));A=unit(A-D*(A@D));th=pos(22)-wrist;P=np.cross(D,A);P*=1 if P@(th)>0 else -1
 # Flexión: lleva los dedos hacia la palma girando sobre el eje de los nudillos (base, media y punta de cada dedo).
 s=1 if np.cross(A,D)@P>0 else -1
 pose={jt(k):(A*s,np.radians(t)) for k,t in {18:50,19:72,20:34, 7:58,8:76,9:34, 11:62,12:76,13:34, 15:64,16:74,17:34}.items()}
 pose[jt(21)]=(unit(D*s*-1),np.radians(THUMB[0]));ax=unit(A*s*.5-D*s);pose[jt(22)]=(ax,np.radians(THUMB[1]));pose[jt(23)]=(ax,np.radians(THUMB[2]))
 Q={}
 def posed(i):
  if i in Q:return Q[i]
  base=posed(par[i]) if i in par else np.eye(4);M=base@local(N[i])
  if i in pose:
   a,t=pose[i];G=world(i);k=G[:3,:3].T@a;k=unit(k);X=np.eye(4);X[:3,:3]=rot(k,t);M=M@X
  Q[i]=M;return M
 T=np.array([posed(j)@inv[k] for k,j in enumerate(skin['joints'])]);w=at['WEIGHTS_0'].astype(float);w/=w.sum(1,keepdims=True);S=(T[at['JOINTS_0'].astype(int)]*w[...,None,None]).sum(1)
 V=np.einsum('nij,nj->ni',S[:,:3,:3],at['POSITION'])+S[:,:3,3];No=np.einsum('nij,nj->ni',S[:,:3,:3],at['NORMAL']);No/=np.linalg.norm(No,axis=1,keepdims=True)
 # Marco de la mano -> marco del volante. La palma mira hacia adentro, el índice queda arriba.
 up=unit(np.array([side*.10,1,-.22]));fwd=unit(np.array([-side*.10,.10,-1.]));fwd=unit(fwd-up*(fwd@up));inw=np.cross(up,fwd)*side
 F=np.c_[fwd,-up,inw];H=np.c_[D,A,P];G=F@H.T
 if np.linalg.det(G)<0:raise SystemExit('mano invertida')
 knuckle=sum(Q[jt(k)][:3,3] for k in (18,7,11,15))/4;grip=knuckle+P*GRIP[0]-D*GRIP[1];k=.0122
 to=lambda x:(x-grip)@G.T*k+np.array([side*.1285,-.002,.024])
 V,No=to(V),No@G.T;cuff=to(Q[jt(4)][:3,3]);arm=unit(to(Q[jt(3)][:3,3])-cuff)
 along=((V[I].mean(1)-cuff)@arm);glove=along<SPLIT;print(side,'muñeca',cuff.round(3),'brazo',arm.round(2),'largo',along.max().round(2))
 return V,No,at['TEXCOORD_0'].astype(float),I,glove,cuff,arm
def smooth(V,No,U,I):
 # Teselado de Phong: divide cada triángulo en cuatro y redondea la silueta.
 e={};P,Nn,Uu=list(V),list(No),list(U);out=[]
 def mid(a,b):
  k=(min(a,b),max(a,b))
  if k not in e:
   m=(V[a]+V[b])/2;q=sum(m-((m-V[x])@No[x])*No[x] for x in k)/2;e[k]=len(P);P.append(m*.35+q*.65);Nn.append(unit(No[a]+No[b]));Uu.append((U[a]+U[b])/2)
  return e[k]
 for a,b,c in I:x,y,z=mid(a,b),mid(b,c),mid(c,a);out+=[(a,x,z),(x,b,y),(z,y,c),(x,y,z)]
 return np.array(P),np.array(Nn),np.array(Uu),np.array(out)
if __name__=='__main__':
 parts=[];meta={}
 for side,tag in((-1,'izq'),(1,'der')):
  V,No,U,I,glove,cuff,arm=build(side);V0=V;V,No,U,I2=smooth(V,No,U,I);g=np.repeat(glove,4)
  far=np.repeat((V0[I]-cuff).mean(1)@arm<.34,4) # alcanza con el antebrazo
  for sel,n in((g,'guante_'+tag),(~g&far,'manga_'+tag)):
   u,x=np.unique(I2[sel],return_inverse=True);v,m=V[u],No[u]
   if n[0]=='m': # La manga queda con el origen en la muñeca y el antebrazo hacia +z.
    z=arm;xx=unit(np.cross([0,1,0],z));yy=np.cross(z,xx);B3=np.c_[xx,yy,z];v=(v-cuff)@B3;m=m@B3
   parts.append((n,v,m,U[u],x.reshape(-1,3),[1,1,1,1],None))
  meta[tag]={'cuff':cuff.round(4).tolist(),'arm':arm.round(4).tolist()}
 save(sys.argv[2],parts);print(json.dumps(meta))
 for i,n in enumerate(('color','orm','normal')):img(i).save(sys.argv[2].replace('.glb','_%s.png'%n))
