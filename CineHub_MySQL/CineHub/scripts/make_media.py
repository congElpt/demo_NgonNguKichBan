from PIL import Image, ImageDraw, ImageFont
import json, math, random, subprocess
from pathlib import Path
root=Path(__file__).resolve().parent.parent
out=root/'public'/'media'; out.mkdir(parents=True,exist_ok=True)
rows=json.loads((root/'src'/'catalog.json').read_text())
w,h=960,540
col=lambda s:tuple(bytes.fromhex(s))
mix=lambda x,y,t:tuple(int(a+(b-a)*t) for a,b in zip(x,y))
for ix,(slug,title,genre,country,yr,desc,dark,light,sun,kind) in enumerate(rows):
 rng=random.Random(551+ix);D,L,S=map(col,(dark,light,sun));im=Image.new('RGB',(w,h))
 dr=ImageDraw.Draw(im);mid=w*(.62+ix%3*.05);sy=198+12*(ix%3)
 for y in range(h):
  t=y/h
  dr.line((0,y,w,y),fill=mix(D,L,min(1,t*1.55)))
 for i in range(110):
  x,y=rng.randrange(w),rng.randrange(255); a=rng.randrange(1,4)
  dr.ellipse((x,y,x+a,y+a),fill=mix(D,S,rng.uniform(.18,.59)))
 rr=52 if kind!='orbit' else 110
 if ix not in (1,4,7):dr.ellipse((mid-rr,sy-rr,mid+rr,sy+rr),fill=S)
 if kind=='city':
  dr.rectangle((0,372,w,h),fill=mix(D,(6,10,17),.56))
  for j in range(3):
   x=-10
   while x<w:
    ww=rng.randint(12,51); top=rng.randint(215+j*24,337+j*32)
    dr.rectangle((x,top,x+ww,384+j*23),fill=mix(D,(11,13,22),.19+j*.27))
    for bx in range(x+6,x+ww-3,7):
     for by in range(top+9,384+j*23,12):
      if rng.random()<.33: dr.rectangle((bx,by,bx+2,by+3),fill=mix(L,S,rng.random()))
    x+=ww+rng.randint(2,8)
  for j in range(240):
   x=rng.randrange(w);y=rng.randrange(435,h)
   dr.line((x,y,x+rng.randint(2,36),y), fill=mix(D,S,rng.uniform(.13,.44)),width=1)
 elif kind=='orbit':
  for r in (160,180,212):
   dr.arc((mid-r,sy-r*.42,mid+r,sy+r*.55),2,186,fill=mix(L,S,.68),width=2)
  for j in range(5):
   yy=sy+30+j*12
   dr.arc((mid-rr+7,yy-31,mid+rr-7,yy+25),0,169,fill=mix(D,S,.52),width=2)
  dr.polygon([(0,522),(166,462),(264,467),(395,415),(582,471),(740,432),(960,498),(960,540),(0,540)],fill=mix(D,(8,10,17),.55))
 else:
  for j in range(5):
   y=275+j*34
   if kind in ('sea','dune'):
    pts=[(x,y+math.sin(x/(145+j*32)+j*.7)*(18+j*6)+math.cos(x/110)*9) for x in range(0,w+8,8)]
   else:
    pts=[(x,y+rng.uniform(-29-j*3,27+j*4)+math.sin(x/95+j)*37) for x in range(-40,w+65,40)]
   dr.polygon(pts+[(w,h),(0,h)],fill=mix(L,(9,18,22),.21+j*.145))
   if kind=='forest':
    for x in range(rng.randrange(6,22),w,27-j*3):
     yy=y+rng.randrange(-14,24); ht=rng.randint(14+j*5,40+j*9)
     dr.polygon([(x-ht*.22,yy),(x,yy-ht),(x+ht*.22,yy)],fill=mix(D,(7,17,19),.2+j*.15))
  if kind=='sea':
   for j in range(100):
    x=rng.randrange(w); y=rng.randrange(305,h);dr.line((x,y,x+rng.randrange(2,70),y),fill=mix(D,S,rng.uniform(.22,.52)))
 if ix==4:
  cp=(int(w*.69),303)
  for off in (-76,-50,49,75):
   dr.line((cp[0],cp[1],cp[0]+off*4,h),fill=mix(D,S,.62 if abs(off)>60 else .37),width=5)
  for j in range(9):
   yy=316+j*j*3
   if yy>h:break
   span=int((yy-295)*1.04);dr.line((cp[0]-span,yy,cp[0]+span,yy),fill=mix(D,L,.54),width=3)
  for x,y,ht in ((200,495,152),(377,440,112),(488,398,77),(555,367,50),(831,425,100)):
   dr.rectangle((x-3,y-ht,x+3,y),fill=(19,27,37));dr.ellipse((x-13,y-ht-8,x+13,y-ht+8),fill=S)
 if ix==7:
  cx,cy=676,177
  dark2=(22,24,38)
  dr.ellipse((cx-111,cy-38,cx+94,cy+58),outline=mix(S,L,.35),width=2)
  for radius in (26,55,90):dr.arc((cx-radius,cy-radius,cx+radius,cy+radius),195,295,fill=mix(S,L,.28),width=3)
  dr.line((cx,cy,cx-108,350),fill=dark2,width=8);dr.line((cx-108,350,cx-151,487),fill=dark2,width=14)
  dr.line((cx-108,350,cx-68,487),fill=dark2,width=13);dr.line((cx-150,486,cx-68,486),fill=dark2,width=9)
  dr.arc((cx-150,cy-95,cx+71,cy+118),23,166,fill=(24,25,38),width=18)
 for j in range(6000):
  x,y=rng.randrange(w),rng.randrange(h); k=rng.randint(-10,12)
  im.putpixel((x,y),tuple(max(0,min(255,a+k)) for a in im.getpixel((x,y))))
 im.save(out/(slug+'.jpg'),quality=91,optimize=True)
 fps=24; count=336
 ff=['ffmpeg','-hide_banner','-loglevel','error','-y','-loop','1','-i',str(out/(slug+'.jpg')),'-f','lavfi','-i',f'sine=frequency={92+(ix*9)}:sample_rate=44100:duration=14','-vf',f"scale=1920:1080,zoompan=z='1+0.00037*on':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1280x720:fps={fps},fade=t=in:d=0.5,fade=t=out:st=13:d=1,format=yuv420p",'-af','volume=0.027,afade=t=in:d=1.6,afade=t=out:st=11:d=3','-t','14','-c:v','libx264','-threads','2','-preset','fast','-crf','25','-c:a','aac','-movflags','+faststart',str(out/(slug+'.mp4'))]
 subprocess.run(ff,check=True)
