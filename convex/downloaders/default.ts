import { DownloaderStrategy } from "./types";

export const defaultDownloader: DownloaderStrategy = {
  name: "Universal (Meta & Link Search)",
  matcher: () => true,
  interact: async (page) => {
    console.log("Using Universal Strategy (Deep Search)...");

    // Ищем PDF через мета-теги или через прямые ссылки в DOM
    const result = await page.evaluate(() => {
      // 1. ПРОВЕРКА НА ПЭЙВОЛЛ (PLATINUM/RESTRICTED ACCESS)
      const paywallKeywords = [
        "purchase pdf", "buy article", "login to access", "restricted access",
        "institutional login", "access denied", "rent this article"
      ];
      const pageText = document.body.innerText.toLowerCase();
      const hasPaywallMessage = paywallKeywords.some(key => pageText.includes(key));

      // 2. Поиск мета-тегов
      const selectors = [
        "meta[name='citation_pdf_url']",
        "meta[name='pdf_url']",
        "meta[name='eprints.document_url']",
        "meta[property='og:pdf_url']"
      ];

      let foundMeta: string | null = null;
      for (const selector of selectors) {
        const el = document.querySelector(selector) as HTMLMetaElement;
        if (el?.content && el.content.startsWith('http')) {
          foundMeta = el.content;
          break;
        }
      }

      // 3. Поиск ссылок
      const links = Array.from(document.querySelectorAll('a[href]'));
      const directPdfLink = links.find(a => {
        const href = (a as HTMLAnchorElement).href.toLowerCase();
        const text = a.textContent?.toLowerCase() || "";
        return href.endsWith('.pdf') || (text.includes('download') && text.includes('pdf'));
      }) as HTMLAnchorElement;

      return {
        pdfUrl: foundMeta || directPdfLink?.href || null,
        isPaywalled: hasPaywallMessage && !foundMeta // Считаем пэйволлом только если PDF не найден
      };
    });

    if (result.isPaywalled) {
      throw new Error("PAYWALL_DETECTED: This article appears to be behind a paywall.");
    }

    if (result.pdfUrl) {
      console.log(`Found potential PDF link: ${result.pdfUrl}`);
      await page.evaluate((url) => { window.location.href = url; }, result.pdfUrl);
    } else {
      console.log("No obvious PDF link or meta-tag found.");
    }
  }
};
