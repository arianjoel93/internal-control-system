import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {createClient} from 'jsr:@supabase/supabase-js@2';
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,x-client-info,apikey,content-type','Content-Type':'application/json'};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers});
 if(req.method!=='POST')return json({error:'Método no permitido.'},405);
 try{
  const authorization=req.headers.get('Authorization')??'';
  const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error}=await client.auth.getUser(authorization.replace(/^Bearer\s+/i,''));
  if(error||!user)return json({error:'Sesión requerida.'},401);
  const lookup=client.from('admin_module_permissions').select('is_active').eq('user_id',user.id);
  const {data:permission,error:permissionError}=await lookup.maybeSingle();
  if(permissionError)throw permissionError;
  if(permission?.is_active!==true)return json({error:'Sin acceso al directorio de nombres.'},403);
  const body=await req.json();
  if(!Array.isArray(body.emails)||body.emails.length>100||body.emails.some((email:unknown)=>typeof email!=='string'||email.length>320))return json({error:'Consulta de nombres no válida.'},400);
  const emails=[...new Set(body.emails.map((email:string)=>email.trim().toLowerCase()).filter(Boolean))] as string[];
  if(!emails.length)return json({names:{}});
  const {data,error:readError}=await client.from('admin_module_permissions').select('email,full_name').in('email',emails);
  if(readError)throw readError;
  const names=Object.fromEntries(emails.map(email=>[email,null as string|null]));
  for(const person of data??[])if(person.email)names[person.email.toLowerCase()]=person.full_name?.trim()||null;
  return json({names});
 }catch{return json({error:'No se pudieron consultar los nombres.'},500);}
});
