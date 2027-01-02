export interface Env {
 ASSETS:Fetcher; JOBS:DurableObjectNamespace; AGNES_API_KEY?:string; OPENROUTER_API_KEY?:string; WANGP_MCP_URL?:string; WANGP_MCP_TOKEN?:string; WANGP_VIDEO_MODEL_TYPE?:string; APP_GROQ_MODEL?:string; APP_MODEL_BASE_URL?:string; APP_MODEL_API_KEY?:string; APP_MODEL_NAME?:string; GEMINI_API_KEY?:string; GEMINI_MODEL?:string; GROQ_API_KEY?:string; GROQ_MODEL?:string; OPENAI_API_KEY?:string; OPENAI_MODEL?:string; OPENAI_BASE_URL?:string; ANTHROPIC_API_KEY?:string; ANTHROPIC_MODEL?:string; GROK_API_KEY?:string; GROK_MODEL?:string; AETHER_GATEWAY_URL?:string; AETHER_GATEWAY_KEY?:string;
}
type Msg={role:"user"|"assistant";content:string};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json","cache-control":"no-store"}});
async function readAgnesResponse(response:Response):Promise<any>{
 const raw=await response.text();
 let data:any=null;
 try{data=JSON.parse(raw)}catch{
  const detail=raw.trim().slice(0,240)||"empty response";
  if(response.status===1015||/error code:\s*1015/i.test(detail))throw new Error("Agnes/Cloudflare rate limit (1015). The provider returned a non-JSON response.");
  throw new Error("Agnes returned a non-JSON response (HTTP "+response.status+"): "+detail);
 }
 if(!response.ok)throw new Error(data?.error?.message||data?.detail||data?.message||("Agnes returned HTTP "+response.status));
 return data;
}
function taskOf(s:string){s=s.toLowerCase();if(/research|latest|current|today|sources|web|compare/.test(s))return"research";if(/code|debug|typescript|python|program|repository|github|build (a|an )?(app|website|site)|create (a|an )?(app|website|site)|web app|website|frontend|backend|react|next\.js/.test(s))return"coding";return"general"}
async function openai(base:string,key:string,model:string,messages:Msg[],options:{maxTokens?:number;timeoutMs?:number}={}){const r=await fetch(base.replace(/\/$/,"")+"/chat/completions",{method:"POST",headers:{"authorization":"Bearer "+key,"content-type":"application/json"},signal:AbortSignal.timeout(options.timeoutMs||18000),body:JSON.stringify({model,messages,temperature:.65,...(options.maxTokens?{max_tokens:options.maxTokens}:{})})});const raw=await r.text();let d:any;try{d=JSON.parse(raw)}catch{throw new Error("Provider returned invalid or truncated JSON (HTTP "+r.status+", "+raw.length+" bytes). Retry with a smaller request.")}if(!r.ok)throw new Error(d.error?.message||"Provider returned "+r.status);return d.choices?.[0]?.message?.content||"Empty provider response."}
async function gemini(key:string,model:string,messages:Msg[],maxOutputTokens=1800,timeoutMs=18000,jsonMode=false){const contents=messages.map(m=>({role:m.role==="assistant"?"model":"user",parts:[{text:m.content}]}));const r=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent?key="+encodeURIComponent(key),{method:"POST",headers:{"content-type":"application/json"},signal:AbortSignal.timeout(timeoutMs),body:JSON.stringify({systemInstruction:{parts:[{text:"You are Aether AI, a helpful and honest assistant."}]},contents,generationConfig:{temperature:.65,maxOutputTokens,...(jsonMode?{responseMimeType:"application/json"}:{})}})});const raw=await r.text();let d:any;try{d=JSON.parse(raw)}catch{throw new Error("Gemini returned an invalid or truncated response envelope (HTTP "+r.status+", "+raw.length+" bytes). Retry the request.")}if(!r.ok)throw new Error(d.error?.message||"Gemini returned "+r.status);const candidate=d.candidates?.[0];if(candidate?.finishReason==="MAX_TOKENS")throw new Error("Gemini hit the output-token limit. Reduce the requested file size and retry.");return candidate?.content?.parts?.map((p:any)=>p.text||"").join("")||"Empty provider response."}
async function anthropic(key:string,model:string,messages:Msg[]){const r=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"x-api-key":key,"anthropic-version":"2023-06-01","content-type":"application/json"},signal:AbortSignal.timeout(18000),body:JSON.stringify({model,max_tokens:1800,system:"You are Aether AI, a helpful and honest assistant.",messages})});const d:any=await r.json();if(!r.ok)throw new Error(d.error?.message||"Claude returned "+r.status);return(d.content||[]).filter((x:any)=>x.type==="text").map((x:any)=>x.text).join("\n")}

