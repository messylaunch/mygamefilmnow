#!/bin/bash
# Double-click me. The first start takes a few minutes: it downloads what Play Cutter needs. After that it's quick.
cd "$(dirname "$0")" || exit 1
export PATH="$HOME/.local/bin:$HOME/.cargo/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v uv >/dev/null; then
  echo "First start: getting set up. This happens once."
  curl -LsSf https://astral.sh/uv/install.sh | sh || { echo; echo "Couldn't download the setup. Check your internet and open this file again."; read -r -p "Press Return to close."; exit 1; }
fi
echo "Checking for updates..."
uv sync --quiet --upgrade --script play_cutter.py || echo "Couldn't check for updates. Starting with what's already here."
uv run --quiet --script play_cutter.py || read -r -p "Play Cutter stopped. Press Return to close."
