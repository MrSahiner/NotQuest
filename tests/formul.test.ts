// Formül düzeltme: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { formulDuz, formulDuzDerin } from "../lib/formul.ts";

test("ekran görüntüsündeki örnekler düz metne döner", () => {
  assert.equal(formulDuz("Seçilim baskısı uyum gücü ($W$) düzeyinde"), "Seçilim baskısı uyum gücü (W) düzeyinde");
  assert.equal(formulDuz("Seçilim katsayısı $S = 1 - W$ şeklinde"), "Seçilim katsayısı S = 1 - W şeklinde");
  assert.equal(
    formulDuz("genotip $A$ için $W = 1$ iken, genotip $a$ için $W = 0.75$ ise, $S = 1 - 0.75 = 0.25$ olur"),
    "genotip A için W = 1 iken, genotip a için W = 0.75 ise, S = 1 - 0.75 = 0.25 olur",
  );
});

test("üs, alt simge, kesir, kök ve semboller", () => {
  assert.equal(formulDuz("$x^2 + y^{2} = r^2$"), "x² + y² = r²");
  assert.equal(formulDuz("$H_2O$ ve $CO_2$"), "H₂O ve CO₂");
  assert.equal(formulDuz("$\\frac{a+b}{2}$"), "(a+b)/2");
  assert.equal(formulDuz("$\\frac{1}{2} mv^2$"), "1/2 mv²");
  assert.equal(formulDuz("$\\sqrt{x}$ ve $\\sqrt[3]{8} = 2$"), "√x ve ∛8 = 2");
  assert.equal(formulDuz("$\\Delta G \\leq 0$, $\\alpha \\times \\beta$"), "ΔG ≤ 0, α × β");
  assert.equal(formulDuz("$e^{-\\lambda t}$"), "e^(-λt)");
  assert.equal(formulDuz("$V_{max}$"), "Vₘₐₓ");
  assert.equal(formulDuz("$\\text{hız} = \\frac{\\text{yol}}{\\text{zaman}}$"), "hız = yol/zaman");
  assert.equal(formulDuz("$$E = mc^2$$"), "E = mc²");
  assert.equal(formulDuz("\\(a \\neq b\\) ve \\[x \\to \\infty\\]"), "a ≠ b ve x → ∞");
  assert.equal(formulDuz("$\\log_2 n$"), "log₂ n");
});

test("para birimi ve tek dolar dokunulmadan kalır", () => {
  for (const t of ["fiyat 100$ ve 200$ arası", "$5 ile $10 arası", "maliyet $ cinsinden", "değer 5$'dır"]) {
    assert.equal(formulDuz(t), t);
  }
});

test("json içindeki bütün metinler çevrilir", () => {
  const q = formulDuzDerin({ soru: "$S$ nedir?", secenekler: ["$1 - W$", "$W$"], dogru: 0 });
  assert.deepEqual(q, { soru: "S nedir?", secenekler: ["1 - W", "W"], dogru: 0 });
});
