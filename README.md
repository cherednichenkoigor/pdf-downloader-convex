# PDF Downloader with Convex & Browserbase

Сервис для скачивания PDF по прямым ссылкам через инфраструктуру Browserbase.

## Быстрый старт

1. **Установка зависимостей:**
   ```bash
   npm install
   ```

2. **Настройка окружения:**
   Создайте `.env.local` и добавьте ключи:
   ```env
   BROWSERBASE_API_KEY=your_key
   BROWSERBASE_PROJECT_ID=your_project_id
   ```

3. **Запуск Convex:**
   ```bash
   npm run dev
   ```

4. **Установка ключей в Convex:**
   ```bash
   npx convex env set BROWSERBASE_API_KEY your_key
   npx convex env set BROWSERBASE_PROJECT_ID your_project_id
   ```

## API

### Actions

- **`downloadPdf`**: Скачивает PDF по URL и сохраняет в Storage.
  ```typescript
  await ctx.runAction(api.actions.download.downloadPdf, { url: "https://example.com/file.pdf" });
  ```

### Queries

- **`listFiles`**: Возвращает метаданные всех файлов.
  ```typescript
  const files = await ctx.runQuery(api.files.listFiles);
  ```

- **`getFile`**: Получает метаданные конкретного файла по ID.
  ```typescript
  const file = await ctx.runQuery(api.files.getFile, { fileId: "..." });
  ```

- **`getFileUrl`**: Возвращает временную ссылку на скачивание файла из хранилища.
  ```typescript
  const url = await ctx.runQuery(api.files.getFileUrl, { storageId: "..." });
  ```

## Архитектура

Проект использует:
- **Convex** для хранения файлов и метаданных
- **Browserbase** как прокси-браузер для обхода защит
- **Puppeteer-core** для управления удаленным браузером через CDP

## Особенности реализации

- Использует **CDP (Chrome DevTools Protocol)** для управления загрузками.
- Поддерживает скачивание файлов, которые инициируют автоматическую загрузку (`Content-Disposition: attachment`).
- Работает через инфраструктуру Browserbase, что обеспечивает надежные IP и обход блокировок.
- Автоматически распаковывает ZIP-архивы, возвращаемые Browserbase API.

