# The disposable AVD keeps the test fixture separate from personal devices.
param([switch]$SkipBuild, [ValidateRange(1, 1024)][int]$MaxWorkers = 2)
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$avd = 'Setlist_API35'
$serial = 'emulator-5576'
$emulator = Join-Path $env:ANDROID_HOME 'emulator/emulator.exe'
$manager = Join-Path $env:ANDROID_HOME 'cmdline-tools/latest/bin/avdmanager.bat'
if ((& $emulator -list-avds) -notcontains $avd) {
    'no' | & $manager create avd -n $avd -k 'system-images;android-35;default;x86_64' -d pixel_5
    if ($LASTEXITCODE) { throw 'Install the Android 35 default x86_64 image first.' }
}
if (!$SkipBuild) {
    $env:SETLIST_RELEASE = '0'
    $env:NODE_ENV = 'production'
    npx.cmd expo prebuild --platform android --no-install
    if ($LASTEXITCODE) { throw 'Android prebuild failed.' }
    Push-Location android
    try {
        .\gradlew.bat :app:assembleRelease -PreactNativeArchitectures=x86_64 "--max-workers=$MaxWorkers" --console=plain
        if ($LASTEXITCODE) { throw 'APK build failed.' }
    } finally { Pop-Location }
}
if (-not (adb devices | Select-String "^$serial\s")) {
    Start-Process $emulator -WindowStyle Hidden -ArgumentList "-avd $avd -port 5576 -no-window -no-audio -no-snapshot -gpu swiftshader_indirect -memory 2048"
}
$deadline = (Get-Date).AddMinutes(3)
while (-not (adb devices | Select-String "^$serial\s+device") -or
       (adb -s $serial shell getprop sys.boot_completed) -ne '1') {
    if ((Get-Date) -gt $deadline) { throw 'Emulator boot timed out.' }
    Start-Sleep -Seconds 2
}
python -u scripts/android-smoke.py
exit $LASTEXITCODE
