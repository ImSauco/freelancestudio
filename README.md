
# Tempo — espacio de trabajo para autónomos

Tempo reúne clientes, proyectos, presupuestos, bolsas de horas, facturas, gastos,
tareas, agenda e informes en una aplicación privada que funciona en el navegador.

## Desarrollo

```bash
npm install
npm run dev
npm test
npm run build
```

## Datos y privacidad

La versión actual trabaja en modo local: los datos se guardan en `localStorage` y
no se envían a ningún servidor. Desde la barra lateral se puede exportar una copia
JSON y restaurarla en otro navegador. Las fotos se redimensionan y convierten a WebP
antes de guardarse.

El modelo de datos tiene versión y migración defensiva. La preferencia
`syncMode: "ready"` prepara el producto para incorporar en el futuro autenticación,
una API y sincronización remota sin cambiar el funcionamiento local actual.

## Límites actuales

- La salida PDF utiliza el diálogo de impresión del navegador.
- La numeración fiscal y los impuestos deben revisarse según el país del usuario.
- Activar sincronización real requerirá consentimiento, cifrado, autenticación y backend.
  
