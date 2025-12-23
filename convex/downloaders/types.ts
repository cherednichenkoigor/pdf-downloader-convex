import { Page } from "puppeteer-core";

export interface DownloaderStrategy {
  name: string;
  matcher: (url: string) => boolean;
  interact: (page: Page) => Promise<void>;
}

