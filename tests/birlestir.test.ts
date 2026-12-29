// Birleştirme kuralları: npm test (Node 22.18+; ek paket gerekmez)
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bekleyenler,
  birlestir,
  izlereCevir,
  kayitlaraCevir,
  kimlik,
  parcala,
  temizVeri,
  veriyeCevir,
  yeniZaman,
  type Izler,
  type Kayit,
  type Tur,
  type YerelVeri,
} from "../lib/esitleme/birlestir.ts";

const bolum = (id: string, hafta: number) => ({
  id, hafta, baslik: `b-${id}`, sayfalar: "1–9", ozet: "", konular: ["k"], canavar: "c", dosya: "d", metin: true,
});
const ders = (id: string, ek: object = {}) => ({
  id, ders: `ders ${id}`, ozet: "", bolumler: [bolum(`${id}1`, 1)], vize: [], temiz: [] as string[], tarih: "2026-12-01T10:00:00.000Z", ...ek,
});
const veri = (ek: Partial<YerelVeri> = {}): YerelVeri => ({ dersler: [], gunler: [], zorGunler: [], rovanslar: {}, icerikler: {}, ...ek });
const rovans = (tarih: string) => ({ sorular: [], zorluk: "orta", tarih });
const T = Date.parse("2026-12-01T10:00:00.000Z");

/** Bir cihaz: verisi ve günlüğü. Küçük sahte sunucuyla sırayla eşitlenir. */
class Cihaz {
  y: YerelVeri;
  izler: Izler = {};
  constructor(y: YerelVeri) {
    this.y = y;
  }
  degis(tur: Tur, anahtar: string, g: number, silindi = false) {
    this.izler[kimlik(tur, anahtar)] = { g, b: 1, ...(silindi && { s: 1 as const }) };
  }
  esitle(sunucu: Map<string, Kayit>) {
    const b = birlestir(kayitlaraCevir(this.y, this.izler), [...sunucu.values()]);
    for (const k of bekleyenler(b.kayitlar)) {
      sunucu.set(kimlik(k.tur, k.anahtar), { tur: k.tur, anahtar: k.anahtar, ust: k.ust, veri: k.veri, guncel: k.guncel, silindi: k.silindi });
      k.bekliyor = false;
    }
    this.y = veriyeCevir(b.kayitlar);
    this.izler = izlereCevir(b.kayitlar);
    return b;
  }
}
const adlar = (c: Cihaz) => c.y.dersler.map((d) => d.id).sort();

test("çevirip geri çevirince veri aynı kalır", () => {
  const y = veri({
    dersler: [ders("a", { vize: [1], temiz: ["a1", "vize"] })],
    gunler: ["2026-12-01"], zorGunler: ["2026-12-01"],
    rovanslar: { "a:final": rovans("2026-12-02T00:00:00.000Z") },
    icerikler: { "soru:a1:zor": [1], "not:a1:ozet": "n", "soru:a:vize:1:orta": [2] },
  });
  assert.deepEqual(veriyeCevir(kayitlaraCevir(y, {})), y);
});

test("ilk giriş: iki cihazın dersleri birleşir, hiçbiri kaybolmaz", () => {
  const s = new Map<string, Kayit>();
  const pc = new Cihaz(veri({ dersler: [ders("a"), ders("b")], gunler: ["2026-12-01"] }));
  const tel = new Cihaz(veri({ dersler: [ders("c")], gunler: ["2026-12-02"] }));
  pc.esitle(s); tel.esitle(s); pc.esitle(s);
  assert.deepEqual(adlar(pc), ["a", "b", "c"]);
  assert.deepEqual(adlar(tel), ["a", "b", "c"]);
  assert.deepEqual(pc.y.gunler, ["2026-12-01", "2026-12-02"]);
  assert.equal(pc.y.dersler.flatMap((d) => d.bolumler).length, 3);
});

