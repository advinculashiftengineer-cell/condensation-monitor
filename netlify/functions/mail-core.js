// Builds the Summary report as a PDF (by running the real dashboard page on the server) and emails it with Gmail.
// Needs these Netlify environment variables: GMAIL_USER and GMAIL_APP_PASSWORD (a Google "App password").
process.env.TZ = process.env.REPORT_TZ || "Asia/Manila";   // dates in the report are printed in this time zone
const fs = require("fs");
const path = require("path");
const api = require("./api.js");
const { renderPdf } = require("./pdf-render.js");

const GMAIL_USER = process.env.GMAIL_USER || "";
const GMAIL_PASS = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
const MAIL_NAME = process.env.MAIL_FROM_NAME || "Aurelia Building Monitoring";
const configured = () => !!(GMAIL_USER && GMAIL_PASS);

function publicDir() {
  const c = [path.join(__dirname, "public"), path.join(__dirname, "..", "..", "public"), path.join(process.cwd(), "public"), "/var/task/public", path.join(process.cwd(), "..", "public")];
  for (const d of c) if (fs.existsSync(path.join(d, "index.html"))) return d;
  throw new Error("Site files not found on the server (check included_files in netlify.toml).");
}

function manila() {
  const p = {};
  new Intl.DateTimeFormat("en-GB", { timeZone: process.env.TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date()).forEach((x) => { p[x.type] = x.value; });
  return { date: p.year + "-" + p.month + "-" + p.day, hh: +p.hour, mm: +p.minute, min: +p.hour * 60 + +p.minute, hm: p.hour + p.minute };
}
function shiftOf(hh) { return hh >= 6 && hh < 14 ? "First shift" : hh >= 14 && hh < 22 ? "Second shift" : "Third shift"; }

// Runs the dashboard page in a virtual browser, reading data straight from the API code (no web round trip).
async function generate(opts) {
  opts = opts || {};
  const { JSDOM, ResourceLoader, VirtualConsole } = require("jsdom");
  const dir = publicDir(), pin = process.env.TEAM_PIN || "";
  const nowM = manila();

  const loader = new (class extends ResourceLoader {
    fetch(url) {
      try { const u = new URL(url); if (u.hostname === "site.local") return Promise.resolve(fs.readFileSync(path.join(dir, decodeURIComponent(u.pathname)))); } catch (e) {}
      return null;   // fonts and other outside files are skipped
    }
  })();
  const stub = async (url, o) => {
    o = o || {};
    const u = new URL(String(url), "https://site.local");
    if (!/\/\.netlify\/functions\/api$/.test(u.pathname)) throw new Error("offline");
    const q = {}; u.searchParams.forEach((v, k) => { q[k] = v; });
    const r = await api.handler({ httpMethod: (o.method || "GET").toUpperCase(), headers: { "x-team-pin": pin }, queryStringParameters: q, body: o.body || null });
    return { ok: r.statusCode < 400, status: r.statusCode, json: async () => JSON.parse(r.body), text: async () => r.body };
  };
  const dom = new JSDOM(fs.readFileSync(path.join(dir, "index.html"), "utf8"), {
    url: "https://site.local/index.html", runScripts: "dangerously", resources: loader, pretendToBeVisual: true, virtualConsole: new VirtualConsole(),
    beforeParse(win) {
      win.fetch = stub; win.alert = () => {}; win.confirm = () => false; win.prompt = () => null; win.print = () => {}; win.scrollTo = () => {};
      try { win.localStorage.setItem("condmon-prefs", JSON.stringify({ pin })); } catch (e) {}
    },
  });
  const w = dom.window;
  try {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    let ok = false;
    for (let i = 0; i < 80 && !ok; i++) {
      await sleep(150);
      const s = w.document.getElementById("sync");
      const t = s ? s.textContent : "";
      if (/^Synced/.test(t)) ok = true;
      else if (/^Could not load/.test(t)) throw new Error(t);
      else if (/^Demo mode/.test(t)) throw new Error("The server could not read your data (check GITHUB_TOKEN, GITHUB_REPO and GITHUB_BRANCH).");
    }
    if (!ok) throw new Error("The dashboard data did not load in time.");
    await sleep(500);
    w.render();
    const shift = shiftOf(nowM.hh);
    w.REP.set("sh", shift);
    w.REP.pb(0, "n", opts.preparedBy || "Automatic report");
    w.REP.set("nt", opts.remarks || "Sent automatically by the building monitoring system.");
    w.REP.toggle();
    await w.REP.analyze();
    const rep = w.document.getElementById("rep");
    const bm = /base64,([A-Za-z0-9+/=]+)/.exec((rep.querySelector(".rtop") || { getAttribute() { return ""; } }).getAttribute("style") || "");
    const pdf = await renderPdf(rep, bm ? Buffer.from(bm[1], "base64") : null);
    const L = w.LAST, k = L.k;
    const overall = (k.hi || k.al || k.pal) ? "ACTION REQUIRED" : (k.wa || k.fw || k.acx || k.pw || k.eb) ? "WATCH" : "NORMAL";
    const top = L.items.slice().sort((a, b) => b.sev - a.sev).filter((i) => i.sev >= 1).slice(0, 6).map((i) => ({ tag: i.tag, t: i.t, d: i.d }));
    const stamp = nowM.date + " " + String(nowM.hh).padStart(2, "0") + ":" + String(nowM.mm).padStart(2, "0");
    return { pdf, overall, top, k, shift, stamp, filename: "Building-Monitoring-Report-" + nowM.date + "-" + nowM.hm + ".pdf" };
  } finally { try { w.close(); } catch (e) {} }
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function bodyHtml(r) {
  const col = r.overall === "NORMAL" ? "#4d6a2b" : r.overall === "WATCH" ? "#946510" : "#9c3a2b";
  const k = r.k;
  return '<div style="font-family:Segoe UI,Arial,sans-serif;color:#2a1f17;max-width:600px">' +
    '<div style="border-bottom:3px solid #7a5a3c;padding-bottom:8px;margin-bottom:12px"><div style="letter-spacing:.2em;font-size:11px;color:#7a5a3c">AURELIA BUILDING MONITORING</div><div style="font:600 20px Georgia,serif">Summary report</div><div style="color:#7a6a5a;font-size:12px">' + esc(r.stamp) + " &middot; " + esc(r.shift) + "</div></div>" +
    '<p style="font-size:14px">Overall status: <b style="color:' + col + '">' + r.overall + "</b></p>" +
    '<p style="font-size:13px;color:#4a3728">' + k.loc + " locations (" + k.hi + " high risk, " + k.wa + " watch) &middot; " + k.un + " fans (" + k.al + " alarm, " + k.fw + " watch) &middot; " + k.pn + " pumps (" + k.pal + " alarm, " + k.pw + " watch) &middot; " + k.eup + " of " + k.en + " elevators in service</p>" +
    (r.top.length ? '<p style="font-size:13px;margin-bottom:4px"><b>Needs attention</b></p><ul style="font-size:13px;margin-top:0;padding-left:18px">' + r.top.map((i) => "<li><b>" + esc(i.tag) + "</b> " + esc(i.t) + ": " + esc(i.d) + "</li>").join("") + "</ul>" : '<p style="font-size:13px">No alarms or watch items right now.</p>') +
    '<p style="font-size:13px">The full report is attached as a PDF.</p>' +
    '<p style="font-size:11px;color:#7a6a5a;border-top:1px solid #e8dccb;padding-top:8px">Sent automatically. Change the schedule in the dashboard under Email report.</p></div>';
}

async function send(r, to, cc) {
  if (!configured()) throw new Error("Gmail is not set up on the server: add GMAIL_USER and GMAIL_APP_PASSWORD in Netlify.");
  const nodemailer = require("nodemailer");
  const tr = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: GMAIL_USER, pass: GMAIL_PASS }, connectionTimeout: 15000, socketTimeout: 30000 });
  const subject = "Building Monitoring Summary Report - " + r.stamp + " (" + r.shift + ") - " + r.overall;
  const info = await tr.sendMail({
    from: '"' + MAIL_NAME + '" <' + GMAIL_USER + ">", to, cc: cc || undefined, subject,
    text: "Building Monitoring Summary Report, " + r.stamp + " (" + r.shift + "). Overall status: " + r.overall + ". The full report is attached as a PDF.",
    html: bodyHtml(r), attachments: [{ filename: r.filename, content: r.pdf, contentType: "application/pdf" }],
  });
  return info;
}

