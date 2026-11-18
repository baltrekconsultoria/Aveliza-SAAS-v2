# F2-HW-01: Hardware QA TCP — lectura sin captura

## Alcance
Rama independiente basada en R4. El build sintético `vite.qa.config.ts` y la aplicación productiva permanecen separados. **Solo se visualizan** lecturas de balanzas físicas; no se validó estabilidad y no se permite crear capturas desde hardware.

## Contrato verificado en la PC de Avicola5
- BAL-01: COM5 → TCP 5003
- BAL-02: COM3 → TCP 5005
- BAL-03: COM13 → TCP 5013
- Conector local: `http://127.0.0.1:18768/api/pesos`
- Navegador: QA Hostinger `https://lightsalmon-flamingo-915313.hostingersite.com`
- Se probó HTTP polling HTTPS→localhost desde Edge; ello no acredita otros navegadores ni estabilidad física.

## Compilación y despliegue
1. `npm ci`
2. `npm run qa:warehouse-t2-local-tcp-hardware`
3. `npm run build:qa-hardware`
4. Empaquetar **contenido** de `dist-qa-hardware/` en ZIP (index.html en raíz).
5. Subir en Hostinger **solo a la subcarpeta `public_html/qa-hardware/`** del sitio QA ya autorizado. No sobreescribir `public_html/index.html`, `dist-qa-standalone`, `development` ni producción.
6. Abrir `https://lightsalmon-flamingo-915313.hostingersite.com/qa-hardware/` desde la MISMA PC Windows 11 donde corre el conector `lector_integral.cjs`.
7. La página mostrará BAL-01/02/03 sin acceso al conector como OFFLINE (guion, no peso anterior). Con conector activo, actualizará cada segundo.

## STOP GATES
- El conector local de laboratorio es SOLO DIAGNÓSTICO y admite únicamente el dominio QA. No exponer a LAN/internet.
- No abrir más de una instancia del conector; el puente Java puede mantener referencias a clientes desconectados.
- No usar Capturar ni registrar pesadas físicas. `stable` permanece `false` en el proveedor, en el botón y en el callback.
- Antes de capturas productivas se requiere un protocolo real de estabilidad, seguridad del conector, política de reconexión, proceso de instalación y persistencia auditada.
- Hostinger QA debe alojar la subruta completa para que el `base` de Vite resuelva `/qa-hardware/assets/*`.
- El build de hardware es deliberadamente distinto del QA sintético; no modificar el plugin de aislamiento `vite.qa.config.ts`.

## Recuperación
Detener `lector_integral.cjs` con Ctrl+C. Retirar únicamente `public_html/qa-hardware/` para deshacer el despliegue de hardware QA. Avicola5 permanece intacto.

## Validación física pendiente en la integración R6.1

- Confirmar disponibilidad y respuesta del conector en la PC prevista, para las tres identidades ya definidas.
- Probar la versión y el perfil de navegador que se usarán en esa PC. Verificar las políticas y los avisos de acceso a red local desde el sitio HTTPS.
- Verificar CORS para el origen QA autorizado, además de las transiciones de lectura fresca a OFFLINE al perder el conector.
- Las pruebas locales con respuestas simuladas comprueban la separación y el bloqueo de captura. La habilitación del entorno físico requiere una prueba en la PC prevista.
