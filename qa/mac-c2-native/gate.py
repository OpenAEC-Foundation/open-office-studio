"""Manual C2 native request validation; no dispatch, Mac allocation or package build."""
from pathlib import Path
import argparse,json,os,sys,time
from contract import *

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--mac',action='store_true');args=parser.parse_args()
    root=Path(os.environ['PRODUCER_ROOT']).resolve()
    a=json.loads(os.environ.get('OOS_C2_APPROVAL_JSON','{}'))
    p=validate_request(a,os.environ,root)
    token=os.environ['GH_TOKEN'];base='repos/'+REPO+'/actions/runs/'+str(p['package']['runId'])
    r=api(base+'/attempts/1',token);j=api(base+'/attempts/1/jobs?per_page=100',token);f=api(base+'/artifacts?per_page=100',token)
    require(j['total_count']<=100 and f['total_count']<=100,'Unbounded producer metadata')
    package_metadata(r,j['jobs'],f['artifacts'],p['package'])
    write_json(Path(os.environ['RUNNER_TEMP'])/'mac-c2-approval.json',a)
    if args.mac:
        ownbase='repos/'+REPO+'/actions/runs/'+os.environ['GITHUB_RUN_ID']+'/attempts/1'
        run=api(ownbase,token);jobs=api(ownbase+'/jobs?per_page=100',token)
        require(run['head_sha']==a['producerCommit'] and run['run_attempt']==1 and run['event']=='workflow_dispatch','Own allocated run differs')
        require(jobs['total_count']<=100,'Ambiguous own Mac allocation')
        matches=[job for job in jobs['jobs'] if job['name']=='Mac native C3 core']
        require(len(matches)==1 and matches[0]['status']=='in_progress' and matches[0]['runner_id']>0,'Own actual runner allocation required')
        start=utc(matches[0]['started_at']);end=min(start+20*60,HARD_END)
        work=min(end-5*60,utc(a['expiresUTC']))
        require(time.time()+8*60<work,'Insufficient real allocation after setup; no app start')
        write_json(Path(os.environ['RUNNER_TEMP'])/'mac-c2-allocation.json',{'job':matches[0],'allocationEndUTCSeconds':end,'workUntilUTCSeconds':work,'cleanupUploadReserveSeconds':300})
        with Path(os.environ['GITHUB_ENV']).open('a') as f:f.write('OOS_C2_ALLOCATION_END='+str(end)+'\nOOS_WORK_UNTIL='+str(work)+'\n')
    return 0

if __name__=='__main__':raise SystemExit(main())
