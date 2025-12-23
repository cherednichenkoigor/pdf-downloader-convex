"use node";

import { action } from "../_generated/server";
import { v } from "convex/values";
import { internal } from "../_generated/api";
import { BrowserService } from "../lib/browser";
import { getStrategyForUrl } from "../downloaders";
import { isDomainAllowed } from "../downloaders/allowlist";
import type { Id } from "../_generated/dataModel";

export const downloadPdf = action({
  args: { url: v.string() },
  handler: async (ctx, args): Promise<{ fileId?: Id<"files">; storageId?: string; success: boolean; error?: string }> => {
    if (!isDomainAllowed(args.url)) {
      console.log(`Domain not allowed: ${args.url}`);
      return { success: false, error: "DOMAIN_NOT_ALLOWED" };
    }

    const browserService = new BrowserService();

    console.log(`Starting process for: ${args.url}`);

    // 2. Определяем стратегию
    const strategy = getStrategyForUrl(args.url);
    console.log(`Using strategy: ${strategy.name}`);

    try {
      // 3. Запускаем скачивание
      const { buffer, headers } = await browserService.downloadFile(
        args.url,
        strategy.interact
      );

      const contentType = headers['content-type'] || 'application/pdf';
      const contentLength = buffer.length;

      // Генерируем имя файла
      const urlParts = args.url.split('/');
      const fileName = urlParts[urlParts.length - 1] || `download-${Date.now()}.pdf`;

      console.log(`Storing file to Convex Storage (${contentLength} bytes)...`);
      const storageId = await ctx.storage.store(new Blob([new Uint8Array(buffer)], { type: contentType }));

      // 4. Сохраняем метаданные в БД
      const fileId = await ctx.runMutation(internal.files.saveFileRecord, {
        storageId,
        url: args.url,
        name: fileName,
        mimeType: contentType,
        size: contentLength,
      });

      return {
        fileId,
        storageId,
        success: true
      };
    } catch (e: any) {
      console.error(`Download failed: ${e.message}`);
      // Возвращаем объект с ошибкой вместо падения всей функции
      return {
        fileId: "" as Id<"files">,
        storageId: "",
        success: false,
        error: e.message
      } as any;
    }
  },
});
