export interface Env {
 ASSETS:Fetcher; JOBS:DurableObjectNamespace; AGNES_API_KEY?:string; FAL_API_KEY?:string; OPENROUTER_API_KEY?:string; APP_MODEL_PRIMARY?:string; APP_MODEL_FALLBACK?:string; GEMINI_API_KEY?:string; GEMINI_MODEL?:string; GROQ_API_KEY?:string; GROQ_MODEL?:string; OPENAI_API_KEY?:string; OPENAI_MODEL?:string; OPENAI_BASE_URL?:string; ANTHROPIC_API_KEY?:string; ANTHROPIC_MODEL?:string; GROK_API_KEY?:string; GROK_MODEL?:string; AETHER_GATEWAY_URL?:string; AETHER_GATEWAY_KEY?:string;
}
type Msg={role:"user"|"assistant";content:string};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json","cache-control":"no-store"}});
async function readProviderResponse(response:Response):Promise<any>{
 const raw=await response.text();
 let data:any=null;
 try{data=JSON.parse(raw)}catch{
  const detail=raw.trim().slice(0,240)||"empty response";
  if(response.status===1015||/error code:\s*1015/i.test(detail))throw new Error("Provider/Cloudflare rate limit (1015). The provider returned a non-JSON response.");
  throw new Error("Provider returned a non-JSON response (HTTP "+response.status+"): "+detail);
 }
 if(!response.ok)throw new Error(data?.error?.message||data?.detail||data?.message||("Provider returned HTTP "+response.status));
 return data;
}
function taskOf(s:string){s=s.toLowerCase();if(/research|latest|current|today|sources|web|compare/.test(s))return"research";if(/code|debug|typescript|python|program|repository|github|build (an? )?(app|website|web app|site)|create (an? )?(app|website|web app|site)|develop (an? )?(app|website|web app|site)/.test(s))return"coding";return"general"}
async function openai(base:string,key:string,model:string,messages:Msg[],options:{maxTokens?:number;timeoutMs?:number}={}){const r=await fetch(base.replace(/\/$/,"")+"/chat/completions",{method:"POST",headers:{"authorization":"Bearer "+key,"content-type":"application/json"},signal:AbortSignal.timeout(options.timeoutMs||18000),body:JSON.stringify({model,messages,temperature:.65,...(options.maxTokens?{max_tokens:options.maxTokens}:{})})});const raw=await r.text();let d:any;try{d=JSON.parse(raw)}catch{throw new Error("Provider returned invalid JSON (HTTP "+r.status+"): "+raw.slice(0,180))}if(!r.ok)throw new Error(d.error?.message||"Provider returned "+r.status);return d.choices?.[0]?.message?.content||"Empty provider response."}
async function gemini(key:string,model:string,messages:Msg[],maxOutputTokens=1800,timeoutMs=18000,jsonMode=false){const contents=messages.map(m=>({role:m.role==="assistant"?"model":"user",parts:[{text:m.content}]}));const r=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent?key="+encodeURIComponent(key),{method:"POST",headers:{"content-type":"application/json"},signal:AbortSignal.timeout(timeoutMs),body:JSON.stringify({systemInstruction:{parts:[{text:"You are Aether AI, a helpful and honest assistant."}]},contents,generationConfig:{temperature:.65,maxOutputTokens,...(jsonMode?{responseMimeType:"application/json"}:{})}})});const d:any=await r.json();if(!r.ok)throw new Error(d.error?.message||"Gemini returned "+r.status);return d.candidates?.[0]?.content?.parts?.map((p:any)=>p.text||"").join("")||"Empty provider response."}
async function anthropic(key:string,model:string,messages:Msg[]){const r=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"x-api-key":key,"anthropic-version":"2023-06-01","content-type":"application/json"},signal:AbortSignal.timeout(18000),body:JSON.stringify({model,max_tokens:1800,system:"You are Aether AI, a helpful and honest assistant.",messages})});const d:any=await r.json();if(!r.ok)throw new Error(d.error?.message||"Claude returned "+r.status);return(d.content||[]).filter((x:any)=>x.type==="text").map((x:any)=>x.text).join("\n")}

