# Seguridad de la bóveda v4

## Formato y rotación

Las bóvedas nuevas usan v4. Los identificadores persistidos son HMAC de los nombres y las expiraciones se guardan en encabezados cifrados. Los tamaños, la cantidad de registros y los patrones de acceso siguen siendo visibles. Los eventos entre pestañas contienen nombres en memoria. Todo código del mismo origen puede observar o usar una sesión desbloqueada.

La rotación crea una clave de datos nueva y recifra los registros vivos en otra generación. Después cambia el manifiesto activo y trata de eliminar la generación anterior. Una contraseña y envoltura antiguas no permiten descifrar los registros de la generación nueva. Las copias antiguas ya extraídas siguen siendo accesibles con sus credenciales.

La rotación necesita Web Locks y espacio adicional. Tiene un límite de 64 MiB de valores y 10 000 claves. Si falla antes del cambio de manifiesto, la generación anterior sigue activa. Una interrupción puede dejar registros de preparación sin uso. La limpieza posterior al cambio es de mejor esfuerzo. Conserva una copia verificada antes de rotar.

Una bóveda v3 puede abrirse con esta versión. Para convertirla a v4, desbloquéala y llama a `rotatePassphrase(nuevaFrase)`. También puedes usar la misma frase si solo necesitas actualizar el formato. Los clientes antiguos no pueden abrir una bóveda v4. Coordina la actualización de todas las pestañas y aplicaciones.

## Detección de retrocesos

La biblioteca calcula un checkpoint del manifiesto y los registros cifrados. Guárdalo en un sistema confiable externo al origen, asociado al usuario y a la bóveda. Una copia en localStorage o IndexedDB no ofrece protección contra retrocesos.

~~~js
// Al crear o después de una escritura autorizada
const checkpoint = await vault.createCheckpoint();
// Guarda checkpoint mediante tu backend confiable.

// Al abrir una bóveda existente, recupera el último checkpoint del backend.
await vault.unlock(passphrase, { checkpoint });

// También puedes verificar una sesión abierta
const matches = await vault.verifyCheckpoint(checkpoint);
if (!matches) vault.lock();
~~~

`unlock` con checkpoint rechaza la apertura antes de exponer la sesión si el contenido no coincide. Sin checkpoint, la biblioteca no puede distinguir una copia antigua válida del estado actual. Si el almacenamiento desaparece por completo, no inicialices automáticamente cuando el backend conserve un checkpoint.

La aplicación debe autenticar el acceso al backend, verificar antes de modificar y actualizar el checkpoint mediante control de concurrencia. No sobrescribas el ancla con un valor calculado sobre datos no verificados. Existe una ventana entre escritura local y actualización remota. Diseña recuperación y reconciliación para interrupciones y conflictos. Los checkpoints requieren Web Locks, admiten hasta 10 000 registros y 64 MiB de almacenamiento serializado. La verificación detecta diferencias del conjunto completo, incluidos cambios de encabezados y borrados.

## Límites

El listado descifra encabezados pequeños, lo que puede aumentar el coste con muchos registros. `getMany` limita el resultado serializado a 5 MiB. Divide lecturas grandes en páginas de aplicación.

El cifrado local no protege frente a XSS durante una sesión abierta. Aplica prevención de XSS, CSP y minimización de datos. Las claves no exportables no impiden usar las operaciones criptográficas disponibles. Mantén copias cifradas fuera del origen y prueba su restauración.