async function buildApp(env:Env,description:string,target:string,engine="auto"){
 const webFiles=["index.html","style.css","app.js","README.md"];
 const reactFiles=["index.html","preview.html","style.css","app.js","package.json","vite.config.ts","tsconfig.json","capacitor.config.json","src/App.tsx","src/main.tsx","src/style.css","README.md",".github/workflows/android-apk.yml"];
 const paths=target==="web"?webFiles:reactFiles;
 const architecture=target==="web"
  ?"Create a standalone static website. index.html must link ./style.css and ./app.js. style.css contains all styling; app.js contains all interactions. Do not use React, TypeScript, Vite or build tooling."
  :"Create a React + TypeScript + Vite + Capacitor project. index.html is the Vite entry with a root div and /src/main.tsx module script. src/main.tsx imports React, ReactDOM, App and ./style.css, then mounts App. src/App.tsx contains the complete React app. src/style.css contains its styles. package.json must include React, ReactDOM, Vite, TypeScript, @vitejs/plugin-react, Capacitor core/cli/android and working dev/build scripts. vite.config.ts enables the React plugin. tsconfig.json must support strict TypeScript and React JSX. capacitor.config.json points webDir to dist. In addition, preview.html + top-level style.css + app.js form a separate, complete static browser preview of the same requested app; these preview files must not be loaded by the Vite index.html.";
 const candidates:any[]=[];
 if(env.APP_MODEL_API_KEY&&env.APP_MODEL_BASE_URL)candidates.push({id:"qwen-coder",label:"Qwen3-Coder endpoint",key:env.APP_MODEL_API_KEY,model:env.APP_MODEL_NAME||"Qwen3-Coder-Next",base:env.APP_MODEL_BASE_URL});
 if(env.GEMINI_API_KEY)candidates.push({id:"gemini",label:"Gemini",key:env.GEMINI_API_KEY,model:env.GEMINI_MODEL||"gemini-3.8-flash"});
 if(env.GROQ_API_KEY)candidates.push({id:"qwen-groq",label:"Qwen 3.8 on Groq",key:env.GROQ_API_KEY,model:env.APP_GROQ_MODEL||"qwen/qwen3.8-27b",base:"https://api.groq.com/openai/v1"});
 if(env.GROQ_API_KEY)candidates.push({id:"groq",label:"Groq fallback",key:env.GROQ_API_KEY,model:env.GROQ_MODEL||"openai/gpt-oss-120b",base:"https://api.groq.com/openai/v1"});
 if(env.OPENROUTER_API_KEY)candidates.push({id:"qwen-coder",label:"Qwen3 Coder",key:env.OPENROUTER_API_KEY,model:"qwen/qwen3-coder",base:"https://openrouter.ai/api/v1"});
 if(env.OPENROUTER_API_KEY)candidates.push({id:"deepseek",label:"DeepSeek V3.2",key:env.OPENROUTER_API_KEY,model:"deepseek/deepseek-v3.2",base:"https://openrouter.ai/api/v1"});
 const ordered=engine==="qwen"?candidates.filter(p=>p.id==="qwen-groq"||p.id==="qwen-endpoint"):engine==="qwen-coder"?candidates.filter(p=>p.id==="qwen-coder"||p.id==="qwen-endpoint"):engine==="deepseek"?candidates.filter(p=>p.id==="deepseek"):engine==="gemini"?candidates.filter(p=>p.id==="gemini"):engine==="groq"?candidates.filter(p=>p.id==="groq"):candidates.filter(p=>p.id!=="qwen-coder"&&p.id!=="deepseek");
 if(!ordered.length)throw new Error("No configured model matches this App Studio engine. Add GROQ_API_KEY, GEMINI_API_KEY, or APP_MODEL_API_KEY + APP_MODEL_BASE_URL.");
 const files:{path:string;content:string}[]=[];const used:string[]=[];
 for(const path of paths){
  const prompt="You are Aether App Studio, an expert software engineer building a real user-requested application. Generate exactly ONE complete file and return only its raw contents, with no JSON wrapper, markdown fences, explanation or filename label. File path: "+path+"\nTarget: "+target+"\nArchitecture contract: "+architecture+"\nUSER REQUIREMENTS (follow these exactly):\n"+description+"\n\nNON-NEGOTIABLE: Build the application the user actually requested. NEVER substitute a personal portfolio, profile, landing page or unrelated demo unless explicitly requested. Keep every file consistent with the same product, routes, components, data model and visual system. Make this file complete, responsive/mobile-first, accessible, and runnable with the other files. Never invent credentials, API keys, external endpoints or fake success states. For package.json, tsconfig.json and capacitor.config.json output valid JSON. For the workflow output valid YAML. For source files output source only. For the Android workflow use npm install (there is no guaranteed lockfile). Keep this individual file concise enough to fit in one response; do not truncate or leave TODO placeholders for core features.";
  const failures:string[]=[];let content="";let provider="";
  for(const p of ordered){try{
   const raw=p.id==="gemini"
    ?await gemini(p.key,p.model,[{role:"user",content:prompt}],8192,60000,false)
    :await openai(p.base,p.key,p.model,[{role:"user",content:prompt}],{maxTokens:8192,timeoutMs:60000});
   content=raw.trim().replace(/^\`\`\`[a-zA-Z0-9_-]*\s*/,"").replace(/\s*\`\`\`$/,"").trim();
   if(!content)throw new Error("Model returned an empty file.");
   if(path.endsWith(".json"))JSON.parse(content);
   if(path==="index.html"&&!/<html[\s>]/i.test(content))throw new Error("index.html is not a complete HTML document.");
   if(path==="src/main.tsx"&&!/createRoot|ReactDOM\.render/.test(content))throw new Error("src/main.tsx does not mount the React application.");
   provider=p.label;break;
  }catch(e){failures.push(p.label+": "+(e instanceof Error?e.message:"failed"))}}
  if(!content)throw new Error("Could not generate "+path+". "+failures.join(" | "));
  files.push({path,content});used.push(provider);
 }
 return {summary:"Generated a "+target+" application using a consistent "+(target==="web"?"static web":"React/Vite/Capacitor")+" project structure. Individual files were validated before saving.",files,model:[...new Set(used)].join(" + ")};
}

type WangpCallResult={data:any;sessionId:string|null};
function wangpEndpoint(env:Env){const raw=(env.WANGP_MCP_URL||"").trim().replace(/\/$/,"");return raw.endsWith("/mcp")?raw:raw+"/mcp"}
function parseMcpPacket(raw:string):any{
 const trimmed=raw.trim();if(!trimmed)return {};
 try{return JSON.parse(trimmed)}catch{}
 const packets=trimmed.split(/\r?\n/).filter(line=>line.startsWith("data:")).map(line=>line.slice(5).trim()).filter(Boolean);
 for(let i=packets.length-1;i>=0;i--){try{return JSON.parse(packets[i])}catch{}}
 throw new Error("WanGP MCP returned an unreadable response.");
}
async function wangpRpc(env:Env,sessionId:string|null,method:string,params:any={},notification=false):Promise<{packet:any;sessionId:string|null}>{
 const headers:Record<string,string>={"content-type":"application/json","accept":"application/json, text/event-stream"};
 if(env.WANGP_MCP_TOKEN)headers.authorization="Bearer "+env.WANGP_MCP_TOKEN;
 if(sessionId){headers["mcp-session-id"]=sessionId;headers["MCP-Protocol-Version"]="2025-03-26";}
 const id=notification?undefined:crypto.randomUUID();
 const body:any={jsonrpc:"2.0",method,params};if(id)body.id=id;
 const response=await fetch(wangpEndpoint(env),{method:"POST",headers,signal:AbortSignal.timeout(30000),body:JSON.stringify(body)});
 const nextSession=response.headers.get("mcp-session-id")||sessionId;
 const raw=await response.text();
 if(!response.ok)throw new Error("WanGP MCP returned HTTP "+response.status+": "+raw.slice(0,220));
 if(notification)return {packet:{},sessionId:nextSession};
 const packet=parseMcpPacket(raw);
 if(packet.error)throw new Error(packet.error.message||"WanGP MCP request failed.");
 return {packet,sessionId:nextSession};
}
function unwrapWangpTool(packet:any):any{
 const result=packet?.result||{};
 if(result.isError)throw new Error((result.content||[]).map((x:any)=>x.text||"").join("\n")||"WanGP generation failed.");
 if(result.structuredContent!==undefined)return result.structuredContent;
 const textParts=(result.content||[]).filter((x:any)=>x.type==="text").map((x:any)=>x.text||"");
 if(!textParts.length)return result;
 const text=textParts.join("\n").trim();
 try{return JSON.parse(text)}catch{return {text}}
}
async function wangpTool(env:Env,sessionId:string|null,name:string,args:any):Promise<WangpCallResult>{
 let sid=sessionId;
 if(!sid){
  const init=await wangpRpc(env,null,"initialize",{protocolVersion:"2025-03-26",capabilities:{},clientInfo:{name:"Aether AI",version:"0.2.0"}});
  sid=init.sessionId;
  await wangpRpc(env,sid,"notifications/initialized",{},true);
 }
 const call=await wangpRpc(env,sid,"tools/call",{name,arguments:args});
 return {data:unwrapWangpTool(call.packet),sessionId:call.sessionId};
}
async function startWangpVideo(env:Env,job:any):Promise<any>{
 const settings:any={prompt:job.prompt,duration_seconds:job.seconds,force_fps:24};
 const modelType=String(job.model_type||env.WANGP_VIDEO_MODEL_TYPE||"").trim();
 if(modelType)settings.model_type=modelType;
 else settings.template="gen_video";
 const call=await wangpTool(env,null,"wangp_generate",{settings,wait:false});
 const data=call.data||{};
 const jobId=data.job_id||data.id||data.job?.job_id;
 if(!jobId)throw new Error("WanGP accepted no job ID. Check that its MCP server exposes wangp_generate.");
 return {...job,wangp_session_id:call.sessionId,wangp_job_id:String(jobId),status:"running",progress:0,provider:"WanGP",engine:modelType||"WanGP default",updatedAt:Date.now()};
}
async function pollWangpVideo(env:Env,job:any):Promise<any>{
 const call=await wangpTool(env,job.wangp_session_id||null,"wangp_session",{action:"get_job",arguments:{job_id:job.wangp_job_id,event_limit:0}});
 const data=call.data||{},result=data.result||data.job?.result||{};
 const status=String(data.status||data.job?.status||"running").toLowerCase();
 job.wangp_session_id=call.sessionId;job.progress=Number(data.progress?.progress??data.progress??0)||0;job.updatedAt=Date.now();
 if(["error","failed","interrupted","cancelled"].includes(status))throw new Error(result.errors?.map((x:any)=>x.message).join("; ")||data.error||"WanGP generation failed.");
 if(["done","completed","success"].includes(status)||(result&&result.success===true)){
  const items=result.gallery_items||data.gallery_items||[];
  const videoItem=items.find((x:any)=>String(x.media_type||x.type||x.mime_type||"").toLowerCase().includes("video")||String(x.filename||x.name||"").toLowerCase().endsWith(".mp4"))||items[0];
  let url=data.url||result.url||null;
  if(!url&&videoItem?.media_id){
   const download=await wangpTool(env,job.wangp_session_id,"wangp_create_gallery_download",{media_id:videoItem.media_id});
   const d=download.data||{};const candidate=d.download_url||d.url||d.href;
   if(candidate)url=new URL(candidate,wangpEndpoint(env)).toString();
  }
  job.status="completed";job.url=url;job.result_summary=result.success===false?"WanGP returned a partial result.":"Rendered with WanGP.";job.completedAt=Date.now();
  if(!url)job.error="WanGP finished the render, but did not return a downloadable Gallery URL. Open the WanGP Gallery to retrieve the output.";
  return job;
 }
 job.status="running";return job;
}

export default {async fetch(request:Request,env:Env):Promise<Response>{
 const url=new URL(request.url);
 if(url.pathname==="/api/health")return json({ok:true,mode:[env.AGNES_API_KEY,env.WANGP_MCP_URL,env.GEMINI_API_KEY,env.GROQ_API_KEY,env.OPENAI_API_KEY,env.ANTHROPIC_API_KEY,env.GROK_API_KEY,env.AETHER_GATEWAY_KEY,env.APP_MODEL_API_KEY,env.OPENROUTER_API_KEY].some(Boolean)?"live":"demo"});

 if(url.pathname==="/api/video/models"&&request.method==="GET"){
  if(!env.WANGP_MCP_URL)return json({error:"WanGP is not connected. Configure WANGP_MCP_URL first."},503);
  try{
   const call=await wangpTool(env,null,"wangp_models",{filters:{main_output:"video"},limit:100,offset:0});
   const data=call.data||{};const rows=Array.isArray(data)?data:(data.models||data.results||data.items||data.data||[]);
   const models=rows.map((m:any)=>{const meta=m.metadata||m;const model_type=m.model_type||meta.model_type||m.id;const outputs=meta.outputs||m.outputs||[];return {model_type,name:m.name||meta.name||model_type,description:m.description||meta.description||"",outputs,inputs:meta.inputs||m.inputs||[],is3d:/3d|world|scene/i.test([m.name,meta.name,m.description,meta.description].filter(Boolean).join(" "))||outputs.some((x:any)=>/3d|world/i.test(String(x)))}}).filter((m:any)=>typeof m.model_type==="string"&&m.model_type.length>0);
   return json({models,source:"WanGP",count:models.length});
  }catch(e){return json({error:e instanceof Error?e.message:"Could not load WanGP models."},502)}
 }
 if(url.pathname==="/api/jobs"&&request.method==="POST"){try{
  const body:any=await request.json();const type=String(body.type||"");
  if(!["app","video"].includes(type))return json({error:"Unsupported background job type."},400);
  if(type==="app"){const description=String(body.description||"").trim(),target=String(body.target||"both"),engine=String(body.engine||"auto");if(description.length<10||description.length>5000)return json({error:"App description must be 10–5,000 characters."},400);if(!["web","android","both"].includes(target))return json({error:"Invalid app target."},400);if(!["auto","qwen","qwen-coder","deepseek","gemini","groq"].includes(engine))return json({error:"Invalid App Studio engine."},400);body.description=description;body.target=target;body.engine=engine}
  if(type==="video"){const prompt=String(body.prompt||"").trim(),seconds=Math.min(12,Math.max(4,Number(body.seconds)||5)),ratio=String(body.aspect_ratio||"9:16"),engine=String(body.engine||"agnes"),modelType=String(body.model_type||"").trim();if(prompt.length<8)return json({error:"Write a more detailed video prompt."},400);if(!["9:16","16:9","1:1","4:3","3:4","21:9"].includes(ratio))return json({error:"Unsupported aspect ratio."},400);if(!["agnes","wangp"].includes(engine))return json({error:"Unsupported video engine."},400);if(modelType.length>128||(modelType&&!/^[A-Za-z0-9_.-]+$/.test(modelType)))return json({error:"WanGP model IDs may contain only letters, numbers, dots, underscores and hyphens."},400);if(engine==="agnes"&&!env.AGNES_API_KEY)return json({error:"Agnes is not configured. Add AGNES_API_KEY as a Worker secret."},503);if(engine==="wangp"&&!env.WANGP_MCP_URL)return json({error:"WanGP is not connected. Configure WANGP_MCP_URL and WANGP_MCP_TOKEN in Cloudflare Worker secrets/vars."},503);body.prompt=prompt;body.seconds=seconds;body.aspect_ratio=ratio;body.engine=engine;body.model_type=modelType}
  const id=crypto.randomUUID(),stub=env.JOBS.get(env.JOBS.idFromName(id));const r=await stub.fetch("https://job.internal/start",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id,...body})});if(!r.ok)return json({error:"Could not queue background job."},502);return json({id,status:"queued",type});
 }catch(e){return json({error:e instanceof Error?e.message:"Could not queue job."},502)}}
 if(url.pathname.startsWith("/api/jobs/")&&request.method==="GET"){const id=url.pathname.slice("/api/jobs/".length);if(!/^[a-zA-Z0-9-]{20,60}$/.test(id))return json({error:"Invalid job ID."},400);const stub=env.JOBS.get(env.JOBS.idFromName(id));return stub.fetch("https://job.internal/status")}
 if(url.pathname==="/api/chat"&&request.method==="POST"){try{
  const body:any=await request.json();const messages=(body.messages||[]).filter((m:any)=>["user","assistant"].includes(m.role)&&typeof m.content==="string").slice(-20).map((m:any)=>({role:m.role as "user"|"assistant",content:m.content as string})) as Msg[];if(!messages.length)return json({error:"Send a message first."},400);
  const latest=[...messages].reverse().find(m=>m.role==="user")?.content||"",task=taskOf(latest),requested=body.model||"Auto (recommended)";
  if(env.AETHER_GATEWAY_URL&&env.AETHER_GATEWAY_KEY){try{const text=await openai(env.AETHER_GATEWAY_URL,env.AETHER_GATEWAY_KEY,"auto",messages);return json({text,model:"Aether gateway",mode:task})}catch{}}
  const providers=[
   {id:"gemini",label:"Gemini",key:env.GEMINI_API_KEY,model:env.GEMINI_MODEL||"gemini-3.8-flash",rank:0},
   {id:"openrouter",label:"Qwen Coder",key:env.OPENROUTER_API_KEY,model:"qwen/qwen3-coder",rank:1},
   {id:"openrouter",label:"DeepSeek",key:env.OPENROUTER_API_KEY,model:"deepseek/deepseek-v3.2",rank:1},
   {id:"qwen",label:"Qwen",key:env.APP_MODEL_API_KEY&&env.APP_MODEL_BASE_URL?env.APP_MODEL_API_KEY:env.GROQ_API_KEY,model:env.APP_MODEL_API_KEY&&env.APP_MODEL_BASE_URL?(env.APP_MODEL_NAME||"Qwen3-Coder-Next"):(env.APP_GROQ_MODEL||"qwen/qwen3.8-27b"),rank:1},
   {id:"groq",label:"Groq",key:env.GROQ_API_KEY,model:env.GROQ_MODEL||"openai/gpt-oss-120b",rank:2},
   {id:"openai",label:"GPT",key:env.OPENAI_API_KEY,model:env.OPENAI_MODEL||"gpt-4o-mini",rank:3},
   {id:"anthropic",label:"Claude",key:env.ANTHROPIC_API_KEY,model:env.ANTHROPIC_MODEL||"claude-3-5-haiku-latest",rank:4},
   {id:"grok",label:"Grok",key:env.GROK_API_KEY,model:env.GROK_MODEL||"grok-2-latest",rank:5}
  ].filter(p=>p.key).sort((a,b)=>a.rank-b.rank);
  const chosen=requested==="Auto (recommended)"?providers.filter(p=>p.id!=="qwen"||(env.APP_MODEL_API_KEY&&env.APP_MODEL_BASE_URL)):providers.filter(p=>p.label===requested);
  if(!chosen.length)return json({error:"No matching provider is configured. Add a provider API key as a Worker secret, or choose Auto."},503);
  const failures:string[]=[];
  for(const p of chosen){try{let text="";if(p.id==="gemini")text=await gemini(p.key!,p.model,messages);else if(p.id==="anthropic")text=await anthropic(p.key!,p.model,messages);else text=await openai(p.id==="grok"?"https://api.x.ai/v1":p.id==="groq"?"https://api.groq.com/openai/v1":p.id==="qwen"?(env.APP_MODEL_BASE_URL||"https://api.groq.com/openai/v1"):p.id==="openrouter"?"https://openrouter.ai/api/v1":env.OPENAI_BASE_URL||"https://api.openai.com/v1",p.key!,p.model,messages);return json({text,model:p.label+" · "+p.model,mode:task})}catch(e){failures.push(p.label+": "+(e instanceof Error?e.message:"failed"))}}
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
    const result=await buildApp(this.env,job.description,job.target,job.engine||"auto");
    await this.state.storage.put("job",{...job,status:"completed",result,updatedAt:Date.now(),completedAt:Date.now()});return;
   }
   if(job.type==="video"){
    if(job.engine==="wangp"){
     if(!job.wangp_job_id){const started=await startWangpVideo(this.env,job);await this.state.storage.put("job",started);await this.state.storage.setAlarm(Date.now()+5000);return}
     const updated=await pollWangpVideo(this.env,job);await this.state.storage.put("job",updated);if(updated.status==="running")await this.state.storage.setAlarm(Date.now()+5000);return;
    }
    if(!job.video_id){
     const r=await fetch("https://apihub.agnes-ai.com/v1/videos",{method:"POST",headers:{"authorization":"Bearer "+this.env.AGNES_API_KEY,"content-type":"application/json"},signal:AbortSignal.timeout(30000),body:JSON.stringify({model:"agnes-video-2.5-flash",prompt:job.prompt,seconds:String(job.seconds),mode:"text",size:"720P",aspect_ratio:job.aspect_ratio,n:1})});
     const d:any=await readAgnesResponse(r);
     const video_id=d.video_id||d.id;if(!video_id)throw new Error("Video provider returned no video ID.");
     job.video_id=video_id;job.status="running";job.progress=0;await this.state.storage.put("job",{...job,updatedAt:Date.now()});await this.state.storage.setAlarm(Date.now()+5000);return;
    }
    const r=await fetch("https://apihub.agnes-ai.com/agnesapi?video_id="+encodeURIComponent(job.video_id)+"&model_name=agnes-video-2.5-flash",{headers:{"authorization":"Bearer "+this.env.AGNES_API_KEY},signal:AbortSignal.timeout(15000)});
    const d:any=await readAgnesResponse(r);
    const status=String(d.status||"processing").toLowerCase();job.status=status;job.progress=Number(d.progress)||0;job.url=d.url||null;job.error=d.error||null;job.updatedAt=Date.now();
    if(status==="completed"&&job.url){job.completedAt=Date.now();await this.state.storage.put("job",job);return}
    if(status==="failed")throw new Error(typeof d.error==="string"?d.error:"Video generation failed.");
    await this.state.storage.put("job",job);await this.state.storage.setAlarm(Date.now()+5000);return;
   }
   throw new Error("Unknown job type.");
  }catch(e){
   const message=e instanceof Error?e.message:"Background job failed.";
   if(job.type==="video"&&/rate limit|1015/i.test(message)){
    const retries=Number(job.rateLimitRetries||0)+1;
    if(retries<=5){
     const delay=Math.min(300000,30000*Math.pow(2,retries-1));
     await this.state.storage.put("job",{...job,status:"retrying",error:"Agnes is rate-limiting requests (1015). Aether will retry automatically.",rateLimitRetries:retries,updatedAt:Date.now()});
     await this.state.storage.setAlarm(Date.now()+delay);
     return;
    }
   }
   await this.state.storage.put("job",{...job,status:"failed",error:message,updatedAt:Date.now(),completedAt:Date.now()});
  }
 }
}
