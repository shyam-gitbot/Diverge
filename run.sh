#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
exec .venv/bin/python -m uvicorn api:app --host 127.0.0.1 --port 8000 --no-access-log
