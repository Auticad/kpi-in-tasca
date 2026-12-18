@echo off
rem Aggiorna i dati pubblicati di KPI in tasca: esportazione, snapshot, commit e push.
cd /d "C:\dev\kpi-in-tasca" || (echo Cartella C:\dev\kpi-in-tasca non trovata. & pause & exit /b 1)
powershell -NoProfile -ExecutionPolicy Bypass -File ".\aggiorna-dati.ps1"
echo.
pause
