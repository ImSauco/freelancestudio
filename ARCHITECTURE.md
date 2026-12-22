# Arquitectura de Freelio · fase 10

En `src/app`, App conecta la plataforma con el repositorio y WorkspaceRoot gestiona la apertura del espacio. Shell organiza la navegación y las pantallas extraídas están en features.

## Guardado y recuperación

Las pantallas envían cambios al espacio de trabajo. useDrive coordina la copia remota y useWorkspace normaliza los datos y solicita el guardado local. El repositorio ordena las operaciones dentro de una instancia. No coordina varias ventanas.

El adaptador del navegador conserva el JSON de `tempo-data`. Una lectura devuelve null únicamente si falta el espacio. Los errores de lectura impiden iniciar un espacio nuevo sobre los datos existentes. Ante un fallo de escritura se puede reintentar o descargar una copia.

## SQLite en Electron

El proceso principal abre freelio.sqlite en app.getPath('userData'). El preload solo expone lectura, migración, escritura y borrado. La tabla workspace contiene una instantánea JSON del espacio. PRAGMA user_version controla la versión del esquema SQL.

En la primera apertura sin fila, desktopStorage lee tempo-data del mismo perfil de Electron, normaliza el contenido y lo importa en una transacción con verificación de lectura. El original permanece sin actualizar como respaldo hasta el borrado explícito. Una fila con snapshot nulo indica un espacio borrado. Si falta el puente o falla la base, se detiene la apertura.

Para pasar datos desde el navegador, exportar la copia JSON e importarla en escritorio. Los perfiles son independientes. Para las pruebas usar Node 22.13 o superior con node:sqlite disponible.

Los cambios en el formato de copia se registran en storage/migrations.ts. Añadir la transformación desde la versión anterior, incrementar DATA_VERSION y probar la lectura de copias anteriores y el rechazo de versiones futuras. Cambiar de motor de almacenamiento por sí solo no exige cambiar el formato de copia.

## Límites actuales

platform agrupa almacenamiento, descargas, impresión, imágenes, adjuntos y notificaciones. Electron sustituye el almacenamiento del navegador por SQLite. Los diálogos, la interfaz y la conexión a Google Drive aún dependen del entorno web. Los cálculos financieros compartidos viven en services/financials.ts.

Ejecutar `npm test` y `npm run build` desde la carpeta que contiene package.json.


## Fase 11 · Planes

La compilación de producción usa Free hasta integrar las licencias. El plan se calcula fuera de AppData y no viaja en las copias. En Ajustes se muestran los límites y el uso. Una importación local que amplíe el espacio por encima de los límites se rechaza completa. Los registros preexistentes se conservan. Se permite recuperar el historial de facturación y consultarlo. Las copias locales se restauran con Drive desconectado.

Para probar Pro en desarrollo, establecer VITE_PREVIEW_PLAN=pro en .env.local y reiniciar npm run dev. Con VITE_PREVIEW_PLAN=subscription se simula una suscripción con cuenta. Añadir VITE_PREVIEW_CERTIFICATE=true para simular el certificado y acceder al editor en pruebas. Omitir ambas variables para volver a Free. Usar un perfil de prueba. Estas variables no activan funciones de pago en producción.

Los permisos de src/app/plans.ts deben alimentarse de licencias verificadas y del estado real de la cuenta y el certificado antes de comercializar. La integración actual de Drive permite copias manuales en Pro y subir cambios automáticamente en la simulación de suscripción. Quedan pendientes el servicio de sincronización entre dispositivos, la validación del certificado y VERI*FACTU.

## Fase 12 · Activación local de Pro

Esta fase actualiza la regla de producción de la fase 11. Sin licencia válida se inicia Free. La simulación de desarrollo tiene prioridad. Una licencia Pro habilita las copias manuales en Drive y elimina los límites de Free. La suscripción, la cuenta y el certificado siguen pendientes.

Para preparar una distribución, el emisor usa una clave privada Ed25519 en formato PEM fuera del proyecto. Conservarla fuera del instalador y del control de versiones. Ejecutar `node scripts/pro.mjs ruta/privada.pem` y copiar únicamente la línea pública VITE_PRO_PUBLIC_KEY que imprime en .env.local antes de compilar. Conservar la misma clave para que las licencias funcionen tras actualizar.

Para emitir una licencia, ejecutar `node scripts/pro.mjs ruta/privada.pem cliente.freelio`. El comando crea un archivo nuevo sin sobrescribir otro. En Ajustes cargar el archivo y volver a abrir Freelio. El perfil guarda la licencia en localStorage, separada de las copias y del espacio de trabajo. Se verifica en cada inicio. Borrar el espacio conserva la activación del perfil.

### Gestión de licencias en escritorio

El emisor puede añadir una referencia opaca con `node scripts/pro.mjs ruta/privada.pem cliente.freelio acct_42`. Se admiten de 1 a 64 caracteres ASCII alfanuméricos, guiones y guiones bajos. La referencia es visible y forma parte del contenido firmado. No incluir datos personales. No acredita la identidad del usuario y no concede permisos de suscripción.

En Ajustes se puede quitar la licencia del perfil. Free se aplica al reiniciar. El archivo original sigue siendo válido. La prueba `node scripts/desktop-license.cjs` requiere Playwright disponible para Node y Electron instalado. Usa una compilación temporal, una clave efímera y un perfil aislado para comprobar la activación, la retirada y la conservación del espacio en SQLite.

