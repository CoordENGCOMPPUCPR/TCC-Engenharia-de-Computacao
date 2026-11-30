[CmdletBinding()]
param(
  [string]$Port,

  [ValidateRange(300, 2000000)]
  [int]$BaudRate = 115200
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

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

function Get-UsbSerialPorts {
  $serialMap = Get-ItemProperty 'HKLM:\HARDWARE\DEVICEMAP\SERIALCOMM' -ErrorAction SilentlyContinue
  if ($null -eq $serialMap) {
    return @()
  }

  return @(
    $serialMap.PSObject.Properties |
      Where-Object {
        $_.Name -like '\Device\*' -and
        $_.Name -notmatch 'BthModem' -and
        [string]$_.Value -match '^COM\d+$'
      } |
      ForEach-Object { [string]$_.Value } |
      Sort-Object -Unique
  )
}

function Select-SerialPort([string[]]$Ports) {
  Write-Host 'Foram encontrados varios dispositivos seriais USB:' -ForegroundColor Cyan
  for ($index = 0; $index -lt $Ports.Count; $index++) {
    Write-Host "  $($index + 1) - $($Ports[$index])"
  }

  for ($attempt = 1; $attempt -le 3; $attempt++) {
    $answer = Read-Host 'Escolha a porta (Q para cancelar)'
    if ($null -eq $answer) {
      throw 'A entrada interativa foi encerrada. Informe a porta com: npm run monitor -- -Port COMx'
    }

    $answer = $answer.Trim()
    if ($answer -eq 'q') {
      throw 'Operacao cancelada pelo usuario.'
    }

    $choice = 0
    if ([int]::TryParse($answer, [ref]$choice) -and $choice -ge 1 -and $choice -le $Ports.Count) {
      return $Ports[$choice - 1]
    }

    if ($attempt -lt 3) {
      Write-Host "Opcao invalida. Digite um numero entre 1 e $($Ports.Count) ou Q para cancelar." -ForegroundColor Red
    }
  }

  throw 'Limite de tres tentativas invalidas atingido.'
}

if ([string]::IsNullOrWhiteSpace($Port)) {
  $usbPorts = @(Get-UsbSerialPorts)

  if ($usbPorts.Count -eq 0) {
    throw 'Nenhuma porta serial USB foi encontrada. Conecte o ESP32 e tente novamente.'
  }

  if ($usbPorts.Count -eq 1) {
    $Port = $usbPorts[0]
  } else {
    $Port = Select-SerialPort $usbPorts
  }
}

$arduinoCli = Find-ArduinoCli
Write-Host "Monitor serial HeWa: porta=$Port velocidade=$BaudRate baud" -ForegroundColor Cyan
Write-Host 'Pressione Ctrl+C para sair.' -ForegroundColor Yellow
Write-Host 'Se a placa estiver no bootloader, pressione RESET/EN sem segurar BOOT.' -ForegroundColor Yellow

$previousErrorActionPreference = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
# O Arduino CLI liga DTR e RTS por padrao. Na USB nativa do ESP32-S3 esses
# sinais podem manter o chip em reset ou selecionar o bootloader.
& $arduinoCli monitor --port $Port --config "baudrate=$BaudRate,dtr=off,rts=off" --timestamp
$arduinoExitCode = $LASTEXITCODE
$ErrorActionPreference = $previousErrorActionPreference

if ($arduinoExitCode -ne 0) {
  throw "O monitor serial foi encerrado com codigo $arduinoExitCode. Verifique se outra aplicacao esta usando $Port."
}
