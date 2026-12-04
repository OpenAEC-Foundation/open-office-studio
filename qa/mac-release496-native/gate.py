"""Manual current request and producer gates only. No dispatch or package bytes."""
from pathlib import Path
import argparse,json,os,time
from contract import *

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--mac',action='store_true');args=parser.parse_args()
    root=Path(os.environ['PRODUCER_ROOT']).resolve();a=json.loads(os.environ.get('OOS_MAC496_APPROVAL_JSON','{}'))
    validate_request(a,os.environ,root)
    token=os.environ['GH_TOKEN'];metadata=live_metadata(token)
    write_json(Path(os.environ['RUNNER_TEMP'])/'mac496-approval.json',a)
    if args.mac:
        require(os.environ.get('RUNNER_OS')=='macOS' and os.environ.get('RUNNER_ARCH')=='ARM64','Actual ARM64 Mac allocation required')
        base='repos/'+REPO+'/actions/runs/'+os.environ['GITHUB_RUN_ID']+'/attempts/1'
        run=api(base,token);jobs=api(base+'/jobs?per_page=100',token)
        require(run['head_sha']==a['producerCommit'] and type(run['run_attempt']) is int and run['run_attempt']==1 and run['event']=='workflow_dispatch','Own allocated run differs')
        require(jobs['total_count']<=100,'Ambiguous own Mac allocation')
        matches=[j for j in jobs['jobs'] if j['name']=='Mac released49.6 native Writer Presentation']
        require(len(matches)==1 and matches[0]['status']=='in_progress' and matches[0]['runner_id']>0,'Own actual runner must be assigned')
        start=utc(matches[0]['started_at']);require(start+1200<=HARD_END,'Late allocation; no partial slot or input')
        end=start+1200;work=min(end-300,utc(a['expiresUTC']))
        require(time.time()+8*60<work,'Insufficient actual post-setup work budget')
        write_json(Path(os.environ['RUNNER_TEMP'])/'mac496-allocation.json',{'job':matches[0],'allocationEndUTCSeconds':end,'workUntilUTCSeconds':work,'cleanupUploadReserveSeconds':300,'producerMetadata':metadata})
        with Path(os.environ['GITHUB_ENV']).open('a') as f:f.write('OOS_MAC496_ALLOCATION_END='+str(end)+'\nOOS_WORK_UNTIL='+str(work)+'\n')
    return 0

if __name__=='__main__':raise SystemExit(main())
