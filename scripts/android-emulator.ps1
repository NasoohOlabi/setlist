# The disposable AVD keeps the test fixture separate from personal devices.
param(
    [switch]$SkipBuild,
    [switch]$KeepEmulator,
    [switch]$Benchmark,
    [ValidateRange(1,1000)] [int]$Repeat = 1,
    [ValidateSet('all','coach','workout','agent','live')] [string]$Suite = 'all',
    [string]$Case
)
$ErrorActionPreference = 'Stop'
if ($Suite -eq 'live' -and !$env:SETLIST_E2E_TOKEN) { throw 'Live testing requires SETLIST_E2E_TOKEN.' }
if ($Suite -eq 'live' -and $Repeat -ne 1) { throw 'Repeated runs are for offline and local suites only.' }
Set-Location (Join-Path $PSScriptRoot '..')
if (!$env:ANDROID_HOME) { throw 'Set ANDROID_HOME to the Android SDK directory.' }
$env:PATH = "$env:ANDROID_HOME\platform-tools;$env:PATH"
python -c "import sys, uiautomator2; sys.exit(sys.version_info < (3, 10))"
if ($LASTEXITCODE) { throw 'Use Python 3.10+ and run python -m pip install -r scripts/requirements-e2e.txt' }
$apkDir = 'android/app/build/outputs/apk/release'
if ($SkipBuild -and !(Test-Path "$apkDir/setlist-e2e.apk")) {
    throw 'No emulator APK found. Run npm run test:e2e without -SkipBuild first.'
}
$avd = 'Setlist_API35'
$serial = 'emulator-5576'
$emulator = Join-Path $env:ANDROID_HOME 'emulator/emulator.exe'
$manager = Join-Path $env:ANDROID_HOME 'cmdline-tools/latest/bin/avdmanager.bat'
if ((& $emulator -list-avds) -notcontains $avd) {
    'no' | & $manager create avd -n $avd -k 'system-images;android-35;default;x86_64' -d pixel_5
    if ($LASTEXITCODE) { throw 'Install the Android 35 default x86_64 image first.' }
}
$process = $null
if (-not (adb devices | Select-String "^$serial\s")) {
    New-Item -ItemType Directory -Force -Path .private | Out-Null
    $process = Start-Process $emulator -PassThru -WindowStyle Hidden `
        -RedirectStandardOutput .private/emulator.log -RedirectStandardError .private/emulator-error.log `
        -ArgumentList "-avd $avd -port 5576 -no-window -no-audio -no-snapshot -gpu swiftshader_indirect -memory 2048"
}
try {
    $deadline = (Get-Date).AddMinutes(3)
    while (-not (adb devices | Select-String "^$serial\s+device") -or
           (adb -s $serial shell getprop sys.boot_completed) -ne '1') {
        if ($process -and $process.HasExited) { throw 'Emulator exited before boot. Check available disk space and AVD logs.' }
        if ((Get-Date) -gt $deadline) { throw 'Emulator boot timed out.' }
        Start-Sleep -Seconds 2
    }
    if ((adb -s $serial emu avd name | Select-Object -First 1) -ne $avd) {
        throw "Port 5576 is in use by another emulator. Expected $avd."
    }
    if (!$SkipBuild) {
        $env:SETLIST_RELEASE = '0'
        $env:NODE_ENV = 'production'
        npx.cmd expo prebuild --platform android --no-install --no-clean
        if ($LASTEXITCODE) { throw 'Android prebuild failed.' }
        Push-Location android
        try {
            .\gradlew.bat -I ../scripts/android-e2e.gradle :app:assembleRelease -PreactNativeArchitectures=x86_64 --max-workers=3 --console=plain
            if ($LASTEXITCODE) { throw 'APK build failed.' }
        } finally { Pop-Location }
    }
    $metadata = Get-Content -Raw "$apkDir/output-metadata.json" | ConvertFrom-Json
    if ($metadata.applicationId -ne 'com.nasooholabi.setlist' -or
        $metadata.elements.outputFile -notcontains 'setlist-e2e.apk') {
        throw 'Expected the Setlist Dev emulator build. Check the generated Android project.'
    }
    $testArgs = @('--suite', $Suite.ToLowerInvariant(), '--repeat', $Repeat)
    if ($Benchmark) { $testArgs += '--benchmark' }
    if ($Case) { $testArgs += @('--case', $Case) }
    python -B -X utf8 -u scripts/android-smoke.py @testArgs
    $result = $LASTEXITCODE
} finally {
    if ($process -and !$KeepEmulator -and !$process.HasExited -and
        (adb -s $serial emu avd name | Select-Object -First 1) -eq $avd) {
        adb -s $serial emu kill | Out-Null
    }
}
exit $result
