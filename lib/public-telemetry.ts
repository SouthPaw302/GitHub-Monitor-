/** Public-only, anonymous GitHub data. No access to operator token, caches or log API. */
const API = "https://api.github.com";
const slugPattern = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const statuses = new Set(["queued","in_progress","completed","requested","waiting","pending"]);
const conclusions = new Set(["success","failure","cancelled","timed_out","action_required","neutral","skipped","stale","startup_failure"]);
type State = "running" | "queued" | "failure" | "completed" | "unknown";
type Run = {id:number;repository:string;workflow:string;status:string;conclusion:string|null;createdAt:string;updatedAt:string;url:string;failedJobs:Array<{name:string;conclusion:string|null}>};
type Repository = {name:string;url:string;state:State;active:number;queued:number;failed:number;completed:number;latestRunAt:string|null};
export type PublicTelemetry = {schema:"aegis.public-telemetry.v1";observedAt:string;stale:boolean;refreshAfterSeconds:number;repositories:Repository[];runs:Run[];coverage:{requested:number;observed:number;failedJobDetails:number}};
type Cache = {value: PublicTelemetry;expires:number};
let cache: Cache | undefined;
let pending: Promise<PublicTelemetry> | undefined;
let nextAllowedAt = 0;
const TTL=600;
const MAX_REPOS=3;
const MAX_FAILURE_DETAILS=2;
function parseDate(value:unknown):string | null {
  if(typeof value!=="string" || !Number.isFinite(Date.parse(value))) return null;
  return new Date(value).toISOString();
}
function label(value:unknown, fallback:string) {
  if(typeof value!=="string") return fallback;
  return value.replace(/[\x00-\x1f\x7f]/g,"").slice(0,100) || fallback;
}
function status(value:unknown) { return typeof value==="string"&&statuses.has(value)?value:"unknown"; }
function conclusion(value:unknown) {return typeof value==="string"&&conclusions.has(value)?value:null;}
function safeId(value:unknown): value is number {return typeof value==="number"&&Number.isSafeInteger(value)&&value>0;}
function repoAllowed(repo: string) {
  return slugPattern.test(repo)&&repo.split("/")[0].toLowerCase()===(process.env.MONITOR_OWNER||"SouthPaw302").toLowerCase();
}
function publicRepo(meta:any, repo?:string): meta is {full_name:string;name:string} {
  return Boolean(meta && meta.private===false && meta.visibility==="public" && !meta.archived && typeof meta.full_name==="string" && repoAllowed(meta.full_name) && (!repo || meta.full_name.toLowerCase()===repo.toLowerCase()));
}
async function gh(path:string) {
  const response=await fetch(API+path,{headers:{Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","User-Agent":"AEGIS-public-telemetry"},cache:"no-store",signal:AbortSignal.timeout(8000)});
  if(!response.ok) {
    if(response.status===403||response.status===429){
      const retry=Number(response.headers.get("retry-after"));
      const reset=Number(response.headers.get("x-ratelimit-reset"))*1000-Date.now();
      nextAllowedAt=Math.max(nextAllowedAt,Date.now()+Math.max(TTL*1000,Number.isFinite(retry)?retry*1000:0,Number.isFinite(reset)?reset:0));
    }
    throw new Error("Public GitHub telemetry unavailable.");
  }
  return response.json();
}
function configuredRepos(){
  return [...new Set((process.env.MONITOR_PUBLIC_REPOS||"").split(",").map(x=>x.trim()).filter(repoAllowed))].slice(0,MAX_REPOS);
}
export function normalizePublicRun(repo:string,input:any):Run|null{
  if(!repoAllowed(repo)||!safeId(input?.id))return null;
  const createdAt=parseDate(input.created_at),updatedAt=parseDate(input.updated_at);
  if(!createdAt||!updatedAt)return null;
  return {id:input.id,repository:repo,workflow:label(input.name,"Workflow"),status:status(input.status),conclusion:conclusion(input.conclusion),createdAt,updatedAt,url:`https://github.com/${repo}/actions/runs/${input.id}`,failedJobs:[]};
}
const failed=(r:Run)=>r.status==="completed"&&["failure","timed_out","action_required","startup_failure"].includes(r.conclusion||"");
const queued=(r:Run)=>["queued","requested","waiting","pending"].includes(r.status);
async function load():Promise<PublicTelemetry>{
  const configured=configuredRepos();
  let targets:any[];
  if(configured.length){
    targets=(await Promise.all(configured.map(async name=>{
      try{const meta=await gh(`/repos/${name}`);return publicRepo(meta,name)?meta:null;}catch{return null;}
    }))).filter(Boolean);
    if(!targets.length) throw new Error("No configured public repositories could be verified.");
  }else{
    const owner=process.env.MONITOR_OWNER||"SouthPaw302";
    if(!/^[A-Za-z0-9-]+$/.test(owner))throw new Error("Public monitor configuration invalid.");
    const discovered=await gh(`/users/${owner}/repos?type=public&per_page=30&sort=pushed&direction=desc`);
    targets=(Array.isArray(discovered)?discovered:[]).filter(meta=>publicRepo(meta)).slice(0,MAX_REPOS);
  }
  const rows=await Promise.all(targets.map(async meta=>{
    const repo=meta.full_name;
    try{
      const payload=await gh(`/repos/${repo}/actions/runs?per_page=14`);
      if(!Array.isArray(payload.workflow_runs))throw new Error("Malformed public feed.");
      return {repo,ok:true,runs:payload.workflow_runs.map((r:any)=>normalizePublicRun(repo,r)).filter(Boolean) as Run[]};
    }catch{return {repo,ok:false,runs:[] as Run[]};}
  }));
  if(rows.length&&!rows.some(row=>row.ok))throw new Error("Public actions telemetry unavailable.");
  const runs=rows.flatMap(row=>row.runs).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
  let failedJobDetails=0;
  for(const run of runs.filter(failed).slice(0,MAX_FAILURE_DETAILS)){
    if(Date.now()<nextAllowedAt)break;
    try{
      const data=await gh(`/repos/${run.repository}/actions/runs/${run.id}/jobs?per_page=30`);
      if(!Array.isArray(data.jobs))continue;
      run.failedJobs=data.jobs.filter((job:any)=>["failure","timed_out","startup_failure","action_required"].includes(job.conclusion)).slice(0,5).map((job:any)=>({name:label(job.name,"Job"),conclusion:conclusion(job.conclusion)}));
      failedJobDetails++;
    }catch{/* no logs, no inferred failure evidence */}
  }
  const repositories:Repository[]=rows.map(({repo,ok,runs})=>{
    const active=runs.filter(r=>r.status==="in_progress").length,wait=runs.filter(queued).length,bad=runs.filter(failed).length;
    return {name:repo,url:`https://github.com/${repo}`,state:!ok?"unknown":active?"running":wait?"queued":bad?"failure":runs.length?"completed":"unknown",active,queued:wait,failed:bad,completed:runs.filter(r=>r.status==="completed").length,latestRunAt:runs[0]?.updatedAt||null};
  });
  const requested=configured.length||targets.length;
  return {schema:"aegis.public-telemetry.v1",observedAt:new Date().toISOString(),stale:rows.some(row=>!row.ok)||targets.length<requested,refreshAfterSeconds:TTL,repositories,runs,coverage:{requested,observed:rows.filter(row=>row.ok).length,failedJobDetails}};
}
export async function getPublicTelemetry():Promise<PublicTelemetry>{
  const now=Date.now();
  if(cache&&cache.expires>now)return cache.value;
  // Never return an old visibility decision after its bounded lifetime.
  if(now<nextAllowedAt) throw new Error("Public telemetry cooling down.");
  if(!pending){
    pending=load().then(value=>{cache={value,expires:Date.now()+TTL*1000};return value;}).finally(()=>{pending=undefined;});
  }
  return pending;
}
export async function getPublicInspection(repo:string,runId:number){
  if(!repoAllowed(repo)||!safeId(runId))throw new Error("Invalid repository or run.");
  const snapshot=await getPublicTelemetry();
  const run=snapshot.runs.find(r=>r.repository.toLowerCase()===repo.toLowerCase()&&r.id===runId);
  if(!run)throw new Error("Run is not in the public sampled feed.");
  return {repo:run.repository,runId,fetchedAt:snapshot.observedAt,logPolicy:"disabled",jobs:[],failure:run.failedJobs[0]?{job:run.failedJobs[0].name,step:null,lines:[]}:null};
}
