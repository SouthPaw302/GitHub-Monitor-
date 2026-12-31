import { NextResponse } from "next/server";
import { getMonitorSnapshot } from "@/lib/github";
import { operatorLogin } from "@/lib/operator";
import { getPublicTelemetry } from "@/lib/public-telemetry";
import type {MonitorSnapshot,WorkflowRun} from "@/lib/types";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers={"Cache-Control":"private, no-store, max-age=0","Vary":"Cookie"};
export async function GET() {
  try {
    if(await operatorLogin())return NextResponse.json(await getMonitorSnapshot(),{headers});
    const feed=await getPublicTelemetry();
    const runs:WorkflowRun[]=feed.runs.map(run=>({id:run.id,repo:run.repository,name:run.workflow,status:run.status,conclusion:run.conclusion,state:run.status==="completed"?(run.conclusion==="success"?"success":run.conclusion==="cancelled"?"cancelled":["failure","timed_out","action_required","startup_failure"].includes(run.conclusion||"")?"failure":"neutral"):["queued","requested","pending","waiting"].includes(run.status)?"queued":"running",branch:null,sha:"",event:"",createdAt:run.createdAt,updatedAt:run.updatedAt,url:run.url,runNumber:run.id}));
    const successRuns=runs.filter(r=>r.state==="success").length,failureRuns=runs.filter(r=>r.state==="failure").length,runningRuns=runs.filter(r=>["queued","running"].includes(r.state)).length;
    const snapshot:MonitorSnapshot={generatedAt:feed.observedAt,owner:process.env.MONITOR_OWNER||"SouthPaw302",authMode:"public",repoLimit:3,stale:feed.stale,capabilities:{mutations:false,runnerTelemetry:false,detailedLogs:false,privateRepositories:false,cacheSeconds:feed.refreshAfterSeconds},summary:{repoCount:feed.repositories.length,successRuns,failureRuns,runningRuns,openPrs:0,activeDeployments:0,health:Math.round(successRuns/Math.max(1,successRuns+failureRuns)*100)},statusCounts:[{name:"Success",value:successRuns},{name:"Failure",value:failureRuns},{name:"Running",value:runningRuns}],activity:[],repos:feed.repositories.map(r=>({fullName:r.name,name:r.name.split("/")[1],description:null,defaultBranch:"Public sample",pushedAt:r.latestRunAt,stars:0,forks:0,openIssues:0,status:r.state,runs:runs.filter(run=>run.repo===r.name),pulls:[],artifacts:[],deployments:[],runnerCount:null,busyRunners:null}))};
    return NextResponse.json(snapshot,{headers});
  } catch {
    return NextResponse.json({error:"Telemetry temporarily unavailable. Retry later."},{status:503,headers:{...headers,"Retry-After":"600"}});
  }
}
