/** Advisory rule engine. Only pass confirmed failed job/step labels, never raw logs. */
const RULES=[
  ["AUTH", /\b(oauth|permission|forbidden|unauthorized|credentials?|authentication|authorization|access denied)\b/i, "Check the workflow's documented permission scope and credential configuration; do not copy secrets."],
  ["DEPENDENCY", /\b(dependenc(?:y|ies)|npm ci|pip install|package install|lockfile|module not found|dependency resolution)\b/i, "Inspect the dependency install step, package lock and pinned runtime version."],
  ["DEPLOYMENT", /\b(deploy(?:ment)?|publish release|vercel build)\b/i, "Check the deployment target, deployment receipt and provider status."],
  ["INFRASTRUCTURE", /\b(timeout|timed out|runner|network|rate limit|quota|disk space|out of memory)\b/i, "Check runner availability, quota, timeout and provider health before any retry."],
  ["CONTRACT", /\b(contract|attestation|manifest|guard|policy|validator)\b/i, "Compare the failed verification with its expected schema, policy or receipt."],
  ["TEST", /\b(assert(?:ion)?|pytest|playwright|vitest|jest|unit tests?|integration tests?|regression tests?|test suite)\b/i, "Inspect the exact failing test and reproduce it against the pinned commit."],
  ["BUILD", /\b(build|compile|typescript|typecheck|webpack|lint)\b/i, "Review the build or compile step and reproduce with the recorded runtime."],
] as const;
export function adviseIncident(job:string|null|undefined,step:string|null|undefined){
  const matches=RULES.filter(([,re])=>re.test(step||""));
  const jobMatches=RULES.filter(([,re])=>re.test(job||""));
  const selected=matches.length?matches:jobMatches;
  if(selected.length!==1)return {category:"UNKNOWN",basis:selected.length>1?"ambiguous labels":"no specific failed job/step",advice:"Inspect the verified failed job and step before choosing a recovery action.",abstained:true};
  const [category,,advice]=selected[0];
  return {category,basis:matches.length?"failed step":"failed job",advice,abstained:false};
}
