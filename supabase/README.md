# Fase 13 · Compras y suscripciones

La configuración externa queda para el final del proyecto. Por defecto no se ofrecen pagos. Las pruebas locales usan respuestas simuladas de Stripe y Supabase.

## Reglas implementadas

- Pro de pago único pertenece a una cuenta. Se comprueba la sesión de Checkout, la línea de precio, el usuario, el cliente y el cargo. Un pago en proceso no concede acceso.
- La suscripción incluye Pro y las copias automáticas en Drive mientras esté activa y con el periodo vigente pagado. Programar la cancelación mantiene el acceso hasta el vencimiento. Un impago suspende los permisos de suscripción. Una renovación pagada los restablece.
- Un reembolso total o un cargo marcado en disputa invalida ese pago. Los reembolsos parciales conservan acceso. Los precios gratuitos, las pruebas gratuitas, el pago fuera de Stripe y las facturas sin cargo asociado no están contemplados.
- Al perder la suscripción se mantiene cualquier compra independiente de Pro verificada. Al cerrar sesión, expirar el acceso o fallar la consulta de estado se vuelve a la licencia local o a Free. No se borran registros. Las compras de cuenta necesitan conexión. La licencia de archivo conserva su funcionamiento independiente.
- El acceso se comprueba al entrar, recuperar el foco, actualizar manualmente y cada dos minutos durante la sesión. Las redirecciones de Stripe no activan funciones. El certificado y VERI*FACTU siguen pendientes.
- billing valida al usuario con Supabase Auth. stripe-events verifica la firma sobre el cuerpo original y rechaza marcas de tiempo con más de cinco minutos de diferencia. Ambas funciones consultan Stripe y guardan el resultado con una revisión condicional en billing_customers. Ante conflictos se rechaza la escritura para reintentar con datos actuales. Las compras reutilizan sesiones abiertas y claves de idempotencia. Para futuros servicios protegidos comprobar la titularidad y el estado actual en servidor.

## Configuración final en pruebas

1. Preparar un proyecto de Supabase de prueba con acceso por código según ARCHITECTURE.md. Aplicar las migraciones de supabase/migrations en orden. La tabla de clientes solo admite operaciones del servidor. Usar proyectos distintos para pruebas y producción.
2. En un entorno dedicado de Stripe crear un precio de pago único y uno recurrente con cargo automático. Elegir importes, moneda y periodicidad antes de vender. Configurar el portal de clientes para métodos de pago, recibos y cancelación, sin cambios de precio. Mantener los identificadores de precio estables. Antes de sustituirlos, migrar el reconocimiento de compras históricas.
3. En los secretos de las funciones configurar BILLING_MODE=test, STRIPE_SECRET_KEY con clave sk_test_, STRIPE_PRO_PRICE y STRIPE_SUBSCRIPTION_PRICE con identificadores price_ distintos y BILLING_RETURN_URL con una página HTTPS propia que indique volver a Ajustes. Se utiliza la misma página al cancelar o terminar el pago. No guardar secretos en variables VITE_.
4. Comprobar SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en las funciones. Desplegar billing y stripe-events con supabase/config.toml. Cada función realiza su propia autenticación. La versión de la API de Stripe utilizada para consultar cargos es 2024-06-20.
5. Crear un destino de eventos de Stripe para https://<proyecto>.supabase.co/functions/v1/stripe-events y guardar su secreto whsec_ como STRIPE_WEBHOOK_SECRET. Usar eventos completos de checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed, customer.subscription.created, customer.subscription.updated, customer.subscription.deleted, invoice.paid, invoice.payment_failed, charge.refunded, charge.dispute.created y charge.dispute.closed.
6. Con las variables públicas de cuenta configuradas, establecer VITE_BILLING_TEST=true y VITE_BILLING_LIVE=false en .env.local y recompilar. Confirmar que los enlaces de Stripe se abren en el navegador desde Electron.

## Antes de habilitar ventas

- Verificar en un proyecto de prueba los permisos SQL, la creación de clientes, la separación entre cuentas y el rechazo de notificaciones sin firma. Comprobar los registros de entregas de Stripe y los cambios de revisión en la tabla. Repetir eventos y probar dos ventanas concurrentes.
- Probar pago único, pago rechazado, confirmación diferida, reembolso, renovación, impago, recuperación, cancelación y cierre de sesión. Revisar la entrega de recibos y la configuración fiscal. Comprobar las cuentas con y sin licencia local.
- Las pruebas locales no ejecutan Postgres, el entorno Deno desplegado ni los proveedores externos. La implementación está orientada a un catálogo fijo y un volumen pequeño por cliente. Si se alcanzan cien suscripciones o no se encuentra el precio entre las cien sesiones más recientes con más páginas, se bloquea la operación afectada para revisar el historial.
- Solo tras validar las pruebas, preparar un entorno independiente con BILLING_MODE=live, clave sk_live_, precios y secreto de eventos propios. Compilar la aplicación con VITE_BILLING_TEST=false y VITE_BILLING_LIVE=true. El servidor rechaza las solicitudes cuyo modo no coincida. No mezclar claves ni clientes entre entornos.

Referencias de Stripe para [confirmación de pagos](https://docs.stripe.com/checkout/fulfillment), [firmas](https://docs.stripe.com/webhooks/signature), [suscripciones](https://docs.stripe.com/api/subscriptions/object?api-version=2024-06-20) y [portal de clientes](https://docs.stripe.com/api/customer_portal/sessions/create).

