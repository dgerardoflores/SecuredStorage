# Migración del formato heredado

La versión 1.0.x almacenaba material de clave en el navegador. Sus registros no tienen autenticación criptográfica. Considera los datos exportados como no verificados y valida su origen antes de importarlos.

La versión actual conserva `SecuredStorage.get(clave)` como método síncrono deprecado para leer claves conocidas. Los nombres originales están transformados en el almacenamiento anterior, por lo que la biblioteca no puede enumerarlos de forma fiable. Conserva una lista de claves en tu aplicación para exportarlas.

1. Conserva una copia del almacenamiento original y de la aplicación 1.x.
2. En un entorno controlado, exporta los valores mediante la aplicación anterior. Protege la exportación, ya que contiene datos en claro.
3. Usa un namespace nuevo y una contraseña proporcionada por el usuario.
4. Importa cada valor, léelo de nuevo y compara el resultado con la exportación.
5. Conserva la copia original hasta comprobar todos los registros. Elimina los datos y la exportación únicamente según la política de tu aplicación.

~~~js
import { createSecureStorage } from 'secured-storage';

const target = await createSecureStorage({
  namespace: 'mi-app-migracion-v2',
  passphrase: passwordIntroducidaPorElUsuario
});

// entries es una exportación previamente validada de pares [clave, valor].
for (const [key, value] of entries) {
  await target.set(key, value);
  const restored = await target.get(key);
  if (JSON.stringify(restored) !== JSON.stringify(value)) {
    throw new Error('La verificación de la migración falló');
  }
}
~~~

La importación del ejemplo no es transaccional. Si se interrumpe, revisa el destino antes de reanudarla. No ejecutes el método `clear()` de la versión 1.0.x, pues borra todo el `localStorage` del origen.

En la versión 2, la API 1.x es de solo lectura. `set` y la creación de claves heredadas se deshabilitan. `clear` exige las claves originales explícitas. Migra con `vault.migrateFrom(SecuredStorage, claves)` y valida la procedencia de los datos. Para actualizar una bóveda v3, consulta [Seguridad v4](./vault-security.md).
