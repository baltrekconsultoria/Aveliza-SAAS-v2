#!/usr/bin/env bash
# Dos operadores confirman a la vez camiones del mismo pedido. Requiere la base que deja f2_truck_confirmation.sql
# (PGHOST, PGPORT, PGUSER, PGDATABASE). Las sesiones se limpian antes y la linea admite 6 macho y 4 hembra.
set -euo pipefail
run(){ psql -X -v ON_ERROR_STOP=1 -At "$@"; }
run -c "truncate f2_eval_private.session_current, f2_eval_private.session_history, f2_eval_private.receipts; truncate public.results" >/dev/null
# El primero confirma 8 de 10 jabas y mantiene abierta su transaccion; el segundo intenta confirmar otras 8.
save(){ printf "set session authorization authenticator; set role authenticated; begin; insert into public.results select '%s',public.t_save(%s,public.doc(array[public.plan('r%s','j','T1',8,5,3)],array['T1'])); select pg_sleep(%s); commit;" "$1" "$2" "$2" "$3"; }
run -c "$(save primero 1 3)" >/dev/null &
first=$!
sleep 1
started=$(date +%s)
run -c "$(save segundo 2 0)" >/dev/null
waited=$(( $(date +%s)-started ))
wait $first
got=$(run -c "select string_agg(k||'='||v,' ' order by k) from public.results")
if [ "$got" != "primero=OK segundo=EVAL_CONFIRM_BALANCE" ] || [ "$waited" -lt 1 ]; then echo "TRUCK_RACE_FAIL $got espera=${waited}s" >&2; exit 1; fi
echo "TRUCK_RACE_PASS $got espera=${waited}s"
