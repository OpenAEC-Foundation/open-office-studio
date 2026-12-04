"""Bounded prefix capture and verified private-session cleanup; Linux backend is never used by pure tests."""
import hashlib,os,pathlib,selectors,signal,subprocess,sys,time
PER_STREAM=32768
PER_COMMAND=49152
TOTAL_OUTPUT=131072
TERM=15
KILL=9  # Linux/POSIX signals; pure Windows models never invoke an OS signal.
WRAPPER="import os,sys; assert os.read(0,1)==b'G'; os.execvp(sys.argv[1],sys.argv[1:])"
class Capture:
    def __init__(self,out,index,budget):
        self.budget=budget;self.total=0;self.overflow=False;self.rows={};self.files={};self.hashes={}
        for name in ['stdout','stderr']:
            self.rows[name]={'retainedBytes':0,'observedBytesAtLeast':0,'overflow':False,'truncated':False,'eof':False};self.files[name]=(out/('command-'+str(index)+'.'+name)).open('xb');self.hashes[name]=hashlib.sha256()
    def accept(self,name,data):
        r=self.rows[name]
        if not data:r['eof']=True;return
        r['observedBytesAtLeast']+=len(data);keep=min(len(data),PER_STREAM-r['retainedBytes'],PER_COMMAND-self.total,TOTAL_OUTPUT-self.budget['retained'])
        prefix=data[:keep];self.files[name].write(prefix);self.hashes[name].update(prefix);r['retainedBytes']+=keep;self.total+=keep;self.budget['retained']+=keep
        if keep<len(data):r['overflow']=r['truncated']=self.overflow=True
    def close(self):
        for name,r in self.rows.items():
            self.files[name].close();r['prefixSha256']=self.hashes[name].hexdigest();r['fullSha256']=r['prefixSha256'] if r['eof'] and not r['truncated'] else None
        return self.rows
def same(a,b):return all(a.get(k)==b.get(k) for k in ['pid','startTicks','uids','pgid','sid'])
def owned(group,row):return row['sid']==group['sid'] and row['startTicks']>=group['leaderStartTicks'] and row['uids']==[group['uid']]*4 and (row['pid']!=group['leader'] or row['startTicks']==group['leaderStartTicks'])
def close_group(group,ops,deadline):
    if group.get('closed'):return True
    if not group.get('qualified'):group['closed']=False;return False
    grace=ops.now()+100;phase=0
    while ops.now()<deadline:
        snap=ops.snapshot(group,deadline);group['lastSnapshot']=snap
        for row in snap['members']:
            if not any(same(row,old) for old in group['everMembers']):group['everMembers'].append(row)
        if snap['unknown'] or any(not owned(group,r) for r in snap['members']):group['closed']=False;group['refusal']='unknown or foreign session identity';return False
        if not snap['members']:group['closed']=True;group['closedAtMs']=ops.now();return True
        if len(group['everMembers'])>128:group['closed']=False;group['refusal']='member inventory cap';return False
        if phase<2 and ops.now()>=grace:
            sig=TERM if phase==0 else KILL
            for row in snap['members']:
                if ops.now()>=deadline:break
                accepted=ops.signal_owned(group,row,sig,deadline);group['signals'].append({'identity':row,'signal':int(sig),'accepted':accepted})
                if not accepted:group['closed']=False;group['refusal']='identity could not be requalified for signal';return False
            phase+=1;grace=ops.now()+150
        ops.sleep(min(20,max(0,deadline-ops.now())))
    group['closed']=False;group['refusal']='closure deadline';return False
