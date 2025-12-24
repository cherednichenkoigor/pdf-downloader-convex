import { DownloaderStrategy } from "./types";
import { defaultDownloader } from "./default";
import { tandfonlineDownloader } from "./tandfonline";

// Сюда добавлять ТОЛЬКО специфичные стратегии для сайтов,
// где универсальный метод (мета-теги) не работает.
const STRATEGIES: DownloaderStrategy[] = [
  tandfonlineDownloader,
];

export function getStrategyForUrl(url: string): DownloaderStrategy {
  try {
    const specificStrategy = STRATEGIES.find(s => s.matcher(url));
    if (specificStrategy) {
      return specificStrategy;
    }
    // Если специфичной стратегии нет, возвращаем универсальную
    return defaultDownloader;
  } catch (e) {
    console.error("Error finding strategy for URL:", url, e);
    return defaultDownloader;
  }
}
