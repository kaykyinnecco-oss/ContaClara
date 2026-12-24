// Deployed as cc-aneel/index.ts. No service token leaves the function.
import {createRemoteJWKSet,jwtVerify} from 'npm:jose@6.1.3'
const issuer='https://token.actions.githubusercontent.com'
const keys=createRemoteJWKSet(new URL(issuer+'/.well-known/jwks'))
async function authorized(req:Request){
  const token=req.headers.get('x-ingest')||''
  const {payload:p}=await jwtVerify(token,keys,{issuer,audience:'contaclara-aneel',algorithms:['RS256']})
  return p.repository_id==='1510492580' && p.repository_owner_id==='276305276'
   && p.ref==='refs/heads/main' && p.workflow_ref==='kaykyinnecco-oss/ContaClara/.github/workflows/aneel.yml@refs/heads/main'
   && (p.event_name==='schedule'||p.event_name==='workflow_dispatch')
}
Deno.serve(async req=>{
 if(req.method!=='POST'||!await authorized(req).catch(()=>false))return new Response(null,{status:403})
 const compressed=await req.arrayBuffer()
 if(compressed.byteLength>3500000)return new Response(null,{status:413})
 const text=await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
 if(text.length>13000000)return new Response(null,{status:413})
 const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
 const r=await fetch(Deno.env.get('SUPABASE_URL')+'/rest/v1/rpc/ingest_aneel',{method:'POST',
 headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:'{"payload":'+text+'}'})
 if(!r.ok){const e=await r.json();return Response.json({error:e.code,reason:e.message?.slice(0,90)},{status:422})}
 return Response.json(await r.json())
})
