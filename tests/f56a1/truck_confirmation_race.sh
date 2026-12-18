#!/usr/bin/env bash
# Dos operadores confirman a la vez. Requiere la base que deja f2_truck_confirmation.sql (PGHOST, PGPORT, PGUSER,
# PGDATABASE). La linea j admite 6 macho y 4 hembra.
set -euo pipefail
run(){ psql -X -v ON_ERROR_STOP=1 -At "$@"; }
# El primero confirma 8 de 10 jabas y mantiene abierta su transaccion; el segundo intenta confirmar otras 8.
race(){ # nombre, camion del primero, camion del segundo, rechazo esperado
 run -c "truncate f2_eval_private.session_current, f2_eval_private.session_history, f2_eval_private.receipts; truncate public.results" >/dev/null
 save(){ printf "set session authorization authenticator; set role authenticated; begin; insert into public.results select '%s',public.t_save(%s,public.doc(array[public.plan('r%s','j','%s',8,5,3)],array['%s'])); select pg_sleep(%s); commit;" "$1" "$2" "$2" "$3" "$3" "$4"; }
 run -c "$(save primero 1 "$2" 3)" >/dev/null &
 local first=$!
 sleep 1
 local started=$(date +%s)
 run -c "$(save segundo 2 "$3" 0)" >/dev/null
 local waited=$(( $(date +%s)-started ))
 wait $first
 local got=$(run -c "select string_agg(k||'='||v,' ' order by k) from public.results")
 if [ "$got" != "primero=OK segundo=$4" ] || [ "$waited" -lt 1 ]; then echo "TRUCK_RACE_FAIL $1 $got espera=${waited}s" >&2; exit 1; fi
 echo "TRUCK_RACE_PASS $1 $got espera=${waited}s"
}
race mismo_camion T1 T1 EVAL_TRUCK_TAKEN
race mismo_pedido T1 T2 EVAL_CONFIRM_BALANCE
