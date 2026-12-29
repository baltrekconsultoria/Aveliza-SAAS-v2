-- INT-F03.7: CASOS DE PRUEBA PROPUESTOS PARA DATA; NO EJECUTAR EN UN ENTORNO REAL.
do $$ begin raise exception 'PROPOSAL_ONLY: implementar pruebas en entorno sintético aislado'; end $$;
/*
1. Identidad anónima, perfil inactivo, rol sin acceso y usuario fuera de ámbito:
   ambas operaciones denegadas; IDs existentes y no existentes indistinguibles.
2. Rol y ruta autorizados: comparar proyección con SQL independiente de fixture;
   comprobar exhaustivamente que las únicas claves son las permitidas en CONTRATO.md.
3. Fecha ausente/inválida, limit != 20, offset negativo/no múltiplo/>180, UUID inválido,
   line_limit != 50: error sin consulta ampliada ni fallback.
4. 0, 20 y 21 rutas en una fecha; hasMore correcto, orden determinista, otra fecha excluida.
5. 0, 50 y 51 líneas: no exceder límite, linesHasMore correcto, orden sin duplicados.
6. assigned=0, actual=null, density=0 y versiones nulas/0: preservar cada valor.
7. Versión comercial 1/sincronizada 0/origen 1: pendiente sin divergencia; origen 2:
   divergencia. Cambio de versión/estado entre lista y detalle: parcial, no snapshot.
8. Precio, eventos, geografía, observaciones, medios, actores, columnas no autorizadas:
   ninguna clave ni valor en transporte para todos los roles; verificar grants/RLS
   y acceso directo a tablas y otras RPC, incluido PUBLIC y anon.
9. Simular revocación y cambio de sesión durante llamada: sin lecturas posteriores ni
   presentación de respuesta tardía; sin mutaciones, persistencia ni reintento implícito.
10. Ensayar plan y límites con datos sintéticos de volumen representativo, sin EXPLAIN
    sobre datos reales; comprobar tiempos, autorización por recurso y ausencia de N+1.
*/

-- Para pruebas ejecutables exclusivamente desechables consultar experimental_local/.
-- Estos casos siguen siendo el plan protegido para Data; no son migración instalable.
