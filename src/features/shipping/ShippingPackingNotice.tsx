import { AlertTriangle, ArrowLeft } from 'lucide-react';
import './shippingPackingNotice.css';

export function ShippingPackingNotice({ message, onReview }: { message: string; onReview: () => void }) {
  return <section className="shipping-packing-notice" role="alert" aria-labelledby="shipping-packing-notice-title">
    <span className="shipping-packing-notice-icon" aria-hidden="true"><AlertTriangle size={25}/></span>
    <div>
      <span className="shipping-packing-notice-label">REVISIÓN DEL ENVÍO</span>
      <h3 id="shipping-packing-notice-title">Necesitamos revisar esta orden</h3>
      <p>{message}</p>
      <p className="shipping-packing-notice-help">Comprueba las cantidades y unidades de los productos. Si el envío supera el límite, cotízalo en partes. Puedes seguir revisando la orden aquí.</p>
      <button type="button" className="secondary-button" onClick={onReview}><ArrowLeft size={16}/>Revisar productos</button>
    </div>
  </section>;
}
