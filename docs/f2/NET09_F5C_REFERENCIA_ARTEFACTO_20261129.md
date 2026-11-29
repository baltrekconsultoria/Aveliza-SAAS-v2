# NET-09 F5C — referencia de artefacto y continuidad 29/11/2026

Implementación: `912a1a33f3093d9519d8604487a06fc5cb768fff`. Build conectado PASS comunicado por operador el 28/11 (Vite 6.4.6, 1748 módulos); no se reconstruyó. El 29/11 se ejecutó F5C_PREPARAR_DRAFT.ps1: F5C_BUNDLE_FOCUSED_SCAN_PASS y F5C_CONTEXTO_LOCAL_PREPARADO_NO_DEPLOY. El escáner es focalizado, no acredita ausencia universal de secretos.

La siguiente referencia SHA-256 se calculó el 29/11 sobre los cinco archivos existentes en dist/t1-local, después del build; no es un manifiesto generado durante la compilación y por sí sola no acredita su integridad histórica. Las rutas son relativas a dist/t1-local:

```text
8919d8c143f3e4e27e51692703a994ef74085540413556f8ccd8effdc258e15d  assets/panel-Dc91cS6h.js
b8316d00602c3d77577eade913bed0089c7a08dcfd67b8991bcc86a166e5e784  assets/supabase-BinN1NRK.js
db0e6d42344e616fa97399e6cb3aaab9fda91700defdfa9d83b3c99faf280a91  assets/t1-read-local-B3hGDn8c.js
25be6ac3efe97fc3c34a672863788d3e519efe26a047a221199f43ab4de33614  assets/t1-read-local-BmEZ9YCA.css
116083bd9209305c39cdb35c02312cd570518f002be73602592bbcd48a7f5482  t1-read-local.html
```

Antes del draft, desde la raíz del worktree de implementación, volver a calcular la lista completa con el siguiente comando y cotejar exactamente rutas, cantidad y hashes con la referencia anterior; detener si hay diferencias. Volver a ejecutar F5C_PREPARAR_DRAFT.ps1 para repetir el escáner y generar contexto local fresco; confirmar que sus directorios de Functions y Edge Functions están vacíos.

```powershell
$artifact = (Resolve-Path -LiteralPath 'dist/t1-local').Path
Get-ChildItem -LiteralPath $artifact -Recurse -File | Sort-Object FullName | ForEach-Object {
  $relative = $_.FullName.Substring($artifact.Length + 1).Replace('\\','/')
  $hash = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
  "$hash  $relative"
}
```

Consulta de solo lectura de Netlify el 29/11: sitio existente avelizafase2, deploy publicado NET-08 ID `6b09a92c27f5016e74ad7399`, rama publicadora `qa/f2-r7-netlify-standalone-20261124`. La CLI indica que deploy crea draft por defecto; --context selecciona variables y no demuestra privacidad. El contexto preparado tiene directorios locales de Functions y Edge vacíos; la exclusión efectiva debe comprobarse después del draft.

**Bloqueo vigente:** Data/TI aún debe confirmar congelación efectiva de la rama publicadora durante F6. No desplegar hasta cerrarla y comprobar de nuevo el deploy publicado. Una vez cerrado, usar el comando mostrado por el script, revisar privacidad del nuevo draft en incógnito y acceso autorizado, cabeceras/CSP, ausencia de Functions y Edge ajenas y mismo Deploy ID publicado. No introducir credenciales ni datos comerciales si la privacidad falla. Solo después proceder a identidad, rol, concesión temporal, F6, revocación y cierre de sesión. P07 cerrado, P06 OFF, SEC-01 backlog y D3 separada. No crear ambientes ni promover automáticamente.
