# Demo locale di ARCADE Milano (Windows PowerShell). Scaletta: docs/09-scaletta-demo-sal2.md
#
#   .\scripts\demo.ps1 ripristina   ricrea il database della demo copiando quello locale (che viene solo letto)
#   .\scripts\demo.ps1 avvia        avvia database della demo, backend e frontend
#   .\scripts\demo.ps1 contratto    vende un contratto 2026: preventivo, invio, conferma, conversione
#   .\scripts\demo.ps1 richieste    elenca le richieste di stand arrivate dal sito pubblico
#   .\scripts\demo.ps1 ferma        chiude backend, frontend e database della demo
#
# Il database della demo e' il contenitore "arcade-demo" (porta 55433): contiene una copia di "arcade-db".
# Usa il profilo "dev" (accesso senza password): il backend ascolta solo su questo computer.
# Testo senza accenti: Windows PowerShell 5.1 li leggerebbe male.
param(
    [Parameter(Position = 0)]
    [ValidateSet('avvia', 'ripristina', 'contratto', 'richieste', 'ferma')]
    [string]$Comando,
    # Primo dei tre giorni di apertura 2026 inseriti nella SOLA copia. E' una data inventata.
    [string]$Date2026 = '2026-12-18',
    [int]$Espositore = 136
)

$ErrorActionPreference = 'Stop'
$Radice = Split-Path -Parent $PSScriptRoot
$Origine = 'arcade-db'
$Demo = 'arcade-demo'
$PortaDb = 55433
$Api = 'http://localhost:8080/api/v1'
$Log = Join-Path $Radice 'local-data\demo-logs'

function Read-EnvFile {
    $file = Join-Path $Radice '.env'
    if (-not (Test-Path $file)) { throw 'Manca il file .env nella radice del repository (vedi .env.example).' }
    $valori = @{}
    foreach ($riga in Get-Content $file) {
        if ($riga -match '^\s*([A-Z0-9_]+)\s*=(.*)$') { $valori[$Matches[1]] = $Matches[2].Trim() }
    }
    return $valori
}

# Esegue docker e si ferma se fallisce. stderr passa senza far scattare ErrorActionPreference.
function Invoke-Docker {
    $prima = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try { $uscita = & docker @args 2>&1; $codice = $LASTEXITCODE } finally { $ErrorActionPreference = $prima }
    if ($codice -ne 0) { throw "docker $($args[0]) non riuscito: $($uscita -join ' ')" }
    return $uscita | ForEach-Object { "$_" }
}

function Test-Docker {
    $prima = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try { & docker info 2>&1 | Out-Null; return $LASTEXITCODE -eq 0 } finally { $ErrorActionPreference = $prima }
}

function Start-DockerDesktop {
    if (Test-Docker) { return }
    $exe = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
    if (-not (Test-Path $exe)) { throw 'Docker non risponde: avvia Docker Desktop e riprova.' }
    Write-Host 'Avvio Docker Desktop...'
    Start-Process $exe
    foreach ($i in 1..60) { Start-Sleep -Seconds 3; if (Test-Docker) { return } }
    throw 'Docker Desktop non e'' pronto dopo tre minuti.'
}

function Test-Container([string]$nome) {
    return [bool](Invoke-Docker ps -a --filter "name=^/$nome`$" --format '{{.Names}}')
}

function Wait-Database([string]$nome) {
    $prima = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        foreach ($i in 1..60) {
            # -h 127.0.0.1: al primo avvio l'immagine usa un server temporaneo che non ascolta in rete.
            & docker exec $nome pg_isready -h 127.0.0.1 -q 2>&1 | Out-Null
            if ($LASTEXITCODE -eq 0) { return }
            Start-Sleep -Seconds 2
        }
    } finally { $ErrorActionPreference = $prima }
    throw "Il database $nome non risponde."
}

function Invoke-Sql([string]$sql) {
    return Invoke-Docker exec $Demo psql -U $script:Utente -d $script:Database -v ON_ERROR_STOP=1 -At -c $sql
}

function Get-Listener([int]$porta) {
    return Get-NetTCPConnection -LocalPort $porta -State Listen -ErrorAction SilentlyContinue |
        Select-Object -ExpandProperty OwningProcess -Unique
}

# Chiude chi ascolta sulla porta solo se e' un processo di questa demo.
function Stop-Listener([int]$porta, [string]$firma) {
    foreach ($id in @(Get-Listener $porta)) {
        $p = Get-CimInstance Win32_Process -Filter "ProcessId=$id"
        if ($p -and $p.CommandLine -like "*$firma*") {
            Stop-Process -Id $id -Force -Confirm:$false
            Write-Host "Chiuso il processo sulla porta $porta."
        } elseif ($p) {
            Write-Warning "La porta $porta e' usata da un altro programma ($($p.Name), PID $id): non lo chiudo."
        }
    }
}

