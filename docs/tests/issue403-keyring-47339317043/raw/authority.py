"""Pure authority guard for a separate, read-only two-minute infra observation."""
import datetime,re
WORKFLOW='OpenAEC-Foundation/open-office-studio/.github/workflows/office-tab-focus.yml@refs/heads/codex/research403-keyring-preflight-20261204'
CONSUMER='15691df508a98f0bc3d7ff087d175f288f2e9473'
def clock(start):
    utc=lambda s:int(datetime.datetime.fromisoformat(s.replace('Z','+00:00')).timestamp()*1000)
    assert start<=utc('2026-12-04T14:38:00Z')
    return {'startedAtMs':start,'work':min(start+40000,utc('2026-12-04T14:40:00Z')),'cleanup':min(start+50000,utc('2026-12-04T14:50:00Z')),'upload':min(start+120000,utc('2026-12-04T14:55:00Z'))}
def validate(r,env,at,observer_sha):
    assert r['schema']=='issue403-keyring-preflight-request-v1' and all(r[k] is True for k in ['executionApproved','reviewApproved','allocationApproved'])
    assert re.fullmatch('[0-9a-f]{32}',r['nonce']) and r['priorAuthorityConsumed'] is True
    assert r['issuedAtMs']<=r['startedAtMs']<=at<=r['startNotAfterMs']<=r['startedAtMs']+15000
    assert env['GITHUB_ACTOR']=='jungle-diff' and env['GITHUB_RUN_ATTEMPT']=='1' and env['GITHUB_ACTIONS']=='true' and env['RUNNER_ENVIRONMENT']=='github-hosted'
    assert env['RUNNER_OS']=='Linux' and env['RUNNER_ARCH']=='X64' and env['GITHUB_WORKFLOW_REF']==r['workflowRef']==WORKFLOW
    assert re.fullmatch('[0-9a-f]{40}',r['harnessSource']) and r['harnessSource']==env['GITHUB_SHA']==env['GITHUB_WORKFLOW_SHA'] and r['harnessSource']!=CONSUMER
    assert r['observerSha256']==observer_sha and r['investigatedConsumer']==CONSUMER
    assert r['readOnly'] is True and r['appArtifactsAllowed'] is False
    c=clock(r['startedAtMs']);assert at<c['work'];return c
