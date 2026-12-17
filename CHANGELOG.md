# Changelog

## 2.2.4

- Corrige lecturas desactualizadas durante actualizaciones concurrentes de localStorage usando un diario cifrado en IndexedDB.

## 2.2.3

- Permite instalar la versión fijada de Storagera para las pruebas de integración con la política de antigüedad de pnpm.

## 2.2.2

- Unifica el README bilingüe y usa pnpm en los flujos de desarrollo y publicación.

## 2.2.1

- Corrige la enumeración y limpieza de bóvedas grandes, las notificaciones de lotes parciales y la importación de registros expirados.
- Amplía las pruebas de concurrencia, cuotas, escala y versiones mínimas de frameworks.
- Añade inventario CycloneDX y comprobación de integridad del paquete publicado.
- Simplifica el README y añade ejemplos ejecutables y verificación automática de tamaños.

## 2.2.0

- Añade actualizaciones atómicas y paginación de registros a la bóveda.
- Permite validar escrituras con Standard Schema v1.
- Publica con procedencia npm y comprueba la atestación y las firmas del registro.

## 2.1.0

- Documenta la API en inglés y español en el README.
- Añade `llms.txt`, una guía rápida en inglés y metadatos de búsqueda.
- Añade `secured-storage/observe` para JavaScript, claves reactivas en Vue e inyección con limpieza en Angular.

## 2.0.0

### Cambios incompatibles

- La API heredada 1.x permite leer y borrar claves explícitas. Se deshabilitan las escrituras y la creación de claves.
- Las bóvedas nuevas usan el formato privado v4. La rotación recifra con una clave nueva y actualiza bóvedas v3. Los clientes anteriores no pueden abrir v4.
- `getMany` limita el resultado agregado a 5 MiB. Las rotaciones admiten hasta 64 MiB.
- Los checkpoints requieren un ancla externa confiable para detectar retrocesos.

### Seguridad

- Aísla el permiso OIDC en el job de publicación.
- Bloquea sesiones ante metadatos corruptos y limpia el estado anterior al cambiar de clave en React.
- Cifra nombres y expiraciones persistidos en v4.


- Añade diagnósticos de almacenamiento, solicitud explícita de persistencia y migración cifrada entre bóvedas.
- Optimiza listados con encabezados de expiración autenticados y mantiene lectura de registros anteriores.
- Añade un worker opcional para IndexedDB y documenta la revisión criptográfica interna.

- Añade una bóveda opcional con sesiones, rotación de contraseña, IndexedDB, lotes, TTL y sincronización.
- Añade migración asistida, copias cifradas, adaptadores de frameworks y un playground local.
- La bóveda deriva la clave al abrir la sesión y mantiene las API anteriores por separado.

- Añade la API asíncrona `createSecureStorage` con Web Crypto, AES-GCM y PBKDF2.
- Mantiene la API estática síncrona de 1.x como deprecada y conserva el formato anterior.
- El `clear()` heredado limita el borrado a registros reconocibles de la librería.
- Añade validación JSON, coordinación de escrituras, tipos TypeScript y pruebas de navegador.
- Los registros modernos se almacenan por separado. La migración requiere copiar los valores.
- La API moderna limita el tamaño y la profundidad de los valores. El borrado heredado requiere un índice o claves originales explícitas.
- Añade entradas independientes `/modern` y `/legacy`, bundles minificados y límites de tamaño gzip y Brotli en CI.
