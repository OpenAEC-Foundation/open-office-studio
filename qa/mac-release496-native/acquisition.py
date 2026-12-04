"""Bounded passive original-frame acquisition. No input, network or app APIs."""
import copy, math, re, time
from input.policy import ancestors, modal, contains, LABELS
from focus_contract import V1,V2,VERSIONS,comparison

MAX_CAPTURES = 3
MAX_SECONDS = 10.0
BODY_STATES = ('Een mooi woord', 'Een mooi woor', 'Een mooi')
INTERACTION_CHANNELS = ('observations',)
OCR_MODE = 'WRITER_FULL_PHRASE_BODY_ONLY'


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


def original_target(ocr, legacy, pid, image_sha, text, target, *, diagnostics=None, provenance=None):
    """Validate integrity/geometry *before* identifying the sole retryable miss."""
    need(text in BODY_STATES and len(text.split())>1 and INTERACTION_CHANNELS==('observations',), 'Unexpected immutable interaction mode/body state')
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
    # Classification is literal/mode-bound BEFORE geometry. No target, known
    # body state or other interaction candidate can become an auxiliary record.
    exact=[n for n in candidates if isinstance(n,dict) and n.get('text')==text]
    need(len(exact)<=1, 'Ambiguous original exact body candidates')
    body={'x':b['X'],'y':b['Y']+235,'width':b['Width'],'height':b['Height']-270}
    body_bottom=body['y']+body['height']; window_right=b['X']+b['Width'];window_bottom=b['Y']+b['Height']
    for index,n in enumerate(candidates):
        need(isinstance(n,dict) and isinstance(n.get('text'),str) and finite(n.get('confidence')) and 0<=n['confidence']<=1, 'Corrupt original OCR candidate')
        r=n.get('normalizedBottomLeft'); need(isinstance(r,dict) and all(finite(r.get(k)) for k in ('x','y','width','height')), 'Corrupt original OCR box')
        need(0<r['width']<=1 and 0<r['height']<=1 and finite(r['x']+r['width']) and finite(r['y']+r['height']), 'Invalid original OCR extent')
        left=b['X']+r['x']*b['Width'];right=left+r['width']*b['Width']
        top=b['Y']+(1-r['y']-r['height'])*b['Height'];bottom=b['Y']+(1-r['y'])*b['Height']
        need(all(finite(v) for v in [left,right,top,bottom]), 'Overflowing raw OCR geometry')
        inside=r['x']>=0 and r['y']>=0 and r['x']+r['width']<=1 and r['y']+r['height']<=1
        critical=n['text'] in BODY_STATES  # all interaction literals in this mode
        if critical:
            need(inside, 'Critical body/interaction box outside image')
            need(n['confidence']>=.8, 'Exact/known body candidate has low confidence; no replacement')
            need(left>=body['x'] and right<=window_right and top>body['y'] and bottom<body_bottom, 'Critical body/interaction box outside native body')
            need(n['text']==text, 'Conflicting immutable body state')
        elif not inside:
            # Only raw, finite, positive, image-sized NON-candidates intersecting
            # the bottom status region and strictly disjoint from body qualify.
            # Intersections are predicates, not clipped/normalized coordinates.
            need(top>body_bottom and top<window_bottom and bottom>body_bottom and left<window_right and right>b['X'], 'Unqualified non-candidate out-of-image region/body overlap')
            need(isinstance(diagnostics,list) and isinstance(provenance,dict) and isinstance(provenance.get('ocrSha256'),str) and re.fullmatch('[a-f0-9]{64}',provenance['ocrSha256']) and finite(provenance.get('capturedUTCSeconds')), 'Unbound non-action diagnostic')
            diagnostics.append({'classification':'NON_ACTIONABLE_IN_FIXED_WRITER_MODE_DIAGNOSTIC','mode':OCR_MODE,'channel':'observations','rowIndex':index,
                'rawObservation':copy.deepcopy(n),'originalImageSha256':image_sha,'originalOcrSha256':provenance['ocrSha256'],
                'capturedUTCSeconds':provenance['capturedUTCSeconds'],'bodyROIFromCurrentNativeWindow':body,
                'coordinatesModified':False,'actionAuthority':False,'inputPointAuthority':False})
    if not exact: raise NoExactCandidate('Zero exact original body candidate')
    # Original strict target policy remains byte-identical; its remaining
    # geometry/body checks propagate as hard failures, never recapture reasons.
    return target(ocr,legacy,pid,image_sha,text)


