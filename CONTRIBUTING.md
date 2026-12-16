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