async function buildApp(env:Env,description:string,target:string){
 // Generate one coherent Vite + React + TypeScript project. Android builds use Capacitor on the same source tree.
 const paths=["package.json","index.html","vite.config.ts","tsconfig.json","src/main.tsx","src/App.tsx","src/style.css","README.md",...(target==="web"?[]:["capacitor.config.json",".github/workflows/android-apk.yml"])];
 const candidates=[
  {id:"openrouter",label:"Qwen3 Coder",key:env.OPENROUTER_API_KEY,model:env.APP_MODEL_PRIMARY||"qwen/qwen3-coder"},
  {id:"openrouter",label:"DeepSeek V3.2",key:env.OPENROUTER_API_KEY,model:env.APP_MODEL_FALLBACK||"deepseek/deepseek-v3.2"},
  {id:"gemini",label:"Gemini",key:env.GEMINI_API_KEY,model:env.GEMINI_MODEL||"gemini-3.8-flash"},
  {id:"groq",label:"Groq",key:env.GROQ_API_KEY,model:env.GROQ_MODEL||"openai/gpt-oss-120b"}
 ].filter(p=>p.key);
 if(!candidates.length)throw new Error("Configure OPENROUTER_API_KEY, GEMINI_API_KEY or GROQ_API_KEY to use App Studio.");
 const contract="PROJECT CONTRACT: Build one production-minded, mobile-first Vite + React 18 + TypeScript app. The single source of truth is src/App.tsx; do not create a second app or a parallel vanilla-JS implementation. index.html must load /src/main.tsx. src/main.tsx must mount App and import ./style.css. Use lucide-react only if listed in package.json. Avoid fake links, placeholder buttons and invented backend integrations. If backend is not requested, use localStorage for persistence. Never put secrets in source. The project must be internally consistent and compile with npm run build.";
 const files:{path:string;content:string}[]=[];const used:string[]=[];
 for(const path of paths){
  const prompt="You are Aether App Studio, a senior product engineer and coding agent. Return ONLY the complete raw contents of exactly one file. No markdown fences, no JSON wrapper, no preamble, no filename. File path: "+path+". Target: "+target+". User brief: "+description+". "+contract+" File-specific requirements: "+(path==="package.json"?"Return valid JSON with scripts dev, build, preview and dependencies react, react-dom, lucide-react; devDependencies vite, @vitejs/plugin-react, typescript, React types, @capacitor/core, @capacitor/cli and @capacitor/android.":path==="index.html"?"Valid HTML5 document with viewport, theme-color, title, root div and module script /src/main.tsx.":path==="vite.config.ts"?"Minimal valid Vite config with React plugin.":path==="tsconfig.json"?"Valid strict TypeScript config suitable for Vite React TSX; include src.":path==="src/main.tsx"?"Valid React entrypoint using createRoot, imports App and ./style.css, renders App.":path==="src/App.tsx"?"Complete polished functional application matching the brief, with accessible interactions and responsive layout. Do not return another index or app.js.":path==="src/style.css"?"Complete responsive styling for App.tsx; no external framework assumptions.":path==="capacitor.config.json"?"Valid Capacitor config using appId com.aether.generated and appName Aether Project and webDir dist.":path===".github/workflows/android-apk.yml"?"Valid GitHub Actions workflow using Node 20, npm install, npm run build, Java 17, Capacitor Android sync and Gradle assembleDebug or assembleRelease; avoid secrets and signing requirements.": "Useful setup and build README for this exact project."};
  let content="",provider="",lastError="";
  for(let attempt=0;attempt<2&&!content;attempt++){
   for(const p of candidates){
    try{
     const request=prompt+(attempt?" Previous output failed validation: "+lastError+". Regenerate the entire file carefully; ensure it is not truncated and is syntactically valid.":"");
     const raw=p.id==="gemini"?await gemini(p.key!,p.model,[{role:"user",content:request}],7000,65000,false):await openai(p.id==="openrouter"?"https://openrouter.ai/api/v1":"https://api.groq.com/openai/v1",p.key!,p.model,[{role:"user",content:request}],{maxTokens:7000,timeoutMs:65000});
     let candidate=raw.trim().replace(/^\x60{3}[a-zA-Z0-9_-]*\s*/,"").replace(/\s*\x60{3}$/,"").trim();
     if(!candidate)throw new Error("empty output");
     if(["package.json","tsconfig.json","capacitor.config.json"].includes(path))JSON.parse(candidate);
     if(path==="index.html"&&(!candidate.includes('id="root"')||!candidate.includes("/src/main.tsx")))throw new Error("HTML entrypoint must contain #root and /src/main.tsx");
     if(path==="src/main.tsx"&&(!candidate.includes("createRoot")||!candidate.includes("App")))throw new Error("React entrypoint is incomplete");
     if(path==="src/App.tsx"&&candidate.length<700)throw new Error("App component is suspiciously short");
     if(candidate.endsWith("...")||candidate.includes("[TRUNCATED]"))throw new Error("output appears truncated");
     content=candidate;provider=p.label;break;
    }catch(e){lastError=e instanceof Error?e.message:"provider error"}
   }
  }
  if(!content)throw new Error("Could not generate "+path+" after validation and retry. "+lastError);
  files.push({path,content});used.push(provider);
 }
 return {summary:"Generated a coherent "+target+" Vite + React + TypeScript project with one application entrypoint. Android target uses Capacitor around the same web app.",files,model:[...new Set(used)].join(" + ")};
}
export default {async fetch(request:Request,env:Env):Promise<Response>{
 const url=new URL(request.url);
 if(url.pathname==="/api/health")return json({ok:true,mode:[env.AGNES_API_KEY,env.FAL_API_KEY,env.OPENROUTER_API_KEY,env.GEMINI_API_KEY,env.GROQ_API_KEY,env.OPENAI_API_KEY,env.ANTHROPIC_API_KEY,env.GROK_API_KEY,env.AETHER_GATEWAY_KEY].some(Boolean)?"live":"demo",capabilities:{appStudio:!!(env.OPENROUTER_API_KEY||env.GEMINI_API_KEY||env.GROQ_API_KEY),videoModels:{agnes:!!env.AGNES_API_KEY,ltx:!!env.FAL_API_KEY,wan:!!env.FAL_API_KEY}}});

 if(url.pathname==="/api/jobs"&&request.method==="POST"){try{
  const body:any=await request.json();const type=String(body.type||"");
  if(!["app","video"].includes(type))return json({error:"Unsupported background job type."},400);
  if(type==="app"){const description=String(body.description||"").trim(),target=String(body.target||"both");if(description.length<10||description.length>5000)return json({error:"App description must be 10–5,000 characters."},400);if(!["web","android","both"].includes(target))return json({error:"Invalid app target."},400);body.description=description;body.target=target}
  if(type==="video"){const prompt=String(body.prompt||"").trim(),seconds=Math.min(15,Math.max(4,Number(body.seconds)||5)),ratio=String(body.aspect_ratio||"9:16"),provider=String(body.provider||"auto");if(prompt.length<8)return json({error:"Write a more detailed video prompt."},400);if(!["9:16","16:9","1:1","4:3","3:4","21:9"].includes(ratio))return json({error:"Unsupported aspect ratio."},400);if(!["auto","agnes","ltx","wan"].includes(provider))return json({error:"Unsupported video model."},400);if(provider==="agnes"&&!env.AGNES_API_KEY)return json({error:"Add AGNES_API_KEY to enable Agnes."},503);if((provider==="ltx"||provider==="wan")&&!env.FAL_API_KEY)return json({error:"Add FAL_API_KEY to enable LTX and Wan models."},503);if(provider==="auto"&&!env.AGNES_API_KEY&&!env.FAL_API_KEY)return json({error:"Add AGNES_API_KEY or FAL_API_KEY to enable video generation."},503);body.prompt=prompt;body.seconds=seconds;body.aspect_ratio=ratio;body.provider=provider}
  const id=crypto.randomUUID(),stub=env.JOBS.get(env.JOBS.idFromName(id));const r=await stub.fetch("https://job.internal/start",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id,...body})});if(!r.ok)return json({error:"Could not queue background job."},502);return json({id,status:"queued",type});
 }catch(e){return json({error:e instanceof Error?e.message:"Could not queue job."},502)}}
 if(url.pathname.startsWith("/api/jobs/")&&request.method==="GET"){const id=url.pathname.slice("/api/jobs/".length);if(!/^[a-zA-Z0-9-]{20,60}$/.test(id))return json({error:"Invalid job ID."},400);const stub=env.JOBS.get(env.JOBS.idFromName(id));return stub.fetch("https://job.internal/status")}
 if(url.pathname==="/api/chat"&&request.method==="POST"){try{
  const body:any=await request.json();const messages=(body.messages||[]).filter((m:any)=>["user","assistant"].includes(m.role)&&typeof m.content==="string").slice(-20).map((m:any)=>({role:m.role as "user"|"assistant",content:m.content as string})) as Msg[];if(!messages.length)return json({error:"Send a message first."},400);
  const latest=[...messages].reverse().find(m=>m.role==="user")?.content||"",task=taskOf(latest),requested=body.model||"Auto (recommended)";
  if(env.AETHER_GATEWAY_URL&&env.AETHER_GATEWAY_KEY){try{const text=await openai(env.AETHER_GATEWAY_URL,env.AETHER_GATEWAY_KEY,"auto",messages);return json({text,model:"Aether gateway",mode:task})}catch{}}
  const providers=[
   {id:"openrouter",label:"Qwen Coder",key:env.OPENROUTER_API_KEY,model:env.APP_MODEL_PRIMARY||"qwen/qwen3-coder",rank:task==="coding"?0:5},
   {id:"openrouter",label:"DeepSeek",key:env.OPENROUTER_API_KEY,model:env.APP_MODEL_FALLBACK||"deepseek/deepseek-v3.2",rank:task==="coding"?1:4},
   {id:"gemini",label:"Gemini",key:env.GEMINI_API_KEY,model:env.GEMINI_MODEL||"gemini-3.8-flash",rank:task==="coding"?2:0},
   {id:"groq",label:"Groq",key:env.GROQ_API_KEY,model:env.GROQ_MODEL||"openai/gpt-oss-120b",rank:1},
   {id:"openai",label:"GPT",key:env.OPENAI_API_KEY,model:env.OPENAI_MODEL||"gpt-4o-mini",rank:2},
   {id:"anthropic",label:"Claude",key:env.ANTHROPIC_API_KEY,model:env.ANTHROPIC_MODEL||"claude-3-5-haiku-latest",rank:3},
   {id:"grok",label:"Grok",key:env.GROK_API_KEY,model:env.GROK_MODEL||"grok-2-latest",rank:4}
  ].filter(p=>p.key).sort((a,b)=>a.rank-b.rank);
  const chosen=requested==="Auto (recommended)"?providers:providers.filter(p=>p.label===requested);
  if(!chosen.length)return json({error:"No matching provider is configured. Add a provider API key as a Worker secret, or choose Auto."},503);
  const failures:string[]=[];
  for(const p of chosen){try{let text="";if(p.id==="gemini")text=await gemini(p.key!,p.model,messages);else if(p.id==="anthropic")text=await anthropic(p.key!,p.model,messages);else text=await openai(p.id==="grok"?"https://api.x.ai/v1":p.id==="groq"?"https://api.groq.com/openai/v1":p.id==="openrouter"?"https://openrouter.ai/api/v1":env.OPENAI_BASE_URL||"https://api.openai.com/v1",p.key!,p.model,messages);return json({text,model:p.label+" · "+p.model,mode:task})}catch(e){failures.push(p.label+": "+(e instanceof Error?e.message:"failed"))}}
  return json({error:"All configured providers failed. "+failures.join(" | ")},502);
 }catch(e){return json({error:e instanceof Error?e.message:"Unexpected backend error"},502)}}
 if(url.pathname.startsWith("/api/"))return json({error:"Not found"},404);
 return env.ASSETS.fetch(request);
}};

