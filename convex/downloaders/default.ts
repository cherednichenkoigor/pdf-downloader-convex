import { DownloaderStrategy } from "./types";

export const defaultDownloader: DownloaderStrategy = {
  name: "Universal (Meta Tag Only)",
  matcher: () => true,
  interact: async (page) => {
    console.log("Using Universal Strategy (Meta Tag Search)...");

    // Ищем ТОЛЬКО мета-тег citation_pdf_url
    // Это стандарт Google Scholar / Highwire Press
    const pdfUrl = await page.evaluate(() => {
        const metaPdf = document.querySelector("meta[name='citation_pdf_url']") as HTMLMetaElement;
        if (metaPdf && metaPdf.content) return metaPdf.content;
        return null;
    });

    if (pdfUrl) {
       console.log(`Found PDF meta tag: ${pdfUrl}`);
       // Мгновенный переход по прямой ссылке
       await page.evaluate((url) => window.location.href = url, pdfUrl);
    } else {
       console.log("No 'citation_pdf_url' meta tag found.");
       console.log("BrowserService will stay on page (fallback behavior).");
    }
  }
};
