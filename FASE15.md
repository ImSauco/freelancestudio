# Fase 15 · Pruebas de facturación en Freelio

## Prueba local

Abrir Ajustes y desplegar «Certificado digital y VERI*FACTU». Usar únicamente datos ficticios. La simulación temporal permite exportar un lote. El libro de escritorio guarda registros independientes del espacio de trabajo. Desde Facturación también se puede abrir el libro con «Emitir en pruebas» sobre un borrador.

1. Elegir el ejemplo y registrar un borrador de prueba. Consultar el alta y descargar el XML y la factura HTML. El documento indica que no tiene validez fiscal. El QR contiene el NIF, número, fecha e importe. Escanearlo y abrir el enlace compartiría esos datos con la AEAT de pruebas.
2. Registrar una rectificación completa por diferencias o anular el registro. Las series PR-F y PR-R se numeran por año y emisor. El original permanece en el historial. No se registran cobros ni cambios de stock en esta prueba.
3. Elegir un resultado simulado. Un fallo programa el siguiente intento a partir de un minuto, con espera creciente hasta una hora. La simulación se ejecuta mientras permanezca montado el panel. Tras salir hay que reanudarla. Los intentos se conservan.
4. Reiniciar y comprobar que el historial sigue disponible. El libro fiscal-pruebas.sqlite se guarda en userData. No se incluye en el JSON del negocio ni se sincroniza. Eliminar el espacio local no elimina este libro. Solo hay protección frente a cambios desde la aplicación y comprobación de integridad local. Un administrador con control de los archivos podría alterar o sustituir la base.

## Preproducción aplazada

La integración solo admite el servicio de pruebas de la AEAT para certificado personal en Windows. Las pruebas automatizadas no contactan con la AEAT. No hay URL de producción habilitada. Configurar en el entorno del proceso de escritorio, fuera de Vite, después de preparar un perfil de prueba aislado.

| Variable | Dato |
|---|---|
| FREELIO_AEAT_PRE | 1 para habilitar preproducción al arrancar |
| FREELIO_PRE_CERT | Huella de 40 caracteres hexadecimales del certificado personal de Windows, sin espacios |
| FREELIO_PRE_ISSUER | NIF del emisor de pruebas autorizado |
| FREELIO_PRODUCER_NAME y FREELIO_PRODUCER_NIF | Nombre fiscal y NIF del productor |
| FREELIO_SYSTEM_ID | Código de sistema de hasta dos caracteres |
| FREELIO_INSTALLATION | Número de instalación único y estable |

El proceso usa la versión de la aplicación. Confirmar los indicadores de uso declarados en el XML antes de probar. Cada perfil debe mantener la misma instalación. No trasladar el archivo de simulación al entorno externo. El libro de preproducción usa fiscal-pre-aeat.sqlite.

El botón de revisión solicita confirmación nativa para cada registro antes del envío. El transporte selecciona el certificado en CurrentUser/My, comprueba su vigencia y la cadena mediante Windows, y solicita autenticación TLS sin exportar la clave privada. No se ha comprobado la representación del emisor. La consulta de certificados en Ajustes muestra fechas y avisa cuando faltan como máximo 30 días.

Comprobar el justificante, la identificación de factura y operación, el intervalo de espera y el resultado de cada línea. Se conservan las respuestas correlacionadas con el registro. Una respuesta ambigua o un fallo de transporte no acredita el rechazo. Consultar el estado en la AEAT antes de repetir un envío sin confirmación. Los reintentos externos requieren confirmación manual.

## Condiciones pendientes antes de comercializar

- Probar con el certificado autorizado, los datos de productor, la instalación y el servicio externo. Verificar los casos de aceptación, rechazo, errores, duplicados, recuperación y caducidad.
- Completar tipos de factura, retenciones, redondeos y rectificaciones exigibles al negocio. Revisar identificación, indicadores del sistema y reglas de validación. Actualizar los XSD al cambiar la versión oficial.
- Diseñar la emisión definitiva con registro transaccional, custodia, restauración y coordinación entre dispositivos. Las copias del libro de ensayo no cambian el estado contable del borrador. El marcado manual de enviada tampoco equivale a remisión fiscal.
- Revisar la gestión de incidencias y el tratamiento de reenvíos sin confirmación antes de automatizarlos. Revisar protección y conservación de documentos, datos personales y copias.
- El productor debe identificar la versión y sus componentes, revisar el cumplimiento, completar y publicar su declaración responsable. Este documento es una guía técnica de pruebas. No certifica el producto.

## Referencias

- [Esquemas de la AEAT](https://sede.agenciatributaria.gob.es/Sede/iva/sistemas-informaticos-facturacion-verifactu/informacion-tecnica/esquemas.html) y [esquema de firmas del W3C](https://www.w3.org/TR/xmldsig-core/xmldsig-core-schema.xsd). Se conservan copias en electron/schemas. El validador resuelve los imports localmente.
- [WSDL de los servicios](https://prewww2.aeat.es/static_files/common/internet/dep/aplicaciones/es/aeat/tikeV1.0/cont/ws/SistemaFacturacion.wsdl) y [especificaciones del QR](https://www.agenciatributaria.es/static_files/AEAT_Desarrolladores/EEDD/IVA/VERI-FACTU/DetalleEspecificacTecnCodigoQRfactura.pdf).
- [Certificación del sistema por el productor](https://sede.agenciatributaria.gob.es/Sede/iva/sistemas-informaticos-facturacion-verifactu/cuestiones-generales/certificacion-sistemas-informaticos_.html) y [ejemplos de declaración](https://sede.agenciatributaria.gob.es/Sede/iva/sistemas-informaticos-facturacion-verifactu/informacion-tecnica/ejemplo-declaracion-responsable.html).
