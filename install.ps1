$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$PluginDir = Join-Path $env:USERPROFILE ".gemini\config\plugins\easygit"

$PythonCmd = $null
$PythonPrefixArgs = @()

if (Get-Command python -ErrorAction SilentlyContinue) {
    $PythonCmd = "python"
} elseif (Get-Command py -ErrorAction SilentlyContinue) {
    $PythonCmd = "py"
    $PythonPrefixArgs = @("-3")
} else {
    Write-Error "Error: Python 3.9+ is required. Please install Python 3 and retry."
    exit 1
}

$PythonExe = & $PythonCmd @PythonPrefixArgs -c "import sys; assert sys.version_info >= (3, 9), 'Python 3.9+ required'; print(sys.executable)"
$PythonExe = $PythonExe.Trim()

Write-Host "Installing EasyGit plugin to $PluginDir ..."
New-Item -ItemType Directory -Force -Path $PluginDir | Out-Null

Copy-Item (Join-Path $ScriptDir "plugin.json") (Join-Path $PluginDir "plugin.json") -Force
Copy-Item (Join-Path $ScriptDir "README.md") (Join-Path $PluginDir "README.md") -Force
Copy-Item (Join-Path $ScriptDir "LICENSE") (Join-Path $PluginDir "LICENSE") -Force

foreach ($DirName in @("assets", "rules", "skills", "sidecars")) {
    $Target = Join-Path $PluginDir $DirName
    if (Test-Path $Target) {
        Remove-Item -Recurse -Force $Target
    }
    Copy-Item (Join-Path $ScriptDir $DirName) $Target -Recurse -Force
}

Get-ChildItem -Path $PluginDir -Recurse -Force -ErrorAction SilentlyContinue | Where-Object {
    $_.Name -in @("__pycache__", ".DS_Store") -or $_.Extension -eq ".pyc"
} | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue

& $PythonExe -c @"
import json, os
plugin_dir = os.path.realpath(r'$PluginDir')
python_exe = os.path.realpath(r'$PythonExe')
sidecar_json = os.path.join(plugin_dir, 'sidecars', 'repo_board', 'sidecar.json')
with open(sidecar_json, 'r', encoding='utf-8') as fh:
    data = json.load(fh)
data['command'] = python_exe
data['args'] = [os.path.join(plugin_dir, 'sidecars', 'repo_board', 'server.py')]
with open(sidecar_json, 'w', encoding='utf-8') as fh:
    json.dump(data, fh, indent=2, ensure_ascii=False)
    fh.write('\n')
"@

Write-Host ""
Write-Host "EasyGit installed successfully!" -ForegroundColor Green
Write-Host "Next steps:"
Write-Host "  1. Open Antigravity -> Customizations -> Plugins to verify EasyGit is enabled."
Write-Host "  2. Click EasyGit in the left sidebar or '+' side pane menu to open the board."
Write-Host "  3. In any repository conversation, run onboard-repo to configure .git/info/exclude isolation."
