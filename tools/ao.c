#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <float.h>
typedef struct{float lo[3],hi[3];int a,n,r;}N;static float*P,*Q;static unsigned*I;static int*T;static N*nd;static int nn;static float*C;
static int ax;static int cmp(const void*a,const void*b){float d=C[3**(int*)a+ax]-C[3**(int*)b+ax];return (d>0)-(d<0);}
static int build(int a,int n){int k=nn++;N*q=nd+k;for(int j=0;j<3;j++){q->lo[j]=FLT_MAX;q->hi[j]=-FLT_MAX;}for(int i=a;i<a+n;i++)for(int c=0;c<3;c++)for(int j=0;j<3;j++){float v=P[3*I[3*T[i]+c]+j];if(v<q->lo[j])q->lo[j]=v;if(v>q->hi[j])q->hi[j]=v;}
 q->a=a;q->n=n;if(n<=4)return k;float b=-1;for(int j=0;j<3;j++)if(q->hi[j]-q->lo[j]>b){b=q->hi[j]-q->lo[j];ax=j;}qsort(T+a,n,4,cmp);int h=n/2;build(a,h);int r=build(a+h,n-h);nd[k].r=r;nd[k].n=0;return k;}
static float hit(const float*o,const float*d,float mx){float id[3];for(int j=0;j<3;j++)id[j]=1.f/(fabsf(d[j])<1e-9f?1e-9f:d[j]);int st[64],sp=0;st[sp++]=0;float best=mx;while(sp){int k=st[--sp];N*q=nd+k;float t0=0,t1=best;for(int j=0;j<3;j++){float a=(q->lo[j]-o[j])*id[j],b=(q->hi[j]-o[j])*id[j];if(a>b){float t=a;a=b;b=t;}if(a>t0)t0=a;if(b<t1)t1=b;}if(t0>t1)continue;if(!q->n){st[sp++]=q->r;st[sp++]=k+1;continue;}
 for(int i=q->a;i<q->a+q->n;i++){float*a=P+3*I[3*T[i]],*b=P+3*I[3*T[i]+1],*c=P+3*I[3*T[i]+2],e[3],f[3],h[3],s[3],g[3];for(int j=0;j<3;j++){e[j]=b[j]-a[j];f[j]=c[j]-a[j];s[j]=o[j]-a[j];}
 h[0]=d[1]*f[2]-d[2]*f[1];h[1]=d[2]*f[0]-d[0]*f[2];h[2]=d[0]*f[1]-d[1]*f[0];float dt=e[0]*h[0]+e[1]*h[1]+e[2]*h[2];if(fabsf(dt)<1e-14f)continue;float u=(s[0]*h[0]+s[1]*h[1]+s[2]*h[2])/dt;if(u<0||u>1)continue;g[0]=s[1]*e[2]-s[2]*e[1];g[1]=s[2]*e[0]-s[0]*e[2];g[2]=s[0]*e[1]-s[1]*e[0];float v=(d[0]*g[0]+d[1]*g[1]+d[2]*g[2])/dt;if(v<0||u+v>1)continue;float t=(f[0]*g[0]+f[1]*g[1]+f[2]*g[2])/dt;if(t>.0025f&&t<best)best=t;}}return best;}
static void*rd(const char*f,long*n){FILE*h=fopen(f,"rb");fseek(h,0,2);*n=ftell(h);rewind(h);void*p=malloc(*n);fread(p,1,*n,h);fclose(h);return p;}
int main(){long a,b,c;P=rd("ao.pos",&a);Q=rd("ao.nor",&b);I=rd("ao.idx",&c);int nv=a/12,nt=c/12;T=malloc(nt*4);C=malloc(nt*12);nd=malloc(sizeof(N)*nt*2);for(int i=0;i<nt;i++){T[i]=i;for(int j=0;j<3;j++)C[3*i+j]=(P[3*I[3*i]+j]+P[3*I[3*i+1]+j]+P[3*I[3*i+2]+j])/3;}build(0,nt);
 unsigned char*O=malloc(nv);const int R=160;
 #pragma omp parallel for schedule(dynamic,256)
 for(int i=0;i<nv;i++){float*n=Q+3*i,t[3],s[3];if(fabsf(n[0])>.7f){t[0]=-n[2];t[1]=0;t[2]=n[0];}else{t[0]=0;t[1]=n[2];t[2]=-n[1];}float l=1/sqrtf(t[0]*t[0]+t[1]*t[1]+t[2]*t[2]);for(int j=0;j<3;j++)t[j]*=l;s[0]=n[1]*t[2]-n[2]*t[1];s[1]=n[2]*t[0]-n[0]*t[2];s[2]=n[0]*t[1]-n[1]*t[0];float o[3],sum=0;for(int j=0;j<3;j++)o[j]=P[3*i+j]+n[j]*.0015f;
  for(int r=0;r<R;r++){float u=(r+.5f)/R,ph=r*2.3999632f+i*.7f,q=sqrtf(u),z=sqrtf(1-u),x=q*cosf(ph),y=q*sinf(ph),d[3];for(int j=0;j<3;j++)d[j]=x*t[j]+y*s[j]+z*n[j];float h=hit(o,d,1.6f);float v=h>=1.6f?1:.55f*(h/1.6f);if(d[1]<-.02f){float g=-o[1]/d[1];if(g<h)v=.45f;}sum+=v;}O[i]=(unsigned char)(255*fminf(1,sum/R)+.5f);}
 FILE*f=fopen("ao.bin","wb");fwrite(O,1,nv,f);fclose(f);double m=0;for(int i=0;i<nv;i++)m+=O[i];printf("%d vertices %d tri media %.1f\n",nv,nt,m/nv);}
