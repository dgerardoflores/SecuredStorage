# Integración con aplicaciones

Instala `secured-storage` junto con el framework de tu aplicación. Las entradas de React, Vue y Angular usan sus respectivas dependencias opcionales. JavaScript puro puede usar la bóveda y el observador sin instalar un framework.

## Crear la bóveda

Ejecuta este código en el navegador, después de obtener la contraseña del usuario. Inicializa solo al crear una bóveda nueva. Para una existente, usa `unlock`.

~~~js
import { createSecureVault } from 'secured-storage/vault';

const vault = await createSecureVault({ namespace: 'mi-app', driver: 'indexedDB' });
// Primera apertura de una bóveda nueva:
await vault.initialize(passphrase);
// En aperturas posteriores, usa await vault.unlock(passphrase).
~~~

Comparte la instancia desbloqueada con los componentes que la necesiten. Al cerrar sesión, llama a `vault.lock()`. Cuando dejes de usar la instancia, llama a `vault.dispose()`. No guardes la contraseña en el código ni en el almacenamiento web. En SSR crea la bóveda únicamente en el cliente y evita compartirla entre solicitudes. Las entradas npm requieren un empaquetador o un mapa de importaciones compatible.

## JavaScript y TypeScript

~~~js
import { observeVault } from 'secured-storage/observe';

const observer = observeVault(vault, 'tema', ({ value, loading, error }) => {
  if (error) console.error(error);
  if (!loading) console.log(value);
});

await vault.set('tema', 'oscuro');
// Cuando se destruya la vista:
observer.dispose();
~~~

El observador entrega el estado inicial de forma síncrona y notifica las lecturas posteriores. `refresh()` permite reintentar. Al bloquear la bóveda, el valor pasa a `null`.

## React

~~~jsx
import { useVaultValue } from 'secured-storage/react';

function Theme({ vault }) {
  const { value, loading, error } = useVaultValue(vault, 'tema');
  if (loading) return <span>Cargando…</span>;
  if (error) return <span>No se pudo leer el tema.</span>;
  return <span>{String(value ?? '')}</span>;
}
~~~

El hook cancela la suscripción al desmontar o cambiar de clave. Durante el renderizado en servidor devuelve el estado de carga.

## Vue

~~~js
import { ref } from 'vue';
import { useVaultValue } from 'secured-storage/vue';

// Dentro de setup() o <script setup>, con vault disponible en el cliente.
const key = ref('tema');
const { value, loading, error, refresh } = useVaultValue(vault, key);
// En la plantilla, las refs se desenvuelven automáticamente.
~~~

La clave puede ser una cadena, una ref o un getter. El adaptador libera la suscripción al destruir el scope. Fuera de un scope, llama a `dispose()`.

## Angular

~~~ts
import { Component, inject } from '@angular/core';
import { injectVaultSignal } from 'secured-storage/angular';
// VaultService es un servicio de tu aplicación que proporciona la instancia.
import { VaultService } from './vault.service';

@Component({
  selector: 'app-theme',
  template: '{{ theme.value() }}'
})
export class ThemeComponent {
  private vault = inject(VaultService).vault;
  readonly theme = injectVaultSignal(this.vault, 'tema');
}
~~~

`injectVaultSignal` requiere un contexto de inyección y limpia la suscripción con su propietario. Fuera de ese contexto, usa `createVaultSignal(vault, key, destroyRef)` o llama a `dispose()` manualmente.

## Ejemplos ejecutables

En el [repositorio](https://github.com/dgerardoflores/SecuredStorage), ejecuta

~~~sh
pnpm install --frozen-lockfile
pnpm run build
pnpm run examples
~~~

Abre la dirección local indicada y elige JavaScript, React, Vue o Angular. Cada ejemplo usa una bóveda IndexedDB independiente. Crea una bóveda de prueba, cambia el tema y prueba bloquearla y desbloquearla. La contraseña permanece en memoria durante la operación. Los ejemplos guardan datos en el perfil local del navegador.

Para verificar los cuatro ejemplos en Chromium

~~~sh
pnpm exec playwright install chromium
pnpm run test:examples
~~~
