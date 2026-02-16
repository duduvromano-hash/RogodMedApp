$ErrorActionPreference = "Stop"

$inputFile = "d:\AISTUDIO\word\questoes-formatadas.txt"
$outputFile = "d:\AISTUDIO\word\medical-app\database.json"

Write-Host "Reading file..."
$lines = Get-Content -Path $inputFile -Encoding UTF8

$questions = @()
$currentQ = $null
$buffer = @()
$section = "meta"

function Add-TextToQ {
    param ($q, $sec, $txt)
    if (-not $q -or [string]::IsNullOrWhiteSpace($txt)) { return }
    
    if ($sec -eq "Enunciado") { $q.enunciado = $txt }
    elseif ($sec -eq "Comentario") { $q.comentarioGeral = $txt }
    elseif ($sec -eq "Analise") { $q.analiseAlternativas = $txt }
    elseif ($sec -eq "PontoChave") { $q.pontoChave = $txt }
}

foreach ($line in $lines) {
    $tLine = $line.Trim()

    # Detect start of question: "Prova: ..."
    if ($tLine.StartsWith("Prova:")) {
        if ($currentQ) {
            Add-TextToQ $currentQ $section ($buffer -join "`n")
            $questions += $currentQ
        }
        
        $currentQ = [ordered]@{}
        $currentQ.id = "gen_" + ($questions.Count + 1)
        $currentQ.prova = $tLine.Substring(6).Trim()
        $currentQ.alternativas = @() # Explicitly array
        
        $buffer = @()
        $section = "meta"
        continue
    }

    if (-not $currentQ) { continue }

    # Detect Metadata
    if ($section -eq "meta") {
        if ($tLine.StartsWith("Ano:")) { $currentQ.ano = $tLine.Substring(4).Trim(); continue }
        if ($tLine.StartsWith("Quest") -and $tLine.Contains(":")) { 
            $parts = $tLine -split ":"
            $currentQ.numero = $parts[1].Trim()
            continue 
        }
        if ($tLine -match "^.rea:") { $currentQ.area = ($tLine -split ":")[1].Trim(); continue }
        if ($tLine -match "^Sub.rea:") { $currentQ.subarea = ($tLine -split ":")[1].Trim(); continue }
        if ($tLine.StartsWith("Tema:")) { $currentQ.tema = $tLine.Substring(5).Trim(); continue }
        if ($tLine.StartsWith("Palavras-chave:")) { 
            $raw = $tLine.Substring(15).Trim()
            $currentQ.palavrasChave = $raw.Split(';,') | ForEach-Object { $_.Trim().TrimEnd('.') }
            continue 
        }
        
        if ($tLine.StartsWith("Enunciado:")) {
            $section = "Enunciado"
            $buffer = @()
            continue
        }
    }

    # Detect Section Headers
    if ($tLine.StartsWith("Resposta correta:")) {
        Add-TextToQ $currentQ $section ($buffer -join "`n")
        $currentQ.respostaCorreta = ($tLine -split ":")[1].Trim()
        $section = "meta"
        $buffer = @()
        continue
    }

    if ($tLine.StartsWith("Alternativas:")) {
        Add-TextToQ $currentQ $section ($buffer -join "`n")
        $section = "alternativas"
        $buffer = @()
        continue
    }

    if ($tLine -match "^Coment.rio geral:") {
        Add-TextToQ $currentQ $section ($buffer -join "`n")
        $section = "Comentario"
        $buffer = @()
        continue
    }

    if ($tLine -match "^An.lise das alternativas:") {
        Add-TextToQ $currentQ $section ($buffer -join "`n")
        $section = "Analise"
        $buffer = @()
        continue
    }

    if ($tLine.StartsWith("Ponto-chave")) {
        Add-TextToQ $currentQ $section ($buffer -join "`n")
        $section = "PontoChave"
        $buffer = @()
        continue
    }

    # Separator check
    if ($tLine -match "^\W{5,}$" -and -not $tLine.Contains("lternativa")) { 
        if ($tLine.Contains("-") -or $tLine.Contains("_") -or $line.Contains([char]0x2500)) {
            continue
        }
    }

    # Content
    if ($section -eq "Enunciado") {
        # Check for Alternative (A) ... or A) ...
        # Regex: Start of line, optional (, A-E, optional ), space
        if ($tLine -match "^\(?[A-E]\) ") {
            Add-TextToQ $currentQ "Enunciado" ($buffer -join "`n")
            $section = "alternativas"
            $buffer = @()
             
            # Extract
            $txt = $tLine -replace "^\(?[A-E]\) ", ""
            $letterChar = $tLine -replace "^.*?([A-E]).*", '$1'
             
            $currentQ.alternativas += @{ letra = $letterChar; texto = $txt }
            continue
        }
        $buffer += $line
    }
    elseif ($section -eq "alternativas") {
        if ($tLine -match "^\(?[A-E]\) ") {
            $txt = $tLine -replace "^\(?[A-E]\) ", ""
            $letterChar = $tLine -replace "^.*?([A-E]).*", '$1'
             
            $currentQ.alternativas += @{ letra = $letterChar; texto = $txt }
        }
        else {
            # Append
            if ($currentQ.alternativas.Count -gt 0) {
                $last = $currentQ.alternativas.Count - 1
                $currentQ.alternativas[$last].texto += " " + $tLine
            }
        }
    }
    else {
        # Other sections
        $buffer += $line
    }
}

# Final flush
if ($currentQ) {
    Add-TextToQ $currentQ $section ($buffer -join "`n")
    $questions += $currentQ
}

Write-Host "Parsed $($questions.Count) questions."
$json = $questions | ConvertTo-Json -Depth 5
Set-Content -Path $outputFile -Value $json -Encoding UTF8
Write-Host "Success."
