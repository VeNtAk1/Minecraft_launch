$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host " Minecraft Control Center - development launcher" -ForegroundColor Magenta
Write-Host ""

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Node.js не найден. Установи Node.js LTS: https://nodejs.org/"
}

if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    throw "npm не найден. Переустанови Node.js LTS."
}

if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
    throw "Rust/Cargo не найден. Установи Rust через https://rustup.rs/"
}

if (-not (Get-Command rustc -ErrorAction SilentlyContinue)) {
    throw "rustc не найден. Проверь установку Rust."
}

Write-Host "[1/2] Установка npm-зависимостей..." -ForegroundColor Cyan
npm install

Write-Host "[2/2] Запуск Tauri..." -ForegroundColor Cyan
npm run tauri:dev
