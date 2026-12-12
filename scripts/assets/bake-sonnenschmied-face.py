"""Repaint the lower face in the existing CC0 head atlas using the private neutral reference.
Run from the repository root with Pillow. The input photo is never copied into the game.
"""
import json
import struct
import sys
from pathlib import Path
from math import exp
from PIL import Image, ImageFilter

def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)

data = Path('public/models/body_m.glb').read_bytes()
length = struct.unpack_from('<I', data, 12)[0]
doc = json.loads(data[20:20+length])
def attribute(index):
    desc = doc['accessors'][index]
    view = doc['bufferViews'][desc['bufferView']]
    fmt = '<' + {'SCALAR':'', 'VEC2':'2', 'VEC3':'3'}[desc['type']] + {5123:'H', 5125:'I', 5126:'f'}[desc['componentType']]
    start = 28 + length + view.get('byteOffset', 0) + desc.get('byteOffset', 0)
    stride = view.get('byteStride', struct.calcsize(fmt))
    return [struct.unpack_from(fmt, data, start + k * stride) for k in range(desc['count'])]
mesh = doc['meshes'][next(n['mesh'] for n in doc['nodes'] if n.get('name') == 'SuperHero_Male')]['primitives'][0]
pos = attribute(mesh['attributes']['POSITION'])
uv = attribute(mesh['attributes']['TEXCOORD_0'])
indices = [v for v, in attribute(mesh['indices'])]
atlas = Image.open('public/models/tex/lab/max_claude_q.png').convert('RGB')
photo = Image.open(sys.argv[1]).convert('RGB').crop((70,380,645,1060)).resize((370,438),Image.Resampling.LANCZOS)
photo = photo.filter(ImageFilter.GaussianBlur(.55))
pixels = atlas.load()
for offset in range(0,len(indices),3):
    ii=indices[offset:offset+3]
    if min(pos[i][1] for i in ii)<1.55 or max(max(uv[i]) for i in ii)>.5: continue
    (a,b),(c,d),(e,f)=[(uv[i][0]*1024,uv[i][1]*1024) for i in ii]
    det=(d-f)*(a-e)+(e-c)*(b-f)
    if abs(det)<.001: continue
    for py in range(max(0,int(min(b,d,f))),min(512,int(max(b,d,f))+1)):
        for px in range(max(0,int(min(a,c,e))),min(512,int(max(a,c,e))+1)):
            u=((d-f)*(px+.5-e)+(e-c)*(py+.5-f))/det
            v=((f-b)*(px+.5-e)+(a-e)*(py+.5-f))/det
            if min(u,v,1-u-v)<-.008: continue
            x,y,z=[u*pos[ii[0]][k]+v*pos[ii[1]][k]+(1-u-v)*pos[ii[2]][k] for k in range(3)]
            # Front-facing skin from the lower lip to the jaw, feathered before the eyeglass rims.
            mix=.91*smooth(-.015,.057,z)*(1-smooth(1.643,1.658,y))*smooth(1.567,1.584,y)
            if mix<=0: continue
            sx=min(369,max(0,round(194+x*1740)));sy=min(437,max(0,round(315-(y-1.622)*1960)))
            sample = photo.getpixel((sx,sy))
            jaw = smooth(.030,.052,-x)*(1-smooth(1.619,1.633,y))
            opposite = photo.getpixel((min(369,388-sx),sy))
            src = [left*(1-jaw)+right*jaw for left,right in zip(sample,opposite)]
            avg=sum(src)/3
            color=[min(255,max(0,(k*.77+avg*.23)*gain+lift)) for k,gain,lift in zip(src,[1.09,1.05,1.06],[19,19,17])]
            pixels[px,py]=tuple(round(old*(1-mix)+new*mix) for old,new in zip(pixels[px,py],color))
atlas.save('scripts/assets/sonnenschmied-face.png',optimize=True)
