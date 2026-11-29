# NET-09 F6 — ventana del operador

Identidad F5C certificada según marcadores y verificación independiente comunicados: correo confirmado, perfil `net09_viewer` activo, sin login histórico ni sesión ni concesión al momento de esa comprobación, auditoría de rol y activación. No repetir esas operaciones sin deriva. El caso del 27/11 es una propuesta: Data/TI y responsable ratifican privadamente la fecha, ruta y compra positivas y una ruta negativa concreta; no explorar otras rutas ni elegir una negativa por conveniencia. Los valores reales, UUID, tokens y capturas con información comercial permanecen privados, fuera de Git y de la conversación.

## Preparar la ventana

1. Responsable confirma la estabilidad de la rama publicadora durante la ventana; comprueba NET-08 publicado, privacidad del draft y ausencia de cambios materiales. P07 debe seguir desactivado y P06 OFF. Comprobar servicio `net09_f5b` y destino autorizado, sin registrar su contraseña.
2. Con la selección ya ratificada y desde la raíz del worktree, en terminal privada sin transcripción ni registro, ejecutar:

   ```powershell
   & 'docs/f2/net09-ro/F6_RESOLVER_CASOS_PRIVADO.ps1'
   ```

   Introducir ocultos UUID del viewer, fecha y código exacto de ruta positiva, código exacto de la compra, fecha y código exacto de ruta negativa y contraseña de BD. La consulta de solo lectura muestra únicamente los UUID de ruta positiva, compra asociada y ruta negativa en esa terminal. Verifica perfil activo/confirmado, cero grants históricos NET-09 para el viewer, worker apagado y correspondencias exactas; detiene si no hay coincidencia única. No guarda valores ni los envía al chat. Una consulta de fecha no autoriza explorar esa fecha. Requiere `postgres`, el servicio `net09_f5b` autorizado y las tablas esperadas; no se ha probado en alojamiento.
3. Tener listos operador, usuario individual, ventana, navegador, recurso negativo, revocación y responsable de recuperación. Antes de conceder, abrir el draft privado con cuenta Netlify autorizada, sin entrar todavía en Aveliza; abrir DevTools → Network y activar preservación solo durante la prueba. No exportar HAR, cabeceras, respuestas ni tokens.

## Conceder y certificar

4. Solo inmediatamente antes de empezar, desde la raíz ejecutar `& 'docs/f2/net09-ro/F5C_CONCESION_OPERADOR.ps1'`, elegir `CONCEDER`, e introducir en oculto UUID de viewer, ruta positiva, compra asociada y ruta negativa. El servidor calcula dos horas y comprueba el negativo. Esperar `F5C_CONCEDER_PASS`. La plantilla rechaza cualquier grant histórico del mismo par; no insistir si falla o el resultado es incierto.
5. En el draft, iniciar sesión con la identidad individual. En Network filtrar `t1_ro_`, sin capturar ni compartir credenciales o respuestas. Elegir la fecha ratificada y primera página: comprobar una única llamada `t1_ro_routes_by_date_v1` para esa fecha/página, y que no aparecen otras rutas fuera de la concesión. No avanzar a otra página salvo autorización y existencia. Registrar solamente PASS/FAIL y conteo de RPC.
6. Abrir la ruta concedida: comprobar una única `t1_ro_route_detail_v1` por selección y cotejar privadamente la compra, proveedor, estado, versiones y siete columnas (`Cód.`, `T. Pedido`, `Jaba`, `Ave`, `Densidad`, `Placa`, `Prov.`). Ceros/null, límites o truncación ausentes se registran no observados; no buscar otros datos. Confirmar ausencia de controles o llamadas de escritura de negocio; no ejecutar escrituras reales para probar denegación.
7. Negativo: en Network seleccionar la solicitud de detalle del paso anterior y usar **Edit and Resend** si el navegador lo ofrece. Mantener método y cabeceras de la sesión; cambiar únicamente `p_route_id` por el UUID negativo ratificado y conservar `p_line_limit=50`. Enviar una vez y comprobar denegación `NET09_NOT_FOUND` sin datos. El UUID y cabeceras no se copian al chat ni se exportan. Si la función no está disponible o no se puede asegurar la sesión y cuerpo, detener y registrar pendiente; no recurrir a claves administrativas ni exponer JWT en consola.

## Revocar y cerrar

8. Al terminar, incluso si falla la prueba, ejecutar el mismo script de concesión con `REVOCAR` e introducir el UUID del viewer y la ruta positiva. Esperar `F5C_REVOCAR_PASS`. Si el resultado es incierto, consultar el estado mediante lectura autorizada antes de reintentar. No revocar otras concesiones.
9. Con la misma sesión viewer, repetir una vez la solicitud positiva de detalle y confirmar denegación sin datos; cerrar sesión y comprobar que desaparecen los datos y que respuestas tardías no los restauran. Registrar resultados saneados, hora y alcance. Si una llamada filtra datos fuera de alcance, hay escritura inesperada, falla privacidad o revocación, detener el piloto, revocar por el canal autorizado, conservar evidencia privada y avisar al responsable. No declarar F6 PASS hasta completar los controles; expiración, recuperación, ceros/null y límites no observados no se presumen. D3 permanece separada.

