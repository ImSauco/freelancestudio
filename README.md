
# Freelio — espacio de trabajo para autónomos

Freelio reúne clientes, proyectos, presupuestos, bolsas de horas, facturas, gastos,
tareas, agenda e informes en una aplicación privada que funciona en el navegador.

## Desarrollo

Para trabajar en otro equipo instala Git y Node.js 22.13 o superior. Abre una terminal en la carpeta donde quieras guardar el proyecto y ejecuta

```bash
git clone https://github.com/ImSauco/freelancestudio.git
cd freelancestudio
npm ci
npm run desktop
```

Para continuar en un equipo donde ya tienes el repositorio, guarda y sube los cambios del otro equipo y ejecuta `git pull --ff-only`. Repite `npm ci` si han cambiado las dependencias.

Git guarda el código. Los datos de negocio, las licencias y los certificados permanecen en cada equipo. Para trasladar el espacio de trabajo usa la exportación e importación JSON de Freelio por un canal privado. El libro fiscal de pruebas se guarda por separado.

Para desarrollar en el navegador y ejecutar las comprobaciones locales

```bash
npm run dev
npm test
npm run build
```

`node_modules`, `dist`, los archivos `.env` y los registros locales no se
versionan. El modelo persistido vive en `src/app/dataModel.ts`; su versión debe
incrementarse cuando un cambio requiera migrar copias anteriores.

## Datos y privacidad

Por defecto los datos se guardan en `localStorage` y no se envían a ningún servidor.
Desde la barra lateral se puede exportar una copia JSON y restaurarla en otro
navegador. Las fotos se redimensionan y convierten a WebP antes de guardarse.

El modelo de datos tiene versión y migración defensiva. Incluye contadores anuales
de facturas, movimientos de inventario y compatibilidad con copias anteriores.

## Límites actuales

- La salida PDF utiliza el diálogo de impresión del navegador.
- La numeración fiscal y los impuestos deben revisarse según el país del usuario.
- La sincronización directa con Drive necesita autorización en cada nueva sesión
  del navegador. Freelio detecta cambios remotos antes de sobrescribirlos.

## Catálogo e inventario

Los productos incluyen referencia, nombre, actividad, descripción interna, precio
sin IVA, IRPF y stock limitado o ilimitado. El catálogo admite búsqueda, edición e
importación CSV. Las facturas descuentan existencias y su anulación las restaura,
dejando un historial de movimientos.

El CSV reconoce las columnas `REFERENCIA`, `NOMBRE`, `ACTIVIDAD`, `Descripción del
elemento`, `PRECIO SIN IVA`, `IRPF` y opcionalmente `STOCK`. Si falta `NOMBRE`, usa
la primera línea de la descripción; si falta `STOCK`, el producto se considera
ilimitado.

## Sincronización opcional con Google Drive

Freelio funciona sin cuenta y conserva la importación/exportación manual. Si el
usuario conecta Google Drive desde Ajustes, también sincroniza el estado en la
carpeta privada `appDataFolder` mediante el alcance limitado `drive.appdata`.

Para activarlo, habilita Google Drive API en un proyecto de Google Cloud, crea un
cliente OAuth 2.0 web y copia `.env.example` a `.env` con el Client ID real. Añade
`http://localhost:5173` y el dominio de producción a los orígenes JavaScript
autorizados. Los tokens se mantienen solamente durante la sesión del navegador.

## Funciones para autónomos

- Gastos desglosados con justificante y estado de pago.
- Cobros completos o parciales y control de vencimientos.
- Estimación trimestral de IVA, retenciones y tesorería disponible.
- Presupuestos aceptados convertibles en borradores de factura.
- Facturas recurrentes mensuales, trimestrales o anuales.
- Fichas CRM editables con notas, condiciones de pago y resumen económico.
- Facturas anulables pero no eliminables, con registros de alta y anulación
  encadenados mediante SHA-256.

Los registros encadenados no convierten por sí solos a Freelio en un SIF adaptado
o certificado. La comunicación con la AEAT, el QR reglamentario, la declaración
responsable y el resto de requisitos deben implementarse y validarse antes de
presentarlo como compatible con VERI*FACTU.
  
