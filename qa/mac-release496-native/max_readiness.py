"""One fixed launch budget; retry only positively read-only native AX reads."""
import math,time

# Apple AXError.h, not a reconstruction of the untyped473165 failure:
# https://developer.apple.com/documentation/applicationservices/axerror/kaxerrorcannotcomplete
AX_CANNOT_COMPLETE=-25204
PRE_PHASES={'maximize.pre.observe','maximize.pre.modals','maximize.pre.control'}

def need(v,m):
    if not v:raise PermissionError(m)

def finite(v):return type(v) in (float,int) and math.isfinite(v)

def maximize_once(*,step,save,identity,launch_started,launch_deadline,launch_monotonic_deadline,work_until,wall=time.time,monotonic=time.monotonic):
    need(all(finite(v) for v in [launch_started,launch_deadline,launch_monotonic_deadline,work_until]),'Invalid original launch budget')
    need(0<launch_deadline-launch_started<=45 and launch_deadline<=work_until,'Launch deadline extended')
    report={'launchStartedUTCSeconds':launch_started,'launchDeadlineUTCSeconds':launch_deadline,
            'launchMonotonicDeadline':launch_monotonic_deadline,'originalWorkUntilUTCSeconds':work_until,
            'maximumPreparations':3,'attempts':[],'status':'RUNNING','newLaunchTimer':False}
    def remaining():
        value=min(launch_deadline-wall(),launch_monotonic_deadline-monotonic(),work_until-wall())
        if value<=0:raise TimeoutError('Original45s launch/work budget exhausted')
        return value
    try:
        for attempt in range(1,4):
            timeout=remaining();code,result=step(attempt,timeout)
            row={'attempt':attempt,'exitCode':code,'nativeResult':result};report['attempts'].append(row)
            remaining()
            need(isinstance(result,dict),'Malformed helper result')
            state=result.get('maxReadiness',{})
            need(isinstance(state,dict),'Malformed readiness state')
            need(state.get('identity')==identity and state.get('attempt')==attempt and state.get('launchStartedUTCSeconds')==launch_started and state.get('launchDeadlineUTCSeconds')==launch_deadline,'Native readiness scope differs')
            need(type(code) is int and state.get('ledgerDurable') is True and state.get('readinessGuardFailure') is None,'Unqualified exit/ledger/owner guard')
            if code==0:
                need(result.get('status')=='maximize-attempted' and state.get('phase')=='maximize.post.observe' and state.get('markerExistsBefore') is False and state.get('markerCreated') is True and state.get('markerPresent') is True and state.get('inputNotReached') is False and state.get('actionNotReached') is False and state.get('axPressCalled') is True and type(state.get('axPressResult')) is int and state['axPressResult']==0,'No exact one-action result')
                report['status']='ONE_NATIVE_MAXIMIZE_ATTEMPTED_NOT_FUNCTIONAL_PASS';return result
            failure=result.get('axReadFailure',{})
            need(isinstance(failure,dict) and failure==state.get('axReadFailure'),'Unjoined AX error receipt')
            need(type(code) is int and code==3 and result.get('status')=='blocked','Non-AX helper failure')
            need(state.get('markerExistsBefore') is False and state.get('markerCreated') is False and state.get('markerPresent') is False and state.get('inputNotReached') is True and state.get('actionNotReached') is True and state.get('axPressCalled') is False and state.get('axPressResult') is None,'Action boundary unknown/reached; never retry')
            need(state.get('phase') in PRE_PHASES and failure.get('phase')==state['phase'],'Failure outside read-only preparation')
            need(type(failure.get('rawValue')) is int and failure['rawValue']==AX_CANNOT_COMPLETE and failure.get('name')=='cannotComplete' and isinstance(failure.get('attribute'),str) and failure['attribute'].strip() and failure.get('readUnavailable') is True and failure.get('successWithoutValue') is False,'Untyped/non-eligible AX failure')
            need(failure.get('role') not in ('AXDialog','AXSheet'),'Known modal is terminal, not a read-unavailability retry')
            need(type(failure.get('nodeIndex')) is int and failure['nodeIndex']>=0 and isinstance(failure.get('path'),list) and all(type(i) is int and i>=0 for i in failure['path']),'Unqualified AX failure location')
            row['verdict']='UNKNOWN_AX_READ_NO_INPUT_NEW_PREPARATION_ONLY'
            if attempt==3:raise PermissionError('Three read-only preparations exhausted')
    except BaseException as error:
        report.update(status='BLOCKED',errorType=type(error).__name__,error=str(error));raise
    finally:
        report['completedUTCSeconds']=wall();save(report)
