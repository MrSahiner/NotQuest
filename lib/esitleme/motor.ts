"use client";

// Eşitleme motoru: oturumu izler, bekleyenleri gönderir, diğer cihazlardan geleni birleştirir.
// Ekranlar buraya bağlı değil; hata olursa uygulama yerel veriyle sürer.

import type { SupabaseClient, User } from "@supabase/supabase-js";
import { cacheEkle, cacheHepsi } from "../client";
import { dersleriDegistir, dersleriSil, getCourses, icerigiSil } from "../courses";
import { rovanslar, rovanslariDegistir, rovanslariSil } from "../rovans";
import { seriGunleri, seriGunleriniDegistir, seriSil } from "../seri";
import { metinIdleri, metinKaynagi, metinleriSil, putText, yerelMetin } from "../textStore";
import {
  bekleyenler,
  birlestir,
  izlereCevir,
  kayitlaraCevir,
  kimlik,
  parcala,
  temizMetin,
  temizVeri,
  veriyeCevir,
  type Kayit,
  type YerelVeri,
} from "./birlestir";
import { DEGISTI, GUNLUK_KEY, gunlukOku, gunlukSil, gunlukYaz, maskele, yeniGunluk, type Gunluk } from "./gunluk";
import { HESAP_VAR, OTURUM_KEY, supabase } from "./supabase";

export type Durum = {
  asama: "yukleniyor" | "cikis" | "giris" | "dustu" | "baska"; // dustu: oturum kapandı ama cihaz hâlâ hesaba bağlı
  eposta: string;
  cihazHesabi: string; // cihazdaki verinin sahibi (maskeli)
  is: "bos" | "suruyor" | "tamam" | "cevrimdisi" | "hata";
  mesaj: string;
  son: number | null; // son başarılı eşitleme
};

const ILK: Durum = { asama: "yukleniyor", eposta: "", cihazHesabi: "", is: "bos", mesaj: "", son: null };
let durum = ILK;
const dinleyenler = new Set<() => void>();

export const durumOku = () => durum;
export const ilkDurum = () => ILK;
export function durumDinle(cb: () => void) {
  dinleyenler.add(cb);
  return () => void dinleyenler.delete(cb);
}
function ayarla(d: Partial<Durum>) {
  durum = { ...durum, ...d };
  dinleyenler.forEach((f) => f());
}

let kullanici: User | null = null;
let basladi = false;
let savasta = false; // savaş, klasik ve not ekranında gelen değişiklik uygulanmaz
let zamanlayici: ReturnType<typeof setTimeout> | undefined;
let hataSayisi = 0;
let bagliHesap: string | null = null;
let onarildi = false;
let ayriliyor = false; // çıkış ya da hesap silme sürüyor, sayfa birazdan yenilenecek
const metniYok = new Set<string>(); // bu oturumda hesapta da bulunamayan metinler

const DAKIKA = 60_000;
const KILIT = "nq-esitleme";

/** Aynı anda tek sekme eşitlesin; çıkış da eşitlemenin ortasına girmesin. */
function kilitle<T>(fn: () => Promise<T>): Promise<T> {
  return navigator.locks ? (navigator.locks.request(KILIT, fn) as Promise<T>) : fn();
}

// ---- Başlatma ve oturum ----

/** Cihaz bir hesaba bağlıysa açılışta, değilse yalnızca hesap ekranında çağrılır. */
export function baslat() {
  if (!HESAP_VAR || basladi) return;
  basladi = true;
  bagliHesap = gunlukOku()?.hesap ?? null;
  metinKaynagi(metniIndir);

  window.addEventListener(DEGISTI, () => planla(2000));
  window.addEventListener("online", () => planla(0));
  window.addEventListener("offline", () => ayarla({ is: "cevrimdisi" }));
  document.addEventListener("visibilitychange", () => planla(0)); // gizlenirken de: kapanmadan bekleyenler gitsin
  window.addEventListener("storage", (e) => {
    if (e.key !== GUNLUK_KEY && e.key !== null) return;
    // başka sekmede çıkış yapıldı ya da hesap değişti: eski hesabın verisi ekranda kalmasın
    if (!ayriliyor && (gunlukOku()?.hesap ?? null) !== bagliHesap) location.reload();
  });
  setInterval(() => document.visibilityState === "visible" && planla(0), 2 * DAKIKA);
  void oturumAc();
}

