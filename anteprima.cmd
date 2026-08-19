@echo off
setlocal
cd /d "%~dp0"
title Soglia - anteprima locale

REM ============================================================
REM  Doppio click qui, e basta.
REM
REM  Serve un server perche' la pagina usa i moduli JavaScript:
REM  aprendo il file con un doppio click il protocollo e' file://
REM  e il browser li blocca. E' una regola di sicurezza, non un
REM  difetto.
REM
REM  Per fermare il server: CTRL+C, oppure chiudi la finestra.
REM ============================================================

echo.
echo   Soglia - anteprima locale
echo   -------------------------

where python >nul 2>nul
if errorlevel 1 (
  echo.
  echo   [X] Python non trovato nel PATH. Serve solo per il server locale.
  echo.
  pause
  exit /b 1
)

echo   apro il browser su http://localhost:8185/
start "" http://localhost:8185/
echo.
echo   CTRL+C per fermare.
echo.
python -m http.server 8185
