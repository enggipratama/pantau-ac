import { isProductionDeployment, productionStandbyUrl, PRODUCTION_ONLY_MESSAGE } from "@/lib/deployment-boundary";
import { createServerFn } from "@tanstack/react-start";
import { signedIn } from "@/lib/app-auth";
const base="https://api.github.com/repos/enggipratama/pantau-ac";
const workflow="/actions/workflows/production-database-backup.yml";
async function request(path:string, method="GET", body?:unknown){
 if(!isProductionDeployment())throw new Error(PRODUCTION_ONLY_MESSAGE);
 const token=process.env.GITHUB_BACKUP_TOKEN;
 if(!token) throw new Error("Token cadangan belum dikonfigurasi.");
 return fetch(base+path,{method,headers:{Authorization:"Bearer "+token,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","Content-Type":"application/json"},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
}
type SyncStep={conclusion:string|null; completedAt:string|null;runId:number};
type Run={id:number;event:string;status:string;conclusion:string|null;created_at:string;run_started_at:string;updated_at:string};
export const getGithubBackups=createServerFn({method:"GET"}).middleware([signedIn]).handler(async({context})=>{
 const {requireSuperAdmin}=await import("@/lib/access.server");await requireSuperAdmin(context.userId);
 if(!isProductionDeployment())return {configured:false,error:null,runs:[] as Run[],sync:null};
 if(!process.env.GITHUB_BACKUP_TOKEN)return {configured:false,error:"Atur GITHUB_BACKUP_TOKEN di Vercel.",runs:[] as Run[],sync:null};
 try{
 const response=await request(workflow+"/runs?branch=main&per_page=100");
 if(!response.ok)throw new Error("GitHub API HTTP "+response.status);
 const data=await response.json() as {workflow_runs:Run[]};
 const latest=data.workflow_runs.find(r=>r.conclusion==="success");
 let sync:SyncStep|null=null;
 if(latest){
   try{
     const jobs=await request("/actions/runs/"+latest.id+"/jobs?per_page=100");
     if(jobs.ok){
       const j=await jobs.json() as {jobs:{steps?:{name:string;conclusion:string|null;completed_at?:string|null}[]}[]};
       const steps=j.jobs.flatMap(x=>x.steps??[]);
       const attempt=steps.find(x=>x.name==="Sync standby Prisma Postgres from backup");
       const confirmed=steps.find(x=>x.name==="Prisma standby sync confirmed");
       // Legacy workflows exited 0 when no secret or failover writes prevented restore.
       // Never conclude that a successful legacy step proves synchronization.
       if(confirmed?.conclusion==="success")sync={conclusion:"success",completedAt:confirmed.completed_at??null,runId:latest.id};
       else if(attempt?.conclusion==="failure")sync={conclusion:"failure",completedAt:null,runId:latest.id};
       else if(confirmed?.conclusion==="skipped"||attempt?.conclusion==="skipped")sync={conclusion:"skipped",completedAt:null,runId:latest.id};
     }
   }catch{/* Do not infer synchronization from successful archive creation. */}
 }
 return {configured:true,error:null,sync,runs:data.workflow_runs.map(r=>({id:r.id,event:r.event,status:r.status,conclusion:r.conclusion,created_at:r.created_at,run_started_at:r.run_started_at,updated_at:r.updated_at}))};
 }catch(e){return {configured:true,error:e instanceof Error?e.message:"Gagal memuat riwayat.",runs:[] as Run[],sync:null};}
});
export const dispatchGithubBackup=createServerFn({method:"POST"}).middleware([signedIn]).handler(async({context})=>{
 const {requireSuperAdmin}=await import("@/lib/access.server");await requireSuperAdmin(context.userId);
 if(!isProductionDeployment())return {ok:false,message:PRODUCTION_ONLY_MESSAGE};
 try{
 const current=await request(workflow+"/runs?branch=main&per_page=20");
 if(!current.ok)return {ok:false,message:"Gagal memeriksa workflow."};
 const data=await current.json() as {workflow_runs:Run[]};
 if(data.workflow_runs.some(r=>r.status!=="completed"))return {ok:false,message:"Pencadangan masih berjalan atau menunggu."};
 const response=await request(workflow+"/dispatches","POST",{ref:"main"});
 return {ok:response.ok,message:response.ok?"Permintaan pencadangan dikirim. Tunggu status workflow.":"GitHub API HTTP "+response.status};
 }catch{return {ok:false,message:"Gagal mengirim permintaan pencadangan."};}
});

export const getGithubBackupDetail=createServerFn({method:"GET"}).middleware([signedIn]).validator((id:number)=>{if(!Number.isSafeInteger(id)||id<=0)throw new Error("ID tidak valid");return id;}).handler(async({context,data:id})=>{
 const {requireSuperAdmin}=await import("@/lib/access.server");await requireSuperAdmin(context.userId);
 if(!isProductionDeployment())throw new Error(PRODUCTION_ONLY_MESSAGE);
 const run=await request("/actions/runs/"+id);
 if(!run.ok)throw new Error("Detail tidak tersedia.");
 const info=await run.json() as {path:string};
 if(info.path.split("@")[0]!==".github/workflows/production-database-backup.yml")throw new Error("Bukan workflow pencadangan.");
 const [art,jobs]=await Promise.all([request("/actions/runs/"+id+"/artifacts?per_page=100"),request("/actions/runs/"+id+"/jobs?per_page=100")]);
 const a=art.ok?await art.json() as {artifacts:{id:number;name:string;size_in_bytes:number;expired:boolean}[]}:null;
 const j=jobs.ok?await jobs.json() as {jobs:{name:string;conclusion:string|null;steps?:{name:string;conclusion:string|null}[]}[]}:null;
 return {artifacts:a?.artifacts.map(x=>({id:x.id,name:x.name,size:x.size_in_bytes,expired:x.expired}))??null,failures:j?.jobs.flatMap(x=>x.steps?.filter(s=>s.conclusion==="failure").map(s=>s.name)??(x.conclusion==="failure"?[x.name]:[]))??null};
});

export const getGithubRestoreTests=createServerFn({method:"GET"}).middleware([signedIn]).handler(async({context})=>{
 const {requireSuperAdmin}=await import("@/lib/access.server");await requireSuperAdmin(context.userId);
 try{
 if(!isProductionDeployment())return {error:null,runs:[] as Pick<Run,"id"|"event"|"status"|"conclusion"|"created_at"|"updated_at">[]};
 const response=await request("/actions/workflows/backup-restore-test.yml/runs?branch=main&per_page=20");
 if(!response.ok)throw new Error("GitHub API HTTP "+response.status);
 const data=await response.json() as {workflow_runs:Run[]};
 return {error:null,runs:data.workflow_runs.map(r=>({id:r.id,event:r.event,status:r.status,conclusion:r.conclusion,created_at:r.created_at,updated_at:r.updated_at}))};
 }catch(e){return {error:e instanceof Error?e.message:"Gagal memuat uji pemulihan.",runs:[] as Pick<Run,"id"|"event"|"status"|"conclusion"|"created_at"|"updated_at">[]};}
});

export const dispatchGithubRestoreTest=createServerFn({method:"POST"}).middleware([signedIn]).validator((id:number)=>{if(!Number.isSafeInteger(id)||id<=0)throw new Error("ID tidak valid");return id;}).handler(async({context,data:id})=>{
 const {requireSuperAdmin}=await import("@/lib/access.server");await requireSuperAdmin(context.userId);
 if(!isProductionDeployment())return {ok:false,message:PRODUCTION_ONLY_MESSAGE};
 try{
 const run=await request("/actions/runs/"+id);
 if(!run.ok)throw new Error("Cadangan tidak tersedia.");
 const info=await run.json() as {path:string;head_branch:string;conclusion:string};
 if(info.path.split("@")[0]!==".github/workflows/production-database-backup.yml"||info.head_branch!=="main"||info.conclusion!=="success")throw new Error("Cadangan production tidak valid.");
 const artifacts=await request("/actions/runs/"+id+"/artifacts?per_page=100");
 if(!artifacts.ok)throw new Error("Arsip tidak dapat diperiksa.");
 const a=await artifacts.json() as {artifacts:{name:string;expired:boolean}[]};
 if(!a.artifacts.some(x=>!x.expired&&/^mektek-production-[0-9]{8}T[0-9]{6}Z\.dump\.enc$/.test(x.name)))throw new Error("Arsip tidak tersedia atau kedaluwarsa.");
 const pending=await request("/actions/workflows/backup-restore-test.yml/runs?branch=main&per_page=20");
 if(!pending.ok)throw new Error("Status pengujian tidak dapat diperiksa.");
 const history=await pending.json() as {workflow_runs:Run[]};
 if(history.workflow_runs.some(r=>r.status!=="completed"))return {ok:false,message:"Uji pemulihan masih menunggu atau berjalan."};
 const response=await request("/actions/workflows/backup-restore-test.yml/dispatches","POST",{ref:"main",inputs:{backup_run_id:String(id)}});
 return {ok:response.ok,message:response.ok?"Permintaan uji pemulihan terisolasi dikirim.":"GitHub API HTTP "+response.status};
 }catch(e){return {ok:false,message:e instanceof Error?e.message:"Permintaan gagal."};}
});

type DbState="online"|"offline"|"unconfigured";
function providerOf(url:string|undefined){try{const h=new URL(url??"").hostname;if(h.endsWith(".neon.tech"))return"Neon";if(h.endsWith("db.prisma.io"))return"Prisma Postgres";if(h.includes("supabase"))return"Supabase";return"PostgreSQL";}catch{return"PostgreSQL";}}
async function ping(url:string|undefined){
 if(!url)return{state:"unconfigured" as DbState,latencyMs:null as number|null};
 const started=Date.now();
 try{const {Client}=await import("pg");const client=new Client({connectionString:url,connectionTimeoutMillis:5000,query_timeout:5000,statement_timeout:5000});await client.connect();try{await client.query("select 1");}finally{await client.end().catch(()=>{});}return{state:"online" as DbState,latencyMs:Date.now()-started};}
 catch{return{state:"offline" as DbState,latencyMs:null as number|null};}
}
let dbCache:{at:number;value:unknown}|null=null;
export const getDatabaseStatus=createServerFn({method:"GET"}).middleware([signedIn]).handler(async({context})=>{
 const {requireSuperAdmin}=await import("@/lib/access.server");await requireSuperAdmin(context.userId);
 if(dbCache&&Date.now()-dbCache.at<30000)return dbCache.value as {checkedAt:string;failoverEnabled:boolean;active:string;stickyStandby:boolean;databases:{name:string;role:string;provider:string;state:DbState;latencyMs:number|null;active:boolean}[]};
 const primary=process.env.DATABASE_URL;
 const standby=productionStandbyUrl();
 const {getDbFailoverState,getSql}=await import("@/lib/db");const fo=getDbFailoverState();
 const isLocal=fo.active==="pglite"&&!isProductionDeployment();
 const localPing=async()=>{const started=Date.now();try{await (await getSql())`select 1`;return {state:"online" as DbState,latencyMs:Date.now()-started};}catch{return {state:"offline" as DbState,latencyMs:null};}};
 const [a,b]=await Promise.all([isLocal?localPing():ping(primary),ping(standby)]);
 const value={checkedAt:new Date().toISOString(),failoverEnabled:fo.enabled,active:fo.active,stickyStandby:fo.stickyStandby,databases:[
  {name:isLocal?"PGlite":providerOf(primary),role:"Utama",provider:isLocal?"PGlite":providerOf(primary),active:fo.active==="primary"||isLocal,...a},
  {name:"Prisma Postgres",role:"Cadangan",provider:providerOf(standby),active:fo.active==="standby",...b},
 ]};
 dbCache={at:Date.now(),value};return value;
});
