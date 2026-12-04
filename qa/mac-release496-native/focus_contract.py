"""Passive focused-Writer comparison only; never routes input or owns AX objects."""
import copy,math

V1='WRITER_PASSIVE_ALL_ORDINALS_V1'
V2='WRITER_PASSIVE_FOCUSED_LEAF_ENUMERATION_V2'
VERSIONS=(V1,V2)

def need(ok,message):
    if not ok:raise PermissionError(message)

def finite(v):return type(v) in (int,float) and math.isfinite(v)

def comparison(o,bound,version,*,context,input_focus):
    need(version in VERSIONS,'Unknown passive focus contract')
    if version==V1:return bound,None
    need(context=='writer' and input_focus is True,'V2 requires focused Writer phase')
    # Caller first executes the entire unchanged V1 per-snapshot validation.
    # This receipt is produced only by the authenticated native inspect helper.
    r=o.get('nativeFocusReadReceipt');need(isinstance(r,dict),'Missing V2 native final-focus receipt')
    need(r.get('contract')==V2 and r.get('status')=='NATIVE_FINAL_FOCUS_CONFIRMED' and r.get('noInputSent') is True,'Unqualified V2 native focus receipt')
    need(type(r.get('helperPid')) is int and r['helperPid']>0 and type(r.get('ownerPid')) is int and r['ownerPid']==o['pid'] and finite(r.get('ownerBirth')) and r['ownerBirth']==o['birth'],'V2 helper/owner receipt mismatch')
    need(r.get('nativeCFEqual') is True and r.get('treeComplete') is True and type(r.get('focusIndex')) is int and r['focusIndex']==o['focus'],'V2 native final focus differs')
    first,last=r.get('initialRead'),r.get('finalRead')
    for label,read in [('initial',first),('final',last)]:
        need(isinstance(read,dict) and read.get('phase')=='inspect.v2.'+label+'-focus','Missing V2 native read stage')
        need(type(read.get('rawValue')) is int and read['rawValue']==0 and read.get('typeValid') is True,'Unreadable/wrong-type V2 native focus')
        need(finite(read.get('startedUTCSeconds')) and finite(read.get('completedUTCSeconds')) and read['startedUTCSeconds']<=read['completedUTCSeconds'],'Invalid V2 native read clock')
    deadline=r.get('deadlineUTCSeconds')
    need(finite(deadline) and first['completedUTCSeconds']<=last['startedUTCSeconds']<=last['completedUTCSeconds']<=o['at']<deadline and 0<=o['at']-last['completedUTCSeconds']<=2,'Stale/late V2 native final focus')
    chain=bound['focusChain'];need(chain and chain[0]['index']==o['focus'],'V2 current leaf index differs')
    for n in chain:
        f=n.get('frame');need(isinstance(f,dict) and set(f)=={'x','y','width','height'} and all(finite(v) for v in f.values()) and f['width']>0 and f['height']>0,'Missing/invalid V2 focus-chain frame')
    # Explicit leaf schema only. Ancestor indices and ALL parent references stay
    # in the hard comparison; never normalize or edit the original observation.
    leaf={k:chain[0][k] for k in ('parent','role','subrole','title','description','identifier','frame')}
    key={**bound,'focusChain':[leaf]+chain[1:]}
    diagnostic={'contract':V2,'rawLeafOrdinal':o['focus'],'nativeFocusReadReceipt':copy.deepcopy(r),
        'actionAuthority':False,'inputPointAuthority':False,'persistentNativeObjectIdentityProven':False}
    return key,diagnostic
