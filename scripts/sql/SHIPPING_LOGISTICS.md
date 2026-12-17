# Preparación de envíos

## Limpieza visual del cotizador — 13 noviembre 2026

La ayuda de presentaciones y estrategia se abre desde iconos de información, con cierre por botón o Escape. Se retiraron los textos explicativos indicados por Joe del simulador, recorte, resumen, tarifas y protección final. El origen se presenta con icono de ubicación y la dirección, sin prefijo.

El historial mantiene la búsqueda oculta hasta pulsar la lupa y abre Estado/Mostrar en un diálogo de filtros. Los criterios activos se muestran como etiquetas removibles. Configuración se organiza en Conexión FedEx, Origen, Preferencias y Embalaje; los campos tienen anchos por tipo de dato. Dejar credenciales vacías sigue conservando las existentes.

Verificación en Chrome con viewport de 1200 y 390 px: apertura/cierre de ayuda, eliminación de textos, formato de origen, buscador, aplicación de filtros, anchos y ausencia de desbordamientos, y payload de guardado con API simulada. Sin cambios reales en FedEx o Supabase.

## Interfaz guiada de almacén — 13 noviembre 2026

El detalle de Logística se organiza en tres pasos: revisar distribución, medir y pesar un paquete a la vez, y confirmar el envío. El simulador usa una vista de almacén con contenido agrupado por producto y unidad física, sin métricas comerciales. La vista completa del cotizador e Historial se conserva.

La medición muestra solo largo, ancho, alto y peso bruto del paquete seleccionado. Cambiar caja o redistribuir productos queda dentro de un desplegable. El guardado conserva tanto el paso como el paquete activo. Confirmar requiere que todas las medidas estén verificadas y que no falten ni se dupliquen unidades; el servidor mantiene sus validaciones existentes. Fotos, tarifas y seguimiento se consultan como opciones adicionales en el último paso. La hoja imprimible incluye todos los paquetes y sus contenidos.

Verificación: compilación y ESLint; pruebas del flujo con dos paquetes, guardado intermedio, confirmación, fotos simuladas, recotización y despacho en Chrome con viewport exacto de 1200, 390 y 320 px. Capturas revisadas para escritorio y móvil. Sin modificaciones de datos o funciones en Supabase en este bloque.

Primera versión: rol `logistics` en Ajustes con permiso de `shipping_quotes` activado por defecto. La bandeja está reservada a Logística y administradores; el historial comercial conserva sus permisos anteriores.

El vendedor elige una tarifa de una cotización exitosa y pulsa **Enviar a Logística**. Una cotización solo se envía una vez. Se conservan vendedor, destino, propuesta original, contenido y tarifa seleccionada.

Estados: Pendiente → En preparación → Embalaje confirmado → Despachado. Tomar el envío asigna responsable. Solo ese responsable o un administrador puede modificarlo. La actualización comprueba `updated_at` para evitar sobrescribir cambios concurrentes.

El editor permite redistribuir unidades logísticas, agregar y eliminar paquetes vacíos, registrar medidas exteriores y masa bruta, recorte y observaciones. Todas las unidades originales deben figurar una sola vez. Confirmar exige marcar peso y medidas finales como verificados. El registro confirmado queda bloqueado; despachar conserva sus datos físicos.

`shipping_preparations` conserva propuesta inmutable y resultado real. `shipping_preparation_events` registra cambios mediante trigger transaccional. Ambas tablas tienen RLS y no permiten acceso directo de `anon` o `authenticated`; las operaciones pasan por las autorizaciones del servidor. La ausencia de políticas para navegador es intencional.

SQL en `shipping-logistics.sql` y `shipping-logistics-evidence.sql`, aplicado a Supabase. No se generó migración CLI porque Supabase CLI no estaba instalado. Backend: shipping-quote v57; admin-create-user y admin-update-user v26. No se crearon usuarios reales durante la verificación.

Validación: TypeScript/Vite, ESLint, pruebas de integridad de contenido y estados, flujo completo de interfaz en Chrome con API simulada y auditoría SQL comprobada con rollback bajo `service_role`. Sin pruebas autenticadas con un vendedor y un operador reales, ni llamadas a FedEx.

Se agregan fotos privadas JPG/PNG/WebP de hasta 5 MB. El servidor valida formato y firma del archivo. El bucket privado `shipping-evidence` se crea mediante Storage API al subir la primera evidencia; las consultas generan enlaces temporales. Las fotos quedan asociadas al envío y auditadas mediante trigger; el navegador no obtiene acceso directo a las tablas.

Después de confirmar se puede cotizar con las dimensiones y masas reales. La nueva cotización queda vinculada por `actual_quote_id`; se conserva la tarifa seleccionada originalmente para comparar servicio y moneda. También se permite consultar historial de preparación e imprimir. El costo sigue siendo estimado; no se genera guía ni cargo.

Verificaciones adicionales: simulación de carga/visualización de evidencia y recotización en Chrome, rechazo de contenido falso o sobredimensionado y auditoría SQL de fotos/recotizaciones con rollback bajo service_role. El upload real a Storage y la llamada real a FedEx quedan sin probar mediante cuentas autenticadas. Esta versión captura datos verificados; todavía no entrena modelos ni actualiza automáticamente el catálogo.
