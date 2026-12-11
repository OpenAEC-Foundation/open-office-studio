"""One absolute consumer work alarm; unchanged consumer handles its separate <=60s cleanup."""
import json,pathlib,runpy,signal,sys,time
request=pathlib.Path(sys.argv[sys.argv.index('--request')+1]);r=json.loads(request.read_bytes())
remaining=r['workDeadlineMs']/1000-time.time();assert 0<remaining<=900
def ended(*_):raise RuntimeError('Original externally allocated native work deadline')
signal.signal(signal.SIGALRM,ended);signal.setitimer(signal.ITIMER_REAL,remaining)
research=pathlib.Path(__file__).resolve().parents[1]/'issue403-research-20261211'
sys.path.insert(0,str(research))
try:runpy.run_path(str(research/'native.py'),run_name='__main__')
finally:signal.setitimer(signal.ITIMER_REAL,0)
