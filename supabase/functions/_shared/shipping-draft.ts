// Server-signed, session-only quotation snapshots. Never trust a browser-supplied quote.
const encoder=new TextEncoder();
function encode(bytes:Uint8Array){let value='';for(let i=0;i<bytes.length;i+=16384)value+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(value).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');}
function decode(value:string){return Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));}
async function key(secret:string){if(!secret)throw new Error('No se puede validar la cotización.');return crypto.subtle.importKey('raw',encoder.encode('shipping-quote-draft-v1:'+secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);}
export async function signShippingDraft(quote:Record<string,unknown>,secret:string,now=Date.now()){
 const payload=encode(encoder.encode(JSON.stringify({purpose:'shipping-quote-draft',expires:now+6*60*60*1000,quote})));
 const signature=await crypto.subtle.sign('HMAC',await key(secret),encoder.encode(payload));return payload+'.'+encode(new Uint8Array(signature));
}
export async function verifyShippingDraft(token:string,secret:string,userId:string,now=Date.now()):Promise<Record<string,unknown>>{
 if(token.length>6000000)throw new Error('Cotización no válida.');
 try{
  const [payload,signature,extra]=token.split('.');
  if(!payload||!signature||extra||!await crypto.subtle.verify('HMAC',await key(secret),decode(signature),encoder.encode(payload)))throw new Error();
  const data=JSON.parse(new TextDecoder().decode(decode(payload)));
  if(data.purpose!=='shipping-quote-draft'||!Number.isFinite(data.expires)||data.expires<=now||data.expires>now+6*60*60*1000||data.quote?.user_id!==userId||data.quote?.status!=='SUCCESS')throw new Error();
  return data.quote;
 }catch{throw new Error('La cotización expiró o no es válida para tu cuenta. Vuelve a cotizar.');}
}
