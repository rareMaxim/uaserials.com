@echo off
REM UASerials Stremio Addon - Update Script for Windows

cd /d "%~dp0"

echo === UASerials Stremio Addon Update ===
echo.

echo 1. Pulling latest changes from git...
git fetch origin
git pull origin main || git pull origin master

echo.
echo 2. Installing dependencies...
call npm install --production

echo.
echo 3. Restarting addon...
call pm2 restart uaserials-stremio || call pm2 start ecosystem.config.js

echo.
echo === Update complete! ===
call pm2 status uaserials-stremio

pause
