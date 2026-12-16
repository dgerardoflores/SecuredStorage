# Seguridad

No publiques contraseñas, datos cifrados de usuarios ni detalles de vulnerabilidades en issues públicos. Si el repositorio tiene habilitados los reportes privados, utiliza Security → Report a vulnerability en GitHub. Si no está disponible, contacta al mantenedor mediante su perfil de GitHub para acordar un canal privado.

## Alcance

La biblioteca cifra valores locales con una contraseña proporcionada por la aplicación. No protege contra código malicioso ejecutándose en el mismo origen, extensiones privilegiadas o un dispositivo comprometido. La bóveda v4 cifra nombres y expiraciones. Los tamaños, cantidades y patrones de acceso siguen visibles. La API v2 mantiene nombres visibles. Un atacante puede borrar registros o restaurar versiones antiguas válidas.

No uses la biblioteca como sustituto de la gestión de sesiones del servidor. Para cookies de sesión, evalúa las opciones HttpOnly, Secure y SameSite. Revisa la seguridad de la aplicación frente a XSS.

La contraseña debe tener suficiente entropía y mantenerse fuera del almacenamiento local. La pérdida de la contraseña impide recuperar los datos. No existe recuperación automática.

La API estática deprecada mantiene el formato 1.x con AES-CTR sin autenticación y material de clave recuperable desde el navegador. Evita usarla en nuevas integraciones. Las escrituras heredadas están deshabilitadas. Migra los datos a la bóveda v4 y revisa su procedencia antes de confiar en ellos.

El borrado heredado exige claves originales explícitas. Nunca utiliza el índice heredado como autorización.

## Recomendaciones para la aplicación

Usa HTTPS, evita insertar contenido no confiable en el DOM y aplica una política CSP adecuada como defensa adicional. No incluyas contraseñas en el código, registros de diagnóstico ni almacenamiento web. Una contraseña de 12 caracteres puede ser débil si es predecible.

El cifrado moderno detecta modificaciones de un registro, pero no impide su eliminación ni la restauración de una versión anterior válida. Las claves y los datos descifrados pueden permanecer en memoria hasta que el entorno los libere. No existe borrado garantizado de memoria en JavaScript.

Los límites de tamaño y profundidad reducen el trabajo ante entradas excesivas. Los datos persistentes pueden perderse por limpieza del navegador. Mantén copias verificadas si son importantes.

Consulta [Seguridad de la bóveda](./docs/vault-security.md) para rotación, checkpoints y límites de protección.
