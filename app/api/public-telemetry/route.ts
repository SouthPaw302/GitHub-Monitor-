import { NextResponse } from "next/server";
import { getPublicTelemetry } from "@/lib/public-telemetry";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(){
  try{
    const value=await getPublicTelemetry();
    return NextResponse.json(value,{headers:{"Cache-Control":"public, max-age=30, s-maxage=60"}});
  }catch{
    return NextResponse.json({schema:"aegis.public-telemetry.v1",error:"Public telemetry is temporarily unavailable.",stale:true,refreshAfterSeconds:600},{status:503,headers:{"Cache-Control":"no-store","Retry-After":"600"}});
  }
}
