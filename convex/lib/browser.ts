"use node";

import puppeteer, { Page } from "puppeteer-core";
import { Browserbase } from "@browserbasehq/sdk";
import AdmZip from "adm-zip";

export class BrowserService {
  private apiKey: string;
  private projectId: string;

  constructor() {
    this.apiKey = process.env.BROWSERBASE_API_KEY!;
    this.projectId = process.env.BROWSERBASE_PROJECT_ID!;

    if (!this.apiKey || !this.projectId) {
      throw new Error("Missing BROWSERBASE_API_KEY or BROWSERBASE_PROJECT_ID");
    }
  }

  async downloadFile(
    url: string,
    interaction?: (page: Page) => Promise<void>
  ): Promise<{ buffer: Buffer; headers: Record<string, string> }> {
    const bb = new Browserbase({ apiKey: this.apiKey });

    console.log("Creating Browserbase session...");
    const session = await bb.sessions.create({
      projectId: this.projectId,
    });

    console.log(`Connecting to Browserbase session: ${session.id}`);
    const browser = await puppeteer.connect({
      browserWSEndpoint: session.connectUrl
    });

    try {
      const page = await browser.newPage();

      await page.setRequestInterception(true);
      page.on('request', (req) => {
        const type = req.resourceType();
        const reqUrl = req.url();
        if (['image', 'media', 'video'].includes(type) || reqUrl.includes('analytics') || reqUrl.includes('facebook')) {
          req.abort();
        } else {
          req.continue();
        }
      });

      const client = await page.createCDPSession();
      await client.send("Browser.setDownloadBehavior", {
        behavior: "allow",
        downloadPath: "downloads",
        eventsEnabled: true,
      });

      console.log(`Navigating to URL: ${url}`);

      // Настраиваем отслеживание загрузки
      let downloadResolve: () => void;
      let downloadReject: (err: Error) => void;
      const downloadPromise = new Promise<void>((resolve, reject) => {
        downloadResolve = resolve;
        downloadReject = reject;
      });

      let isDone = false;
      client.on('Browser.downloadProgress', (event: any) => {
        if (isDone) return;
        if (event.state === 'completed') {
          console.log("Download completed event received");
          isDone = true;
          downloadResolve();
        } else if (event.state === 'canceled') {
          isDone = true;
          downloadReject(new Error("Download canceled"));
        }
      });

      const timeoutId = setTimeout(() => {
        if (!isDone) {
          isDone = true;
          downloadReject(new Error("Download timeout: No file was detected within 10s"));
        }
      }, 10000); // 10s total timeout

      try {
        const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 7000 });
        
        // Если это не прямое скачивание (которое вызывает ERR_ABORTED),
        // проверяем статус ответа. Если страница не загрузилась (404, 500 и т.д.),
        // кидаем ошибку сразу, не дожидаясь таймаута скачивания.
        if (response && !response.ok()) {
          throw new Error(`Failed to load page: ${response.status()} ${response.statusText()}`);
        }
      } catch (e: any) {
        // net::ERR_ABORTED обычно означает, что браузер начал скачивание файла
        // и отменил навигацию на страницу. Это нормальное поведение.
        if (e.message.includes('net::ERR_ABORTED')) {
           console.log("Navigation aborted due to download start (expected)");
        } else {
          throw e; // Пробрасываем реальные ошибки навигации (например, 404)
        }
      }

      if (interaction) {
        console.log("Executing page interaction strategy...");
        await interaction(page);
      }

      // Если после выполнения стратегии скачивание не началось в течение 1.5 секунд - выходим.
      // Это предотвращает долгое ожидание на битых ссылках.
      await new Promise(r => setTimeout(r, 1500));
      if (!isDone) {
          throw new Error("Strategy finished but no download was initiated (No PDF detected).");
      }

      console.log("Waiting for file to be ready in browser...");
      await downloadPromise;
      clearTimeout(timeoutId);

    } finally {
      await browser.close();
      console.log("Browser closed.");
    }

    console.log("Retrieving downloaded files via API...");
    for (let i = 0; i < 5; i++) { // Уменьшаем до 5 попыток
      try {
        const downloadsResponse = await bb.sessions.downloads.list(session.id);
        const arrayBuffer = await downloadsResponse.arrayBuffer();

        if (arrayBuffer && arrayBuffer.byteLength > 0) {
          const zip = new AdmZip(Buffer.from(arrayBuffer));
          const zipEntries = zip.getEntries();

          if (zipEntries.length > 0) {
            const fileEntry = zipEntries[0];
            console.log(`Success! Extracted: ${fileEntry.entryName}`);
            return {
              buffer: fileEntry.getData(),
              headers: {
                'content-type': 'application/pdf',
                'content-length': fileEntry.header.size.toString()
              }
            };
          }
        }
      } catch (e) {
        console.log(`API check ${i + 1} failed, retrying...`);
      }
      await new Promise(r => setTimeout(r, 1000));
    }

    throw new Error("Failed to retrieve file from Browserbase API (No files in session)");
  }
}
