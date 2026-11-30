#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLUGIN_DIR="${HOME}/.gemini/config/plugins/easygit"
PYTHON_BIN="/usr/bin/python3"

if ! command -v "${PYTHON_BIN}" >/dev/null 2>&1; then
  PYTHON_BIN="$(command -v python3 || true)"
fi

if [[ -z "${PYTHON_BIN}" ]]; then
  echo "Error: python3 (>=3.9) is required." >&2
  exit 1
fi

echo "Installing EasyGit plugin to ${PLUGIN_DIR} ..."
mkdir -p "${PLUGIN_DIR}"

cp "${SCRIPT_DIR}/plugin.json" "${PLUGIN_DIR}/plugin.json"
cp "${SCRIPT_DIR}/README.md" "${PLUGIN_DIR}/README.md"
cp "${SCRIPT_DIR}/LICENSE" "${PLUGIN_DIR}/LICENSE"

rm -rf "${PLUGIN_DIR}/assets" "${PLUGIN_DIR}/rules" "${PLUGIN_DIR}/skills" "${PLUGIN_DIR}/sidecars"
cp -R "${SCRIPT_DIR}/assets" "${PLUGIN_DIR}/assets"
cp -R "${SCRIPT_DIR}/rules" "${PLUGIN_DIR}/rules"
cp -R "${SCRIPT_DIR}/skills" "${PLUGIN_DIR}/skills"
cp -R "${SCRIPT_DIR}/sidecars" "${PLUGIN_DIR}/sidecars"

find "${PLUGIN_DIR}" \( -name ".DS_Store" -o -name "__pycache__" -o -name "*.pyc" \) -exec rm -rf {} +
chmod +x "${PLUGIN_DIR}/sidecars/repo_board/server.py"

"${PYTHON_BIN}" - <<PY
import json
import os

plugin_dir = os.path.realpath("${PLUGIN_DIR}")
sidecar_json = os.path.join(plugin_dir, "sidecars", "repo_board", "sidecar.json")
with open(sidecar_json, "r", encoding="utf-8") as fh:
    data = json.load(fh)
data["command"] = "${PYTHON_BIN}"
data["args"] = [os.path.join(plugin_dir, "sidecars", "repo_board", "server.py")]
with open(sidecar_json, "w", encoding="utf-8") as fh:
    json.dump(data, fh, indent=2, ensure_ascii=False)
    fh.write("\n")
PY

echo ""
echo "EasyGit installed successfully!"
echo "Next steps:"
echo "  1. Open Antigravity -> Customizations -> Plugins to verify EasyGit is enabled."
echo "  2. Click EasyGit in the left sidebar or '+' side pane menu to open the board."
echo "  3. In any repository conversation, run onboard-repo to configure .git/info/exclude isolation."
