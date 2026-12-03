#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"

echo "Starting Voice & Accent Clone Studio on http://127.0.0.1:7865 ..."
exec "$DIR/.venv/bin/python" -m voice_agent.cli serve --host 127.0.0.1 --port 7865
