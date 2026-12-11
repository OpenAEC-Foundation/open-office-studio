import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

export function assertClosingReferences(actual, intended, hasNextPage=false){
  assert.equal(hasNextPage,false,'Incomplete GitHub closing-reference list');
  for(const list of [actual,intended]){
    assert(Array.isArray(list));
    assert(list.every(n=>Number.isSafeInteger(n)&&n>0));
    assert.equal(new Set(list).size,list.length,'Duplicate closing issue');
  }
  assert.deepEqual([...actual].sort((a,b)=>a-b),[...intended].sort((a,b)=>a-b),'GitHub parsed a different issue-closing set than intended');
}

export function checkPullRequest(number,intended){
  assert(Number.isSafeInteger(number)&&number>0);
  const query=`query{repository(owner:"OpenAEC-Foundation",name:"open-office-studio"){pullRequest(number:${number}){number headRefOid closingIssuesReferences(first:100){pageInfo{hasNextPage} nodes{number}}}}}`;
  const raw=execFileSync('gh',['api','graphql','-f','query='+query],{encoding:'utf8'});
  const response=JSON.parse(raw);assert(!response.errors);const pr=response.data.repository.pullRequest;assert(pr);
  const connection=pr.closingIssuesReferences,actual=connection.nodes.map(n=>n.number);
  assertClosingReferences(actual,intended,connection.pageInfo.hasNextPage);
  return {pr:number,head:pr.headRefOid,intended,actual,status:'EXACT_GITHUB_CLOSING_SET',checkedAtUTC:new Date().toISOString()};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [pr,...issues]=process.argv.slice(2);console.log(JSON.stringify(checkPullRequest(Number(pr),issues.map(Number))));
}
