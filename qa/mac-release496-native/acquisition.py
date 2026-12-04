"""Bounded passive original-frame acquisition. No input, network or app APIs."""
import math, re, time
from input.policy import ancestors, modal, contains, LABELS

MAX_CAPTURES = 3
MAX_SECONDS = 10.0
BODY_STATES = ('Een mooi woord', 'Een mooi woor', 'Een mooi')


def need(ok, message):
    if not ok: raise PermissionError(message)


def finite(v):
    return type(v) in (float, int) and math.isfinite(v)


class NoExactCandidate(PermissionError):
    """Only this already-validated zero-candidate condition permits recapture."""


class Budget:
    def __init__(self, work_until, monotonic=time.monotonic, wall=time.time):
        self.monotonic, self.wall = monotonic, wall
        self.started = monotonic(); self.started_utc = wall()
        need(finite(work_until) and work_until > self.started_utc, 'Original work deadline exhausted')
        self.work_until = work_until; self.deadline = self.started + MAX_SECONDS

    def remaining(self):
        remaining = min(self.deadline-self.monotonic(), self.work_until-self.wall())
        if remaining <= 0: raise TimeoutError('Passive acquisition absolute deadline exhausted')
        return remaining


def binding(o, identity, context, input_focus, now):
    need(all(o.get(k) is True for k in ('treeComplete','active','trusted','posting','capture','ownRootVerified','documentOwned','onscreen')), 'Acquisition identity/capability/tree unavailable')
    for k in ('pid','birth','executable','executableSha256','bundleIdentifier','version'):
        need(o.get(k) == identity[k], 'Acquisition identity changed: '+k)
    need(o.get('frontmostPid') == identity['pid'] and o.get('unsafeModifiers') == [], 'Acquisition frontmost/modifiers changed')
    need(finite(o.get('at')) and 0 <= now-o['at'] <= 2, 'Acquisition live AX observation expired')
    need(o.get('windowTitle','').startswith(identity['documentName']+' ') and 'Open Office Studio' in o['windowTitle'], 'Acquisition document/window differs')
    need(type(o.get('windowId')) is int and o['windowId']>0 and contains(o['screen'],o['window']) and o['window']['width']>=800 and o['window']['height']>=600, 'Acquisition window geometry unavailable')
    nodes=o.get('nodes'); need(isinstance(nodes,list) and 0 < len(nodes) <= 12000, 'Acquisition unreadable AX nodes')
    for i,n in enumerate(nodes):
        need(isinstance(n,dict) and n.get('index')==i and isinstance(n.get('role'),str) and n['role'].strip() and n.get('discriminatorsComplete') is True, 'Acquisition incomplete AX discriminator')
        ancestors(nodes,i)
    need(not any(modal(n) for n in nodes), 'Acquisition modal blocks body')
    focus=o.get('focus'); need(type(focus) is int and 0 <= focus < len(nodes), 'Acquisition focus unavailable')
    chain=ancestors(nodes,focus); need(nodes[chain[-1]]['role']=='AXWindow', 'Acquisition focus outside own window')
    n=nodes[focus]
    need(n.get('enabled') is True and n.get('hidden') is False and n.get('secure') is False and n.get('subrole') != 'AXSecureTextField', 'Acquisition unsafe/invisible focus')
    if input_focus:
        matches=[i for i,n in enumerate(nodes) if n['role']=='AXTextArea' and LABELS[context] in (n.get('title'),n.get('description'))]
        need(matches==[focus], 'Acquisition intended document input is not focused')
    # Stable actual focus, ancestry and caret geometry across all passive reads;
    # the first focus-only acquisition may initially have another safe focus.
    focus_chain=[{k:nodes[i].get(k) for k in ('index','parent','role','subrole','title','description','identifier','frame')} for i in chain]
    return {k:o[k] for k in ('pid','birth','executable','executableSha256','windowId','windowTitle','window','screen')} | {'focusChain':focus_chain}


