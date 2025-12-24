import { Page } from "puppeteer-core";

export interface DownloaderStrategy {
  name: string;
  matcher: (url: string) => boolean;
  interact: (page: Page) => Promise<void>;
  /**
   * Позволяет изменить URL до запуска браузера (например, сразу на PDF).
   * Это экономит время на загрузке основной страницы.
   */
  transformUrl?: (url: string) => string;
}

