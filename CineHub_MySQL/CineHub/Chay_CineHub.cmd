@echo off
chcp 65001 >nul
cd /d "%~dp0"
title CineHub - Khoi tao va Chay nhanh

echo ==================================================
echo   CineHub - Khoi tao nhanh du an
echo ==================================================

where node >nul 2>nul
if errorlevel 1 (
    echo [LOI] Chua tim thay Node.js. Vui long cai dat Node.js 22 tro len.
    goto done
)

if not exist ".env" (
    echo [1/3] Tao file .env tu .env.example...
    copy ".env.example" ".env" >nul
    echo       Da tao .env. Neu MySQL co mat khau, hay sua MYSQL_URL trong .env.
) else (
    echo [1/3] Da co file .env.
)

if not exist "node_modules" (
    echo [2/3] Dang cai dat cac goi phu thuoc ^(npm ci^)...
    call npm ci || goto done
) else (
    echo [2/3] Da co thu muc node_modules.
)

echo [3/3] Dang khoi dong server CineHub tai http://localhost:3000 ...
echo       Nhan Ctrl+C de dung server.
echo ==================================================
call npm start

:done
pause
