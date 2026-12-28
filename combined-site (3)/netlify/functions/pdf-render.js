// Draws the Summary report (the #rep element built by public/report.js) into an A4 PDF with pdfkit.
// It reads the report's own HTML, so the PDF always says the same thing as the on-screen report.
const PDFDocument = require("pdfkit");

const COL = {
  ink: "#2a1f17", brown: "#4a3728", mute: "#7a6a5a", cream: "#f6f0e8", line: "#e8dccb",
  ok: { bg: "#e3ead6", fg: "#4d6a2b", bar: "#8a9a6b" },
  warn: { bg: "#f8ecd0", fg: "#946510", bar: "#d4a853" },
  bad: { bg: "#f6dcd6", fg: "#9c3a2b", bar: "#b5513f" },
  none: { bg: "#ececec", fg: "#555555", bar: "#bbbbbb" },
};
const lv = (cl) => (/\bbad\b/.test(cl) ? "bad" : /\bwarn\b/.test(cl) ? "warn" : /\bok\b/.test(cl) ? "ok" : "none");

// Standard PDF fonts only know Latin text: keep what they can draw, replace the rest.
function clean(s) {
  return String(s)
    .replace(/\u20b1/g, "PHP ").replace(/\u2026/g, "...").replace(/\u2265/g, ">=").replace(/\u2264/g, "<=")
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\u00a0/g, " ")
    .replace(/[^\n\u0020-\u007e\u00a1-\u00ff\u2013\u2014\u2022\u20ac]/g, "?");
}
function txt(el) {
  let out = "";
  (function walk(n) {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) out += c.data.replace(/[ \t\r\n]+/g, " ");
      else if (c.nodeType === 1) { if (c.tagName === "BR") out += "\n"; else walk(c); }
    }
  })(el);
  return clean(out.split("\n").map((x) => x.trim()).join("\n").trim());
}

