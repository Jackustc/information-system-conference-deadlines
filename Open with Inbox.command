#!/bin/zsh
set -eu
cd -- "${0:A:h}"
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
exec node server.mjs 8765 --open
