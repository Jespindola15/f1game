from route import *
from scipy.interpolate import CubicSpline
def normals(a):
 t=np.roll(a,-1,0)-np.roll(a,1,0)
 return np.arctan2(t[:,0],-t[:,2])
def smooth(a,n=4):return gaussian_filter1d(a,n,axis=0,mode='wrap')
def regrid(a,n=2920):
 a=np.vstack([a,a[0]])
 s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(a[:,[0,2]],axis=0),axis=1))]
 return CubicSpline(s,a,bc_type='periodic')(np.arange(n)*s[-1]/n),s[-1]
def section(keys,radius):
 tri=tris(keys);t=cKDTree(tri.mean(1))
 def run(p,h):
  lines=slice3(tri[t.query_ball_point(p,radius)],p,h)
  return lines[(abs(lines[:,:,1])<3.3).all(1)]
 return run
asphalt=section([250,244],20)
wall=section([2,7,9,208,215,220],85)
kerb=section([11,234],19)
sand=section([238],67)
def ext(c,side,default):
 if not len(c):return default
 a=c[:,:,0].flatten()*side;a=a[a>3]
 return min(a) if len(a) else default
def trace(p,h):
 l=asphalt(p,h).reshape(-1,2)
 if not len(l):raise ValueError(p)
 x,y=l.T
 lo,hi=np.clip([x.min(),x.max()],-13,13)
 m=(lo+hi)/2
 return np.array([np.cos(h)*m,np.interp(m,*np.array(sorted(l.tolist())).T),np.sin(h)*m])
pts=follow()[:-1]
for i in range(3):
 pts,length=regrid(pts)
 offs=np.array([trace(p,h)for p,h in zip(pts,normals(pts))])
 pts+=smooth(offs,5)
 pts=smooth(pts,1.2)
pts,length=regrid(pts)
print('length',length)
rows=[]
for p,h in zip(pts,normals(pts)):
 line=asphalt(p,h).reshape(-1,2)
 x,y=np.array(sorted(line.tolist())).T
 bank=(np.interp(3,x,y)-np.interp(-3,x,y))/6
 a,b,c=wall(p,h),kerb(p,h),sand(p,h)
 row=[*p,bank]
 for side in [-1,1]:
  width=np.clip((x*side).max(),3,12)
  barrier=np.clip(ext(a,side,40),width+.35,60)
  k=b[:,:,0]*side
  k=k[(k.mean(1)>width-1.5)&(k.mean(1)<width+3)]
  row.extend([width,barrier,k.min() if k.size else 0,k.max() if k.size else 0,ext(c,side,80)])
 rows.append(row)
r=np.array(rows)
r[:,3]=smooth(r[:,3],2)
for i in [5,10]:
 for _ in range(50):r[:,i]=np.minimum(r[:,i],np.minimum(np.roll(r[:,i],1),np.roll(r[:,i],-1))+1.3)
print(np.percentile(r[:,3:],[0,25,50,75,100],axis=0).round(2))
print(r[0],r[1160],r[2350])
json.dump(dict(length=round(length,4),rows=r.round(4).tolist()),open('public/contact.json','w'),separators=(',',':'))
