// Tema: "koyu" (atari gecesi) ya da "acik" (atari gündüzü). Seçim bu cihazda saklanır;
// seçilmemişse telefonun ayarı izlenir (globals.css'teki prefers-color-scheme kuralı).

export type Tema = "acik" | "koyu";

export const TEMA_KEY = "nq-tema";
export const TEMA_EVENT = "nq-tema";
export const TEMA_RENGI: Record<Tema, string> = { koyu: "#0d0e1a", acik: "#f2eee3" }; // tarayıcı çubuğu

/** <head>'de, sayfa boyanmadan önce çalışır: kayıtlı seçimi uygular, tarayıcı çubuğunun rengini eşler
 *  (Next sonradan theme-color etiketi eklerse onu da). */
export const TEMA_SCRIPT = `(function(){try{var d=document.documentElement,t=localStorage.getItem("${TEMA_KEY}");if(t==="acik"||t==="koyu")d.setAttribute("data-theme",t);var r=${JSON.stringify(TEMA_RENGI)};var s=function(){var e=d.getAttribute("data-theme")||(matchMedia("(prefers-color-scheme: light)").matches?"acik":"koyu");document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.setAttribute("content",r[e])})};document.addEventListener("DOMContentLoaded",function(){s();new MutationObserver(s).observe(document.head,{childList:true})})}catch(e){}})()`;
