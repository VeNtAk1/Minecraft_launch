# Minecraft Control Center — 0.1.0

Первый исходный прототип на Tauri 2 + Rust + React + TypeScript.

## Что уже реализовано

- Автоматический поиск PineconeMC в `%APPDATA%\\PineconeMC`.
- Дополнительная проверка portable-папки рядом с исполняемым файлом.
- Поиск игровых экземпляров в `instances`.
- Чтение `instance.cfg` и `mmc-pack.json`.
- Определение Minecraft и Fabric Loader по компонентам экземпляра.
- Чтение JAR-файлов из `mods`.
- Извлечение `fabric.mod.json` из JAR: ID, название, версия, описание.
- Поиск по списку модов.
- Открытие папки `mods` выбранного экземпляра в Проводнике Windows.
- Темный интерфейс с разделами под будущие модули HUD и метрик.

## Требования

- Windows 10/11 x64
- Node.js LTS и npm
- Rust stable + Cargo
- Microsoft C++ Build Tools (MSVC)
- WebView2 Runtime

## Запуск в режиме разработки

В корне проекта:

```powershell
npm install
npm run tauri dev
```

## Сборка установщика

```powershell
npm run tauri build
```

Установщики появятся в `src-tauri/target/release/bundle/`.

## Ограничения текущей версии

- Запуск Minecraft пока не реализован.
- Авторизация Microsoft пока не реализована.
- Автоматический поиск рассчитан на стандартную структуру PineconeMC и portable-каталог рядом с приложением. Если используется нестандартная папка данных, добавим выбор каталога в настройках.
- Версии читаются из `mmc-pack.json`; профили, созданные нестандартным способом, могут отображаться без версии загрузчика.
- Синхронизация пока только считывает локальное состояние. Она ничего не перезаписывает и не удаляет.

## Структура

```text
src/                 React UI
src-tauri/src/       Rust backend
src-tauri/capabilities/
```