class LinuxOps:
    def __init__(self):self.selectors={};self.processes={}
    def now(self):return int(time.time()*1000)
    def sleep(self,ms):time.sleep(ms/1000)
    def identity(self,pid):
        def bounded(path):
            with open(path,'rb') as f:data=f.read(16385)
            assert len(data)<=16384;return data.decode('ascii')
        text=bounded('/proc/'+str(pid)+'/stat');fields=text[text.rindex(')')+2:].split();status=bounded('/proc/'+str(pid)+'/status');uids=next(l for l in status.splitlines() if l.startswith('Uid:')).split()[1:]
        return {'pid':pid,'pgid':int(fields[2]),'sid':int(fields[3]),'startTicks':int(fields[19]),'uids':list(map(int,uids))}
    def spawn(self,argv):
        p=subprocess.Popen([sys.executable,'-c',WRAPPER,*argv],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,start_new_session=True)
        self.processes[p.pid]=p;selector=selectors.DefaultSelector()
        for name in ['stdout','stderr']:
            stream=getattr(p,name);os.set_blocking(stream.fileno(),False);selector.register(stream,selectors.EVENT_READ,name)
        self.selectors[p.pid]=selector;return p
    def qualify(self,p):
        row=self.identity(p.pid);assert row['pgid']==row['sid']==p.pid and row['uids']==[os.geteuid()]*4
        return {'leader':p.pid,'leaderStartTicks':row['startTicks'],'sid':p.pid,'pgid':p.pid,'uid':os.geteuid(),'qualified':True,'everMembers':[row],'signals':[],'closed':False}
    def release(self,p):p.stdin.write(b'G');p.stdin.flush();p.stdin.close()
    def poll(self,p):return p.poll()
    def read_ready(self,p,seconds):
        selector=self.selectors[p.pid];events=[]
        if not selector.get_map():time.sleep(seconds);return events
        for key,_ in selector.select(seconds):
            try:data=os.read(key.fileobj.fileno(),4096)
            except BlockingIOError:continue
            events.append((key.data,data))
            if not data:selector.unregister(key.fileobj);key.fileobj.close()
        return events
    def snapshot(self,group,deadline):
        for p in self.processes.values():p.poll()
        members=[];unknown=[];count=0
        with os.scandir('/proc') as entries:
            for entry in entries:
                if not entry.name.isdigit():continue
                if self.now()>=deadline:unknown.append('snapshot deadline');break
                count+=1
                if count>4096:unknown.append('proc scan cap');break
                try:r=self.identity(int(entry.name))
                except (FileNotFoundError,ProcessLookupError):continue
                except Exception as e:
                    unknown.append(type(e).__name__+':PID'+entry.name)
                    if len(unknown)>=16:break
                    continue
                if r['sid']==group['sid'] or r['pgid']==group['pgid']:members.append(r)
        return {'members':members,'unknown':unknown}
    def signal_owned(self,group,row,sig,deadline):
        fd=None
        try:
            if self.now()>=deadline:return False
            fd=os.pidfd_open(row['pid'],0);current=self.identity(row['pid'])
            if self.now()>=deadline or not same(current,row) or not owned(group,current):return False
            signal.pidfd_send_signal(fd,sig,None,0);return True
        except ProcessLookupError:return True
        except Exception:return False
        finally:
            if fd is not None:os.close(fd)
    def close_pipes(self,p):
        self.selectors[p.pid].close()
        for name in ['stdin','stdout','stderr']:
            stream=getattr(p,name)
            if not stream.closed:stream.close()
def run_command(argv,out,index,work,closure,groups,budget,ops):
    row={'argv':argv,'startedAtMs':ops.now(),'deadline':min(work,ops.now()+5000),'wrapper':WRAPPER};capture=Capture(out,index,budget);group={'qualified':False,'closed':False,'signals':[],'everMembers':[]};groups.append(group);p=None
    try:
        assert ops.now()<row['deadline'],'work deadline'
        p=ops.spawn(argv);group.update(ops.qualify(p));ops.release(p)
        while ops.now()<row['deadline']:
            for name,data in ops.read_ready(p,min(.02,max(0,(row['deadline']-ops.now())/1000))):capture.accept(name,data)
            row['exit']=ops.poll(p)
            if capture.overflow or (all(r['eof'] for r in capture.rows.values()) and row['exit'] is not None):break
        row['timeout']=row.get('exit') is None or not all(r['eof'] for r in capture.rows.values())
    except Exception as e:row['error']={'type':type(e).__name__,'message':str(e)}
    finally:
        row['streams']=capture.close();row['overflow']=capture.overflow
        close_group(group,ops,closure)
        if p is not None:ops.close_pipes(p)
        row['group']=group;row['endedAtMs']=ops.now();row['complete']=not row.get('error') and not row.get('timeout',True) and not row['overflow'] and group['closed'] and not group['signals']
    return row