El archivo es transferible y no tiene caducidad, asociación a cuenta, límite de dispositivos ni revocación remota. Antes de comercializar, definir las condiciones de uso e integrar la emisión con la compra.

### Cuenta opcional por correo

Configurar en .env.local VITE_SUPABASE_URL con https://<proyecto>.supabase.co sin barra final y VITE_SUPABASE_PUBLISHABLE_KEY con la clave pública sb_publishable_. Nunca incluir claves secretas en VITE_*. Reiniciar Vite o recompilar Electron. Sin configuración válida se oculta el panel y el uso local continúa.

En Supabase Auth habilitar correo y altas, y configurar las plantillas de correo de acceso y confirmación de alta con el código {{ .Token }} de 6 a 10 cifras. Consultar https://supabase.com/docs/guides/auth/auth-email-passwordless . Probar envío y recepción en un proyecto de prueba antes del despliegue. La prueba de Electron intercepta las solicitudes y no requiere credenciales.

Ajustes permite crear cuenta, acceder con un código nuevo y cerrar sesión. La sesión queda en memoria, caduca sin renovación y se descarta al recargar o cerrar el espacio. El cierre explícito solicita al proveedor cerrar la sesión actual. El correo y el código se envían a Supabase al usar el formulario. Los datos del negocio y la licencia no se envían. Comparar el identificador de usuario con la referencia firmada es informativo. Queda pendiente que un servicio autorizado gestione y compruebe las licencias por cuenta.

## Fase 13 · Pagos y suscripciones

Las funciones billing y stripe-events concilian las compras de cuenta con Stripe y mantienen los permisos de servidor. Ver [configuración y límites](supabase/README.md). La aplicación no concede permisos por el resultado de una redirección. La compra única se recupera al iniciar sesión y es independiente de las licencias locales de la fase 12.

## Fase 14 · Sincronización entre dispositivos

Tras iniciar sesión con una suscripción verificada, Ajustes permite activar la sincronización de un espacio por cuenta para la sesión actual. En un equipo nuevo hay que crear primero un espacio local e iniciar sesión. Si hay una copia distinta, elegir la de la cuenta para recuperar los datos. El usuario puede descargar ambas versiones antes de elegir. Se sustituye el espacio completo, sin combinar registros.

El guardado local sigue funcionando sin conexión. Se comprueba el servidor cada 15 segundos, tras editar y al recuperar conexión o foco. Los cambios se envían con la revisión de origen. Una revisión inesperada pausa la escritura si hay diferencias locales. Sin cambios locales se descarga la revisión nueva, salvo que haya un diálogo o campo en edición. La respuesta a una subida nunca sustituye ediciones locales posteriores. Si la consulta de permisos de pago falla se desactiva la sincronización y se requiere reactivarla tras recuperar la sesión.

El límite inicial por copia es de 5 MiB. No se incluyen credenciales, licencias ni datos de conexión de Drive. Desconectar Drive antes de activar la sincronización de Freelio. Importar un archivo o eliminar el espacio local detiene la sincronización. Detenerla no borra el espacio remoto. Solo se conserva la última versión en el servidor.

Pendiente de configuración final · aplicar la migración 202612220003_workspace_sync.sql después de las de pagos. La función sync_workspace obtiene el usuario de Auth y exige una suscripción activa o en cancelación programada comprobada en los últimos cinco minutos. Verificar con dos dispositivos reales y dos cuentas distintas el aislamiento, el rechazo sin suscripción, la edición simultánea, el trabajo sin conexión y la recuperación. Las pruebas locales simulan la API remota.

## Fase 15 · Pruebas de certificado y VERI*FACTU

Ajustes mantiene una simulación temporal en memoria y, en escritorio, un libro de pruebas independiente y persistente. El libro no utiliza invoiceAudit, que contiene acciones sobre borradores y ediciones. No hay emisión de producción. Ver [operación, configuración y límites](FASE15.md).

La aplicación de escritorio lee en memoria un certificado X.509 público (.cer o .crt, PEM o DER) para mostrar emisor, titular y fechas. No verifica la cadena de confianza, revocación, autorización para actuar por el emisor ni posesión de la clave privada. No habilita el editor fiscal.

La simulación cubre altas F1 de régimen general con un solo tipo de IVA (4, 10 o 21 %), sin retención, en euros, y sus anulaciones. Se comprueba el formato básico del NIF, sin validar su titularidad ni el dígito de control. El libro de escritorio admite además rectificaciones R4 incrementales por el importe completo. Electron valida los documentos contra XSD. La lectura manual de respuestas es informativa.

Pruebas de referencia de [huellas de la AEAT](https://sede.agenciatributaria.gob.es/Sede/iva/sistemas-informaticos-facturacion-verifactu/informacion-tecnica/algoritmo-calculo-codificacion-huella-hash.html) y [servicios web](https://sede.agenciatributaria.gob.es/static_files/AEAT_Desarrolladores/EEDD/IVA/VERI-FACTU/Veri-Factu_Descripcion_SWeb.pdf).

Queda pendiente configurar y ensayar la preproducción, revisar los supuestos fiscales, definir la custodia del libro por instalación y completar la revisión de cumplimiento y declaración del productor. La configuración externa se hará al final del proyecto.
