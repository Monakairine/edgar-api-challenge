#!/usr/bin/env bash
# Print the readable text of a saved SEC HTML page (macOS textutil),
# dropping blank lines, so the docs can be read and grepped.
#
# Usage: investigation/scripts/html-to-text.sh investigation/sec/docs/<page>.html
set -euo pipefail
textutil -convert txt -stdout "$1" 2>/dev/null | sed 's/[[:space:]]*$//' | awk 'NF'
