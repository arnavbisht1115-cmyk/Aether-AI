export interface Env {
 ASSETS:Fetcher; GEMINI_API_KEY?:string; GEMINI_MODEL?:string; GROQ_API_KEY?:string; GROQ_MODEL?:string; OPENAI_API_KEY?:string; OPENAI_MODEL?:string; OPENAI_BASE_URL?:string; ANTHROPIC_API_KEY?:string; ANTHROPIC_MODEL?:string; GROK_API_KEY?:string; GROK_MODEL?:string; AETHER_GATEWAY_URL?:string; AETHER_GATEWAY_KEY?:string;
}
type Msg={role:"user"|"assistant";content:string};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json","cache-control":"no-store"}});
function taskOf(s:string){s=s.toLowerCase();if(/research|latest|current|today|sources|web|compare/.test(s))return"research";if(/code|debug|typescript|python|program|repository|github/.test(s))return"coding";return"general"}
async function openai(base:string,key:string,model:string,messages:Msg[]){const r=await fetch(base.replace(/\/$/,"")+"/chat/completions",{method:"POST",headers:{"authorization":"Bearer "+key,"content-type":"application/json"},signal:AbortSignal.timeout(18000),body:JSON.stringify({model,messages,temperature:.65})});const d:any=await r.json();if(!r.ok)throw new Error(d.error?.message||"Provider returned "+r.status);return d.choices?.[0]?.message?.content||"Empty provider response."}
async function gemini(key:string,model:string,messages:Msg[]){const contents=messages.map(m=>({role:m.role==="assistant"?"model":"user",parts:[{text:m.content}]}));const r=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent?key="+encodeURIComponent(key),{method:"POST",headers:{"content-type":"application/json"},signal:AbortSignal.timeout(18000),body:JSON.stringify({systemInstruction:{parts:[{text:"You are Aether AI, a helpful and honest assistant."}]},contents,generationConfig:{temperature:.65,maxOutputTokens:1800}})});const d:any=await r.json();if(!r.ok)throw new Error(d.error?.message||"Gemini returned "+r.status);return d.candidates?.[0]?.content?.parts?.map((p:any)=>p.text||"").join("")||"Empty provider response."}
async function anthropic(key:string,model:string,messages:Msg[]){const r=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"x-api-key":key,"anthropic-version":"2023-06-01","content-type":"application/json"},signal:AbortSignal.timeout(18000),body:JSON.stringify({model,max_tokens:1800,system:"You are Aether AI, a helpful and honest assistant.",messages})});const d:any=await r.json();if(!r.ok)throw new Error(d.error?.message||"Claude returned "+r.status);return(d.content||[]).filter((x:any)=>x.type==="text").map((x:any)=>x.text).join("\n")}
export default {async fetch(request:Request,env:Env):Promise<Response>{
 const url=new URL(request.url);
 if(url.pathname==="/api/health")return json({ok:true,mode:[env.GEMINI_API_KEY,env.GROQ_API_KEY,env.OPENAI_API_KEY,env.ANTHROPIC_API_KEY,env.GROK_API_KEY,env.AETHER_GATEWAY_KEY].some(Boolean)?"live":"demo"});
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