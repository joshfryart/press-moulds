# Water-math earring concepts: heightmap previews only (no STL yet).
import numpy as np, matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.colors import LightSource
from scipy.ndimage import distance_transform_edt as edt
from scipy.special import j0
PX=0.04; W,H=34.0,50.0
xs=np.arange(-W/2,W/2,PX); ys=np.arange(-H/2,H/2,PX)[::-1]
X,Y=np.meshgrid(xs,ys)
def raster(pts):
    m=np.zeros(X.shape,bool)
    for (x0,y0),(x1,y1) in zip(pts[:-1],pts[1:]):
        n=int(max(abs(x1-x0),abs(y1-y0))/PX*2)+2
        t=np.linspace(0,1,n); cx=((x0+(x1-x0)*t)+W/2)/PX; cy=(H/2-(y0+(y1-y0)*t))/PX
        ok=(cx>=0)&(cx<X.shape[1])&(cy>=0)&(cy<X.shape[0]); m[cy[ok].astype(int),cx[ok].astype(int)]=1
    return m
def strands(curves,r=0.9,h=1.2):
    m=np.zeros(X.shape,bool)
    for c in curves: m|=raster(c)
    d=edt(~m)*PX; return np.where(d<r,h*np.sqrt(np.clip(1-(d/r)**2,0,1))**0.5,0)
def loop(cy,od=5.0,idd=1.8,h=1.5):
    r=np.hypot(X,Y-cy); return np.where((r<od/2)&(r>idd/2),h,0)
def circle(cx,cy,R,n=600):
    t=np.linspace(0,2*np.pi,n); return np.c_[cx+R*np.cos(t),cy+R*np.sin(t)]
# A Bessel ripple: h = J0(kr), drop on still water
def A():
    R=12.5; r=np.hypot(X,Y+3); k=2*np.pi/3.4
    h=np.where(r<R,0.8+0.55*j0(k*r)*np.exp(-r/18)/np.maximum(0.35,1),0)
    h=np.maximum(h,strands([circle(0,-3,R)],0.9,1.3))
    return np.maximum(h,loop(-3+R+2.0))
# B Kelvin wake: x=a cos t(1+sin^2 t), y=a cos^2 t sin t ; 19.47 deg wedge
def B():
    tip=17.0; th=np.radians(19.47); sc=34/33/(4/3); cur=[]
    for a in [8,14,20,26,32]:
        t=np.linspace(-1.35,1.35,900); u=a*np.cos(t)*(1+np.sin(t)**2)*sc; v=a*np.cos(t)**2*np.sin(t)*sc
        cur.append(np.c_[v,tip-u])
    # plate = inside wedge and inside outer crest (cusp-to-cusp)
    out=cur[-1]; tc=np.arccos(np.sqrt(2/3)); t=np.linspace(-tc,tc,400)
    ou=32*np.cos(t)*(1+np.sin(t)**2)*sc; ov=32*np.cos(t)**2*np.sin(t)*sc
    zu=tip-Y; inw=np.abs(X)<=zu*np.tan(th)
    lim=np.interp(X,ov,ou,left=0,right=0); plate=inw&(zu<=lim)&(zu>=0)
    h=np.where(plate,0.8,0)
    rib=strands(cur[:-1],0.5,1.4); h=np.where(plate,np.maximum(h,rib),h)
    edge=np.c_[np.r_[0,ov[0]],np.r_[tip,tip-ou[0]]],np.c_[np.r_[0,ov[-1]],np.r_[tip,tip-ou[-1]]],np.c_[ov,tip-ou]
    h=np.maximum(h,strands(list(edge),0.9,1.3))
    return np.maximum(h,loop(tip+1.5))
# C Gerstner/trochoid: x=a t - b sin t, y=-b cos t ; calm -> breaking
def C():
    R=13; cy=-2; cur=[circle(0,cy,R)]
    for i,(b,y0) in enumerate([(0.35,5.5),(0.65,0),(0.92,-5.5)]):
        a=1.0;sc=1.75; t=np.linspace(-12,12,2000); x=(a*t-b*np.sin(t))*sc; y=cy+y0+b*np.cos(t)*sc*1.2
        ok=np.hypot(x,y-cy)<R; cur.append(np.c_[x[ok],y[ok]])
    return np.maximum(strands(cur),loop(cy+R+2.0))
# D Rayleigh-Plateau jet: r(z)=R0(1+eps e^{s z} cos kz), kR0=0.697 fastest mode
def D():
    R0=1.6; k=0.697/R0; lam=2*np.pi/k; top=17; z=top-Y; zend=2.5*lam
    eps=np.clip(0.15*np.exp(z/13),0,0.7)
    r=R0*(1+eps*np.cos(k*z-np.pi)); r=np.maximum(r,0.95)
    rm=R0*(1+0.7); r=np.where(z>zend,np.sqrt(np.clip(rm**2-(z-zend)**2,0,None)),r)
    r=np.where(z<0,0,r)
    d=np.where(r>0,np.abs(X)/np.maximum(r,1e-6),2); h=np.where(d<1,0.4+1.1*np.sqrt(np.clip(1-d**2,0,1)),0)
    return np.maximum(h,loop(top+2.0))
items=[("A  Bessel ripple","h = J0(k·r)","drop hitting still water"),
       ("B  Kelvin wake","x = a·cosθ(1+sin²θ)\ny = a·cos²θ·sinθ","boat wake: crests in fixed 19.47° wedge"),
       ("C  Gerstner wave","x = a·t − b·sin t\ny = b·cos t","calm → breaking (b/a 0.35→0.92)"),
       ("D  Rayleigh–Plateau","r(z) = R₀(1 + ε·e^(σz)·cos kz)\nkR₀ = 0.697","falling stream beading to drops")]
ls=LightSource(315,40); fig,ax=plt.subplots(1,4,figsize=(16,7.8),facecolor="#20262c")
for a,f,(t,eq,sub) in zip(ax,[A,B,C,D],items):
    h=f(); rgb=ls.shade(h,cmap=plt.cm.gray,vert_exag=0.08/PX*PX*25,blend_mode="soft",vmin=-0.6,vmax=1.6)
    rgb[...,:3]=rgb[...,:3]*np.array([1.0,0.97,0.92]); rgb[h<=0,:3]=[0.13,0.15,0.17]
    a.imshow(rgb,extent=[-W/2,W/2,-H/2,H/2]); a.axis("off")
    a.set_title(t,color="w",fontsize=15,weight="bold",pad=8)
    a.text(0,-H/2-1,eq,color="#9fd3ff",ha="center",va="top",fontsize=12,family="DejaVu Sans")
    a.text(0,-H/2-7.5,sub,color="#c8c8c8",ha="center",va="top",fontsize=10.5)
    a.plot([-W/2+2,-W/2+12],[-H/2+2]*2,color="w",lw=2); a.text(-W/2+7,-H/2+3,"10 mm",color="w",ha="center",fontsize=9)
    a.set_ylim(-H/2-13,H/2)
plt.tight_layout(rect=[0,0,1,0.96]); plt.savefig("concepts.png",dpi=110,facecolor=fig.get_facecolor())
