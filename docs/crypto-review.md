# Revisión interna de la bóveda

Revisión del código fuente y pruebas automatizadas del 16 de diciembre de 2026. Es una revisión interna de diseño e implementación. No sustituye una auditoría independiente ni certifica cumplimiento.

## Controles revisados

- AES-256-GCM con IV aleatorio de 96 bits y etiqueta de 128 bits. Los datos autenticados vinculan los registros a su namespace y clave.
- PBKDF2-SHA-256 con 600 000 iteraciones y sal aleatoria de 16 bytes protege una clave de datos aleatoria. Las claves importadas son no exportables.
- La revisión original de v3 encontró que la rotación conservaba la clave de datos. En v4 la rotación crea una clave nueva y recifra los registros vivos antes de cambiar el manifiesto.
- Los encabezados v3 usan HMAC-SHA-256 con una clave separada derivada por HKDF. Los encabezados v4 usan AES-GCM con una clave derivada separada y los nombres se indexan con HMAC. Los encabezados v3 conservan expiraciones visibles. Los registros anteriores se leen por la vía original.
- La coordinación entre pestañas usa Web Locks por defecto. IndexedDB confirma lotes en una transacción.

## Riesgos y límites

- Alto. Un script malicioso del mismo origen puede usar una sesión desbloqueada. Aplicar prevención de XSS y minimizar datos. Un worker no elimina este riesgo.
- Alto. La pérdida del almacenamiento o de la contraseña puede impedir recuperar datos. Mantener copias cifradas fuera del origen y probar su restauración.
- Medio. Se pueden restaurar registros antiguos válidos. Los checkpoints externos permiten detectar diferencias cuando la aplicación conserva un ancla confiable y la verifica.
- Medio. La rotación v4 sustituye la clave de datos para la nueva generación. Las copias anteriores ya extraídas siguen accesibles con las credenciales antiguas.
- Medio. Los IV son aleatorios y no existe un contador global por clave. Para volúmenes extremos se requiere un plan de rotación de claves y revisión de los límites de GCM entre todas las instancias.
- Medio. Los nombres y expiraciones v3 son visibles hasta migrar. Los eventos v4 incluyen nombres en memoria y los tamaños siguen visibles. El encabezado no autentica el ciphertext completo durante el listado. La lectura de cada valor verifica su etiqueta GCM.
- La API heredada 1.x mantiene su formato inseguro por compatibilidad. Migrar sus datos a la bóveda y retirar su uso.

## Verificación pendiente

Solicitar revisión independiente del protocolo, gestión de claves, concurrencia, límites de uso y pruebas adversariales. Las pruebas automatizadas cubren alteración de encabezados y registros, contraseña incorrecta, rotación fallida, migración, cuotas simuladas y navegadores. No se ha realizado una auditoría externa ni una prueba de penetración.

## Referencias

- [OWASP Cryptographic Storage](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html)
- [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [NIST SP 800-38D](https://csrc.nist.gov/pubs/sp/800/38/d/final)
- [MDN Storage API](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API)

Esta revisión se refiere al diseño local. Consulta [Seguridad v4](./vault-security.md) para el procedimiento de actualización y las limitaciones del checkpoint.

Consulta [la revisión de seguridad y publicación](./security-release-checklist.md) para los límites de uso, controles de release y alcance de auditoría.
