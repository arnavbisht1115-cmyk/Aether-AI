export interface Env {
 ASSETS:Fetcher; AGNES_API_KEY?:string; GEMINI_API_KEY?:string; GEMINI_MODEL?:string; GROQ_API_KEY?:string; GROQ_MODEL?:string; OPENAI_API_KEY?:string; OPENAI_MODEL?:string; OPENAI_BASE_URL?:string; ANTHROPIC_API_KEY?:string; ANTHROPIC_MODEL?:string; GROK_API_KEY?:string; GROK_MODEL?:string; AETHER_GATEWAY_URL?:string; AETHER_GATEWAY_KEY?:string;
}
type Msg={role:"user"|"assistant";content:string};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json","cache-control":"no-store"}});
function taskOf(s:string){s=s.toLowerCase();if(/research|latest|current|today|sources|web|compare/.test(s))return"research";if(/code|debug|typescript|python|program|repository|github/.test(s))return"coding";return"general"}
async function openai(base:string,key:string,model:string,messages:Msg[],options:{maxTokens?:number;timeoutMs?:number}={}){const r=await fetch(base.replace(/\/$/,"")+"/chat/completions",{method:"POST",headers:{"authorization":"Bearer "+key,"content-type":"application/json"},signal:AbortSignal.timeout(options.timeoutMs||18000),body:JSON.stringify({model,messages,temperature:.65,...(options.maxTokens?{max_tokens:options.maxTokens}:{})})});const d:any=await r.json();if(!r.ok)throw new Error(d.error?.message||"Provider returned "+r.status);return d.choices?.[0]?.message?.content||"Empty provider response."}
async function gemini(key:string,model:string,messages:Msg[],maxOutputTokens=1800,timeoutMs=18000,jsonMode=false){const contents=messages.map(m=>({role:m.role==="assistant"?"model":"user",parts:[{text:m.content}]}));const r=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent?key="+encodeURIComponent(key),{method:"POST",headers:{"content-type":"application/json"},signal:AbortSignal.timeout(timeoutMs),body:JSON.stringify({systemInstruction:{parts:[{text:"You are Aether AI, a helpful and honest assistant."}]},contents,generationConfig:{temperature:.65,maxOutputTokens,...(jsonMode?{responseMimeType:"application/json"}:{})}})});const d:any=await r.json();if(!r.ok)throw new Error(d.error?.message||"Gemini returned "+r.status);return d.candidates?.[0]?.content?.parts?.map((p:any)=>p.text||"").join("")||"Empty provider response."}
async function anthropic(key:string,model:string,messages:Msg[]){const r=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"x-api-key":key,"anthropic-version":"2023-06-01","content-type":"application/json"},signal:AbortSignal.timeout(18000),body:JSON.stringify({model,max_tokens:1800,system:"You are Aether AI, a helpful and honest assistant.",messages})});const d:any=await r.json();if(!r.ok)throw new Error(d.error?.message||"Claude returned "+r.status);return(d.content||[]).filter((x:any)=>x.type==="text").map((x:any)=>x.text).join("\n")}

