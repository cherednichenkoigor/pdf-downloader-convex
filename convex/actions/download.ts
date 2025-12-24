"use node";

import { action } from "../_generated/server";
import { v } from "convex/values";
import { internal, api } from "../_generated/api";
import { downloadFile } from "../lib/browser";
import { getStrategyForUrl } from "../downloaders";
import { isDomainAllowed } from "../downloaders/allowlist";
import { extractDoi, getUnpaywallStatus } from "../lib/unpaywall";
import type { Id } from "../_generated/dataModel";

/**
 * Валидация "Magic Bytes" для PDF файла.
 * Проверяет, что файл действительно начинается с %PDF.
 */
function isValidPdf(buffer: ArrayBuffer | Uint8Array): boolean {
  const bytes = new Uint8Array(buffer);
  // %PDF в Hex: 25 50 44 46
  return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
}

export const downloadPdf = action({
  args: { url: v.string() },
  handler: async (ctx, args): Promise<{
    success: boolean;
    fileId?: Id<"files">;
    storageId?: string;
    error?: string;
    source?: "unpaywall" | "direct" | "browserbase" | "cache";
  }> => {
    if (!isDomainAllowed(args.url)) {
      console.log(`Domain not allowed: ${args.url}`);
      return { success: false, error: "DOMAIN_NOT_ALLOWED" };
    }

    const doi = extractDoi(args.url);
    console.log(`Starting process for: ${args.url}${doi ? ` (DOI: ${doi})` : ""}`);

    // --- ПРОВЕРКА НА ДУБЛИКАТ (URL) ---
    const fileByUrl = await ctx.runQuery(api.files.getFileByUrl, { url: args.url });
    if (fileByUrl) {
      console.log(`File already exists by URL: ${fileByUrl._id}.`);
      return { success: true, fileId: fileByUrl._id, storageId: fileByUrl.storageId, source: "cache" };
    }

    // --- ПРОВЕРКА НА ДУБЛИКАТ (DOI) ---
    if (doi) {
      const fileByDoi = await ctx.runQuery(api.files.getFileByDoi, { doi });
      if (fileByDoi) {
        console.log(`File already exists by DOI: ${fileByDoi._id}.`);
        return { success: true, fileId: fileByDoi._id, storageId: fileByDoi.storageId, source: "cache" };
      }
    }

    // --- БЫСТРЫЙ ПУТЬ 1: Taylor & Francis Direct Download ---
    const isTandF = (() => {
      try {
        const hostname = new URL(args.url).hostname.toLowerCase();
        return hostname === "tandfonline.com" || 
               hostname === "www.tandfonline.com" ||
               hostname.endsWith(".tandfonline.com");
      } catch {
        return false;
      }
    })();

    if (isTandF && doi) {
      const directPdfUrl = `https://www.tandfonline.com/doi/pdf/${doi}?needAccess=true`;
      console.log(`T&F detected. Trying direct fetch: ${directPdfUrl}`);
      try {
        const response = await fetch(directPdfUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          }
        });

        if (response.ok && response.headers.get("content-type")?.includes("application/pdf")) {
          const buffer = await response.arrayBuffer();
          if (isValidPdf(buffer)) {
            const storageId = await ctx.storage.store(new Blob([buffer], { type: "application/pdf" }));
            const fileId = await ctx.runMutation(internal.files.saveFileRecord, {
              storageId,
              url: args.url,
              doi,
              name: `${doi.replace(/\//g, '-')}.pdf`,
              mimeType: "application/pdf",
              size: buffer.byteLength,
            });
            return { success: true, fileId, storageId, source: "direct" };
          }
        }
      } catch (e) {
        console.error("Direct T&F fetch failed, falling back.");
      }
    }

    // --- БЫСТРЫЙ ПУТЬ 2: Unpaywall (Источник истины об Open Access) ---
    if (doi) {
      const { is_oa, pdf_url } = await getUnpaywallStatus(doi);

      if (is_oa && pdf_url) {
        console.log(`Unpaywall confirmed OA. Trying direct fetch: ${pdf_url}`);
        try {
          const response = await fetch(pdf_url);
          if (response.ok) {
            const buffer = await response.arrayBuffer();
            if (isValidPdf(buffer)) {
              const storageId = await ctx.storage.store(new Blob([buffer], { type: "application/pdf" }));
              const fileId = await ctx.runMutation(internal.files.saveFileRecord, {
                storageId,
                url: args.url,
                doi,
                name: `oa-${Date.now()}.pdf`,
                mimeType: "application/pdf",
                size: buffer.byteLength,
              });
              return { success: true, fileId, storageId, source: "unpaywall" };
            }
          }
        } catch (e) {
          console.error("Direct fetch of OA PDF failed, falling back to Browserbase.");
        }
      }

      // Если Unpaywall говорит, что статья НЕ открытая (is_oa: false)
      if (!is_oa) {
        // Мы продолжаем только если у нас есть спец-стратегия (например, Wiley с подпиской)
        const hasSpecificStrategy = getStrategyForUrl(args.url).name !== "Universal (Meta & Link Search)";

        if (!hasSpecificStrategy) {
          console.log(`Unpaywall confirmed: Article is NOT Open Access. No subscription strategy found.`);
          return {
            success: false,
            error: "PAYWALL_DETECTED: This article is not Open Access and no subscription strategy is available."
          };
        }
      }
    }
    // -------------------------------

    // 2. Определяем стратегию
    const strategy = getStrategyForUrl(args.url);
    console.log(`Using strategy: ${strategy.name}`);

    try {
      // 3. Запускаем скачивание
      const { buffer, headers } = await downloadFile(args.url);

      const contentType = headers['content-type'] || 'application/pdf';
      const contentLength = buffer.length;

      // Валидация
      if (!isValidPdf(buffer)) {
        throw new Error("Downloaded file is not a valid PDF (Magic Bytes mismatch).");
      }

      // Генерируем имя файла
      const urlParts = args.url.split('/');
      const fileName = urlParts[urlParts.length - 1] || `download-${Date.now()}.pdf`;

      console.log(`Storing file to Convex Storage (${contentLength} bytes)...`);
      const storageId = await ctx.storage.store(new Blob([new Uint8Array(buffer)], { type: contentType }));

      // 4. Сохраняем метаданные в БД
      const fileId = await ctx.runMutation(internal.files.saveFileRecord, {
        storageId,
        url: args.url,
        doi: doi || undefined, // Сохраняем DOI, если мы его нашли
        name: fileName,
        mimeType: contentType,
        size: contentLength,
      });

      return {
        fileId,
        storageId,
        success: true,
        source: "browserbase"
      };
    } catch (e: any) {
      console.error(`Download failed: ${e.message}`);
      // Возвращаем объект с ошибкой вместо падения всей функции
      return {
        success: false,
        error: e.message
      };
    }
  },
});
