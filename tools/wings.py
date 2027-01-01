# Paints the moth's two wings, scale by scale, from the way real wings are built: veins fan out from the root,
# bands of colour run across the veins, and thousands of overlapping scales point away from the body.
import numpy as np, sys
from PIL import Image, ImageFilter
R=1024; rng=np.random.default_rng(11)
def noise(f,seed,sx=1,sy=1):
    r=np.random.default_rng(seed); a=np.zeros((R,R)); amp=1
    for o in range(5):
        n=max(2,int(f*2**o)); g=r.random((max(2,int(n*sy)),max(2,int(n*sx)))); a+=amp*np.asarray(Image.fromarray(g.astype('float32')).resize((R,R),Image.BICUBIC)); amp*=.5
    return (a-a.min())/(a.max()-a.min())
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
Y,X=np.mgrid[0:R,0:R]/R   # root at left middle, tip at right
def wing(kind):
    fore=kind=='fore'
    # outline in polar form round the root
    rx,ry=(.03,.30) if fore else (.05,.22); dx,dy=X-rx,Y-ry; th=np.arctan2(dy,dx); r=np.hypot(dx,dy)
    if fore: key=[(-.34,.02),(-.27,.72),(-.20,.93),(-.13,.955),(-.04,.90),(.12,.80),(.32,.72),(.55,.64),(.78,.50),(1.0,.30),(1.25,.10),(1.5,.02)]
    else: key=[(-.35,.02),(-.2,.55),(-.05,.72),(.15,.78),(.4,.77),(.65,.745),(.9,.72),(1.12,.66),(1.35,.50),(1.55,.28),(1.8,.04)]
    a=np.array(key); from numpy import interp
    t=np.linspace(a[0,0],a[-1,0],600); e=interp(t,a[:,0],a[:,1]); k=np.hanning(61); k/=k.sum(); e=np.convolve(np.pad(e,30,'edge'),k,'valid')
    lobes=.006*np.sin((t-a[0,0])*(34 if fore else 26)); edge=interp(th,t,e+lobes*sm(.3,.6,e),left=0,right=0)
    fringe=(rng.random((R,R))*.5+noise(160,5,1,1)*.5)*.022; inside=sm(0,.004,edge-r+fringe-.011); u=np.clip(r/np.maximum(edge,1e-3),0,1.1)
    warp=(noise(5,2 if fore else 3)-.5)*.09; w=u+warp*(.4+u*.6)
    warm=np.array([.60,.47,.34]); pale=np.array([.90,.83,.71]); dark=np.array([.17,.115,.085]); rust=np.array([.50,.25,.13]); cream=np.array([.95,.91,.83])
    c=np.ones((R,R,3))*(warm if fore else pale*.5+rust*.35); mix=lambda c,col,m:c*(1-m[...,None])+col*m[...,None]
    n1=noise(9,7); n2=noise(40,8); c=mix(c,pale,sm(.35,.75,n1)*(.55 if fore else .4)); c=mix(c,dark,sm(.62,.9,n2)*.45)
    zig=.018*np.abs(((th*9)%1)*2-1)
    line=lambda at,wd:np.exp(-((w+zig-at)/wd)**2)
    if fore:
        c=mix(c,dark,sm(.30,.0,u)*.55); c=mix(c,dark,line(.33,.014)*.9); c=mix(c,cream,line(.365,.012)*.6); c=mix(c,dark,sm(.36,.5,w)*sm(.66,.5,w)*.38)
        c=mix(c,dark,line(.69,.013)*.92); c=mix(c,cream,line(.722,.013)*.75); c=mix(c,rust,sm(.74,.80,w)*sm(.9,.82,w)*.55); c=mix(c,dark,sm(.88,.97,u)*.6)
        m=np.exp(-(((th-.06)/.05)**2+((u-.50)/.045)**2)**2); c=mix(c,dark,m*.9); c=mix(c,cream,np.exp(-(((th-.06)/.026)**2+((u-.50)/.022)**2)**2)*.8)
    else:
        c=mix(c,pale,sm(.5,0,u)*.5); c=mix(c,dark,line(.56,.014)*.6); c=mix(c,cream,line(.6,.014)*.5); c=mix(c,dark,sm(.74,.84,w)*sm(1.0,.88,w)*.65); c=mix(c,rust,sm(.60,.74,w)*sm(.8,.72,w)*.4)
    cells=np.sin((th*(13 if fore else 10)+.25*np.sin(u*3))*np.pi); c=mix(c,dark,sm(.93,.99,np.abs(np.cos((th*(13 if fore else 10)+.25*np.sin(u*3))*np.pi)))*sm(.55,.95,u)*.4)
    # veins
    v=np.zeros((R,R)); roots=(-.27,-.19,-.10,.02,.16,.32,.50,.72,.98) if fore else (-.18,-.02,.18,.38,.58,.80,1.04,1.3)
    for i,q in enumerate(roots):
        path=q+(.10*(1-sm(0,.5,u)))*(np.mean(roots)-q)*2.2+.02*np.sin(u*5+i); v=np.maximum(v,np.exp(-((th-path)*r/(.0042-.0018*u))**2))
    c=c*(1-.34*v[...,None])
    # overlapping scales, rows lie across the wing and point outwards
    rows=r*190; cols=th*r*150+np.floor(rows)*.5; f=rows%1; cc=np.abs(cols%1-.5)*2; tip=f+cc**2*.45; sc=sm(1.02,.72,tip)
    idr=np.floor(rows).astype(int)*7919+np.floor(cols).astype(int)*104729; jit=((np.sin(idr*12.9898)*43758.5453)%1)
    c=c*(.72+.30*sc+.0)[...,None]*(.80+.38*jit)[...,None]
    c=c*(.94+.12*rng.random((R,R)))[...,None]
    thick=np.clip(.35+.65*v+.35*(1-u)+.25*(1-c.mean(2)),0,1); height=.5*sc*.6+v*.9+.15*jit
    lin=np.clip(c,0,1); rgba=np.dstack([lin,inside]); Image.fromarray((rgba*255).astype('uint8')).save(f'public/{kind}.webp',quality=90,exact=True)
    Image.fromarray((np.dstack([np.clip(height/1.6,0,1),thick,np.zeros((R,R))])*255).astype('uint8')).save(f'public/{kind}-b.webp',quality=88)
    bg=np.ones((R,R,3))*.05; return bg*(1-inside[...,None])+lin*inside[...,None]
im=np.hstack([wing('fore'),wing('hind')]); Image.fromarray((np.clip(im,0,1)*255).astype('uint8')).save(sys.argv[1])
