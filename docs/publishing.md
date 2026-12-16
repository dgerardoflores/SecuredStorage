# Publicación con procedencia

El workflow `.github/workflows/publish.yml` verifica pruebas y tamaños, empaqueta el artefacto, comprueba su SHA-256 y publica con `--provenance` desde un runner de GitHub. Después consulta npm hasta confirmar la atestación. La publicación de una versión es irreversible. Si falla la verificación posterior, comprueba el registro antes de volver a ejecutar el job.

## Configuración en npm

En los ajustes de `secured-storage`, añade un Trusted Publisher de GitHub Actions con estos valores exactos

| Campo | Valor |
| --- | --- |
| Owner | `dgerardoflores` |
| Repository | `SecuredStorage` |
| Workflow | `publish.yml` |
| Environment | `npm-publish` |
| Allowed actions | `npm publish` |

La opción de publicación directa debe estar habilitada. La configuración se realiza en npm y requiere autenticación del propietario. No guardes tokens de publicación en el repositorio. El entorno `npm-publish` de GitHub debe existir y permitir el despliegue de etiquetas `v*`.

## Lanzamiento

Actualiza la versión y el changelog, valida el commit en `main` y crea una etiqueta anotada `vX.Y.Z` que coincida con `package.json`. Al enviar la etiqueta se inicia el workflow. Comprueba la sección de procedencia en npm y el resultado del job. Consulta la [documentación de npm](https://docs.npmjs.com/trusted-publishers/).
