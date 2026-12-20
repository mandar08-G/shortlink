// ShortLink docs → ek PDF (diagrams + progress + concepts)
// Chalane ke liye:  node docs/tools/build-pdf.js
// Output:           docs/ShortLink-Project-Guide.pdf
// Kaise kaam karta hai: architecture.html + markdown files ko ek print.html mein jodta hai,
// phir headless Chrome se "Print to PDF" karta hai.

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const DOCS = path.resolve(__dirname, "..");
const ROOT = path.resolve(DOCS, "..");

/* ---------- chhota markdown → HTML converter (sirf humari files ke features) ---------- */
function esc(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
function inline(s) {
  const codes = [];
  s = s.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = esc(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[\s(])_(.+?)_(?=[\s).,]|$)/g, "$1<em>$2</em>");
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[i])}</code>`);
}
function md(src) {
  const L = src.replace(/\r/g, "").split("\n");
  let out = [], i = 0;
  const cells = (row) => row.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
  while (i < L.length) {
    let l = L[i];
    if (/^```/.test(l)) {
      const buf = []; i++;
      while (i < L.length && !/^```/.test(L[i])) buf.push(esc(L[i++]));
      i++; out.push(`<pre><code>${buf.join("\n")}</code></pre>`); continue;
    }
    if (/^#{1,4} /.test(l)) { const n = l.match(/^#+/)[0].length; out.push(`<h${n}>${inline(l.slice(n + 1))}</h${n}>`); i++; continue; }
    if (/^---\s*$/.test(l)) { out.push("<hr>"); i++; continue; }
    if (/^> ?/.test(l)) {
      const buf = [];
      while (i < L.length && /^> ?/.test(L[i])) buf.push(inline(L[i++].replace(/^> ?/, "")));
      out.push(`<blockquote>${buf.join("<br>")}</blockquote>`); continue;
    }
    if (/^\|/.test(l) && i + 1 < L.length && /^\|[\s:-]+\|/.test(L[i + 1])) {
      const head = cells(l); i += 2; const rows = [];
      while (i < L.length && /^\|/.test(L[i])) rows.push(cells(L[i++]));
      out.push(`<table><thead><tr>${head.map((h) => `<th>${inline(h)}</th>`).join("")}</tr></thead><tbody>${
        rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
      continue;
    }
    if (/^\s*([-*]|\d+\.) /.test(l)) {
      const ordered = /^\s*\d+\./.test(l), buf = [];
      while (i < L.length && /^\s*([-*]|\d+\.) /.test(L[i])) {
        let t = L[i++].replace(/^\s*([-*]|\d+\.) /, "");
        t = t.replace(/^\[ \] /, "☐ ").replace(/^\[x\] /i, "☑ ");
        buf.push(`<li>${inline(t)}</li>`);
      }
      out.push(ordered ? `<ol>${buf.join("")}</ol>` : `<ul>${buf.join("")}</ul>`); continue;
    }
    if (!l.trim()) { i++; continue; }
    const buf = [];
    while (i < L.length && L[i].trim() && !/^(#{1,4} |```|> |\||---\s*$|\s*([-*]|\d+\.) )/.test(L[i])) buf.push(inline(L[i++]));
    out.push(`<p>${buf.join("<br>")}</p>`);
  }
  return out.join("\n");
}

/* ---------- print.html banao ---------- */
let html = fs.readFileSync(path.join(DOCS, "architecture.html"), "utf8");
const progress = md(fs.readFileSync(path.join(ROOT, "progress.md"), "utf8"));
const concepts = md(fs.readFileSync(path.join(DOCS, "concepts.md"), "utf8"));

const printCss = `
<style>
  @page { size: A4 landscape; margin: 10mm; }
  html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .wrap { max-width: none; padding: 0 4px; }
  svg.dia { min-width: 0 !important; }
  section, .panel, table, pre, blockquote, .stat, .ph { break-inside: avoid; }
  .pagebreak { break-before: page; }
  .doc { background: #ffffffe6; border: 1px solid #cbd5e1; border-radius: 14px; padding: 18px 26px; margin-top: 10px; }
  .doc h1 { font-size: 24px; margin: 4px 0 8px; }
  .doc h2 { font-size: 18px; margin: 20px 0 8px; padding-bottom: 4px; border-bottom: 2px solid #e2e8f0; break-after: avoid; }
  .doc h3 { font-size: 15px; margin: 14px 0 6px; color: #9a3412; break-after: avoid; }
  .doc h4 { font-size: 13.5px; margin: 10px 0 4px; break-after: avoid; }
  .doc p, .doc li { font-size: 12.5px; }
  .doc ul, .doc ol { margin: 4px 0 8px; padding-left: 22px; }
  .doc table { width: 100%; border-collapse: collapse; margin: 6px 0 12px; font-size: 12px; }
  .doc th { background: #232F3E; color: #fff; text-align: left; padding: 6px 8px; font-weight: 600; }
  .doc td { border-bottom: 1px solid #e2e8f0; padding: 5px 8px; vertical-align: top; }
  .doc tr:nth-child(even) td { background: #f8fafc; }
  .doc code { background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 4px; padding: 0 4px; font-size: 11.5px; }
  .doc pre { background: #0f172a; color: #e2e8f0; border-radius: 8px; padding: 10px 14px; font-size: 11.5px; overflow: hidden; white-space: pre-wrap; }
  .doc pre code { background: none; border: 0; padding: 0; color: inherit; }
  .doc blockquote { margin: 6px 0 10px; padding: 8px 14px; border-left: 4px solid #ED7100; background: #fff7ed; border-radius: 0 8px 8px 0; font-size: 12.5px; }
  .doc hr { border: 0; border-top: 1px dashed #cbd5e1; margin: 16px 0; }
  .toc { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 14px; }
  .toc div { background: #ffffffcc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 14px; font-size: 12.5px; }
  .toc b { display: block; font-size: 13.5px; }
</style>`;

const toc = `
  <div class="toc">
    <div><b>Part A: Diagrams</b>Phase 0 setup · Auto-stop flowchart · Target architecture · CI/CD flow</div>
    <div><b>Part B: Progress</b>Kya hua, credits, server, bug fix, kharcha, next steps</div>
    <div><b>Part C: Concepts</b>Har AWS service, Linux cheez aur tool ka simple explanation</div>
  </div>`;

const extra = `
  <section class="pagebreak"><div class="doc">${progress}</div></section>
  <section class="pagebreak"><div class="doc">${concepts}</div></section>`;

html = html
  .replace("</head>", printCss + "\n</head>")
  .replace(/(<div class="stats">)/, toc + "\n  $1")
  .replace('<section>\n    <h2>1. Ab tak', '<section class="pagebreak">\n    <h2>1. Ab tak')
  .replace("<footer>", extra + "\n  <footer>");

const printFile = path.join(DOCS, "tools", "print.html");
fs.writeFileSync(printFile, html);

/* ---------- headless Chrome/Edge se PDF ---------- */
const browsers = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
];
const exe = browsers.find((b) => fs.existsSync(b));
if (!exe) throw new Error("Chrome/Edge nahi mila");
const pdf = path.join(DOCS, "ShortLink-Project-Guide.pdf");
execFileSync(exe, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer",
  "--virtual-time-budget=5000", `--print-to-pdf=${pdf}`, "file:///" + printFile.replace(/\\/g, "/")], { stdio: "ignore" });
console.log("PDF ready:", pdf, `(${Math.round(fs.statSync(pdf).size / 1024)} KB)`);
