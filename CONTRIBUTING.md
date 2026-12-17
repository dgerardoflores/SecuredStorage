# Contribuciones

Usa Node.js 22.14 o posterior.

~~~sh
npm ci
npm test
npm run test:types
npx playwright install chromium firefox webkit
npm run test:browser
~~~

En Linux, Playwright puede necesitar dependencias del sistema mediante `npx playwright install --with-deps`.

Abre un pull request hacia `main` o `dev` con pruebas para los cambios. Documenta los cambios incompatibles y actualiza el changelog. La publicación se realiza desde etiquetas de versiones cuyo commit pertenece a `main`.

## Pruebas de resistencia

```sh
npm run test:coverage
npm run test:browser
```

La cobertura se calcula sobre el código fuente de Vault y sus utilidades de núcleo que cargan las pruebas seleccionadas. CI exige al menos 85 % de líneas, 72 % de ramas y 85 % de funciones. Las pruebas de navegador verifican por separado los bundles distribuidos.

La suite incluye concurrencia entre pestañas, fallos de cuota simulados, paginación y una bóveda de 10 001 registros en la prueba unitaria. IndexedDB se prueba en navegadores reales. Las cuotas reales dependen del dispositivo y del navegador.

CI también ejecuta las pruebas de adaptadores con React 18.0, Vue 3.3 y Angular 17.0 en Chromium. Las versiones de desarrollo habituales se prueban en los tres navegadores.

Para una prueba de escala ampliada en Chromium, con suficiente espacio disponible en el perfil temporal de Playwright

```sh
VAULT_SCALE_RECORDS=100000 npm run test:browser -- e2e/vault-resilience.spec.js --project=chromium --grep "bóveda grande"
```

La prueba ampliada es opcional y puede tardar varios minutos. El valor predeterminado es 1 200 registros.
