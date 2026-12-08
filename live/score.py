"""Original music for the live board. Regenerate with numpy and ffmpeg."""
import numpy as np, subprocess
R=44100
rng=np.random.default_rng(12)
pi=np.pi
def mix(at,y,pan=0):
 i=round(at*beat*R);n=min(len(y),len(out)-i)
 if n>0:out[i:i+n]+=y[:n,None]*np.array([1-pan,1+pan])
def note(at,midi,dur,kind,amp,pan=0):
 length=beat*dur;t=np.arange(round(R*(length+.13)))/R
 f=440*2**((midi-69)/12);p=2*pi*f*t
 env=np.minimum(1,t/.009)*np.exp(-np.maximum(0,t-length)/.032)
 if kind=='horn':
  p=p+.14*np.sin(2*pi*5*t)+2*np.exp(-t*65)
  y=sum(np.sin(p*h+det*t*h)*np.exp(-h*(.21+.17*t))/(h**.35) for h in range(1,12) for det in [-5,4])*.44
  env*=np.minimum(1,t/.027)*(.66+.34*np.exp(-t*6))
 elif kind=='bass':
  y=np.sin(p)+.38*np.sin(2*p)+.23*np.sin(3*p)*np.exp(-t*9)+.15*np.sin(5*p)*np.exp(-t*14)
  env*=np.exp(-t*2)
 elif kind=='keys':
  y=np.sin(p+1.7*np.exp(-t*10)*np.sin(2*p))+.26*np.sin(2.003*p)
  env*=np.exp(-t*3)
 else:y=np.sin(p)+.36*np.sin(2*p);env*=np.exp(-t*6)
 mix(at,y*env*amp,pan)
def drum(at,k,a):
 t=np.arange(R//2)/R;n=rng.normal(size=len(t));h=np.diff(n,prepend=0)
 if k=='kick':y=np.sin(2*pi*(51*t+2.6*(1-np.exp(-t*47))))*np.exp(-t*11)+.16*h*np.exp(-t*300)
 if k=='snare':y=(.46*n+.45*np.sin(2*pi*191*t)*np.exp(-t*24))*np.exp(-t*15)
 if k=='hat':y=h*np.exp(-t*55)
 if k=='crash':y=h*np.exp(-t*8)
 mix(at,y*a,.15 if k=='hat' else 0)
def save(name):
 for delay,vol in [(.047,.09),(.091,.075),(.177,.065),(.267,.055)]:
  n=int(delay*R);out[n:]+=out[:-n,::-1]*vol
 y=np.tanh(out*1.24);y[-900:]*=np.linspace(1,0,900)[:,None]
 subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar',str(R),'-ac','2','-i','-','-b:a','192k','assets/'+name+'.mp3'],input=(y*.89/np.max(abs(y))).astype('float32').tobytes(),check=True)
beat=60/120;out=np.zeros((int(64*beat*R),2))
changes=[(36,[52,55,58,62]),(41,[51,55,57,60]),(38,[53,57,60,64]),(43,[53,57,59,62]),(36,[52,55,58,62]),(45,[55,59,61,64]),(38,[53,57,60,64]),(43,[53,57,59,62])]
mel=[[72,76,79,81,79],[75,77,81,79,77],[74,77,81,84,81],[83,79,74,77,71],[72,76,79,82,84],[85,81,79,76,73],[74,77,81,84,86],[83,81,79,77,74]]
for b in range(16):
 t=b*4;r,c=changes[b%8]
 for j in range(8):drum(t+j*.5,'hat',.036 if j%2 else .021)
 for j in [0,1.5,2,3.5]:drum(t+j,'kick',.42)
 for j in [1,3]:drum(t+j,'snare',.38)
 if b%4==0:drum(t,'crash',.09)
 if b%4==3:
  for j in [3.25,3.5,3.75]:drum(t+j,'snare',.19)
 for j,n in zip([0,.75,1.5,2,2.75,3.5],[0,12,7,0,10,7]):note(t+j,r+n,.41,'bass',.36)
 for j in [.5,1.75,2.5,3.25]:
  for n in c:note(t+j,n,.19,'keys',.087,-.27)
 for j,(offset,d) in enumerate([(0,.59),(.75,.18),(1.5,.36),(2,.7),(3.25,.48)] if b<8 else [(0,.27),(.5,.65),(1.75,.2),(2.5,.38),(3,.66)]):
  m=mel[b%8][j];note(t+offset,m,d,'horn',.19,.16);note(t+offset,m-12,d,'horn',.13,-.18)
  if j in [0,3]:note(t+offset,min(c,key=lambda n:abs(n+12-(m-4)))+12,d,'horn',.085,-.35)
save('theme')
beat=.5;out=np.zeros((8*R,2))
for j in range(32):
 note(j/2,[38,38,41,36][j//8],.27,'bass',.23)
 note(j/2,[62,69,65,72,69,65,64,69][j%8],.2,'keys',.085,(-1)**j*.25)
 drum(j/2,'hat',.018)
 if j%2==0:drum(j/2,'kick',.18)
save('clock')
out=np.zeros((4*R,2))
for at,notes,d in [(0,[60,64,67],.35),(.5,[62,65,69],.35),(1,[64,67,72],.65),(2,[65,69,74],.45),(2.5,[67,71,77],.33),(3,[60,67,72,76,84],3)]:
 for n in notes:note(at,n,d,'horn',.16)
 note(at,notes[0]-24,d,'bass',.4);drum(at,'kick',.4);drum(at,'crash',.1)
save('victory')
