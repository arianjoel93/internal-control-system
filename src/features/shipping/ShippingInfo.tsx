import type {ReactNode} from 'react';
import {Info,X} from 'lucide-react';
import './shippingRefinements.css';

export function ShippingInfo({label,children}:{label:string;children:ReactNode}){
  return <details className="shipping-info" onKeyDown={event=>{if(event.key==='Escape'){event.currentTarget.open=false;event.currentTarget.querySelector('summary')?.focus();}}}>
    <summary aria-label={label}><Info size={16}/></summary>
    <div className="shipping-info-popover"><button className="shipping-info-close" type="button" aria-label="Cerrar información" onClick={event=>{const details=event.currentTarget.closest('details');if(details){details.open=false;details.querySelector('summary')?.focus();}}}><X size={14}/></button>{children}</div>
  </details>;
}