test("silinen ders diğer cihazdan geri gelmez, orada daha yeni değişiklik olsa bile", () => {
  const s = new Map<string, Kayit>();
  const pc = new Cihaz(veri({ dersler: [ders("a"), ders("b")] }));
  const tel = new Cihaz(veri());
  pc.esitle(s); tel.esitle(s);
  pc.y.dersler = pc.y.dersler.filter((d) => d.id !== "a");
  pc.degis("ders", "a", T + 10, true);
  tel.y.dersler.find((d) => d.id === "a")!.bolumler.push(bolum("a2", 2));
  tel.degis("ders", "a", T + 99);
  tel.degis("bolum", "a2", T + 99);
  pc.esitle(s);
  const b = tel.esitle(s);
  pc.esitle(s);
  assert.deepEqual(adlar(tel), ["b"]);
  assert.deepEqual(adlar(pc), ["b"]);
  assert.ok(b.olenler.has("a1") && b.olenler.has("a2"), "alttaki bölümlerin metni de temizlenir");
});

test("bekleyen silme, sunucudaki canlı kayda yenilmez", () => {
  const y = kayitlaraCevir(veri(), { "bolum|a1": { g: 5, b: 1, s: 1 } });
  const { kayitlar } = birlestir(y, [{ tur: "bolum", anahtar: "a1", ust: "a", veri: bolum("a1", 1), guncel: 99, silindi: false }]);
  assert.equal(kayitlar.get("bolum|a1")!.silindi, true);
  assert.equal(bekleyenler(kayitlar).length, 1);
});

test("yenilen boss'lar ve günler kümelerin birleşimi", () => {
  const s = new Map<string, Kayit>();
  const pc = new Cihaz(veri({ dersler: [ders("a", { temiz: ["a1"] })] }));
  const tel = new Cihaz(veri());
  pc.esitle(s); tel.esitle(s);
  pc.y.dersler[0].temiz.push("vize"); pc.degis("boss", "a:vize", T);
  tel.y.dersler[0].temiz.push("final"); tel.degis("boss", "a:final", T);
  pc.esitle(s); tel.esitle(s); pc.esitle(s);
  assert.deepEqual([...pc.y.dersler[0].temiz].sort(), ["a1", "final", "vize"]);
  assert.deepEqual([...tel.y.dersler[0].temiz].sort(), ["a1", "final", "vize"]);
});

test("ders için son güncelleme kazanır; vize seçimi ve yeni hafta birbirini ezmez", () => {
  const s = new Map<string, Kayit>();
  const pc = new Cihaz(veri({ dersler: [ders("a")] }));
  const tel = new Cihaz(veri());
  pc.esitle(s); tel.esitle(s);
  tel.y.dersler[0].vize = [1]; tel.degis("vize", "a", T + 1);
  tel.y.dersler[0].ders = "eski ad"; tel.degis("ders", "a", T + 1);
  pc.y.dersler[0].bolumler.push(bolum("a2", 2)); pc.degis("bolum", "a2", T + 5);
  pc.y.dersler[0].ders = "yeni ad"; pc.degis("ders", "a", T + 5);
  pc.esitle(s); tel.esitle(s); pc.esitle(s);
  for (const c of [pc, tel]) {
    assert.equal(c.y.dersler[0].ders, "yeni ad");
    assert.deepEqual(c.y.dersler[0].vize, [1]);
    assert.deepEqual(c.y.dersler[0].bolumler.map((b) => b.hafta), [1, 2]);
  }
});

test("iki cihaz aynı haftaya farklı slayt yüklerse ikisi de durur", () => {
  const s = new Map<string, Kayit>();
  const pc = new Cihaz(veri({ dersler: [ders("a")] }));
  const tel = new Cihaz(veri());
  pc.esitle(s); tel.esitle(s);
  pc.y.dersler[0].bolumler.push(bolum("x", 2)); pc.degis("bolum", "x", T + 1);
  tel.y.dersler[0].bolumler.push(bolum("y", 2)); tel.degis("bolum", "y", T + 2);
  pc.esitle(s); tel.esitle(s); pc.esitle(s);
  assert.deepEqual(pc.y.dersler[0].bolumler.map((b) => b.id), ["a1", "x", "y"]);
});

