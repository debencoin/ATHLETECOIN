@echo off
REM Double-click to start the ATHX PC Agent (needs Node.js from nodejs.org)
cd /d "%~dp0"
node athx-pc-agent.mjs
pause
