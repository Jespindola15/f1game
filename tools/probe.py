from read import *
import read as r
load('assets/suzuka.glb')
def group(k):
 return geom(next(p for a in r.j['meshes'] for p in a['primitives'] if p['material']==k))
if __name__=='__main__':
 from PIL import Image,ImageDraw
 im=Image.new('RGB',(1250,2250));d=ImageDraw.Draw(im)
 for k,col in [(250,'white'),(244,'cyan'),(249,'blue'),(243,'yellow'),(322,'red')]:
  v,f=group(k);tri=v[f];print(k,'z400', v[(v[:,2]>395)&(v[:,2]<405)].min(axis=0,initial=999),v[(v[:,2]>395)&(v[:,2]<405)].max(axis=0,initial=-999))
  for t in tri:d.polygon([(600+x,1100+z) for x,y,z in t],fill=col)
 im.resize((500,900)).save('/tmp/p.png')