const list = (s) => String(s || "").split(/[,;\s]+/).filter(Boolean);

// One run: build the PDF, send it, remember the result in data/mail.json.
async function runReport(opts) {
  opts = opts || {};
  const { db } = await api.internals.load(api.internals.MAIL_PATH);
  const to = list(opts.to || db.to), cc = list(opts.cc != null ? opts.cc : db.cc);
  const rec = async (ok, msg) => { try { await api.internals.mutate(api.internals.MAIL_PATH, (d) => { d.last = { t: Date.now(), ok, msg: String(msg).slice(0, 300), to: to.join(", "), by: opts.source || "" }; }, "Email report result"); } catch (e) {} };
  try {
    if (!to.length) throw new Error("No email address is set.");
    const r = await generate(opts);
    await send(r, to.join(", "), cc.join(", "));
    await rec(true, "Sent to " + to.concat(cc).join(", "));
    return { ok: true };
  } catch (e) {
    await rec(false, e.message || "Failed");
    return { ok: false, error: e.message };
  }
}

// Called every 15 minutes: send when a scheduled time has just passed and has not been sent yet.
async function tick() {
  const { db } = await api.internals.load(api.internals.MAIL_PATH);
  if (!db.enabled || !list(db.to).length) return { skipped: "off" };
  const n = manila();
  let key = null;
  for (const t of db.times || []) {
    const m = /^(\d\d):(\d\d)$/.exec(t); if (!m) continue;
    const slot = +m[1] * 60 + +m[2];
    if (n.min >= slot && n.min < slot + 30 && !(db.sent || {})[n.date + " " + t]) { key = n.date + " " + t; break; }
  }
  if (!key) return { skipped: "no slot" };
  let claimed = false;
  await api.internals.mutate(api.internals.MAIL_PATH, (d) => {   // claim the slot first so two runs never send twice
    d.sent = d.sent || {};
    if (d.sent[key]) return;
    d.sent[key] = Date.now(); claimed = true;
    const ks = Object.keys(d.sent).sort(); while (ks.length > 30) delete d.sent[ks.shift()];
  }, "Email report scheduled");
  if (!claimed) return { skipped: "already sent" };
  return runReport({ source: "schedule " + key });
}

module.exports = { generate, send, runReport, tick, configured, manila, shiftOf };