def original_target(ocr, legacy, pid, image_sha, text, target):
    """Validate integrity/geometry *before* identifying the sole retryable miss."""
    need(text in BODY_STATES, 'Unexpected immutable synthetic body state')
    need(isinstance(image_sha,str) and re.fullmatch('[a-f0-9]{64}',image_sha) is not None, 'Invalid original image hash')
    need(ocr.get('imageSha256')==image_sha and ocr.get('imageModified') is False and ocr.get('editorInputSent') is False, 'Original OCR hash/mode differs')
    need(legacy.get('applicationActive') is True and legacy.get('frontmostPid')==pid and legacy.get('screenCaptureAuthorized') is True, 'Original capture identity unavailable')
    windows=legacy.get('ownedScreenWindows',[]); need(len(windows)==1 and windows[0]['pid']==pid, 'Ambiguous original window')
    b=windows[0]['bounds']; d=legacy['mainDisplay']['bounds']
    need(all(finite(r.get(k)) for r in (b,d) for k in ('X','Y','Width','Height')), 'Bad original window geometry')
    need(b['Width']>=800 and b['Height']>=600 and b['X']>=d['X'] and b['Y']>=d['Y'] and b['X']+b['Width']<=d['X']+d['Width'] and b['Y']+b['Height']<=d['Y']+d['Height'], 'Original window not wholly onscreen')
    need(all(finite(ocr.get(k)) and ocr[k]>0 for k in ('width','height')), 'Bad original image dimensions')
    sx,sy=ocr['width']/b['Width'],ocr['height']/b['Height']
    need(1<=sx<=3 and abs(sx-sy)<=.001, 'Original image/window scale differs')
    candidates=ocr.get('observations'); need(isinstance(candidates,list) and len(candidates)<=12000, 'Unreadable original OCR observations')
    for n in candidates:
        need(isinstance(n,dict) and isinstance(n.get('text'),str) and finite(n.get('confidence')) and 0<=n['confidence']<=1, 'Corrupt original OCR candidate')
        r=n.get('normalizedBottomLeft'); need(isinstance(r,dict) and all(finite(r.get(k)) for k in ('x','y','width','height')), 'Corrupt original OCR box')
        need(r['width']>0 and r['height']>0 and r['x']>=0 and r['y']>=0 and r['x']+r['width']<=1 and r['y']+r['height']<=1, 'Original OCR box outside image')
    exact=[n for n in candidates if n['text']==text]
    need(len(exact)<=1, 'Ambiguous original exact body candidates')
    if exact: need(exact[0]['confidence']>=.8, 'Exact body candidate has low confidence; no replacement')
    for n in candidates:
        r=n['normalizedBottomLeft']; y=b['Y']+(1-r['y']-r['height']/2)*b['Height']
        need(not (b['Y']+235<y<b['Y']+b['Height']-35 and n['confidence']>=.8 and n['text'] in BODY_STATES and n['text']!=text), 'Conflicting immutable body state')
    if not exact: raise NoExactCandidate('Zero exact original body candidate')
    # Original strict target policy remains byte-identical; its remaining
    # geometry/body checks propagate as hard failures, never recapture reasons.
    return target(ocr,legacy,pid,image_sha,text)


def acquire(*, inspect, capture, identity, context, input_focus, text, target, save,
            work_until, monotonic=time.monotonic, wall=time.time):
    budget=Budget(work_until,monotonic,wall)
    report={'startedUTCSeconds':budget.started_utc,'startedMonotonic':budget.started,'absoluteMonotonicDeadline':budget.deadline,
            'originalWorkUntilUTCSeconds':work_until,'maximumSeconds':MAX_SECONDS,'maximumCaptures':MAX_CAPTURES,
            'noInputSent':True,'context':context,'expectedExactText':text,'attempts':[],'status':'RUNNING'}
    baseline=None
    try:
        for number in range(1,MAX_CAPTURES+1):
            row={'attempt':number,'startedUTCSeconds':wall()}; report['attempts'].append(row)
            before=inspect(budget.remaining()); bound=binding(before,identity,context,input_focus,wall())
            if baseline is None: baseline=bound
            need(bound==baseline, 'Acquisition identity/focus/window geometry changed')
            row.update(beforeAXAtUTCSeconds=before['at'],windowId=before['windowId'],actualFocus=before['focus'])
            budget.remaining()
            frame=capture(budget,row)  # No input; each command clips its timeout.
            budget.remaining()
            after=inspect(budget.remaining()); current=binding(after,identity,context,input_focus,wall())
            need(current==baseline, 'Acquisition identity/focus/window geometry changed during capture')
            row['afterAXAtUTCSeconds']=after['at']
            budget.remaining()
            need(finite(frame.get('capturedUTCSeconds')) and budget.started_utc<=frame['capturedUTCSeconds']<=wall() and 0<=wall()-frame['capturedUTCSeconds']<10, 'Original frame time is stale/inconsistent')
            w=after['window'];s=after['screen']
            legacy={'applicationActive':after['active'],'frontmostPid':after['frontmostPid'],'screenCaptureAuthorized':after['capture'],
                    'ownedScreenWindows':[{'pid':identity['pid'],'id':after['windowId'],'bounds':{'X':w['x'],'Y':w['y'],'Width':w['width'],'Height':w['height']}}],
                    'mainDisplay':{'bounds':{'X':s['x'],'Y':s['y'],'Width':s['width'],'Height':s['height']}}}
            try: result=original_target(frame['ocr'],legacy,identity['pid'],frame['imageSha256'],text,target)
            except NoExactCandidate as error:
                row.update(status='ZERO_EXACT_CANDIDATE_REJECTED',reason=str(error),completedUTCSeconds=wall())
                if number==MAX_CAPTURES: raise PermissionError('Passive acquisition exhausted three original captures') from error
                budget.remaining(); continue
            budget.remaining(); row.update(status='EXACT_ORIGINAL_BODY_TARGET',completedUTCSeconds=wall())
            report['status']='EXACT_ORIGINAL_BODY_TARGET'
            return result,frame,after
    except BaseException as error:
        report.update(status='BLOCKED',errorType=type(error).__name__,error=str(error))
        if report['attempts'] and report['attempts'][-1].get('status') is None: report['attempts'][-1].update(status='HARD_FAILURE',error=str(error))
        raise
    finally:
        report['elapsedSeconds']=monotonic()-budget.started
        report['completedUTCSeconds']=wall()
        save(report)
