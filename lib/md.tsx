// Yapay zekanın yazdığı notu gösteren küçük markdown okuyucu.
// Sadece notlarda kullandığımız öğeler: #, ##, ### başlık, - madde, **kalın**, | tablo |, paragraf.
// $...$ formüller düz metne çevrilir (lib/formul.ts).

import type { ReactNode } from "react";
import { formulDuz } from "./formul";

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : part,
  );
}

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());

export function Markdown({ text }: { text: string }) {
  // eski notlarda kalmış LaTeX formüller de düzelsin
  const lines = formulDuz(text).split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trimEnd();
    const t = line.trim();
    if (!t) {
      i++;
      continue;
    }
    if (t.startsWith("# ")) {
      out.push(
        <h2 key={i} className="mt-10 border-b-[3px] border-hlt pb-2 text-2xl font-bold first:mt-0">
          {inline(t.slice(2))}
        </h2>,
      );
      i++;
    } else if (t.startsWith("## ")) {
      out.push(
        <h3 key={i} className="mt-7 text-xl font-bold text-hlt">
          {inline(t.slice(3))}
        </h3>,
      );
      i++;
    } else if (t.startsWith("### ")) {
      out.push(
        <h4 key={i} className="mt-5 text-lg font-bold">
          {inline(t.slice(4))}
        </h4>,
      );
      i++;
    } else if (/^[-*•] /.test(t)) {
      const items: ReactNode[] = [];
      while (i < lines.length && /^\s*[-*•] /.test(lines[i])) {
        const indent = /^\s{2,}/.test(lines[i]);
        items.push(
          <li key={i} className={`leading-relaxed ${indent ? "ml-5 list-[circle]" : ""}`}>
            {inline(lines[i].trim().slice(2))}
          </li>,
        );
        i++;
      }
      out.push(
        <ul key={`u${i}`} className="mt-3 list-disc space-y-1.5 pl-5 marker:text-hlt">
          {items}
        </ul>,
      );
    } else if (t.startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        const r = cells(lines[i]);
        if (!r.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(r);
        i++;
      }
      const [head, ...body] = rows;
      out.push(
        <div key={`t${i}`} className="mt-4 overflow-x-auto">
          <table className="w-full border-[3px] border-line text-left text-sm">
            {head && (
              <thead className="bg-line/60">
                <tr>
                  {head.map((c, j) => (
                    <th key={j} className="px-2 py-1.5 font-bold">
                      {inline(c)}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {body.map((r, k) => (
                <tr key={k} className="border-t-2 border-line align-top">
                  {r.map((c, j) => (
                    <td key={j} className="px-2 py-1.5">
                      {inline(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    } else {
      out.push(
        <p key={i} className="mt-3 leading-relaxed">
          {inline(t)}
        </p>,
      );
      i++;
    }
  }
  return <div className="note">{out}</div>;
}
