import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';

// Both local and remote probes are constants. No interpolated paths, user input,
// project scripts, downloads, inventory of personal files or raw process names.
export const bash = String.raw`# Compute router v1: read-only capacity check
set -euo pipefail
export LC_ALL=C
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
power=unknown
arch=$(uname -m)
case "$arch" in x86_64|amd64) arch=x64;; aarch64|arm64) arch=arm64;; *) exit 2;; esac
case "$(uname -s)" in
  Darwin)
    os=darwin
    cores=$(sysctl -n hw.logicalcpu)
    case "$(pmset -g batt)" in *"'AC Power'"*) power=ac;; *"'Battery Power'"*) power=battery;; esac
    cpu=$(top -l 2 -n 0 -s 1 | awk '/^CPU usage:/ && $NF=="idle" {idle=$(NF-1); n++} END {if(n>=2) printf "%.0f",100-idle}')
    ram=$(vm_stat | awk 'NR==1{b=$8} /^Pages (free|inactive):/{n+=$3} END {if(b>0) printf "%.0f",n*b/1048576}')
    ;;
  Linux)
    os=linux
    cores=$(nproc)
    power=ac
    for dev in /sys/class/power_supply/*; do
      [ -d "$dev" ] || continue
      if [ ! -r "$dev/type" ]; then power=unknown; continue; fi
      if [ "$(<"$dev/type")" = Battery ]; then
        if [ ! -r "$dev/status" ]; then power=unknown; continue; fi
        case "$(<"$dev/status")" in Discharging) power=battery;; Charging|Full) :;; *) power=unknown;; esac
      fi
    done
    sample() { awk 'NR==1 && $1=="cpu" {printf "%.0f %.0f\n",$2+$3+$4+$5+$6+$7+$8+$9,$5+$6}' /proc/stat; }
    before=$(sample); sleep 0.6; after=$(sample)
    cpu=$(printf '%s %s\n' "$before" "$after" | awk 'NF==4 && $3>$1 {printf "%.0f",100*(1-($4-$2)/($3-$1))}')
    ram=$(awk '/^MemAvailable:/{print int($2/1024)}' /proc/meminfo)
    ;;
  *) exit 2;;
esac
disk=$(df -Pk . | awk 'NR==2{print int($4/1048576)}')
busy=$(ps -A -o comm= | awk -F/ 'tolower($NF) ~ /^(ffmpeg|blender|ninja|rustc|obs|obs64|nvcc|handbrakecli|unrealeditor)$/ {b=1} END{print b?1:0}')
has() { for p in /usr/bin /usr/local/bin /opt/homebrew/bin /snap/bin; do if [ -x "$p/$1" ]; then echo 1; return; fi; done; echo 0; }
blender=$(has blender)
if [ -x /Applications/Blender.app/Contents/MacOS/Blender ]; then blender=1; fi
gpu=none
if [ -x /usr/bin/nvidia-smi ]; then
  gpu=$(/usr/bin/nvidia-smi --query-gpu=memory.free,temperature.gpu,utilization.gpu --format=csv,noheader,nounits 2>/dev/null | awk -F', *' 'NR==1&&NF==3&&$1~/^[0-9]+$/&&$2~/^[0-9]+([.][0-9]+)?$/&&$3~/^[0-9]+$/ {v=$1","$2","$3} END{if(NR==1&&v)print v;else print "unknown"}') || gpu=unknown
fi
printf 'DCR1|%s|%s|%s|%s|%s|%s|%s|%s|%s|%s|%s|%s|%s|%s\n' "$os" "$arch" "$power" "$cores" "$cpu" "$ram" "$disk" "$busy" "$gpu" "$blender" "$(has ffmpeg)" "$(has node)" "$(has python3)" "$(has cmake)"`;