async function oturumAc() {
  // Google'dan dönüş: istemci adresi okuyup temizlemeden önce bak
  const donus = location.pathname === "/hesap" && /[?&#](code|error)=/.test(location.search + location.hash);
  try {
    const sb = await supabase();
    sb.auth.onAuthStateChange((olay, oturum) => {
      // Supabase bu işlevin içinde kendi çağrılarının beklenmesini istemiyor
      if (olay === "SIGNED_OUT" || (oturum && oturum.user.id !== kullanici?.id)) setTimeout(() => degerlendir(oturum?.user ?? null), 0);
    });
    const { data, error } = await sb.auth.getSession();
    // oturum var ama yenilenemedi (çevrimdışı ya da sunucu kapalı): çıkış yapılmış sayma
    if (!data.session && error && error.name === "AuthRetryableFetchError") return baglantiYok();
    degerlendir(data.session?.user ?? null);
    if (donus && !data.session) {
      history.replaceState(history.state, "", "/hesap");
      ayarla({ is: "hata", mesaj: "giriş tamamlanmadı. bir daha dene." });
    }
  } catch {
    baglantiYok();
  }
}

function baglantiYok() {
  const g = gunlukOku();
  ayarla({ asama: g ? "giris" : "cikis", eposta: g?.eposta ?? "", ...hataDurumu() });
  if (g) setTimeout(oturumAcTekrar, DAKIKA);
}
function oturumAcTekrar() {
  if (!kullanici) void oturumAc();
}

function degerlendir(u: User | null) {
  if (ayriliyor) return;
  kullanici = u;
  const g = gunlukOku();
  if (!u) return ayarla({ asama: g ? "dustu" : "cikis", eposta: "", cihazHesabi: g?.eposta ?? "", is: "bos" });
  if (g && g.hesap !== u.id) return ayarla({ asama: "baska", eposta: u.email ?? "", cihazHesabi: g.eposta, is: "bos" });
  if (!g && !bagla(u)) return;
  ayarla({ asama: "giris", eposta: u.email ?? "", cihazHesabi: maskele(u.email ?? "") });
  planla(0);
}

/** Cihazı hesaba bağlar. Günlük boş olduğu için cihazdaki her şey ilk eşitlemede gönderilir. */
function bagla(u: User): boolean {
  try {
    bagliHesap = u.id;
    gunlukYaz(yeniGunluk(u.id, u.email ?? ""));
    return true;
  } catch {
    bagliHesap = null;
    ayarla({ asama: "giris", eposta: u.email ?? "", is: "hata", mesaj: "cihazın deposu dolu, eşitleme başlayamadı." });
    return false;
  }
}

/** Hangi ekranda olduğumuz: savaş biter bitmez bekleyen değişiklikler alınır. */
export function ekranDegisti(yol: string) {
  const yeni = /^\/(savas|klasik|not)(\/|$)/.test(yol);
  if (savasta && !yeni) planla(0);
  savasta = yeni;
}

export async function googleIleGir() {
  try {
    const sb = await supabase();
    const { error } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/hesap`, queryParams: { prompt: "select_account" } },
    });
    if (error) throw error;
  } catch {
    ayarla({ is: "hata", mesaj: "giriş sayfası açılamadı. bağlantını kontrol edip bir daha dene." });
  }
}

// ---- Eşitleme ----

export function planla(ms: number) {
  if (!kullanici || durum.asama !== "giris") return;
  clearTimeout(zamanlayici);
  zamanlayici = setTimeout(() => void esitle(), ms);
}

function hataDurumu(e?: unknown): Partial<Durum> {
  const metin = e instanceof Error || (e && typeof e === "object" && "message" in e) ? String((e as Error).message) : "";
  if (!navigator.onLine) return { is: "cevrimdisi", mesaj: "" };
  if (metin.includes("depo_dolu")) return { is: "hata", mesaj: "hesabındaki alan doldu. kullanmadığın dersleri silince eşitleme sürer." };
  if ((e as Error)?.name === "QuotaExceededError") return { is: "hata", mesaj: "bu cihazın deposu dolu, gelen dersler kaydedilemedi." };
  return { is: "hata", mesaj: "hesap sunucusuna ulaşılamadı. derslerin cihazında, bağlantı gelince eşitlenecek." };
}

/** Gönderir ve alır. Başarılıysa true. */
export async function esitle(): Promise<boolean> {
  const u = kullanici;
  if (!u || durum.asama !== "giris") return false;
  clearTimeout(zamanlayici);
  if (!navigator.onLine) {
    ayarla({ is: "cevrimdisi", mesaj: "" });
    return false;
  }
  ayarla({ is: "suruyor", mesaj: "" });
  try {
    const sb = await supabase();
    const alanDolu = await kilitle(() => tur(sb, u.id));
    hataSayisi = 0;
    ayarla(alanDolu ? hataDurumu(new Error("depo_dolu")) : { is: "tamam", mesaj: "", son: Date.now() });
    // eşitlerken olan değişiklik DEGISTI ile zaten yeni tur planladı
    return !alanDolu;
  } catch (e) {
    ayarla(hataDurumu(e));
    planla(Math.min(15 * DAKIKA, 15_000 * 2 ** hataSayisi++));
    return false;
  }
}

/** Beklerken çıkış yapılmış ya da hesap değişmiş olabilir: her adımda günlük yeniden okunur. */
function gunlugum(uid: string): Gunluk {
  const g = gunlukOku();
  if (!g || g.hesap !== uid) throw new Error("hesap değişti");
  return g;
}

function yerelVeri(): YerelVeri {
  return { dersler: getCourses(), ...seriGunleri(), rovanslar: rovanslar(), icerikler: cacheHepsi() };
}

const SUTUNLAR = "tur,anahtar,ust,veri,guncel,silindi,sira";
type Satir = Kayit & { sira: number };

async function tur(sb: SupabaseClient, uid: string): Promise<boolean> {
  onar(uid);
  if (!savasta) {
    const g = gunlugum(uid);
    const gelen: Satir[] = [];
    let imlec = g.imlec;
    for (;;) {
      const { data, error } = await sb
        .from("kayitlar")
        .select(SUTUNLAR)
        .eq("user_id", uid)
        .gt("sira", imlec)
        .neq("cihaz", g.cihaz)
        .order("sira")
        .limit(200)
        .overrideTypes<Satir[], { merge: false }>();
      if (error) throw error;
      gelen.push(...data);
      if (data.length < 200) break;
      imlec = data[data.length - 1].sira;
    }
    // savaş bu sırada başladıysa gelenler bırakılır, sonraki turda yeniden istenir
    if (!savasta) uygula(uid, gelen, gelen.at(-1)?.sira);
  }
  const alanDolu = await metinleriGonder(sb, uid);
  await kayitlariGonder(sb, uid);
  await eksikMetinleriIndir(uid);
  return alanDolu;
}

/** Cihazın ders listesi günlüğe göre eksikse (tarayıcı depoyu silmiş olabilir) hesaptan baştan alınır. */
function onar(uid: string) {
  const g = gunlugum(uid);
  if (onarildi || !g.imlec) return;
  onarildi = true;
  const dersler = new Set(getCourses().map((c) => kimlik("ders", c.id)));
  const eksik = Object.entries(g.izler).some(([id, iz]) => id.startsWith("ders|") && !iz.s && !iz.b && !dersler.has(id));
  if (eksik) gunlukYaz({ ...g, imlec: 0, cihaz: crypto.randomUUID() });
}

/** Gelen kayıtları yerel veriyle birleştirip yazar. Arada bekleme yok: kullanıcı yarım hal görmez. */
function uygula(uid: string, gelen: Kayit[], imlec?: number) {
  const g = gunlugum(uid);
  const { kayitlar, olenler } = birlestir(kayitlaraCevir(yerelVeri(), g.izler), gelen);
  if (gelen.length) {
    const y = veriyeCevir(kayitlar);
    dersleriDegistir(y.dersler);
    rovanslariDegistir(y.rovanslar);
    seriGunleriniDegistir(y.gunler, y.zorGunler);
    const yeniIcerik = gelen.filter((k) => k.tur === "icerik" && !k.silindi && kayitlar.get(kimlik(k.tur, k.anahtar))?.veri === k.veri);
    cacheEkle(Object.fromEntries(yeniIcerik.map((k) => [k.anahtar, k.veri])));
    icerigiSil([...olenler]);
  }
  // en son: depolama dolup yukarısı hata verirse aynı kayıtlar sonraki turda yeniden istenir
  gunlukYaz({ ...g, izler: izlereCevir(kayitlar), imlec: imlec ?? g.imlec, metinler: g.metinler.filter((id) => !olenler.has(id)) });
}

async function kayitlariGonder(sb: SupabaseClient, uid: string) {
  const g = gunlugum(uid);
  const liste = bekleyenler(birlestir(kayitlaraCevir(yerelVeri(), g.izler), []).kayitlar).map((k) => ({
    satir: { tur: k.tur, anahtar: k.anahtar, ust: k.ust, veri: temizVeri(k.veri), guncel: k.guncel, silindi: k.silindi, cihaz: g.cihaz },
    boy: JSON.stringify(k.veri ?? null).length,
  }));
  // sunucunun sınırından büyük kayıt (beklenmiyor) diğerlerini engellemesin
  for (const parca of parcala(liste.filter((x) => x.boy < 80_000), (x) => x.boy + 150)) {
    const satirlar = parca.map((x) => x.satir);
    const { data, error } = await sb.from("kayitlar").upsert(satirlar, { onConflict: "user_id,tur,anahtar" }).select("tur,anahtar");
    if (error) throw error;

    const son = gunlugum(uid);
    for (const s of satirlar) {
      const id = kimlik(s.tur, s.anahtar);
      const iz = son.izler[id];
      if (iz && iz.g !== s.guncel) continue; // gönderilirken yeniden değişti, bir daha gidecek
      son.izler[id] = { g: s.guncel, ...(s.silindi && { s: 1 as const }) };
    }
    gunlukYaz(son);

    // Sunucunun atladıkları: orada daha yenisi var. Kümelerde atlanması zaten "var" demek.
    const yazilan = new Set(data.map((d) => kimlik(d.tur, d.anahtar)));
    const atlanan = satirlar.filter((s) => !yazilan.has(kimlik(s.tur, s.anahtar)) && !["boss", "gun", "zor"].includes(s.tur));
    if (atlanan.length && !savasta) {
      const { data: guncel, error: hata } = await sb
        .from("kayitlar")
        .select(SUTUNLAR)
        .eq("user_id", uid)
        .in("anahtar", [...new Set(atlanan.map((s) => s.anahtar))])
        .overrideTypes<Satir[], { merge: false }>();
      if (hata) throw hata;
      if (!savasta) uygula(uid, guncel);
    }
  }
}

// ---- Slayt metinleri ----

const metinliBolumler = () => getCourses().flatMap((c) => c.bolumler.filter((b) => b.metin).map((b) => b.id));

/** Hesapta olmayan metinleri gönderir. Hesabın alanı dolduysa true; dersler yine de eşitlenir. */
async function metinleriGonder(sb: SupabaseClient, uid: string): Promise<boolean> {
  const bilinen = new Set(gunlugum(uid).metinler);
  for (const id of metinliBolumler()) {
    if (bilinen.has(id)) continue;
    const metin = await yerelMetin(id);
    if (!metin) continue;
    const { error } = await sb
      .from("metinler")
      .upsert({ bolum_id: id, metin: temizMetin(metin) }, { onConflict: "user_id,bolum_id", ignoreDuplicates: true });
    if (error?.message.includes("depo_dolu")) return true;
    if (error) throw error;
    metinVar(uid, id);
  }
  return false;
}

function metinVar(uid: string, id: string) {
  const g = gunlugum(uid);
  if (!g.metinler.includes(id)) gunlukYaz({ ...g, metinler: [...g.metinler, id] });
}

/** Çevrimdışıyken de oynanabilsin diye eksik metinler önceden iner. */
async function eksikMetinleriIndir(uid: string) {
  const yerelde = new Set(await metinIdleri());
  for (const id of metinliBolumler()) {
    if (yerelde.has(id) || metniYok.has(id)) continue;
    gunlugum(uid);
    await metniIndir(id);
  }
}

async function metniIndir(id: string): Promise<string | null> {
  const u = kullanici;
  if (!u || gunlukOku()?.hesap !== u.id) return null;
  const sb = await supabase();
  const { data, error } = await sb.from("metinler").select("metin").eq("user_id", u.id).eq("bolum_id", id).maybeSingle<{ metin: string }>();
  if (error) throw error;
  if (gunlukOku()?.hesap !== u.id) return null; // indirirken çıkış yapıldı
  if (!data) {
    metniYok.add(id);
    return null;
  }
  await putText(id, data.metin);
  metinVar(u.id, id);
  return data.metin;
}

// ---- Çıkış ve silme ----

/** Hesaba henüz gitmemiş değişiklik sayısı (kayıtlar ve bu cihazda duran slayt metinleri). */
export async function bekleyenSayisi(): Promise<number> {
  const g = gunlukOku();
  if (!g) return 0;
  const bilinen = new Set(g.metinler);
  const kayit = bekleyenler(birlestir(kayitlaraCevir(yerelVeri(), g.izler), []).kayitlar).length;
  const yerelde = new Set(await metinIdleri().catch(() => []));
  return kayit + metinliBolumler().filter((id) => !bilinen.has(id) && yerelde.has(id)).length;
}

async function cihaziTemizle() {
  gunlukSil();
  dersleriSil();
  rovanslariSil();
  seriSil();
  Object.keys(localStorage)
    .filter((k) => k.startsWith("nq-c:"))
    .forEach((k) => localStorage.removeItem(k));
  await metinleriSil();
}

async function oturumuKapat() {
  try {
    await (await supabase()).auth.signOut({ scope: "local" });
  } catch {
    // çevrimdışı: aşağıda cihazdaki oturum yine de silinir
  }
  Object.keys(localStorage)
    .filter((k) => k.startsWith(OTURUM_KEY))
    .forEach((k) => localStorage.removeItem(k));
}

/** Next gizlediği sayfaların durumunu saklıyor; tam yenileme eski hesabın ekranlarını da siler. */
const yenile = () => location.replace("/hesap");

/** Çıkış: hesabın verisi cihazdan silinir. Önce esitle() çağrılmalı; gönderilemeyen değişiklik kaybolur. */
export async function cikisYap() {
  ayriliyor = true;
  // Önce oturum: veri önce silinseydi, yenilenen başka bir sekme açık oturumla cihazı hesaba yeniden bağlardı.
  await oturumuKapat();
  await kilitle(cihaziTemizle);
  yenile();
}

/** Başka hesapla girildiğinde vazgeçme: oturum kapanır, cihazdaki veri eski hesabında kalır. */
export async function girisiGeriAl() {
  ayriliyor = true;
  await oturumuKapat();
  yenile();
}

/** Başka hesapla girildiğinde: cihazdaki kopya silinir ya da (taşı) dersler bu hesaba eklenir. */
export async function cihaziDevral(tasi: boolean) {
  const u = kullanici;
  if (!u) return;
  bagliHesap = u.id;
  await kilitle(async () => {
    if (!tasi) await cihaziTemizle();
    gunlukYaz(yeniGunluk(u.id, u.email ?? ""));
  });
  yenile();
}

/** Hesabı ve sunucudaki her şeyi siler; yetki kontrolü veritabanında. */
export async function hesabiSil(cihazdaKalsin: boolean): Promise<boolean> {
  try {
    const sb = await supabase();
    await kilitle(async () => {
      const { error } = await sb.rpc("hesabimi_sil");
      if (error) throw error;
      ayriliyor = true;
      await oturumuKapat();
      if (cihazdaKalsin) gunlukSil();
      else await cihaziTemizle();
    });
  } catch {
    if (!ayriliyor) return false; // hesap silindikten sonraki bir hata "silinemedi" diye gösterilmesin
  }
  yenile();
  return true;
}
