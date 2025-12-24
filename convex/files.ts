import { internalMutation, query } from "./_generated/server";
import { v } from "convex/values";

// Мутация доступна только из Action (через internal.files.saveFileRecord)
export const saveFileRecord = internalMutation({
  args: {
    storageId: v.string(),
    url: v.string(),
    doi: v.optional(v.string()),
    name: v.string(),
    mimeType: v.string(),
    size: v.number(),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("files", {
      ...args,
      createdAt: Date.now(),
    });
  },
});

// Получение файла по URL (для проверки на дубликаты)
export const getFileByUrl = query({
  args: { url: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("files")
      .withIndex("by_url", (q) => q.eq("url", args.url))
      .first();
  },
});

// Получение файла по DOI
export const getFileByDoi = query({
  args: { doi: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("files")
      .withIndex("by_doi", (q) => q.eq("doi", args.doi))
      .first();
  },
});

// Получение списка всех скачанных файлов
export const listFiles = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("files").order("desc").collect();
  },
});

// Получение конкретного файла по ID
export const getFile = query({
  args: { fileId: v.id("files") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.fileId);
  },
});

// Генерация временной ссылки на скачивание файла из хранилища Convex
export const getFileUrl = query({
  args: { storageId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.storage.getUrl(args.storageId);
  },
});
