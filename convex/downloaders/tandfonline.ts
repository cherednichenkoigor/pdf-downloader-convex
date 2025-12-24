import { DownloaderStrategy } from "./types";
import { extractDoi } from "../lib/unpaywall";

export const tandfonlineDownloader: DownloaderStrategy = {
  name: "Taylor & Francis",
  matcher: (url: string) => {
    try {
      const hostname = new URL(url).hostname.toLowerCase();
      return hostname === "tandfonline.com" || 
             hostname === "www.tandfonline.com" ||
             hostname.endsWith(".tandfonline.com");
    } catch {
      return false;
    }
  },
  transformUrl: (url: string) => {
    const doi = extractDoi(url);
    if (doi && !url.includes("/doi/pdf/")) {
      return `https://www.tandfonline.com/doi/pdf/${doi}?needAccess=true`;
    }
    return url;
  },
  interact: async (page) => {
    // Просто ждем немного, если загрузка не началась мгновенно
    console.log(`Checking page: ${page.url()}`);
  }
};
