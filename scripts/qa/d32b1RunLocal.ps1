param([Parameter(Mandatory)][ValidateSet('differential','authorization','services')][string]$Suite)
$ErrorActionPreference='Stop'
$env:PATH='C:\Users\jama2\AppData\Local\Programs\DockerDesktop\resources\bin;C:\Program Files\PostgreSQL\18\bin;'+$env:PATH
foreach($key in 'SUPABASE_ACCESS_TOKEN','DATABASE_URL','SUPABASE_DB_URL','DB_URL','API_URL','SERVICE_ROLE_KEY','ANON_KEY') { [Environment]::SetEnvironmentVariable($key,$null,'Process') }
$env:SUPABASE_TELEMETRY_DISABLED='1'; $env:SUPABASE_NO_UPDATE_NOTIFIER='1'
$env:SUPABASE_HOME=Join-Path (Get-Location) 'dist/d32b1-pg17/cli-home'
$stack=(Resolve-Path 'dist/d32b1-pg17/net09-f3d-stack').Path
$config=Get-Content -Raw -LiteralPath (Join-Path $stack 'supabase/config.toml')
if($config -notmatch '(?m)^project_id\s*=\s*"aveliza-d32b1-local"\s*$' -or (Test-Path (Join-Path $stack 'supabase/.temp/project-ref'))) {throw 'STACK_CONFIG_MISMATCH'}
$st=(& supabase status --workdir $stack -o json 2>$null | ConvertFrom-Json)
$db=[Uri]$st.DB_URL; $api=[Uri]$st.API_URL
if($db.Scheme -ne 'postgresql' -or $db.Host -ne '127.0.0.1' -or $db.Port -ne 58422 -or $db.AbsolutePath -ne '/postgres' -or $api.Scheme -ne 'http' -or $api.Host -ne '127.0.0.1' -or $api.Port -ne 58421){throw 'LOCAL_ENDPOINT_MISMATCH'}
if((& docker port supabase_db_aveliza-d32b1-local 5432/tcp | Select-Object -First 1) -ne '127.0.0.1:58422'){throw 'CONTAINER_PORT_MISMATCH'}
$ip=(& docker inspect supabase_db_aveliza-d32b1-local --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}').Trim()
if($ip -notmatch '^\d{1,3}(\.\d{1,3}){3}$'){throw 'CONTAINER_IP_FORMAT'}
$check=& psql $st.DB_URL -X -v ON_ERROR_STOP=1 -Atq -c "select current_setting('server_version_num')::int between 170000 and 179999, inet_server_addr() = '$ip'::inet, (select count(*) from supabase_migrations.schema_migrations)"
$expectedCount=if($Suite -eq 'differential') {89} else {90}
if($LASTEXITCODE -ne 0 -or $check -ne "t|t|$expectedCount"){throw 'LOCAL_DB_IDENTITY_OR_HISTORY_MISMATCH'}
$env:DB_URL=$st.DB_URL; $env:API_URL=$st.API_URL; $env:SERVICE_ROLE_KEY=$st.SERVICE_ROLE_KEY; $env:ANON_KEY=$st.ANON_KEY; $env:NET09_LOCAL_STACK='yes'
$env:RUNNER_TEMP=(Resolve-Path 'dist/d32b1-pg17').Path; $env:NET09_STACK_DIR=$stack
$env:GIT_CONFIG_COUNT='1'; $env:GIT_CONFIG_KEY_0='safe.directory'; $env:GIT_CONFIG_VALUE_0=(Get-Location).Path.Replace('\','/')
$script=switch($Suite){'differential' {'scripts/qa/d32b1Pg17Differential.qa.mjs'} 'authorization' {'scripts/qa/d32b1Pg17Authorization.qa.mjs'} 'services' {'scripts/qa/d32b1Pg17Services.qa.mjs'}}
& node $script
exit $LASTEXITCODE
