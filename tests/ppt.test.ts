// Eski PowerPoint (.ppt) okuyucu: npm test
// ornek.ppt.gz: python-pptx ile yazılıp LibreOffice ile .ppt'ye çevrilmiş 3 slaytlık sunu (küçük kalsın diye
// önizleme resmi silinip sıkıştırıldı).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { oleMi, pptMetni, PptError } from "../lib/ppt.ts";

const ornek = new Uint8Array(gunzipSync(readFileSync(new URL("./ornekler/ornek.ppt.gz", import.meta.url))));

test("slaytlar sırayla, türkçe harfler bozulmadan okunur", async () => {
  const s = await pptMetni(ornek);
  assert.equal(s.length, 3);
  assert.match(s[0], /^Hücre Biyolojisi: Giriş\nMitokondri ATP üretir\nRibozom protein sentezler/);
  assert.match(s[1], /Serbest kutu: ıİşŞçÇöÖüÜ/);
  assert.match(s[1], /Lizozom\nSindirim/);
  assert.match(s[2], /^Üçüncü slayt\nAlt başlık$/);
});

test("konuşmacı notu slaydın sonuna eklenir", async () => {
  const s = await pptMetni(ornek);
  assert.match(s[0], /\nkonuşmacı notu: Sınavda çıkar: ışık reaksiyonları$/);
  assert.doesNotMatch(s[1], /konuşmacı notu/);
});

test("ilerleme her slaytta bildirilir", async () => {
  const adimlar: string[] = [];
  await pptMetni(ornek, (d, t) => adimlar.push(`${d}/${t}`));
  assert.deepEqual(adimlar, ["1/3", "2/3", "3/3"]);
});

test("ole olmayan ya da bozuk dosya anlaşılır hatayla reddedilir", async () => {
  assert.equal(oleMi(new Uint8Array([0x50, 0x4b, 3, 4])), false);
  await assert.rejects(pptMetni(new Uint8Array(600)), PptError);
  const yarim = ornek.slice(0, 4096);
  await assert.rejects(pptMetni(yarim), PptError);
});
