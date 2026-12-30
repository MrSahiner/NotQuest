// Yapay zeka formülleri bazen LaTeX ile yazıyor ($S = 1 - W$, \frac{a}{b}). Uygulama LaTeX çizmediği için
// bunlar ekranda ham kalıyordu. Burada okunur düz metne çevrilir: S = 1 - W, a/b, x², H₂O, α, ≤.

const SEMBOL: Record<string, string> = {
  times: "×", cdot: "·", div: "÷", pm: "±", mp: "∓", ast: "*", star: "⋆",
  leq: "≤", le: "≤", geq: "≥", ge: "≥", neq: "≠", ne: "≠", approx: "≈", equiv: "≡", sim: "∼", simeq: "≃",
  cong: "≅", propto: "∝", ll: "≪", gg: "≫", infty: "∞",
  to: "→", rightarrow: "→", Rightarrow: "⇒", longrightarrow: "→", Longrightarrow: "⇒", implies: "⇒",
  leftarrow: "←", Leftarrow: "⇐", gets: "←", leftrightarrow: "↔", Leftrightarrow: "⇔", iff: "⇔",
  rightleftharpoons: "⇌", uparrow: "↑", downarrow: "↓", mapsto: "↦",
  in: "∈", notin: "∉", ni: "∋", subset: "⊂", subseteq: "⊆", supset: "⊃", supseteq: "⊇", cup: "∪", cap: "∩",
  emptyset: "∅", varnothing: "∅", forall: "∀", exists: "∃", neg: "¬", lnot: "¬", land: "∧", wedge: "∧",
  lor: "∨", vee: "∨", oplus: "⊕", otimes: "⊗", setminus: "∖",
  sum: "Σ", prod: "Π", int: "∫", oint: "∮", partial: "∂", nabla: "∇", sqrt: "√",
  degree: "°", circ: "°", prime: "′", angle: "∠", perp: "⊥", parallel: "∥", triangle: "△",
  ldots: "…", cdots: "⋯", dots: "…", vdots: "⋮", therefore: "∴", because: "∵",
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ", eta: "η",
  theta: "θ", vartheta: "θ", iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π",
  rho: "ρ", sigma: "σ", tau: "τ", upsilon: "υ", phi: "φ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
  Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Upsilon: "Υ", Phi: "Φ",
  Psi: "Ψ", Omega: "Ω",
  quad: " ", qquad: " ", ",": " ", ";": " ", ":": " ", "!": "", " ": " ", "\\": " ",
  "%": "%", $: "$", "&": "&", "#": "#", _: "_", "{": "{", "}": "}", "|": "‖",
};
// içeriği olduğu gibi yazılan komutlar
const YAZI = new Set(["text", "textrm", "textbf", "textit", "mathrm", "mathbf", "mathit", "mathsf", "mathtt",
  "operatorname", "boldsymbol", "bm", "mbox", "overline", "underline", "vec", "hat", "bar", "tilde", "dot"]);
// iki yanına boşluk konan işlem ve ilişki sembolleri
const ISLEM = new Set(["times", "cdot", "div", "pm", "mp", "leq", "le", "geq", "ge", "neq", "ne", "approx", "equiv",
  "sim", "simeq", "cong", "propto", "ll", "gg", "to", "rightarrow", "Rightarrow", "longrightarrow", "Longrightarrow",
  "implies", "leftarrow", "Leftarrow", "gets", "leftrightarrow", "Leftrightarrow", "iff", "rightleftharpoons",
  "mapsto", "in", "notin", "ni", "subset", "subseteq", "supset", "supseteq", "cup", "cap", "land", "wedge", "lor",
  "vee", "oplus", "otimes", "setminus"]);
const ATLA = new Set(["left", "right", "big", "Big", "bigg", "Bigg", "displaystyle", "textstyle", "limits", "nolimits"]);

const UST: Record<string, string> = {
  0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹",
  "+": "⁺", "-": "⁻", "−": "⁻", "=": "⁼", "(": "⁽", ")": "⁾", n: "ⁿ", i: "ⁱ", x: "ˣ", "°": "°", "′": "′",
};
const ALT: Record<string, string> = {
  0: "₀", 1: "₁", 2: "₂", 3: "₃", 4: "₄", 5: "₅", 6: "₆", 7: "₇", 8: "₈", 9: "₉",
  "+": "₊", "-": "₋", "−": "₋", "=": "₌", "(": "₍", ")": "₎",
  a: "ₐ", e: "ₑ", o: "ₒ", x: "ₓ", h: "ₕ", k: "ₖ", l: "ₗ", m: "ₘ", n: "ₙ", p: "ₚ", s: "ₛ", t: "ₜ", i: "ᵢ", j: "ⱼ", r: "ᵣ", u: "ᵤ", v: "ᵥ",
};

