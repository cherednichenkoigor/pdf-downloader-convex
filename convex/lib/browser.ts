"use node";

import puppeteer, { Page } from "puppeteer-core";
import { Browserbase } from "@browserbasehq/sdk";
import AdmZip from "adm-zip";
import { getStrategyForUrl } from "../downloaders";

// ========== КОНФИГУРАЦИЯ ==========
const BB_API_KEY = process.env.BROWSERBASE_API_KEY!;
const BB_PROJECT_ID = process.env.BROWSERBASE_PROJECT_ID!;

const POLL_MAX_ATTEMPTS = 8; // Достаточно для большинства скачиваний
const POLL_BASE_DELAY_MS = 1500; // Начинаем с 1.5с
const POLL_MAX_DELAY_MS = 3000; // Не ждем больше 3с между проверками
const PAGE_LOAD_TIMEOUT_MS = 8000; // Сокращаем время ожидания загрузки до 8с
const BLOCKED_RESOURCE_TYPES = new Set(['image', 'media', 'font', 'video']);
const BLOCKED_DOMAINS = ['analytics', 'facebook', 'google-analytics'];

const COMMON_HEADERS = {
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
  'Upgrade-Insecure-Requests': '1',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-User': '?1',
};

/**
 * Блокировка ненужных ресурсов для экономии времени и трафика.
 */
async function setupResourceBlocking(page: Page) {
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const resourceType = req.resourceType();
    const url = req.url().toLowerCase();

    const isUseless = BLOCKED_RESOURCE_TYPES.has(resourceType) ||
      BLOCKED_DOMAINS.some(domain => url.includes(domain));

    isUseless ? req.abort() : req.continue();
  });
}

/**
 * Безопасный переход на страницу, игнорирующий ошибки навигации при скачивании.
 */
export async function safeGoto(page: Page, url: string) {
  try {
    const response = await page.goto(url, {
      waitUntil: 'domcontentloaded',
      timeout: PAGE_LOAD_TIMEOUT_MS
    });
    if (response && !response.ok()) {
      // Игнорируем некоторые ошибки (например, 403 на некоторых страницах, если там все равно есть мета-теги)
      // Но для начала лучше логировать
      console.log(`Page navigation status: ${response.status()}`);
    }
  } catch (e: any) {
    if (!e.message.includes('net::ERR_ABORTED')) throw e;
    console.log("Navigation aborted (expected for downloads)");
  }
}

/**
 * Ожидание появления скачанного файла в сессии Browserbase с exponential backoff.
 */
async function pollForDownload(bb: Browserbase, sessionId: string) {
  console.log("Polling for downloaded file...");

  for (let i = 0; i < POLL_MAX_ATTEMPTS; i++) {
    try {
      const downloadsResponse = await bb.sessions.downloads.list(sessionId);
      const arrayBuffer = await downloadsResponse.arrayBuffer();

      if (arrayBuffer && arrayBuffer.byteLength > 0) {
        const zip = new AdmZip(Buffer.from(arrayBuffer));
        const entries = zip.getEntries();

        if (entries.length > 0) {
          const file = entries[0];
          console.log(`✓ File retrieved: ${file.entryName} (${file.header.size} bytes)`);
          return {
            buffer: file.getData(),
            headers: {
              'content-type': 'application/pdf',
              'content-length': file.header.size.toString()
            }
          };
        }
      }
    } catch (e: any) {
      console.log(`Poll attempt ${i + 1}/${POLL_MAX_ATTEMPTS} failed: ${e.message}`);
    }

    // Exponential backoff: 1.5s -> 3s -> 3s (capped at POLL_MAX_DELAY_MS)
    const delay = Math.min(POLL_BASE_DELAY_MS * Math.pow(2, i), POLL_MAX_DELAY_MS);
    console.log(`Waiting ${delay}ms before next attempt...`);
    await new Promise(r => setTimeout(r, delay));
  }

  throw new Error(`Timeout: No PDF detected after ${POLL_MAX_ATTEMPTS} attempts (~24s total)`);
}

/**
 * Основная функция для скачивания файла (KISS version).
 */
export async function downloadFile(
  url: string
): Promise<{ buffer: Buffer; headers: Record<string, string> }> {
  if (!BB_API_KEY || !BB_PROJECT_ID) {
    throw new Error("Missing Browserbase API credentials");
  }

  const bb = new Browserbase({ apiKey: BB_API_KEY });
  const session = await bb.sessions.create({
    projectId: BB_PROJECT_ID
  });
  const browser = await puppeteer.connect({ browserWSEndpoint: session.connectUrl });

  try {
    const page = await browser.newPage();

    // Устанавливаем реальный User-Agent и заголовки
    await page.setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
    await page.setExtraHTTPHeaders(COMMON_HEADERS);

    // Всегда блокируем ненужные ресурсы для оптимизации
    await setupResourceBlocking(page);

    // Настраиваем браузер на автоматическое скачивание
    const client = await page.createCDPSession();
    await client.send("Browser.setDownloadBehavior", {
      behavior: "allow",
      downloadPath: "downloads"
    });

    // Определяем стратегию для трансформации URL (до загрузки)
    const initialStrategy = getStrategyForUrl(url);
    const targetUrl = initialStrategy.transformUrl ? initialStrategy.transformUrl(url) : url;

    console.log(`Starting download from: ${targetUrl} (Strategy: ${initialStrategy.name})`);
    await safeGoto(page, targetUrl);

    // ПОСЛЕ ЗАГРУЗКИ: Переопределяем стратегию на случай редиректа
    // Например, linkinghub -> cell.com. Нам нужна стратегия для Cell.
    const finalUrl = page.url();
    const finalStrategy = getStrategyForUrl(finalUrl);

    console.log(`Final page URL: ${finalUrl} (Applied strategy: ${finalStrategy.name})`);

    // Выполняем взаимодействие финальной стратегии
    await finalStrategy.interact(page);

    // Даем время на инициализацию скачивания после взаимодействия
    console.log("Waiting 2s for download to initialize...");
    await new Promise(r => setTimeout(r, 2000));

    return await pollForDownload(bb, session.id);
  } finally {
    await browser.close();
    console.log("Browser session closed.");
  }
}