function Wait-Url([string]$url, [string]$nome, [string]$fileLog, $processo) {
    foreach ($i in 1..90) {
        try { Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 3 | Out-Null; return } catch {}
        if ($processo.HasExited) { break }
        Start-Sleep -Seconds 2
    }
    throw "$nome non risponde. Guarda il log: $fileLog"
}

function Restore-Demo($e) {
    if ((Get-Listener 8080)) { throw 'Il backend e'' acceso: esegui prima  .\scripts\demo.ps1 ferma' }
    if (-not (Test-Container $Origine)) { throw "Manca il contenitore $Origine con i dati caricati." }
    $accesa = [bool](Invoke-Docker ps --filter "name=^/$Origine`$" --format '{{.Names}}')
    $tmp = Join-Path ([IO.Path]::GetTempPath()) ('arcade-demo-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Force $tmp | Out-Null
    try {
        if (-not $accesa) { Invoke-Docker start $Origine | Out-Null }
        Wait-Database $Origine
        # I file passano con "docker cp": le pipe di PowerShell rovinerebbero i dati binari.
        Write-Host "Copio ruoli e dati da $Origine (sola lettura)..."
        Invoke-Docker exec $Origine pg_dump -U $script:Utente -d $script:Database -Fc -f /tmp/demo.dump | Out-Null
        Invoke-Docker exec $Origine pg_dumpall -U $script:Utente --roles-only -f /tmp/demo-ruoli.sql | Out-Null
        Invoke-Docker cp "${Origine}:/tmp/demo.dump" "$tmp\demo.dump" | Out-Null
        Invoke-Docker cp "${Origine}:/tmp/demo-ruoli.sql" "$tmp\ruoli.sql" | Out-Null
        Invoke-Docker exec $Origine rm -f /tmp/demo.dump /tmp/demo-ruoli.sql | Out-Null

        # L'utente amministratore esiste gia' nel contenitore nuovo, con la password di .env.
        $salta = '^(CREATE|ALTER) ROLE ' + [regex]::Escape($script:Utente) + '[ ;]'
        $ruoli = Get-Content "$tmp\ruoli.sql" | Where-Object { $_ -notmatch $salta }
        [IO.File]::WriteAllText("$tmp\ruoli.sql", (($ruoli -join "`n") + "`n"))

        if (Test-Container $Demo) { Invoke-Docker rm -f -v $Demo | Out-Null }
        $immagine = $e['PG_IMAGE']; if (-not $immagine) { $immagine = 'postgres:16-alpine' }
        $env:POSTGRES_PASSWORD = $e['POSTGRES_PASSWORD']
        try {
            Invoke-Docker run -d --name $Demo -e POSTGRES_PASSWORD -e "POSTGRES_USER=$($script:Utente)" -p "127.0.0.1:${PortaDb}:5432" $immagine | Out-Null
        } finally { Remove-Item Env:\POSTGRES_PASSWORD }
        Wait-Database $Demo
        Invoke-Docker cp "$tmp\ruoli.sql" "${Demo}:/tmp/ruoli.sql" | Out-Null
        Invoke-Docker cp "$tmp\demo.dump" "${Demo}:/tmp/demo.dump" | Out-Null
        Invoke-Docker exec $Demo psql -U $script:Utente -d postgres -q -v ON_ERROR_STOP=1 -f /tmp/ruoli.sql | Out-Null
        Invoke-Docker exec $Demo createdb -U $script:Utente $script:Database | Out-Null
        Invoke-Docker exec $Demo pg_restore -U $script:Utente -d $script:Database --exit-on-error /tmp/demo.dump | Out-Null
        Invoke-Docker exec $Demo rm -f /tmp/demo.dump /tmp/ruoli.sql | Out-Null

        $edizione = Invoke-Sql 'select edition_id from core.edition where year = 2026'
        if ([int](Invoke-Sql "select count(*) from core.edition_day where edition_id = $edizione") -eq 0) {
            $primo = [datetime]::ParseExact($Date2026, 'yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture)
            $righe = foreach ($n in 0..2) { "($edizione,'$($primo.AddDays($n).ToString('yyyy-MM-dd'))',$($n + 1),'09:00','17:30')" }
            Invoke-Sql ('insert into core.edition_day (edition_id, day_date, day_number, opens_at, closes_at) values ' + ($righe -join ',')) | Out-Null
            Write-Warning "Inseriti nella copia tre giorni di apertura 2026 INVENTATI a partire dal $Date2026."
        } else {
            Write-Host 'I giorni di apertura 2026 ci sono gia'': li lascio come sono.'
        }
        Write-Host 'Database della demo pronto.'
    } finally {
        Remove-Item -Recurse -Force $tmp -Confirm:$false
        if (-not $accesa) { Invoke-Docker stop $Origine | Out-Null }
        else { Write-Host "$Origine era gia' acceso: lo lascio acceso." }
    }
}

function Start-Demo($e) {
    if (-not (Test-Container $Demo)) { throw 'Il database della demo non esiste: esegui prima  .\scripts\demo.ps1 ripristina' }
    foreach ($porta in 8080, 4200) {
        if ((Get-Listener $porta)) { throw "La porta $porta e' occupata. Esegui  .\scripts\demo.ps1 ferma" }
    }
    Invoke-Docker start $Demo | Out-Null
    Wait-Database $Demo
    New-Item -ItemType Directory -Force $Log | Out-Null

    # Rimedio a "Unable to establish loopback connection": la cartella deve stare fuori da Temp.
    $socket = Join-Path $env:USERPROFILE 'arcade-java'
    New-Item -ItemType Directory -Force $socket | Out-Null
    $nuove = @{
        JAVA_TOOL_OPTIONS = '"-Djdk.net.unixdomain.tmpdir=' + $socket.Replace('\', '/') + '"'
        DB_PORT           = "$PortaDb"
        SERVER_ADDRESS    = '127.0.0.1'
    }
    $vecchie = @{}
    foreach ($k in $nuove.Keys) { $vecchie[$k] = [Environment]::GetEnvironmentVariable($k); [Environment]::SetEnvironmentVariable($k, $nuove[$k]) }
    try {
        Write-Host 'Avvio il backend...'
        $logBackend = Join-Path $Log 'backend.log'
        $backend = Start-Process cmd.exe -ArgumentList "/c .\mvnw.cmd -B spring-boot:run -Dspring-boot.run.profiles=dev > `"$logBackend`" 2>&1" `
            -WorkingDirectory (Join-Path $Radice 'backend') -WindowStyle Hidden -PassThru
    } finally {
        foreach ($k in $vecchie.Keys) { [Environment]::SetEnvironmentVariable($k, $vecchie[$k]) }
    }
    Wait-Url "$Api/health" 'Il backend' $logBackend $backend

    Write-Host 'Avvio il frontend...'
    $logFrontend = Join-Path $Log 'frontend.log'
    $frontend = Start-Process cmd.exe -ArgumentList "/c npx ng serve > `"$logFrontend`" 2>&1" `
        -WorkingDirectory (Join-Path $Radice 'frontend') -WindowStyle Hidden -PassThru
    Wait-Url 'http://localhost:4200' 'Il frontend' $logFrontend $frontend
    # Controlla che il frontend raggiunga davvero il backend.
    Wait-Url 'http://localhost:4200/api/v1/health' 'Il collegamento frontend-backend' $logFrontend $frontend

    Write-Host ''
    Write-Host 'Demo pronta.'
    Write-Host '  Staff:      http://localhost:4200/staff/accesso'
    Write-Host "  Espositori: http://localhost:4200/accesso   (ID $Espositore)"
    Write-Host '  Sito pubblico: http://localhost:4200/espositori'
}

function Invoke-Api([string]$metodo, [string]$percorso, $corpo, [hashtable]$intestazioni) {
    $parametri = @{ Method = $metodo; Uri = "$Api$percorso"; UseBasicParsing = $true }
    if ($intestazioni) { $parametri.Headers = $intestazioni }
    if ($corpo) { $parametri.ContentType = 'application/json'; $parametri.Body = ($corpo | ConvertTo-Json -Depth 5) }
    try {
        $r = Invoke-WebRequest @parametri
    } catch {
        $dettaglio = $_.ErrorDetails.Message
        if (-not $dettaglio) { $dettaglio = $_.Exception.Message }
        throw "$metodo $percorso non riuscito: $dettaglio"
    }
    return [Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray()) | ConvertFrom-Json
}

function Sell-Contract {
    if (-not (Get-Listener 8080)) { throw 'Il backend non e'' acceso: esegui prima  .\scripts\demo.ps1 avvia' }
    $edizione = Invoke-Sql 'select edition_id from core.edition where year = 2026'
    $stand = Invoke-Sql "select se.stand_edition_id from core.stand_edition se join core.stand s using (stand_id) join core.pavilion p using (pavilion_id) where se.edition_id = $edizione and p.code = 'P1' and se.commercial_status = 'AVAILABLE' order by 1 limit 1"
    if (-not $stand) { throw 'Nessuno stand libero in P1: esegui ferma e ripristina.' }
    $voci = @{}
    foreach ($codice in 'SPAZIO-P1', 'EX-EL3') {
        $voci[$codice] = [int](Invoke-Sql "select i.price_item_id from core.price_item i join core.price_list l using (price_list_id) where l.edition_id = $edizione and i.code = '$codice'")
    }

    $token = (Invoke-Api POST '/dev/token' @{ username = 'commerciale-demo'; roles = @('ADMIN') }).accessToken
    $auth = @{ Authorization = "Bearer $token" }
    function New-Chiave { @{ Authorization = "Bearer $token"; 'Idempotency-Key' = [guid]::NewGuid().ToString() } }

    $preventivo = Invoke-Api POST '/quotes' @{
        editionId = [int]$edizione; exhibitorId = $Espositore; discountPct = 0.05
        lines = @(
            @{ priceItemId = $voci['SPAZIO-P1']; standEditionId = [int]$stand; quantity = 1 },
            @{ priceItemId = $voci['EX-EL3']; quantity = 1 })
    } (New-Chiave)
    Write-Host "1. Preventivo $($preventivo.quoteNumber): $($preventivo.status), listino $($preventivo.listAmount), netto $($preventivo.netAmount) EUR"

    foreach ($passo in 'send', 'confirm') {
        $h = $auth.Clone(); $h['If-Match'] = '"' + $preventivo.rowVersion + '"'
        $preventivo = Invoke-Api POST "/quotes/$($preventivo.quoteId)/$passo" $null $h
        Write-Host "$(if ($passo -eq 'send') { '2. Inviato' } else { '3. Confermato' }): $($preventivo.status)"
    }

    $contratto = Invoke-Api POST "/quotes/$($preventivo.quoteId)/contract" @{ signedOn = (Get-Date -Format 'yyyy-MM-dd') } (New-Chiave)
    Write-Host "4. Contratto $($contratto.contractNumber): $($contratto.status), netto $($contratto.netAmount) EUR, stand $($contratto.stands[0].standCode)"
    foreach ($p in $contratto.payments) { Write-Host "   $($p.kind): $($p.dueAmount) EUR, scadenza $($p.dueOn), stato $($p.state)" }
    Write-Host "   Stand nel database: $(Invoke-Sql "select commercial_status from core.stand_edition where stand_edition_id = $stand")"
}

function Show-Requests {
    if (-not (Test-Container $Demo)) { throw 'Il database della demo non esiste: esegui prima  .\scripts\demo.ps1 ripristina' }
    Invoke-Docker start $Demo | Out-Null
    Wait-Database $Demo
    # psql scrive in UTF-8, la console di Windows di solito legge con la pagina 850: senza questo gli accenti si rovinano.
    $codifica = [Console]::OutputEncoding
    [Console]::OutputEncoding = [Text.Encoding]::UTF8
    try {
        $elenco = Invoke-Docker exec $Demo psql -U $script:Utente -d $script:Database -v ON_ERROR_STOP=1 -c "select r.request_number as numero, s.stand_code as stand, r.company_name as azienda, r.vat_number as piva, r.contact_name as referente, r.email, to_char(r.created_at at time zone 'Europe/Rome', 'DD/MM HH24:MI') as ricevuta from core.stand_request r join core.stand_edition se using (stand_edition_id) join core.stand s using (stand_id) order by r.request_id"
    } finally { [Console]::OutputEncoding = $codifica }
    $elenco
}

function Stop-Demo {
    Stop-Listener 4200 $Radice
    Stop-Listener 8080 'it.arcade.backend.BackendApplication'
    if ((Test-Docker) -and (Test-Container $Demo)) { Invoke-Docker stop $Demo | Out-Null; Write-Host 'Database della demo fermo.' }
}

if (-not $Comando) { Write-Host 'Uso: .\scripts\demo.ps1 ripristina | avvia | contratto | richieste | ferma'; exit 1 }
if ($Comando -eq 'ferma') { Stop-Demo; exit 0 }

$ambiente = Read-EnvFile
$Utente = $ambiente['POSTGRES_USER']; if (-not $Utente) { $Utente = 'postgres' }
$Database = $ambiente['POSTGRES_DB']; if (-not $Database) { $Database = 'arcade' }
Start-DockerDesktop
switch ($Comando) {
    'ripristina' { Restore-Demo $ambiente }
    'avvia'      { Start-Demo $ambiente }
    'contratto'  { Sell-Contract }
    'richieste'  { Show-Requests }
}