export const pwsh = String.raw`# Compute router v1: read-only capacity check
$ErrorActionPreference='Stop'
if ([Environment]::OSVersion.Platform -ne 'Win32NT') { throw 'unsupported OS' }
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName Microsoft.VisualBasic
$pc=New-Object Microsoft.VisualBasic.Devices.ComputerInfo
$nativeArch=if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
$arch=switch ($nativeArch) { AMD64 {'x64'} ARM64 {'arm64'} default { throw 'unsupported architecture' } }
$cores=[Environment]::ProcessorCount
$counter=[Diagnostics.PerformanceCounter]::new('Processor','% Processor Time','_Total')
try {
  $null=$counter.NextValue()
  Start-Sleep -Milliseconds 600
  $cpu=[math]::Round($counter.NextValue())
} finally { $counter.Dispose() }
$ram=[math]::Floor($pc.AvailablePhysicalMemory/1MB)
$disk=[math]::Floor(([IO.DriveInfo]::new([IO.Path]::GetPathRoot((Get-Location).Path))).AvailableFreeSpace/1GB)
$busy=[int](@(Get-Process | Where-Object { $_.ProcessName -match '^(blender|obs32|obs64|ffmpeg|HandBrakeCLI|UnrealEditor|Unity|msbuild|ninja|nvcc|rustc|cl|.*-Win64-Shipping)$' }).Count -gt 0)
$power=switch ([Windows.Forms.SystemInformation]::PowerStatus.PowerLineStatus.ToString()) { Online {'ac'} Offline {'battery'} default {'unknown'} }
$gpu='none'
$smi=Join-Path ([Environment]::SystemDirectory) 'nvidia-smi.exe'
if (Test-Path -LiteralPath $smi -PathType Leaf) {
  $gpu='unknown'
  $line=@(& $smi --query-gpu=memory.free,temperature.gpu,utilization.gpu --format=csv,noheader,nounits)
  if ($LASTEXITCODE -eq 0 -and $line.Count -eq 1 -and $line[0] -match '^(\d+),\s*(\d+(?:\.\d+)?),\s*(\d+)$') { $gpu=$Matches[1]+','+$Matches[2]+','+$Matches[3] }
}
$dirs=@($env:Path -split ';' | ForEach-Object { $_.Trim().Trim('"') } | Where-Object { $_ -match '^[A-Za-z]:[\\/]' })
function HasApp($file) {
  foreach ($dir in $dirs) {
    if ([IO.File]::Exists([IO.Path]::Combine($dir,$file))) { return 1 }
  }
  return 0
}
$blender=HasApp 'blender.exe'
if (Test-Path "$env:ProgramFiles\Blender Foundation\Blender *\blender.exe" -PathType Leaf) { $blender=1 }
@('DCR1','win32',$arch,$power,$cores,$cpu,$ram,$disk,$busy,$gpu,$blender,(HasApp 'ffmpeg.exe'),(HasApp 'node.exe'),(HasApp 'python.exe'),(HasApp 'cmake.exe')) -join '|'`;

export const apps = ['blender', 'ffmpeg', 'node', 'python', 'cmake'];
export const systems = ['win32', 'darwin', 'linux'];
export const architectures = ['arm64', 'x64'];

function number(text, low, high) {
  if (!/^\d{1,10}$/.test(text) || +text < low || +text > high) throw Error('invalidSample');
  return +text;
}

export function parseSample(text, shell) {
  const fields = text.trim().split('|');
  const [tag, os, arch, power, cores, cpu, ram, disk, busy, gpu, ...flags] = fields;
  if (tag !== 'DCR1' || !systems.includes(os) || !architectures.includes(arch) ||
      (os === 'win32' ? 'pwsh' : 'bash') !== shell || !['unknown','ac','battery'].includes(power) ||
      flags.length !== apps.length) throw Error('invalidSample');
  let card = null;
  if (gpu !== 'none' && gpu !== 'unknown') {
    const g = gpu.split(',');
    if (g.length !== 3 || !/^\d{1,3}(?:\.\d{1,6})?$/.test(g[1]) || +g[1] < 1 || +g[1] > 125) throw Error('invalidSample');
    card = { freeMiB: number(g[0], 0, 1048576), tempC: +g[1], load: number(g[2], 0, 100) };
  }
  return { os, arch, power, cores: number(cores, 1, 16384), cpu: number(cpu, 0, 100),
    ramMiB: number(ram, 0, 1e9), diskGiB: number(disk, 0, 1e9), busy: !!number(busy, 0, 1),
    gpuUnknown: gpu === 'unknown', card, apps: apps.filter((_, i) => number(flags[i], 0, 1)) };
}

export async function sampleLocal(signal) {
  const windows = process.platform === 'win32';
  const file = windows ? join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe') : '/bin/bash';
  const args = windows ? ['-NoProfile', '-NonInteractive', '-Command', pwsh] : ['--noprofile', '--norc', '-c', bash];
  const env = windows ? process.env : { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', LC_ALL: 'C' };
  // A cold PowerShell and performance counters can take several seconds on
  // hosted Windows machines. The overall check is still bounded by signal.
  const { stdout } = await promisify(execFile)(file, args, { env, signal, timeout: windows ? 20000 : 10000, maxBuffer: 8192, windowsHide: true });
  return parseSample(stdout, windows ? 'pwsh' : 'bash');
}