async function buildApp(env:Env,description:string,target:string){
 const system="You are Aether App Studio, a senior full-stack engineer. Return ONLY valid compact JSON, no markdown fences, with shape {\"summary\":string,\"files\":[{\"path\":string,\"content\":string}]}. Generate a runnable, polished, self-contained starter project. For web: include index.html, style.css, app.js. For android: include README.md, package.json, capacitor.config.json, src/App.tsx, src/main.tsx, index.html, and a GitHub Actions workflow at .github/workflows/android-apk.yml that builds a Capacitor Android debug APK and uploads it as an artifact. For both: include web files and Capacitor Android wrapper files. Keep files complete, secure and mobile-first. Keep code concise but complete. Never include real API keys. Output valid JSON only.";
 const prompt=system+"\nTarget: "+target+"\nUser requirements: "+description;
 const candidates=[
  {id:"gemini",key:env.GEMINI_API_KEY,model:env.GEMINI_MODEL||"gemini-3.8-flash"},
  {id:"groq",key:env.GROQ_API_KEY,model:env.GROQ_MODEL||"openai/gpt-oss-120b"}
 ].filter(p=>p.key);
 const failures:string[]=[];
 for(const p of candidates){try{
  let result="";
  if(p.id==="gemini") result=await gemini(p.key!,p.model,[{role:"user",content:prompt}],8192,60000,true);
  else result=await openai("https://api.groq.com/openai/v1",p.key!,p.model,[{role:"user",content:prompt}],{maxTokens:8192,timeoutMs:60000});
  const cleaned=result.trim().replace(/^\`\`\`(?:json)?\s*/i,"").replace(/\s*\`\`\`$/,"");
  const parsed=JSON.parse(cleaned);
  if(!Array.isArray(parsed.files)||!parsed.files.length)throw new Error("Model returned no project files.");
  return {...parsed,model:p.id==="gemini"?"Gemini":"Groq"};
 }catch(e){failures.push((p.id==="gemini"?"Gemini":"Groq")+": "+(e instanceof Error?e.message:"failed"))}}
 throw new Error(candidates.length?failures.join(" | "):"Configure GEMINI_API_KEY or GROQ_API_KEY first.");
}
export default {async fetch(request:Request,env:Env):Promise<Response>{
 const url=new URL(request.url);
 if(url.pathname==="/api/health")return json({ok:true,mode:[env.AGNES_API_KEY,env.GEMINI_API_KEY,env.GROQ_API_KEY,env.OPENAI_API_KEY,env.ANTHROPIC_API_KEY,env.GROK_API_KEY,env.AETHER_GATEWAY_KEY].some(Boolean)?"live":"demo"});

 if(url.pathname==="/api/studio/build"&&request.method==="POST"){try{
  const body:any=await request.json();const description=String(body.description||"").trim();const target=String(body.target||"both");
  if(description.length<10)return json({error:"Describe the app in at least 10 characters."},400);
  if(description.length>5000)return json({error:"App description is too long (maximum 5,000 characters)."},400);
  if(!["web","android","both"].includes(target))return json({error:"Invalid app target."},400);
  const result=await buildApp(env,description,target);return json({...result});
 }catch(e){return json({error:e instanceof Error?e.message:"App generation failed"},502)}}
 if(url.pathname==="/api/video/create"&&request.method==="POST"){try{
  if(!env.AGNES_API_KEY)return json({error:"Video generation is not configured yet. Add AGNES_API_KEY as a Cloudflare Worker secret."},503);
  const body:any=await request.json();const prompt=String(body.prompt||"").trim();const seconds=Math.min(12,Math.max(4,Number(body.seconds)||5));const ratio=String(body.aspect_ratio||"9:16");
  if(prompt.length<8)return json({error:"Write a more detailed video prompt."},400);
  if(!["9:16","16:9","1:1","4:3","3:4","21:9"].includes(ratio))return json({error:"Unsupported aspect ratio."},400);
  const r=await fetch("https://apihub.agnes-ai.com/v1/videos",{method:"POST",headers:{"authorization":"Bearer "+env.AGNES_API_KEY,"content-type":"application/json"},signal:AbortSignal.timeout(30000),body:JSON.stringify({model:"agnes-video-2.5-flash",prompt,seconds:String(seconds),mode:"text",size:"720P",aspect_ratio:ratio,n:1})});
  const d:any=await r.json();if(!r.ok)return json({error:d.error?.message||d.detail||"Video provider rejected the request."},r.status);
  return json({video_id:d.video_id||d.id,task_id:d.task_id||d.id,status:d.status||"pending",model:"Agnes Video 2.5 Flash",freeTierNote:"Free availability is promotional and may change."});
 }catch(e){return json({error:e instanceof Error?e.message:"Video request failed"},502)}}
 if(url.pathname==="/api/video/status"&&request.method==="GET"){try{
  if(!env.AGNES_API_KEY)return json({error:"Add AGNES_API_KEY as a Worker secret."},503);
  const videoId=url.searchParams.get("video_id");if(!videoId||!/^[a-zA-Z0-9_-]{4,200}$/.test(videoId))return json({error:"A valid video_id is required."},400);
  const r=await fetch("https://apihub.agnes-ai.com/agnesapi?video_id="+encodeURIComponent(videoId)+"&model_name=agnes-video-2.5-flash",{headers:{"authorization":"Bearer "+env.AGNES_API_KEY},signal:AbortSignal.timeout(15000)});
  const d:any=await r.json();if(!r.ok)return json({error:d.error?.message||d.detail||"Could not retrieve video status."},r.status);
  return json({status:d.status||"processing",progress:d.progress??0,url:d.url||null,error:d.error||null});
 }catch(e){return json({error:e instanceof Error?e.message:"Status check failed"},502)}}
 if(url.pathname==="/api/chat"&&request.method==="POST"){try{
  const body:any=await request.json();const messages=(body.messages||[]).filter((m:any)=>["user","assistant"].includes(m.role)&&typeof m.content==="string").slice(-20).map((m:any)=>({role:m.role as "user"|"assistant",content:m.content as string})) as Msg[];if(!messages.length)return json({error:"Send a message first."},400);
  const latest=[...messages].reverse().find(m=>m.role==="user")?.content||"",task=taskOf(latest),requested=body.model||"Auto (recommended)";
  if(env.AETHER_GATEWAY_URL&&env.AETHER_GATEWAY_KEY){try{const text=await openai(env.AETHER_GATEWAY_URL,env.AETHER_GATEWAY_KEY,"auto",messages);return json({text,model:"Aether gateway",mode:task})}catch{}}
  const providers=[
   {id:"gemini",label:"Gemini",key:env.GEMINI_API_KEY,model:env.GEMINI_MODEL||"gemini-3.8-flash",rank:0},
   {id:"groq",label:"Groq",key:env.GROQ_API_KEY,model:env.GROQ_MODEL||"openai/gpt-oss-120b",rank:1},
   {id:"openai",label:"GPT",key:env.OPENAI_API_KEY,model:env.OPENAI_MODEL||"gpt-4o-mini",rank:2},
   {id:"anthropic",label:"Claude",key:env.ANTHROPIC_API_KEY,model:env.ANTHROPIC_MODEL||"claude-3-5-haiku-latest",rank:3},
   {id:"grok",label:"Grok",key:env.GROK_API_KEY,model:env.GROK_MODEL||"grok-2-latest",rank:4}
  ].filter(p=>p.key).sort((a,b)=>a.rank-b.rank);
  const chosen=requested==="Auto (recommended)"?providers:providers.filter(p=>p.label===requested);
  if(!chosen.length)return json({error:"No matching provider is configured. Add a provider API key as a Worker secret, or choose Auto."},503);
  const failures:string[]=[];
  for(const p of chosen){try{let text="";if(p.id==="gemini")text=await gemini(p.key!,p.model,messages);else if(p.id==="anthropic")text=await anthropic(p.key!,p.model,messages);else text=await openai(p.id==="grok"?"https://api.x.ai/v1":p.id==="groq"?"https://api.groq.com/openai/v1":env.OPENAI_BASE_URL||"https://api.openai.com/v1",p.key!,p.model,messages);return json({text,model:p.label+" · "+p.model,mode:task})}catch(e){failures.push(p.label+": "+(e instanceof Error?e.message:"failed"))}}
  return json({error:"All configured providers failed. "+failures.join(" | ")},502);
 }catch(e){return json({error:e instanceof Error?e.message:"Unexpected backend error"},502)}}
 if(url.pathname.startsWith("/api/"))return json({error:"Not found"},404);
 return env.ASSETS.fetch(request);
}};