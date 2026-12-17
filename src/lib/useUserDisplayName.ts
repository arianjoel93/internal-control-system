import {useQuery} from '@tanstack/react-query';
import {fetchUserDisplayName} from './userDisplayNames';
export function useUserDisplayName(email?:string|null,name?:string|null){
 const key=(email??'').trim().toLowerCase();
 const provided=typeof name==='string'&&name.trim()&&!name.includes('@')?name.trim():null;
 const query=useQuery({queryKey:['user-display-name',key],queryFn:()=>fetchUserDisplayName(key),enabled:!!key&&!provided,staleTime:10*60*1000,retry:false});
 const fetched=typeof query.data==='string'&&query.data.trim()&&!query.data.includes('@')?query.data.trim():null;
 return provided??fetched;
}
