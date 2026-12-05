@echo off
chcp 65001 >nul
title خەۋەر تەھلىل ئوركېستراتورى - قوزغىتىش

set "SCRIPT_DIR=%~dp0"
pushd "%SCRIPT_DIR%.."

echo ============================================================
echo   خەۋەر تەھلىل ئوركېستراتورى (News Analyse Orchestrator)
echo   مۇلازىمەتنى قوزغىتىش ۋە كۆزىتىش بېتىنى ئېچىش...
echo ============================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo [خاتالىق] Node.js تېپىلمىدى. ئالدى بىلەن Node.js قاچىلاڭ.
    pause
    popd
    exit /b 1
)

if not exist "node_modules" (
    echo [تەييارلىق] لازىملىق بولاقلار قاچىلىنىۋاتىدۇ...
    call npm install
    if errorlevel 1 (
        echo [خاتالىق] npm install مەغلۇپ بولدى.
        pause
        popd
        exit /b 1
    )
)

echo [قوزغىتىش] مۇلازىمەت 3000-پورتتا قوزغىتىلىۋاتىدۇ...
start "NewsAnalyseOrchestrator Server" cmd /k "npm run dev"

echo [ساقلاش] مۇلازىمەت تەييار بولغۇچە ساقلاۋاتىدۇ...
powershell -NoProfile -Command "for ($i=0; $i -lt 30; $i++) { try { $r = Invoke-WebRequest -Uri 'http://localhost:3000/api/health' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } } catch {}; Start-Sleep -Milliseconds 700 }; exit 1"

echo [ئېچىش] توركۆرگۈچتە كۆزىتىش بېتى ئېچىلىۋاتىدۇ...
start "" "http://localhost:3000"

popd
exit /b 0
