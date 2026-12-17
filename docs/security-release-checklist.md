# Revisión de seguridad y publicación

## Límites de AES-GCM

La bóveda genera IV aleatorios de 96 bits con Web Crypto. Cada cifrado de valor y de encabezado consume una invocación bajo su respectiva clave. Una rotación genera claves nuevas y vuelve a cifrar los registros vivos. Las escrituras fallidas también pueden haber consumido IV.

[NIST SP 800-38D, sección 8.3](https://csrc.nist.gov/pubs/sp/800/38/d/final) establece un límite de 2^32 invocaciones por clave para la construcción aleatoria utilizada aquí, sumando todas las instancias que comparten esa clave. El riesgo de colisión aumenta antes de alcanzar ese límite. NIST está revisando la publicación.

La biblioteca carece de un contador global persistente. No garantiza ese límite entre dispositivos, copias restauradas o instancias. Para aplicaciones de alto volumen, establece un presupuesto de cifrados conservador por clave y una rotación anticipada mediante un registro confiable externo al almacenamiento local. Incluye intentos fallidos y recifrados. No reinicies el presupuesto al recargar la página. Si no puedes coordinar el presupuesto, limita el uso y solicita una revisión del diseño antes de desplegar a gran escala.

La rotación requiere la contraseña, Web Locks y espacio adicional. Conserva una copia cifrada verificada. Evita rotaciones automáticas sin un procedimiento de recuperación.

## Protecciones de GitHub

Configura las siguientes protecciones en los ajustes del repositorio según las capacidades del plan

- Protege `main` con revisión de pull requests y los checks de CI, navegadores y frameworks mínimos.
- Restringe force pushes y borrado de `main`.
- Protege la creación, modificación y eliminación de etiquetas `v*` mediante reglas de etiquetas para los responsables de publicación.
- En el entorno `npm-publish`, limita despliegues a etiquetas de versión y considera aprobación por otro mantenedor. La aprobación sin autorrevisión requiere una segunda persona disponible.
- Conserva la configuración de Trusted Publishing vinculada a `publish.yml` y `npm-publish`.

Las reglas de protección se administran en GitHub. El workflow no puede activarlas por sí mismo. Consulta [GitHub Environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments) y [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/).

## Evidencias de cada lanzamiento

El job de verificación prueba el código y genera `sbom.cdx.json` con el inventario de dependencias del lockfile, incluidas las de desarrollo y opcionales. El inventario contiene herramientas y frameworks que no se distribuyen en el bundle. Las dependencias heredadas incorporadas al bundle se identifican también en `THIRD_PARTY_NOTICES.md`.

El artefacto de GitHub Actions contiene el tarball, el SBOM y sus sumas SHA-256. El job de publicación verifica las sumas y la identidad del paquete y su versión. Después compara la integridad SHA-512 del tarball con el registro npm y verifica la procedencia y las firmas. El SBOM se conserva como artefacto de Actions según la retención configurada. No se incorpora al bundle del consumidor.

Si falla una comprobación posterior a `npm publish`, consulta el registro antes de reintentar. Una versión publicada no se puede sobrescribir.

## Alcance para auditoría independiente

La revisión externa sigue pendiente. Entrega al auditor el commit exacto, la distribución, este modelo de amenazas y las pruebas de regresión. Solicita revisar

- Derivación y separación de claves, autenticación de metadatos y límites de AES-GCM.
- Rotación interrumpida, recuperación, migración de formatos antiguos y borrado.
- Coordinación entre pestañas, workers y fallos de cuota.
- Retrocesos, checkpoints externos y ventanas de reconciliación.
- XSS, exposición en memoria y límites de confianza del mismo origen.
- Cadena de suministro y publicación con OIDC.

Registra hallazgos, severidad, reproducción y verificación de correcciones. Una revisión interna o una atestación de procedencia no constituye una auditoría independiente.
