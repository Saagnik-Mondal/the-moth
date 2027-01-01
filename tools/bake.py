# turns the simulated cloth heights into one picture each: slope x, slope y, height
import numpy as np, sys
from PIL import Image
for src,dst in zip(sys.argv[1::2],sys.argv[2::2]):
    H=np.load(src).astype('float64'); H=np.where(np.isnan(H),np.nanmin(H),H); d=3.7/H.shape[0]; gy,gx=np.gradient(H,d); e=lambda s:np.sign(s)*np.sqrt(np.clip(np.abs(s)/2.5,0,1))*.5+.5
    lo,hi=H.min(),H.max(); print(dst,'range',round(hi-lo,4)); Image.fromarray((np.dstack([e(gx),e(-gy),(H-lo)/(hi-lo)])*255+.5).astype('uint8')).save(dst,lossless=True,quality=80)
