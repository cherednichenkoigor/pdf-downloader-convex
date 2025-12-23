/**
 * Список разрешенных доменов для скачивания PDF.
 * Включает только проверенные домены.
 */
export const ALLOWED_DOMAINS = [
  "cureus.com",
];

/**
 * Проверяет, разрешен ли домен для данного URL.
 */
export function isDomainAllowed(url: string): boolean {
  try {
    const urlObj = new URL(url);
    const hostname = urlObj.hostname.toLowerCase();

    return ALLOWED_DOMAINS.some(domain =>
      hostname === domain || hostname.endsWith("." + domain)
    );
  } catch (e) {
    return false;
  }
}
