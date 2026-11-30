[CmdletBinding()]
param(
  [Parameter(Position = 0)]
  [ValidateSet('wearable', 'gateway')]
  [string]$Target,

  [Parameter(Position = 1)]
  [ValidateSet('full', 'production', 'silent')]
  [string]$Profile = 'full',

  [string]$Port,

  [switch]$CompileOnly
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$fqbn = 'esp32:esp32:esp32s3'
$profileValues = @{
  silent = 0
  production = 1
  full = 2
}

function Find-ArduinoCli {
  $installedCommand = Get-Command 'arduino-cli' -ErrorAction SilentlyContinue
  if ($null -ne $installedCommand) {
    return $installedCommand.Source
  }

  $locations = @(
    (Join-Path $env:LOCALAPPDATA 'Programs\Arduino IDE\resources\app\lib\backend\resources\arduino-cli.exe'),
    (Join-Path $env:ProgramFiles 'Arduino IDE\resources\app\lib\backend\resources\arduino-cli.exe')
  )

  foreach ($location in $locations) {
    if (Test-Path -LiteralPath $location) {
      return $location
    }
  }

  throw 'Arduino CLI nao encontrado. Instale a Arduino IDE 2 ou adicione arduino-cli ao PATH.'
}

function Get-SerialPorts([string]$arduinoCli) {
  # O discovery do Arduino pode listar portas Bluetooth e omitir a USB CDC
  # nativa do ESP32-S3. O mapa do Windows permite priorizar conexoes fisicas.
  $serialMap = Get-ItemProperty 'HKLM:\HARDWARE\DEVICEMAP\SERIALCOMM' -ErrorAction SilentlyContinue
  if ($null -ne $serialMap) {
    $usbPorts = @(
      $serialMap.PSObject.Properties |
        Where-Object {
          $_.Name -like '\Device\*' -and
          $_.Name -notmatch 'BthModem' -and
          [string]$_.Value -match '^COM\d+$'
        } |
        ForEach-Object {
          [PSCustomObject]@{
            Address = [string]$_.Value
            Label = 'Dispositivo serial USB'
          }
        } |
        Sort-Object Address -Unique
    )

    if ($usbPorts.Count -gt 0) {
      return $usbPorts
    }
  }

  $previousErrorActionPreference = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $boardListJson = & $arduinoCli board list --format json
  $boardListExitCode = $LASTEXITCODE
  $ErrorActionPreference = $previousErrorActionPreference

  if ($boardListExitCode -ne 0) {
    throw "Nao foi possivel listar as portas seriais (codigo $boardListExitCode)."
  }

  $boardList = $boardListJson | ConvertFrom-Json
  return @(
    $boardList.detected_ports |
      Where-Object { $_.port.protocol -eq 'serial' } |
      ForEach-Object {
        [PSCustomObject]@{
          Address = [string]$_.port.address
          Label = [string]$_.port.label
        }
      }
  )
}

function Read-MenuChoice(
  [string]$Prompt,
  [int]$Minimum,
  [int]$Maximum
) {
  $maximumAttempts = 3

  for ($attempt = 1; $attempt -le $maximumAttempts; $attempt++) {
    $answer = Read-Host "$Prompt (Q para cancelar)"

    # Read-Host retorna $null quando o npm/CI fecha o stdin. Sem esta verificação, o
    # loop redesenha o prompt continuamente e consome CPU.
    if ($null -eq $answer) {
      throw 'A entrada interativa foi encerrada. Execute o comando em um terminal ou informe Target, Profile e Port por parametros.'
    }

    $answer = $answer.Trim()
    if ($answer -eq 'q') {
      throw 'Operacao cancelada pelo usuario.'
    }

    $choice = 0
    if ([int]::TryParse($answer, [ref]$choice) -and
        $choice -ge $Minimum -and
        $choice -le $Maximum) {
      return $choice
    }

    if ($attempt -lt $maximumAttempts) {
      Write-Host "Opcao invalida. Digite um numero entre $Minimum e $Maximum ou Q para cancelar." -ForegroundColor Red
    }
  }

  throw "Limite de $maximumAttempts tentativas invalidas atingido. Execute novamente e escolha um numero entre $Minimum e $Maximum."
}

function Select-UploadPort([string]$arduinoCli) {
  $serialPorts = @(Get-SerialPorts $arduinoCli)

  if ($serialPorts.Count -eq 1) {
    Write-Host "ESP/dispositivo serial encontrado na porta $($serialPorts[0].Address)." -ForegroundColor Green
    return $serialPorts[0].Address
  }

  if ($serialPorts.Count -eq 0) {
    throw 'Nenhuma porta serial foi encontrada. Conecte o ESP32-S3 e tente novamente.'
  }

  Write-Host 'Foram encontrados varios dispositivos seriais:' -ForegroundColor Cyan
  for ($index = 0; $index -lt $serialPorts.Count; $index++) {
    Write-Host "  $($index + 1) - $($serialPorts[$index].Address)"
  }

  $selection = Read-MenuChoice 'Qual porta pertence ao ESP que deseja gravar?' 1 $serialPorts.Count
  return $serialPorts[$selection - 1].Address
}

function Find-UploadPort([string]$arduinoCli) {
  $serialPorts = @(Get-SerialPorts $arduinoCli)

  if ($serialPorts.Count -eq 1) {
    return $serialPorts[0].Address
  }

  if ($serialPorts.Count -eq 0) {
    throw 'Nenhuma porta serial foi encontrada. Conecte o ESP32-S3 e tente novamente.'
  }

  $availablePorts = ($serialPorts | ForEach-Object { $_.Address }) -join ', '
  throw "Mais de uma porta serial foi encontrada ($availablePorts). Informe a correta com -Port COMx."
}

function Select-FirmwareConfiguration {
  $configurations = @(
    [PSCustomObject]@{ Target = 'wearable'; Profile = 'silent'; Label = 'Wearable - silent (sem logs tecnicos)' }
    [PSCustomObject]@{ Target = 'wearable'; Profile = 'production'; Label = 'Wearable - production (logs essenciais)' }
    [PSCustomObject]@{ Target = 'wearable'; Profile = 'full'; Label = 'Wearable - full (todos os logs)' }
    [PSCustomObject]@{ Target = 'gateway'; Profile = 'silent'; Label = 'Gateway - silent (sem logs tecnicos)' }
    [PSCustomObject]@{ Target = 'gateway'; Profile = 'production'; Label = 'Gateway - production (logs essenciais)' }
    [PSCustomObject]@{ Target = 'gateway'; Profile = 'full'; Label = 'Gateway - full (todos os logs)' }
  )

  Write-Host ''
  Write-Host 'O que deseja compilar e gravar?' -ForegroundColor Cyan
  for ($index = 0; $index -lt $configurations.Count; $index++) {
    Write-Host "  $($index + 1) - $($configurations[$index].Label)"
  }

  $selection = Read-MenuChoice 'Escolha uma opcao' 1 $configurations.Count
  return $configurations[$selection - 1]
}

$arduinoCli = Find-ArduinoCli

if ([string]::IsNullOrWhiteSpace($Target)) {
  Write-Host 'Assistente de compilacao do firmware HeWa' -ForegroundColor Cyan

  if (-not $CompileOnly -and [string]::IsNullOrWhiteSpace($Port)) {
    $Port = Select-UploadPort $arduinoCli
  }

  $configuration = Select-FirmwareConfiguration
  $Target = $configuration.Target
  $Profile = $configuration.Profile
}

$profileValue = $profileValues[$Profile]
$sketchPath = Join-Path $projectRoot "firmware\esp32s3_arduino\$Target"
$arguments = @(
  'compile'
  '--fqbn', $fqbn
  # Serial deve usar a USB-C nativa do ESP32-S3 para que `npm run monitor`
  # receba os logs. O padrao da placa generica deixa USB CDC desativado.
  '--board-options', 'DebugLevel=none,USBMode=hwcdc,CDCOnBoot=cdc'
  '--clean'
  '--build-property', "compiler.cpp.extra_flags=-DHEWA_LOG_PROFILE=$profileValue"
)

if (-not $CompileOnly) {
  if ([string]::IsNullOrWhiteSpace($Port)) {
    $Port = Find-UploadPort $arduinoCli
  }

  $arguments += @('--upload', '--port', $Port)
}

$arguments += $sketchPath

Write-Host "HeWa firmware: alvo=$Target perfil=$Profile placa=$fqbn" -ForegroundColor Cyan
if ($CompileOnly) {
  Write-Host 'Somente compilacao; nenhuma placa sera gravada.' -ForegroundColor Yellow
} else {
  Write-Host "Gravacao pela porta $Port." -ForegroundColor Yellow
}

$previousErrorActionPreference = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
& $arduinoCli @arguments
$arduinoExitCode = $LASTEXITCODE
$ErrorActionPreference = $previousErrorActionPreference

if ($arduinoExitCode -ne 0) {
  throw "A compilacao ou gravacao falhou com codigo $arduinoExitCode."
}

Write-Host 'Firmware processado com sucesso.' -ForegroundColor Green
