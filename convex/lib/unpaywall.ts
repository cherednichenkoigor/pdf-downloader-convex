/**
 * Утилита для работы с Unpaywall API.
 * Позволяет находить легальные бесплатные PDF версии научных статей по DOI.
 */

/**
 * Пытается извлечь DOI из URL.
 * Поддерживает стандартные форматы и специфику крупных издательств.
 */
export function extractDoi(url: string): string | null {
  // 1. Стандартный поиск DOI (начинается с 10.xxxx/...)
  const doiRegex = /10\.\d{4,9}\/[-._;()/:A-Z0-9]+/i;
  const match = url.match(doiRegex);
  if (match) return match[0].split(/[?#]/)[0];

  // 2. Специфика Nature: https://www.nature.com/articles/s41586-021-03491-6
  // DOI для Nature обычно 10.1038/[ID]
  if (url.includes("nature.com/articles/")) {
    const parts = url.split("/articles/");
    if (parts[1]) {
      const id = parts[1].split(/[?#]/)[0];
      return `10.1038/${id}`;
    }
  }

  // 3. Специфика Taylor & Francis: /doi/full/10.1080/2507311
  if (url.includes("/doi/")) {
    const parts = url.split("/doi/");
    const subParts = parts[1].split("/");
    // Если после /doi/ идет full/abs/pdf, пропускаем это
    if (['full', 'abs', 'pdf', 'epdf'].includes(subParts[0])) {
      return subParts.slice(1).join("/").split(/[?#]/)[0];
    }
    return parts[1].split(/[?#]/)[0];
  }

  return null;
}

/**
 * Получает полный статус открытого доступа из Unpaywall.
 */
export async function getUnpaywallStatus(doi: string): Promise<{ is_oa: boolean, pdf_url: string | null }> {
  const email = "pdf-downloader-convex@yourdomain.com";
  const apiUrl = `https://api.unpaywall.org/v2/${doi}?email=${email}`;

  try {
    console.log(`Checking Unpaywall for DOI: ${doi}...`);
    const response = await fetch(apiUrl);
    if (!response.ok) return { is_oa: false, pdf_url: null };

    const data = await response.json();

    return {
      is_oa: !!data.is_oa,
      pdf_url: data.best_oa_location?.url_for_pdf || null
    };
  } catch (e) {
    console.error("Unpaywall API error:", e);
    return { is_oa: false, pdf_url: null };
  }
}

/**
 * Проверяет наличие открытой версии статьи в Unpaywall (устаревший метод).
 */
export async function getUnpaywallPdfUrl(doi: string): Promise<string | null> {
  const status = await getUnpaywallStatus(doi);
  return status.pdf_url;
}
