import test from 'node:test';
import assert from 'node:assert/strict';
import {adviseIncident} from '../lib/incident-expert.ts';
const holdout=[
 ["pipeline","Verify OAuth permissions","AUTH"],
 ["linux","Install dependencies","DEPENDENCY"],
 ["publish","Deployment to staging","DEPLOYMENT"],
 ["workflow","Runner quota","INFRASTRUCTURE"],
 ["verify","Validate signed manifest","CONTRACT"],
 ["compile","Run integration tests","TEST"],
 ["CI","Typecheck TypeScript","BUILD"],
 ["compile","npm ci","DEPENDENCY"],
 ["pipeline","Unspecified","UNKNOWN"],
 ["pipeline","OAuth package install","UNKNOWN"],
 ["pipeline","runner timeout and unit tests","UNKNOWN"],
 ["package install runner quota",null,"UNKNOWN"],
 ["",null,"UNKNOWN"],
 ["verify","Run Playwright","TEST"],
 ["workflow","Lint source","BUILD"],
];
test('held-out synthetic labels:  concrete advice or abstention',()=>{
 let correct=0,abstain=0;
 for(const [job,step,expected] of holdout){
  const result=adviseIncident(job,step);
  if(result.category===expected)correct++;
  if(result.abstained)abstain++;
  assert.equal(result.category,expected);
  assert.ok(result.advice.length>30);
 }
 console.log({scopedFixtures:holdout.length,correct,abstain});
});