test("rövanş: kazanıp silinen dirilmez, sonradan yeniden yenilince yenisi açılır", () => {
  const s = new Map<string, Kayit>();
  const pc = new Cihaz(veri({ dersler: [ders("a")], rovanslar: { "a:vize": rovans("2026-12-02T00:00:00.000Z") } }));
  const tel = new Cihaz(veri());
  pc.esitle(s); tel.esitle(s);
  const t = Date.parse("2026-12-02T00:00:00.000Z");
  tel.y.rovanslar = {}; tel.degis("rovans", "a:vize", t + 10, true);
  tel.esitle(s); pc.esitle(s);
  assert.deepEqual(pc.y.rovanslar, {});
  pc.esitle(s); tel.esitle(s);
  assert.deepEqual(tel.y.rovanslar, {});

  pc.y.rovanslar = { "a:vize": rovans("2026-12-03T00:00:00.000Z") }; pc.degis("rovans", "a:vize", t + 20);
  pc.esitle(s); tel.esitle(s);
  assert.ok(tel.y.rovanslar["a:vize"]);
});

test("rövanş: kazanan cihazda hiç görünmemiş eski rövanş da kapanır", () => {
  const s = new Map<string, Kayit>([
    ["ders|a", { tur: "ders", anahtar: "a", ust: null, veri: { ders: "a", ozet: "", tarih: "" }, guncel: 1, silindi: false }],
    ["rovans|a:final", { tur: "rovans", anahtar: "a:final", ust: "a", veri: rovans(""), guncel: 50, silindi: false }],
  ]);
  const tel = new Cihaz(veri());
  tel.degis("rovans", "a:final", 60, true);
  tel.esitle(s);
  assert.deepEqual(tel.y.rovanslar, {});
  assert.equal(s.get("rovans|a:final")!.silindi, true);
});

test("bekleyen değişiklik yoksa sunucudaki geçerlidir; bekleyen eskiyse yenilir", () => {
  const uzak: Kayit = { tur: "icerik", anahtar: "not:a1:ozet", ust: "a1", veri: "sunucu", guncel: 10, silindi: false };
  const yerel = (iz: Izler) => kayitlaraCevir(veri({ dersler: [ders("a")], icerikler: { "not:a1:ozet": "yerel" } }), iz);
  const sonuc = (iz: Izler) => birlestir(yerel(iz), [uzak]).kayitlar.get("icerik|not:a1:ozet")!.veri;
  assert.equal(sonuc({ "icerik|not:a1:ozet": { g: 99 } }), "sunucu");
  assert.equal(sonuc({ "icerik|not:a1:ozet": { g: 5, b: 1 } }), "sunucu");
  assert.equal(sonuc({ "icerik|not:a1:ozet": { g: 20, b: 1 } }), "yerel");
});

test("sahibi silinmiş eski soru ve rövanşlar hesaba taşınmaz", () => {
  const k = kayitlaraCevir(veri({ dersler: [ders("a")], icerikler: { "soru:yok:kolay": [], "soru:a1:kolay": [] }, rovanslar: { "yok:vize": rovans("") } }), {});
  assert.ok(k.has("icerik|soru:a1:kolay"));
  assert.ok(!k.has("icerik|soru:yok:kolay") && !k.has("rovans|yok:vize"));
});

test("aynı geleni iki kez uygulamak sonucu değiştirmez; bilinmeyen tür atlanır", () => {
  const uzak = [...kayitlaraCevir(veri({ dersler: [ders("a", { temiz: ["a1"] })] }), {}).values(), { tur: "gelecek" as Tur, anahtar: "z", ust: null, veri: 1, guncel: 1, silindi: false }];
  const bir = birlestir(new Map(), uzak).kayitlar;
  assert.deepEqual(birlestir(bir, uzak).kayitlar, bir);
  assert.ok(!bir.has("gelecek|z"));
});

test("zaman her değişiklikte ilerler, saat geri kalmış olsa bile", () => {
  assert.equal(yeniZaman(100, 50), 101);
  assert.equal(yeniZaman(undefined, 50), 50);
});

test("parcala: sayı ve boyut sınırı", () => {
  assert.deepEqual(parcala([1, 2, 3], () => 1, 2), [[1, 2], [3]]);
  assert.deepEqual(parcala([9, 9, 1], (n) => n, 10, 10), [[9], [9, 1]]);
});

test("Postgres'in reddettiği karakterler temizlenir, sağlam emoji kalır", () => {
  assert.deepEqual(temizVeri({ a: ["x\u0000y", "\ud83d", "🙂"] }), { a: ["xy", "\ufffd", "🙂"] });
});
