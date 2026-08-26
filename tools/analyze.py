#!/usr/bin/env python3
"""Report luminance statistics for a screenshot, and for the reference
images, so the art direction can be compared numerically instead of by
squinting at a dark PNG."""
import sys
from PIL import Image

def stats(path, label=None):
    im = Image.open(path).convert('RGB')
    w,h = im.size
    px = im.load()
    # sample grid
    vals=[]
    for y in range(0,h,3):
        for x in range(0,w,3):
            r,g,b = px[x,y]
            vals.append((r,g,b, 0.299*r+0.587*g+0.114*b))
    vals.sort(key=lambda v:v[3])
    n=len(vals)
    def p(q): return vals[min(n-1,int(q*n))]
    mean = sum(v[3] for v in vals)/n
    meanR = sum(v[0] for v in vals)/n
    meanG = sum(v[1] for v in vals)/n
    meanB = sum(v[2] for v in vals)/n
    # region means: sky (top 35%), mid, ground (bottom 35%)
    def region(y0,y1):
        s=[0,0,0,0]
        c=0
        for y in range(int(h*y0),int(h*y1),2):
            for x in range(0,w,2):
                r,g,b=px[x,y]; s[0]+=r;s[1]+=g;s[2]+=b;s[3]+=0.299*r+0.587*g+0.114*b;c+=1
        return [round(v/c,1) for v in s]
    print(f"--- {label or path} ({w}x{h})")
    print(f"    mean RGB {meanR:.1f},{meanG:.1f},{meanB:.1f}  luma {mean:.1f}")
    print(f"    luma p05={p(.05)[3]:.0f} p25={p(.25)[3]:.0f} p50={p(.5)[3]:.0f} p75={p(.75)[3]:.0f} p95={p(.95)[3]:.0f} max={vals[-1][3]:.0f}")
    print(f"    sky   {region(0,0.35)}")
    print(f"    mid   {region(0.35,0.62)}")
    print(f"    lower {region(0.62,1.0)}")
    # how much of the frame is essentially black
    dark = sum(1 for v in vals if v[3] < 12)/n
    print(f"    frac below luma 12: {dark*100:.1f}%")

for a in sys.argv[1:]:
    stats(a)
