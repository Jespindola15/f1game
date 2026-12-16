from probe import *
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter1d
def tris(keys):
 return np.concatenate([v[i] for v,i in map(group,keys)])
road=tris([322])
rt=cKDTree(road.mean(1))
def slice3(tri,pt,h):
 vec=np.array([np.sin(h),0,-np.cos(h)])
 side=np.array([np.cos(h),0,np.sin(h)])
 rel=tri-pt;d=rel@vec
 mask=(d.min(1)<=0)&(d.max(1)>0);d=d[mask];rel=rel[mask]
 a,b=np.where((d>0)!=(np.roll(d,-1,axis=1)>0));c=(b+1)%3
 v=rel[a,b]+(rel[a,c]-rel[a,b])*(d[a,b]/(d[a,b]-d[a,c]))[:,None]
 return np.stack([v@side,v[:,1]],axis=1).reshape(-1,2,2)
def follow():
 pt=np.array([506.12,-2.7,400]);h=np.pi;out=[]
 for i in range(3300):
  cut=slice3(road[rt.query_ball_point(pt,18)],pt,h)
  cut=cut[(np.abs(cut[:,:,1])<3).all(1)].reshape(-1,2)
  if not len(cut): print('lost',i,pt);break
  lo,hi=cut[:,0].min(),cut[:,0].max()
  shift=np.clip((lo+hi)*.5,-1,1)
  pt+=np.array([np.cos(h)*shift,cut[np.argmin(abs(cut[:,0]))][1],np.sin(h)*shift])
  out.append(pt.copy())
  if i>5:
   dx,dy,dz=pt-out[-5];h=np.arctan2(dx,-dz)
  if i>2000 and np.linalg.norm(pt-out[0])<2.5:break
  pt+=2*np.array([np.sin(h),0,-np.cos(h)])
 print(len(out),pt)
 return np.array(out)
if __name__=='__main__':
 out=follow();np.save('/tmp/pts',out)
 print(out[::250].round(1))