function renderPdf(rep, banner) {
  const doc = new PDFDocument({ size: "A4", margin: 0, bufferPages: true, info: { Title: "Building Monitoring Summary Report", Author: "Aurelia Engineering" } });
  const chunks = [];
  doc.on("data", (c) => chunks.push(c));
  const finished = new Promise((res, rej) => { doc.on("end", () => res(Buffer.concat(chunks))); doc.on("error", rej); });

  const PW = 595.28, PH = 841.89, M = 36, W = PW - 2 * M, TOP = 38, BOT = PH - 46;
  let y = TOP;
  const need = (h) => { if (y + h > BOT) { doc.addPage(); y = TOP; return true; } return false; };
  const font = (bold, size) => doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(size);
  const hOf = (s, w, size, bold) => { font(bold, size); return doc.heightOfString(s, { width: w }); };
  function para(s, o) {
    o = o || {};
    const size = o.size || 9, w = o.w || W, x = o.x == null ? M : o.x;
    const h = hOf(s, w, size, o.bold);
    if (!o.noBreak) need(h + (o.gap || 0));
    font(o.bold, size).fillColor(o.color || COL.ink).text(s, x, y, { width: w, align: o.align || "left" });
    y += h + (o.gap == null ? 3 : o.gap);
    return h;
  }
  function pill(label, cls, x, yy) {
    const c = COL[lv(cls)];
    font(true, 6.5);
    const w = doc.widthOfString(label) + 10;
    doc.roundedRect(x, yy, w, 11, 5.5).fill(c.bg);
    doc.fillColor(c.fg).text(label, x + 5, yy + 2.6, { lineBreak: false });
    return w;
  }

  function banner_(el) {
    const H = Math.round(W * 265 / 1600);
    need(H + 8);
    doc.save(); doc.roundedRect(M, y, W, H, 5).clip();
    doc.rect(M, y, W, H).fill(COL.cream);
    if (banner) { try { doc.image(banner, M, y, { width: W }); } catch (e) { /* keep the cream box */ } }
    doc.restore();
    const x = M + 18;
    doc.moveTo(x, y + 14).lineTo(x + 24, y + 14).lineWidth(1).strokeColor(COL.brown).stroke();
    const r1 = el.querySelector(".r1"), r2 = el.querySelector(".r2"), r3 = el.querySelector(".r3");
    doc.font("Times-Roman").fontSize(12.5).fillColor(COL.brown).text(r1 ? txt(r1) : "AURELIA BUILDING\nMONITORING", x, y + 20, { characterSpacing: 2.4, lineGap: 2 });
    doc.font("Times-Roman").fontSize(10.5).fillColor(COL.brown).text(r2 ? txt(r2) : "Summary report", x, y + 56, { characterSpacing: 0 });
    doc.font("Helvetica").fontSize(7.5).fillColor(COL.mute).text(r3 ? txt(r3) : "", x, y + 69);
    y += H + 8;
  }

  function cards(el, weights, valSize) {
    const kids = [...el.children].map((c) => ({ l: txt(c.querySelector("span, .t") || c), v: txt(c.querySelector("b")), s: c.querySelector(".s") ? txt(c.querySelector(".s")) : "" }));
    const gap = 6, tot = weights.reduce((a, b) => a + b, 0), avail = W - gap * (kids.length - 1);
    const ws = weights.map((w) => (avail * w) / tot);
    let hh = 0;
    kids.forEach((k, i) => { hh = Math.max(hh, 12 + 9 + hOf(k.v, ws[i] - 16, valSize, true) + (k.s ? hOf(k.s, ws[i] - 16, 7, false) + 3 : 0) + 8); });
    need(hh + 8);
    let x = M;
    kids.forEach((k, i) => {
      doc.roundedRect(x, y, ws[i], hh, 4).fill(COL.cream);
      font(false, 6.8).fillColor(COL.mute).text(k.l.toUpperCase(), x + 8, y + 7, { width: ws[i] - 16, characterSpacing: 0.4 });
      const vh = hOf(k.v, ws[i] - 16, valSize, true);
      font(true, valSize).fillColor(COL.ink).text(k.v, x + 8, y + 17, { width: ws[i] - 16 });
      if (k.s) { const sy = y + 17 + vh + 2; font(false, 7).fillColor(COL.mute).text(k.s, x + 8, sy, { width: ws[i] - 16 }); }
      x += ws[i] + gap;
    });
    y += hh + 8;
  }

  function statusBar(el) {
    const c = COL[lv(el.className)], sp = el.children;
    need(30);
    doc.roundedRect(M, y, W, 24, 4).fill(c.bg);
    doc.rect(M, y, 3.5, 24).fill(c.bar === COL.warn.bar ? "#b8821f" : c.bar);
    font(false, 8.5).fillColor(c.fg).text(txt(sp[0]), M + 14, y + 8, { lineBreak: false });
    font(true, 9.5).fillColor(c.fg).text(txt(sp[1]), M, y + 7.5, { width: W, align: "center", characterSpacing: 0.4 });
    font(false, 8).fillColor(c.fg).text(txt(sp[2]), M, y + 8.2, { width: W - 12, align: "right", lineBreak: false });
    y += 32;
  }

  function section(el) {
    need(44); y += 8;
    font(true, 12).fillColor(COL.brown).text(txt(el), M, y, { width: W });
    y += 19;
  }

  function legend(el) {
    need(16);
    let x = M;
    for (const s of el.children) {
      const i = s.querySelector("i"), m = /background:\s*(#[0-9a-f]{3,6})/i.exec(i ? i.getAttribute("style") || "" : "");
      doc.roundedRect(x, y + 1, 8, 8, 1.5).fill(m ? m[1] : "#999");
      font(false, 7.5).fillColor(COL.mute).text(txt(s), x + 12, y + 1.5, { lineBreak: false });
      x += 12 + doc.widthOfString(txt(s)) + 14;
    }
    y += 16;
  }
  function barRow(el) {
    need(18);
    const lab = txt(el.querySelector(".bl")), num = txt(el.querySelector(".bn")), bx = M + 78, bw = W - 78 - 80;
    font(false, 8.5).fillColor(COL.ink).text(lab, M, y + 3, { lineBreak: false });
    doc.roundedRect(bx, y, bw, 13, 2).fill("#efe6d9");
    doc.save(); doc.roundedRect(bx, y, bw, 13, 2).clip();
    let x = bx;
    for (const i of el.querySelectorAll(".bt i")) {
      const st = i.getAttribute("style") || "", w = parseFloat((/width:\s*([\d.]+)%/.exec(st) || [0, 0])[1]) / 100 * bw, m = /background:\s*(#[0-9a-f]{3,6})/i.exec(st);
      if (w > 0) doc.rect(x, y, w, 13).fill(m ? m[1] : "#999");
      x += w;
    }
    doc.restore();
    font(false, 8).fillColor(COL.mute).text(num, bx + bw + 6, y + 3, { width: 74, align: "right", lineBreak: false });
    y += 18;
  }

  function table(tbl) {
    const trs = [...tbl.querySelectorAll("tr")];
    if (!trs.length) return;
    const head = [...trs[0].children].map((c) => txt(c));
    const n = head.length;
    const rows = trs.slice(1).map((tr) => [...tr.children].map((td) => {
      const b = td.querySelector(".badge");
      return { t: txt(td), span: parseInt(td.getAttribute("colspan") || "1", 10), badge: b ? { cls: b.className, label: txt(b) } : null, bold: !b && !!td.querySelector("b") };
    }));
    const FS = n >= 10 ? 6.6 : n >= 8 ? 7.2 : 7.8;
    // column widths from the longest text in each column
    const want = head.map((h) => Math.max(h.length * 4.4 + 6, 18));
    rows.forEach((r) => { let c = 0; r.forEach((cell) => { if (cell.span === 1 && c < n) want[c] = Math.max(want[c], Math.min(cell.badge ? cell.badge.label.length * 4.6 + 10 : Math.max(...cell.t.split("\n").map((z) => z.length)) * (FS * (cell.bold ? 0.62 : 0.52)) + 2 * 3, 120)); c += cell.span; }); });
    const sum = want.reduce((a, b) => a + b, 0), ws = want.map((w) => (w / sum) * W);
    const PADX = 3;
    const drawHead = () => {
      const hh = Math.max(...head.map((h, i) => hOf(h, ws[i] - 2 * PADX, FS - 0.4, true))) + 8;
      need(hh + 20);
      doc.rect(M, y, W, hh).fill(COL.brown);
      let x = M;
      head.forEach((h, i) => { font(true, FS - 0.4).fillColor("#ffffff").text(h, x + PADX, y + 4, { width: ws[i] - 2 * PADX }); x += ws[i]; });
      y += hh;
    };
    drawHead();
    rows.forEach((r) => {
      let hh = 0, c = 0;
      const cells = r.map((cell) => { const w = ws.slice(c, c + cell.span).reduce((a, b) => a + b, 0); const x = M + ws.slice(0, c).reduce((a, b) => a + b, 0); c += cell.span; hh = Math.max(hh, cell.badge ? 14 : hOf(cell.t, w - 2 * PADX, FS, cell.bold) + 1); return { cell, w, x }; });
      hh += 7;
      if (y + hh > BOT) { doc.addPage(); y = TOP; drawHead(); }
      cells.forEach(({ cell, w, x }) => {
        if (cell.badge) pill(cell.badge.label, cell.badge.cls, x + PADX, y + 3);
        else font(cell.bold, FS).fillColor(cell.t === "–" ? COL.mute : COL.ink).text(cell.t, x + PADX, y + 3.5, { width: w - 2 * PADX });
      });
      y += hh;
      doc.moveTo(M, y).lineTo(M + W, y).lineWidth(0.5).strokeColor(COL.line).stroke();
    });
    y += 6;
  }

  function finding(el) {
    const b = el.querySelector(".badge"), title = txt(el.querySelector("b:not(.badge)") || el.querySelector("b"));
    const lis = [...el.querySelectorAll("li")].map((l) => txt(l));
    const lw = W - 14;
    const h = 14 + lis.reduce((a, l) => a + hOf(l, lw, 8.2) + 2, 0);
    need(Math.min(h, 90));
    let x = M;
    if (b) x += pill(txt(b), b.className, M, y) + 6;
    font(true, 8.8).fillColor(COL.ink).text(title, x, y + 1.5, { width: W - (x - M) });
    y += 14;
    lis.forEach((l) => {
      const hh = hOf(l, lw, 8.2);
      need(hh + 2);
      doc.circle(M + 4, y + 4, 1.2).fill(COL.mute);
      font(false, 8.2).fillColor(COL.ink).text(l, M + 12, y, { width: lw });
      y += hh + 2;
    });
    y += 4;
    doc.moveTo(M, y).lineTo(M + W, y).lineWidth(0.4).strokeColor(COL.line).stroke();
    y += 5;
  }

  function analysis(el) {
    for (const c of el.children) {
      const cl = c.className || "";
      if (c.tagName === "UL") [...c.children].forEach((li) => {
        const t = txt(li), hh = hOf(t, W - 14, 8.6); need(hh + 2);
        doc.circle(M + 4, y + 4, 1.2).fill(COL.mute); font(false, 8.6).fillColor(COL.ink).text(t, M + 12, y, { width: W - 14 }); y += hh + 2;
      });
      else if (/\bah\b/.test(cl)) { y += 4; para(txt(c), { bold: true, size: 9.5, color: COL.brown, gap: 2 }); }
      else if (/anote/.test(cl)) { y += 4; para(txt(c), { size: 7.3, color: COL.mute }); }
      else para(txt(c), { size: 8.6, gap: 2 });
    }
  }

  function signatures(el) {
    const kids = [...el.children], gap = 22, w = (W - gap * 2) / 3;
    const hh = Math.max(...kids.map((k) => hOf(txt(k), w, 8))) + 8;
    need(hh + 44); y += 34;
    kids.forEach((k, i) => {
      const x = M + i * (w + gap);
      doc.moveTo(x, y).lineTo(x + w, y).lineWidth(0.8).strokeColor(COL.ink).stroke();
      const lines = txt(k).split("\n");
      lines.forEach((ln, j) => { font(j === 1 && lines.length > 2, 8).fillColor(COL.ink).text(ln, x, y + 4 + j * 10.5, { width: w, lineBreak: false }); });
    });
    y += hh;
  }

  for (const el of rep.children) {
    const cl = el.className || "", tag = el.tagName;
    if (/noprint/.test(cl)) continue;
    if (/\brtop\b/.test(cl)) banner_(el);
    else if (/\brsubl\b/.test(cl)) para(txt(el), { size: 8, color: COL.mute, gap: 6 });
    else if (/\brmeta4\b/.test(cl)) cards(el, [1.1, 0.8, 2], 9);
    else if (/\bsbar\b/.test(cl)) statusBar(el);
    else if (/\btiles\b/.test(cl)) cards(el, [1, 1, 1, 1, 1], 14);
    else if (tag === "H4") section(el);
    else if (/\blegend\b/.test(cl)) legend(el);
    else if (/\bbrow\b/.test(cl)) barRow(el);
    else if (/\bsc\b/.test(cl)) { const t = el.querySelector("table"); if (t) table(t); }
    else if (/\bfnd\b/.test(cl)) finding(el);
    else if (/\branal\b/.test(cl)) analysis(el);
    else if (/\bsig\b/.test(cl)) signatures(el);
    else if (/pr-only/.test(cl)) para(txt(el), { size: 8.6, gap: 4 });
    else if (/\bsub\b/.test(cl)) para(txt(el), { size: 7.8, color: COL.mute, gap: 4 });
    else if (txt(el)) para(txt(el), { size: 8.6, gap: 4 });
  }

  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    font(false, 7).fillColor("#777777");
    doc.text("Aurelia Building Monitoring Summary Report", M, PH - 30, { lineBreak: false });
    doc.text("Page " + (i + 1) + " of " + range.count, M, PH - 30, { width: W, align: "right", lineBreak: false });
  }
  doc.end();
  return finished;
}

module.exports = { renderPdf };
