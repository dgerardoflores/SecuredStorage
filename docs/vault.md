# Bóveda opcional

La entrada `secured-storage/vault` usa un formato independiente del de `createSecureStorage`. La API existente conserva su comportamiento.

## Inicio

~~~js
import { createSecureVault } from 'secured-storage/vault';

const vault = await createSecureVault({ namespace: 'mi-app', driver: 'indexedDB' });

// Solo la primera vez, con una contraseña proporcionada por el usuario.
await vault.initialize(passphrase);
await vault.set('preferencias', { tema: 'oscuro' });
vault.lock();

// En una apertura posterior.
await vault.unlock(passphrase);
const value = await vault.get('preferencias');
~~~

Los controladores disponibles son `localStorage` (predeterminado), `sessionStorage` e `indexedDB`. IndexedDB permite escrituras por lote transaccionales. Web Storage puede dejar un lote parcialmente escrito si falla.

Web Locks se requiere de forma predeterminada para coordinar escrituras y rotaciones entre pestañas. `requireWebLocks: false` permite trabajar sin esa coordinación entre contextos. La rotación de contraseña sigue requiriendo Web Locks.

## Datos y expiración

### Almacenamiento personalizado

El controlador `custom` recibe un objeto síncrono compatible con Web Storage mediante `storage`. Puedes usar `createStorageraAdapter` de `secured-storage/storagera` con una instancia de [Storagera](https://github.com/dgerardoflores/storagera) ([npm](https://www.npmjs.com/package/@gerardofloresdev/storagera)). Reutiliza el mismo adaptador para que las bóvedas compartan notificaciones dentro del mismo contexto de módulo.

El controlador personalizado no propaga eventos entre pestañas. Web Locks sigue siendo obligatorio por defecto. Desactivarlo limita la coordinación al contexto actual. Un backend que escribe a disco de forma asíncrona no garantiza durabilidad al terminar una operación de la bóveda. Para datos importantes, usa IndexedDB en el navegador o un backend con garantías verificadas.

### Actualización atómica

~~~js
const count = await vault.update('count', (value, exists) => (exists ? Number(value) : 0) + 1);
~~~

La función debe ser síncrona y devolver JSON válido. Recibe `null` y `false` si el registro no existe o expiró. La operación requiere Web Locks y coordina escritores que usan la biblioteca. En el navegador, el controlador nativo localStorage también requiere IndexedDB para mantener un diario de los registros cifrados y evitar lecturas desactualizadas entre pestañas. El diario consume espacio adicional. Si IndexedDB no está disponible, update falla con LOCK_UNAVAILABLE. Usa el controlador indexedDB para almacenamiento de mayor volumen. Conserva el TTL existente salvo que se indique `ttlMs`. Si la función falla, no se escribe el valor.

### Paginación

~~~js
let cursor = null;
do {
  const page = await vault.list({ limit: 50, cursor });
  for (const [key, value] of page.entries) console.log(key, value);
  cursor = page.nextCursor;
} while (cursor !== null);
~~~

`limit` admite 1 a 200 y limita los registros examinados. Una página puede estar vacía por expiraciones y aun tener un cursor siguiente. El orden corresponde a las claves físicas. Las escrituras concurrentes pueden cambiar los resultados entre páginas. La rotación invalida los cursores. Cada página limita los valores a aproximadamente 5 MiB. Web Storage recorre las claves del origen en cada página.

### Validación de esquemas

~~~js
// UserSchema implementa Standard Schema v1, por ejemplo con Zod.
await vault.set('profile', data, { schema: UserSchema });
await vault.setMany([['first', first], ['second', second]], { schema: UserSchema });
~~~

Se guarda la salida validada, incluidas las transformaciones, siempre que sea JSON válido. Se admiten validadores asíncronos. Un fallo devuelve `SCHEMA_VALIDATION_FAILED` y evita iniciar la escritura del lote. En el worker, valida en el cliente antes de enviar datos, ya que las funciones de esquema no se pueden clonar. `update` tampoco se expone en el worker.

~~~js
await vault.set('cache', { ok: true }, { ttlMs: 60_000 });
await vault.setMany([['nombre', 'Ana'], ['tema', 'oscuro']]);
const values = await vault.getMany(['nombre', 'tema']);
const exists = await vault.has('nombre');
const keys = await vault.keys();
await vault.pruneExpired();

const unsubscribe = vault.subscribe(event => {
  if (event.type === 'set') console.log(event.key);
});
unsubscribe();
~~~

`has` distingue un valor `null` de una clave ausente. Los registros v4 cifran nombres y expiraciones. Los registros v3 siguen siendo compatibles y conservan metadatos visibles hasta rotar la contraseña. Los registros expirados dejan de aparecer en lecturas y listados. `pruneExpired` elimina físicamente los registros vencidos. El reloj del dispositivo determina la expiración.

Los eventos incluyen nombres de claves y tipos de cambio, sin valores. Para sincronización entre pestañas se utiliza BroadcastChannel cuando está disponible. Sin él, `localStorage` usa eventos de almacenamiento y las demás notificaciones quedan limitadas al contexto local. `sessionStorage` permanece aislado por pestaña.

## Contraseña y bloqueo

~~~js
await vault.rotatePassphrase(newPassphrase);
vault.lock();
await vault.unlock(newPassphrase);
vault.dispose(); // al dejar de usar la instancia
~~~

La contraseña protege una clave de datos aleatoria. Al desbloquear se ejecuta PBKDF2-SHA-256 y las operaciones usan la clave de datos con AES-GCM. Cambiar la contraseña recifra los datos vivos con una clave nueva y cambia el manifiesto activo. Las copias antiguas siguen siendo accesibles con sus credenciales. Consulta la [guía de seguridad](./vault-security.md) para límites, recuperación y checkpoints.

`lock()` descarta las referencias de esta instancia y solicita el bloqueo de otras pestañas. Una escritura ya enviada al almacenamiento puede terminar. JavaScript no garantiza el borrado de memoria. Las notificaciones entre pestañas son de mejor esfuerzo y cada operación comprueba la revisión de los metadatos.

La protección depende de una contraseña fuerte y del entorno. Un script malicioso en el mismo origen puede usar una bóveda desbloqueada. Los nombres de claves v4 se cifran en reposo. Los eventos en memoria incluyen nombres. La eliminación o restauración de datos antiguos puede pasar inadvertida. Consulta [SECURITY.md](../SECURITY.md).

## Migración y copias

~~~js
import { SecuredStorage } from 'secured-storage/legacy';

const report = await vault.migrateFrom(SecuredStorage, ['preferencias', 'perfil']);
const backup = await vault.exportEncrypted(backupPassphrase);
const result = await vault.importEncrypted(backup, backupPassphrase);
~~~

La migración lee claves conocidas, verifica la copia y conserva el origen. Omite destinos existentes salvo que se indique `{ overwrite: true }`. Un origen cuyo `get` devuelve `null` necesita `has` para distinguir un valor guardado de una clave ausente. Revisa `failed` antes de retirar el origen.

Las copias son cadenas cifradas con una contraseña independiente. La importación omite claves existentes por defecto. Los lotes y las copias tienen un límite de 5 MiB de JSON y 10 000 entradas como máximo.

## Frameworks

Consulta la [guía de integración](./frameworks.md) para ejemplos de JavaScript, React, Vue y Angular.

Los adaptadores son opcionales y se importan por separado. Crea y desbloquea la bóveda en el cliente. Evita compartir instancias entre solicitudes SSR.

~~~js
// React, dentro de un componente
import { useVaultValue } from 'secured-storage/react';
const { value, loading, error } = useVaultValue(vault, 'preferencias');
~~~

~~~js
// Vue, dentro de setup()
import { useVaultValue } from 'secured-storage/vue';
const { value, loading, error } = useVaultValue(vault, 'preferencias');
~~~

~~~js
// Angular, en un contexto de inyección
import { DestroyRef, inject } from '@angular/core';
import { createVaultSignal } from 'secured-storage/angular';
const preferences = createVaultSignal(vault, 'preferencias', inject(DestroyRef));
// preferences.value() es una señal de solo lectura.
~~~

En Vue se limpia al destruir el scope. Fuera de un scope, llama a `dispose()`. En Angular, pasa `DestroyRef` o llama a `dispose()` al terminar.

## Playground local

Desde el repositorio, ejecuta `pnpm install --frozen-lockfile`, `pnpm run build` y `pnpm run playground`. Abre la dirección local indicada. Usa datos ficticios. La demostración guarda datos en IndexedDB del navegador.

Consulta [Almacenamiento y recuperación](./resilience.md) para cuotas, migración entre controladores y workers.
