#!/bin/bash
# UASerials Stremio Addon - Update Script

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "=== UASerials Stremio Addon Update ==="
echo ""

# Check if git is available
if ! command -v git &> /dev/null; then
    echo "Error: git is not installed"
    exit 1
fi

# Check if pm2 is available
if ! command -v pm2 &> /dev/null; then
    echo "Error: pm2 is not installed. Install with: npm install -g pm2"
    exit 1
fi

echo "1. Pulling latest changes from git..."
git fetch origin
git pull origin main || git pull origin master

echo ""
echo "2. Installing dependencies..."
npm install --production

echo ""
echo "3. Restarting addon..."
pm2 restart uaserials-stremio || pm2 start ecosystem.config.js

echo ""
echo "=== Update complete! ==="
pm2 status uaserials-stremio
