// PDF'in metnini tarayıcıda çıkarıyoruz: dosyanın kendisi sunucuya gitmiyor,
// sadece metni gidiyor. Hem hızlı hem de hocanın slaytı hiçbir yere yüklenmiyor.

/** Her sayfanın metnini sırayla döner. */
export async function extractPdfText(
  file: File,
  onPage?: (done: number, total: number) => void,
): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist");
  // worker public/ klasöründen geliyor (pdfjs-dist sürümüyle aynı dosya)
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data });
  const doc = await task.promise;
  const pageTexts: string[] = [];

  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    let line = "";
    for (const item of content.items) {
      if (!("str" in item)) continue;
      line += item.str + (item.hasEOL ? "\n" : " ");
    }
    pageTexts.push(line);
    onPage?.(i, doc.numPages);
  }

  await task.destroy();
  return pageTexts;
}
