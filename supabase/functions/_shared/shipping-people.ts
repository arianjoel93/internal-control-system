export type ShippingPerson={user_id:string;email:string|null;full_name:string|null};
export function shippingPreparationNames<T extends {seller_id?:string|null;seller_email?:string|null;responsible_id?:string|null;responsible_email?:string|null}>(rows:T[],people:ShippingPerson[]){
 const byId=new Map(people.map(person=>[person.user_id,person]));
 const byEmail=new Map(people.filter(person=>person.email).map(person=>[person.email!.trim().toLowerCase(),person]));
 const name=(id:string|null|undefined,email:string|null|undefined)=>{
  const person=(id?byId.get(id):undefined)??(email?byEmail.get(email.trim().toLowerCase()):undefined);
  return person?.full_name?.trim()||null;
 };
 return rows.map(row=>({...row,seller_name:name(row.seller_id,row.seller_email),responsible_name:name(row.responsible_id,row.responsible_email)}));
}
