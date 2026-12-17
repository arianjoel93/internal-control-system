export type ActualPackage = {name:string;length:number;width:number;height:number;weightKg:number;cut:boolean;unitIds:string[];measured?:boolean};
export const preparationStates = ['PENDING','PREPARING','CONFIRMED','DISPATCHED'] as const;
export function shippingRoleCapabilities(role:string,adminCandidate:boolean){
 const isAdmin=(role==='owner'||role==='manager')&&adminCandidate;
 return {isAdmin,canPrepare:role==='logistics'||isAdmin,canViewHistory:role!=='logistics'};
}
export function decodeEvidencePhoto(base64:unknown,mime:unknown){
 if(typeof base64!=='string'||base64.length>7_000_000||!['image/jpeg','image/png','image/webp'].includes(String(mime)))throw new Error('Usa imágenes JPG, PNG o WebP de hasta 5 MB.');
 let bytes:Uint8Array;
 try{bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));}catch{throw new Error('La imagen no es válida.');}
 if(!bytes.length||bytes.length>5*1024*1024)throw new Error('La imagen supera el límite de 5 MB.');
 const valid=mime==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:
   mime==='image/png'?[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v):
   String.fromCharCode(...bytes.subarray(0,4))==='RIFF'&&String.fromCharCode(...bytes.subarray(8,12))==='WEBP';
 if(!valid)throw new Error('El contenido no corresponde al formato de imagen indicado.');
 return bytes;
}
export function validateActualPackages(value:unknown, expectedUnitIds:string[]):ActualPackage[] {
  if(!Array.isArray(value)||!value.length||value.length>2000)throw new Error('Registra al menos un paquete real.');
  const seen=new Set<string>();
  const result=value.map(p=>{
    if(!p||typeof p!=='object'||typeof p.name!=='string'||!p.name.trim()||p.name.length>180||
      ![p.length,p.width,p.height,p.weightKg].every(v=>typeof v==='number'&&Number.isFinite(v)&&v>0)||
      !Array.isArray(p.unitIds)||!p.unitIds.length)throw new Error('Completa nombre, medidas, peso y contenido de cada paquete.');
    for(const id of p.unitIds){if(typeof id!=='string'||seen.has(id)||!expectedUnitIds.includes(id))throw new Error('El contenido tiene unidades duplicadas o desconocidas.');seen.add(id);}
    return {name:p.name.trim(),length:p.length,width:p.width,height:p.height,weightKg:p.weightKg,cut:p.cut===true,unitIds:p.unitIds,measured:p.measured===true};
  });
  if(seen.size!==expectedUnitIds.length)throw new Error('Asigna todos los productos antes de confirmar.');
  return result;
}
export function validatePreparationTransition(previous:string,next:string){
  if(!((previous==='PENDING'&&next==='PREPARING')||(previous==='PREPARING'&&(next==='PREPARING'||next==='CONFIRMED'))||(previous==='CONFIRMED'&&next==='DISPATCHED')))
    throw new Error('Transición no permitida. Inicia la preparación, confirma el embalaje y después marca el despacho.');
}
