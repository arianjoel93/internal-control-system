import {useUserDisplayName} from '../lib/useUserDisplayName';
export function UserName({email,name,fallback='Usuario sin nombre'}:{email?:string|null;name?:string|null;fallback?:string}){
 const resolved=useUserDisplayName(email,name);
 return <>{resolved??fallback}</>;
}