def acquire(*, inspect, capture, identity, context, input_focus, text, target, save,
            work_until, monotonic=time.monotonic, wall=time.time,contract_version=V1):
    need(context=='writer','This fixed OCR interaction mode is Writer-only')
    need(contract_version in VERSIONS and (contract_version!=V2 or input_focus is True),'Invalid passive focus contract/phase')
    budget=Budget(work_until,monotonic,wall)
    report={'startedUTCSeconds':budget.started_utc,'startedMonotonic':budget.started,'absoluteMonotonicDeadline':budget.deadline,
            'originalWorkUntilUTCSeconds':work_until,'maximumSeconds':MAX_SECONDS,'maximumCaptures':MAX_CAPTURES,
            'noInputSent':True,'context':context,'expectedExactText':text,'attempts':[],'status':'RUNNING'}
    baseline=None
    if contract_version==V2:report['focusBindingContract']=V2
    try:
        for number in range(1,MAX_CAPTURES+1):
            row={'attempt':number,'startedUTCSeconds':wall()}; report['attempts'].append(row)
            before=inspect(budget.remaining()); bound=binding(before,identity,context,input_focus,wall())
            bound,bd=comparison(before,bound,contract_version,context=context,input_focus=input_focus)
            if bd is not None:row['beforeFocusOrdinalDiagnostic']=bd
            if baseline is None: baseline=bound
            need(bound==baseline, 'Acquisition identity/focus/window geometry changed')
            row.update(beforeAXAtUTCSeconds=before['at'],windowId=before['windowId'],actualFocus=before['focus'])
            budget.remaining()
            frame=capture(budget,row)  # No input; each command clips its timeout.
            budget.remaining()
            after=inspect(budget.remaining()); current=binding(after,identity,context,input_focus,wall())
            current,ad=comparison(after,current,contract_version,context=context,input_focus=input_focus)
            if ad is not None:row['afterFocusOrdinalDiagnostic']=ad
            need(current==baseline, 'Acquisition identity/focus/window geometry changed during capture')
            row['afterAXAtUTCSeconds']=after['at']
            budget.remaining()
            need(finite(frame.get('capturedUTCSeconds')) and budget.started_utc<=frame['capturedUTCSeconds']<=wall() and 0<=wall()-frame['capturedUTCSeconds']<10, 'Original frame time is stale/inconsistent')
            w=after['window'];s=after['screen']
            legacy={'applicationActive':after['active'],'frontmostPid':after['frontmostPid'],'screenCaptureAuthorized':after['capture'],
                    'ownedScreenWindows':[{'pid':identity['pid'],'id':after['windowId'],'bounds':{'X':w['x'],'Y':w['y'],'Width':w['width'],'Height':w['height']}}],
                    'mainDisplay':{'bounds':{'X':s['x'],'Y':s['y'],'Width':s['width'],'Height':s['height']}}}
            row['mode']=OCR_MODE;row['interactionChannels']=list(INTERACTION_CHANNELS)
            try: result=original_target(frame['ocr'],legacy,identity['pid'],frame['imageSha256'],text,target,
                diagnostics=row.setdefault('nonActionDiagnostics',[]),provenance={'ocrSha256':frame['ocrSha256'],'capturedUTCSeconds':frame['capturedUTCSeconds']})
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
