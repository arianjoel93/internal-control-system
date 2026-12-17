import {supabase} from './supabase';
type Request={email:string;resolve:(name:string|null)=>void;reject:(error:Error)=>void};
let pending:Request[]=[];let scheduled=false;
async function flush(){
 const requests=pending;pending=[];scheduled=false;
 for(let offset=0;offset<requests.length;offset+=100){
  const group=requests.slice(offset,offset+100);
  try{const {data,error}=await supabase.functions.invoke('user-display-names',{body:{emails:[...new Set(group.map(request=>request.email))]}});if(error||data?.error)throw new Error('No se pudo consultar el nombre.');for(const request of group)request.resolve(data?.names?.[request.email]??null);}
  catch(error){for(const request of group)request.reject(error instanceof Error?error:new Error('No se pudo consultar el nombre.'));}
 }
}
export function fetchUserDisplayName(email:string){
 return new Promise<string|null>((resolve,reject)=>{pending.push({email:email.trim().toLowerCase(),resolve,reject});if(!scheduled){scheduled=true;setTimeout(()=>void flush(),0);}});
}
