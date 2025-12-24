/**
 * Список разрешенных доменов для скачивания PDF.
 * Включает только проверенные домены.
 */
export const ALLOWED_DOMAINS = [
  "cell.com",
  "cureus.com",
  "dovepress.com",
  "elsevier.com",
  "frontiersin.org",
  "mdpi.com",
  "medicaljournalssweden.se",
  "nature.com",
  "sciencedirect.com",
  "tandfonline.com",
  "zenodo.org",
];

/**
 * Проверяет, разрешен ли домен для данного URL.
 */
export function isDomainAllowed(url: string): boolean {
  try {
    const urlObj = new URL(url);
    const hostname = urlObj.hostname.toLowerCase();

    return ALLOWED_DOMAINS.some(domain =>
      hostname === domain ||
      hostname === `www.${domain}` ||
      hostname.endsWith("." + domain)
    );
  } catch (e) {
    return false;
  }
}