export class BackgroundJob {
 state:DurableObjectState; env:Env;
 constructor(state:DurableObjectState,env:Env){this.state=state;this.env=env}
 async fetch(request:Request):Promise<Response>{
  if(request.url.endsWith("/start")&&request.method==="POST"){const job:any=await request.json();await this.state.storage.put("job",{...job,status:"queued",createdAt:Date.now(),updatedAt:Date.now()});await this.state.storage.setAlarm(Date.now()+10);return json({ok:true})}
  if(request.url.endsWith("/status")){const job=await this.state.storage.get<any>("job");return job?json(job):json({error:"Job not found."},404)}
  return json({error:"Not found"},404)
 }
 async alarm():Promise<void>{
  const job=await this.state.storage.get<any>("job");if(!job||["completed","failed"].includes(job.status))return;
  try{
   if(job.type==="app"){
    await this.state.storage.put("job",{...job,status:"running",updatedAt:Date.now()});
    const result=await buildApp(this.env,job.description,job.target);
    await this.state.storage.put("job",{...job,status:"completed",result,updatedAt:Date.now(),completedAt:Date.now()});return;
   }
   if(job.type==="video"){
    const selected=job.provider==="auto"?(this.env.FAL_API_KEY?"ltx":"agnes"):job.provider;
    if(selected==="ltx"||selected==="wan"){
     const model=selected==="ltx"?"fal-ai/ltx-2.3-22b/text-to-video":"fal-ai/wan/v2.7/text-to-video";
     if(!job.fal_request_id){
      const input:any=selected==="ltx"?{prompt:job.prompt,video_size:({"9:16":"portrait_16_9","16:9":"landscape_16_9","1:1":"square","4:3":"landscape_4_3","3:4":"portrait_4_3","21:9":"landscape_16_9"} as any)[job.aspect_ratio]||"portrait_16_9",num_frames:Math.min(361,Math.max(97,Number(job.seconds)*24+1)),generate_audio:true}:{prompt:job.prompt,aspect_ratio:job.aspect_ratio==="21:9"?"16:9":job.aspect_ratio,duration:Number(job.seconds),resolution:"720p"};
      const r=await fetch("https://queue.fal.run/"+model,{method:"POST",headers:{"authorization":"Key "+this.env.FAL_API_KEY,"content-type":"application/json"},signal:AbortSignal.timeout(30000),body:JSON.stringify(input)});
      const d:any=await readProviderResponse(r);const requestId=d.request_id||d.requestId;if(!requestId)throw new Error("fal returned no request ID.");
      job.fal_request_id=requestId;job.fal_model=model;job.fal_status_url=d.status_url||("https://queue.fal.run/"+model+"/requests/"+requestId+"/status");job.fal_response_url=d.response_url||("https://queue.fal.run/"+model+"/requests/"+requestId);job.status="running";job.progress=5;job.engine=selected==="ltx"?"LTX-2.3 22B":"Wan 2.7";await this.state.storage.put("job",{...job,updatedAt:Date.now()});await this.state.storage.setAlarm(Date.now()+7000);return;
     }
     const statusResponse=await fetch(job.fal_status_url,{headers:{"authorization":"Key "+this.env.FAL_API_KEY},signal:AbortSignal.timeout(15000)});const statusData:any=await readProviderResponse(statusResponse);const falStatus=String(statusData.status||"IN_PROGRESS").toUpperCase();
     if(falStatus==="COMPLETED"){const resultResponse=await fetch(job.fal_response_url,{headers:{"authorization":"Key "+this.env.FAL_API_KEY},signal:AbortSignal.timeout(20000)});const result:any=await readProviderResponse(resultResponse);const video=result.video||result.output?.video||result;job.url=video.url||result.video_url||result.url;if(!job.url)throw new Error("fal completed but returned no video URL.");job.status="completed";job.progress=100;job.completedAt=Date.now();await this.state.storage.put("job",job);return;}
     if(falStatus==="FAILED")throw new Error(statusData.error||"fal video generation failed.");
     job.status=falStatus==="IN_QUEUE"?"queued":"running";job.progress=Math.max(Number(job.progress)||5,15);job.updatedAt=Date.now();await this.state.storage.put("job",job);await this.state.storage.setAlarm(Date.now()+7000);return;
    }
    if(selected!=="agnes")throw new Error("Unsupported video engine.");
    if(!job.video_id){
     const r=await fetch("https://apihub.agnes-ai.com/v1/videos",{method:"POST",headers:{"authorization":"Bearer "+this.env.AGNES_API_KEY,"content-type":"application/json"},signal:AbortSignal.timeout(30000),body:JSON.stringify({model:"agnes-video-2.5-flash",prompt:job.prompt,seconds:String(job.seconds),mode:"text",size:"720P",aspect_ratio:job.aspect_ratio,n:1})});
     const d:any=await readProviderResponse(r);
     const video_id=d.video_id||d.id;if(!video_id)throw new Error("Video provider returned no video ID.");
     job.video_id=video_id;job.status="running";job.progress=0;job.engine="Agnes Video 2.5 Flash";await this.state.storage.put("job",{...job,updatedAt:Date.now()});await this.state.storage.setAlarm(Date.now()+5000);return;
    }
    const r=await fetch("https://apihub.agnes-ai.com/agnesapi?video_id="+encodeURIComponent(job.video_id)+"&model_name=agnes-video-2.5-flash",{headers:{"authorization":"Bearer "+this.env.AGNES_API_KEY},signal:AbortSignal.timeout(15000)});
    const d:any=await readProviderResponse(r);
    const status=String(d.status||"processing").toLowerCase();job.status=status;job.progress=Number(d.progress)||0;job.url=d.url||null;job.error=d.error||null;job.updatedAt=Date.now();
    if(status==="completed"&&job.url){job.completedAt=Date.now();await this.state.storage.put("job",job);return}
    if(status==="failed")throw new Error(typeof d.error==="string"?d.error:"Video generation failed.");
    await this.state.storage.put("job",job);await this.state.storage.setAlarm(Date.now()+5000);return;
   }
   throw new Error("Unknown job type.");
  }catch(e){
   const message=e instanceof Error?e.message:"Background job failed.";
   if(job.type==="video"&&/rate limit|1015|429|too many requests/i.test(message)){
    const retries=Number(job.rateLimitRetries||0)+1;
    if(retries<=5){
     const delay=Math.min(300000,30000*Math.pow(2,retries-1));
     await this.state.storage.put("job",{...job,status:"retrying",error:"The video provider is rate-limiting requests. Aether will retry automatically.",rateLimitRetries:retries,updatedAt:Date.now()});
     await this.state.storage.setAlarm(Date.now()+delay);
     return;
    }
   }
   await this.state.storage.put("job",{...job,status:"failed",error:message,updatedAt:Date.now(),completedAt:Date.now()});
  }
 }
}
