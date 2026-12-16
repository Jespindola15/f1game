import numpy as np,struct,json,sys
def load(p):
 global j,raw
 f=open(p,'rb');f.seek(12);n=struct.unpack('<I',f.read(4))[0];f.read(4);j=json.loads(f.read(n));f.read(8);raw=f.read()
def arr(i):
 a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];k={'SCALAR':1,'VEC3':3,'VEC2':2,'VEC4':4}[a['type']]
 return np.frombuffer(raw,{5126:'f',5123:'H',5125:'I',5121:'B'}[a['componentType']],count=a['count']*k,offset=v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,k)
def geom(p):
 x=arr(p['attributes']['POSITION'])[:,[0,2,1]].copy();x[:,1]*=-1
 return x,arr(p['indices']).reshape(-1,3)
if __name__=='__main__':
 load(sys.argv[1])
 for m in j['meshes']:
  print(m.get('name'),len(m['primitives']))
  for p in m['primitives']:
   x,i=geom(p);print(p['material'],j['materials'][p['material']]['name'],len(i),x.min(0).round(2),x.max(0).round(2))
