"""One host clock, phase caps; subprocess timeout preserves cleanup/upload reserve."""
import os,signal,subprocess,sys,time
LIMITS={'prepare':7*60,'work':22*60,'cleanup':23*60,'upload':25*60}
def remaining(phase,now=None):
 start=float(os.environ['OOS_JOB_START_EPOCH']);return max(0,start+LIMITS[phase]-(time.time() if now is None else now))
if __name__=='__main__':
 phase=sys.argv[1];seconds=remaining(phase);assert seconds>0,'Absolute '+phase+' budget exhausted'
 print(f'{phase}: {seconds:.1f}s remaining on original job clock',flush=True)
 if len(sys.argv)>2:
  child=subprocess.Popen(sys.argv[2:],start_new_session=True)
  try:code=child.wait(timeout=max(0,seconds-(0 if phase=='work' else 5)))
  except subprocess.TimeoutExpired:
   # Stop the allocated process group, never the runner service or shared host.
   os.killpg(child.pid,signal.SIGTERM)
   reserve=remaining('cleanup') if phase=='work' else remaining(phase)
   try:child.wait(timeout=max(0,reserve))
   except subprocess.TimeoutExpired:os.killpg(child.pid,signal.SIGKILL);child.wait()
   code=124
  sys.exit(code)
