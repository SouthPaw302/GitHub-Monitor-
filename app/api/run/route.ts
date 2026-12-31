import { NextRequest, NextResponse } from "next/server";
import { inspectRun } from "@/lib/github";
import { operatorLogin } from "@/lib/operator";
import { getPublicInspection } from "@/lib/public-telemetry";
import { adviseIncident } from "@/lib/incident-expert";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers={"Cache-Control":"private, no-store, max-age=0","Vary":"Cookie"};
export async function GET(request: NextRequest) {
  try {
    const repo=request.nextUrl.searchParams.get("repo")||"",runId=Number(request.nextUrl.searchParams.get("runId"));
    if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)||!Number.isSafeInteger(runId)||runId<=0)
      return NextResponse.json({error:"Invalid run request."},{status:400,headers});
    const inspection=await operatorLogin()?await inspectRun(repo,runId):await getPublicInspection(repo,runId);
    return NextResponse.json({...inspection,advisory:adviseIncident(inspection.failure?.job,inspection.failure?.step)},{headers});
  }catch{
    return NextResponse.json({error:"Run inspection unavailable in this scope."},{status:404,headers});
  }
}
