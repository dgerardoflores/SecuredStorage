# Almacenamiento y recuperación

## Diagnóstico y cuotas

~~~js
import { getStorageDiagnostics, requestPersistentStorage } from 'secured-storage/diagnostics';

const { capabilities, estimate, persisted, issues } = await getStorageDiagnostics();
// estimate.usage y estimate.quota son estimaciones del origen completo.
// Desde una acción del usuario, si necesita conservar datos localmente
const permission = await requestPersistentStorage();
~~~

La solicitud devuelve `granted`, `denied`, `unavailable` o `error`. No se solicita permiso automáticamente. Las capacidades indican presencia de las API, sin abrir bases de datos ni garantizar que el navegador permita utilizarlas.

La bóveda comunica `QUOTA_EXCEEDED` al fallar por cuota. Los lotes de IndexedDB usan una transacción. Web Storage puede quedar parcialmente escrito. No se borran datos automáticamente para liberar espacio. Usa `pruneExpired()` para retirar registros vencidos y ofrece una copia cifrada antes de eliminar datos importantes.

El navegador o el usuario pueden borrar el almacenamiento. La persistencia reduce la expulsión automática cuando se concede. Conserva una copia fuera del origen para recuperar datos. Si desaparecen los metadatos durante una sesión abierta, la bóveda devuelve `VAULT_MISSING` y se bloquea. Si todo el origen desaparece antes de abrirla, la biblioteca no puede distinguirlo de una instalación nueva.

## Migración entre controladores

Abre y desbloquea las dos bóvedas antes de copiar. Usa el mismo namespace con controladores distintos o namespaces diferentes.

~~~js
import { createSecureVault } from 'secured-storage/vault';

const source = await createSecureVault({ namespace: 'app', driver: 'localStorage' });
const target = await createSecureVault({ namespace: 'app', driver: 'indexedDB' });
await source.unlock(sourcePassphrase);
// En una bóveda nueva, llama a initialize en lugar de unlock.
await target.initialize(targetPassphrase);
const report = await source.migrateTo(target, backupPassphrase);
// report contiene verified, unverified y skipped.
~~~

La migración usa una copia cifrada de hasta 5 MiB, conserva las expiraciones y omite destinos existentes. `overwrite: true` permite sobrescribirlos. Se comparan los valores copiados con el origen actual. Cambios concurrentes pueden producir entradas no verificadas. El origen se conserva siempre. Revisa el informe y valida los datos antes de borrar nada.

## Listados

Los registros v4 incluyen nombres y expiraciones en encabezados cifrados autenticados. `keys()` y `pruneExpired()` descifran esos encabezados sin descifrar el valor. Los encabezados v3 mantienen la expiración visible hasta la rotación. Los registros anteriores sin encabezado siguen usando la lectura completa. El listado verifica el encabezado, mientras que `get()` autentica el contenido al leerlo. En v4 los nombres y las fechas no se guardan en claro. Los tamaños y patrones de acceso siguen visibles.

## Worker opcional

Para lotes grandes se puede mover la bóveda IndexedDB a un worker dedicado. Crea un archivo de entrada para el worker en tu aplicación

~~~js
// vault.worker.js
import { installVaultWorker } from 'secured-storage/vault-worker';
installVaultWorker();
~~~

Y desde el cliente

~~~js
import { createWorkerVault } from 'secured-storage/worker';

const worker = new Worker(new URL('./vault.worker.js', import.meta.url), { type: 'module' });
const vault = await createWorkerVault(worker, 'mi-app');
await vault.unlock(passphrase);
await vault.setMany([['a', 1], ['b', 2]]);
await vault.lock();
await vault.dispose();
~~~

El cliente toma posesión del worker. `lock()` es asíncrono y espera las operaciones anteriores. `terminate()` termina el worker inmediatamente y rechaza solicitudes pendientes. Una escritura ya confirmada permanece guardada. Este worker usa IndexedDB y requiere Web Crypto y Web Locks. La integración depende de que el empaquetador sirva el módulo del worker.

El worker puede reducir trabajo en el hilo de la interfaz. Los mensajes copian datos y las contraseñas pasan por el canal del worker. No ofrece aislamiento frente a XSS del mismo origen. Mide con datos reales antes de adoptarlo.

## Recuperación de errores

| Código | Acción sugerida |
| --- | --- |
| `QUOTA_EXCEEDED` | Revisa el estado del lote. Ofrece exportar una copia y limpiar registros expirados. |
| `VAULT_MISSING` | Bloquea la interfaz y ofrece restaurar una copia. Evita inicializar automáticamente. |
| `VAULT_STALE` | Solicita desbloquear de nuevo después de un cambio de generación. |
| `UNLOCK_FAILED` | Permite reintentar la contraseña. También puede indicar datos alterados. |
| `LOCK_UNAVAILABLE` | Comprueba el contexto seguro y el soporte de Web Locks. |
| `STORAGE_UNAVAILABLE` | Informa que el almacenamiento no está disponible y conserva cualquier copia externa. |
| `CHECKPOINT_MISMATCH` | Detén las escrituras y reconcilia con el checkpoint externo confiable. |

Un lote de Web Storage puede quedar parcialmente escrito. IndexedDB revierte la transacción del lote si falla. Este ejemplo devuelve el estado para que la aplicación decida cómo recuperarse

~~~js
async function saveBatch(vault, entries) {
  try {
    await vault.setMany(entries);
    return { status: 'saved' };
  } catch (error) {
    if (error.code !== 'QUOTA_EXCEEDED') throw error;
    const values = await vault.getMany(entries.map(([key]) => key));
    return { status: 'review', values };
  }
}
~~~

Los valores recuperados pueden incluir datos anteriores. Compáralos con los esperados antes de reintentar. Si necesitas liberar espacio, ofrece primero una copia cifrada verificada fuera del origen. `pruneExpired()` elimina registros vencidos. Evita registrar contraseñas o valores sensibles.