/** Hepsi küçük harf karşılığı olan karakterlerse çevirir, değilse işaretle bırakır: x^(n+1), V_max. */
function kucuk(s: string, tablo: Record<string, string>, isaret: string): string {
  if (s && [...s].every((c) => tablo[c])) return [...s].map((c) => tablo[c]).join("");
  return /^[\p{L}\p{N}.]+$/u.test(s) ? isaret + s : `${isaret}(${s})`;
}

const sar = (s: string) => (/^[\p{L}\p{N}.,′²³]+$/u.test(s) ? s : `(${s})`);

/** LaTeX matematik içeriğini düz metne çevirir. */
export function latexDuz(m: string): string {
  let i = 0;
  // {...} grubu ya da tek karakter/komut
  const arguman = (): string => {
    while (m[i] === " ") i++;
    if (m[i] === "{") {
      let derinlik = 0;
      const bas = ++i;
      for (; i < m.length; i++) {
        if (m[i] === "\\") i++;
        else if (m[i] === "{") derinlik++;
        else if (m[i] === "}" && derinlik-- === 0) break;
      }
      return latexDuz(m.slice(bas, i++));
    }
    if (m[i] === "\\") {
      const k = m.slice(i).match(/^\\([a-zA-Z]+|.)/)?.[0] ?? "\\";
      i += k.length;
      return latexDuz(k);
    }
    return m[i++] ?? "";
  };
  let out = "";
  while (i < m.length) {
    const c = m[i];
    if (c === "\\") {
      const ad = m.slice(i + 1).match(/^([a-zA-Z]+|.)/)?.[1] ?? "";
      i += 1 + ad.length;
      // LaTeX'te harfli komuttan sonraki boşluk ayraçtır, yazılmaz: \Delta G → ΔG
      if (/^[a-zA-Z]+$/.test(ad)) while (m[i] === " ") i++;
      if (ad === "frac" || ad === "dfrac" || ad === "tfrac") {
        const pay = arguman();
        out += `${sar(pay)}/${sar(arguman())}`;
      } else if (ad === "sqrt") {
        let kok = "";
        if (m[i] === "[") {
          const son = m.indexOf("]", i);
          kok = m.slice(i + 1, son < 0 ? m.length : son);
          i = son < 0 ? m.length : son + 1;
        }
        out += (kok === "3" ? "∛" : kok === "4" ? "∜" : kok ? kucuk(kok, UST, "^") + "√" : "√") + sar(arguman());
      } else if (YAZI.has(ad)) out += arguman();
      else if (ATLA.has(ad)) continue;
      else if (ISLEM.has(ad)) out += ` ${SEMBOL[ad]} `;
      else if (ad in SEMBOL) out += SEMBOL[ad];
      else out += ad; // \log, \sin, \max gibi: adı yazılır
    } else if (c === "^" || c === "_") {
      i++;
      out += kucuk(arguman(), c === "^" ? UST : ALT, c);
    } else if (c === "{" || c === "}") i++;
    else if (c === "~") {
      out += " ";
      i++;
    } else {
      out += c;
      i++;
    }
  }
  return out.replace(/[ \t]{2,}/g, " ");
}

/**
 * Metindeki $...$, $$...$$, \(...\) ve \[...\] formüllerini düz metne çevirir.
 * Para birimi gibi duran dolarlara dokunmaz: açılıştan sonra ve kapanıştan önce boşluk olmamalı,
 * kapanıştan sonra rakam gelmemeli (pandoc'un kuralı).
 */
export function formulDuz(metin: string): string {
  if (!/[$\\]/.test(metin)) return metin;
  return metin
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, m: string) => latexDuz(m).trim())
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, m: string) => latexDuz(m).trim())
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, m: string) => latexDuz(m).trim())
    .replace(/\$(?=\S)([^$\n]*?\S)\$(?!\d)/g, (_, m: string) => latexDuz(m).trim());
}

/** JSON cevabındaki bütün metinleri çevirir (soru, seçenek, açıklama...). */
export function formulDuzDerin<T>(v: T): T {
  if (typeof v === "string") return formulDuz(v) as T;
  if (Array.isArray(v)) return v.map(formulDuzDerin) as T;
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, formulDuzDerin(x)])) as T;
  }
  return v;
}
