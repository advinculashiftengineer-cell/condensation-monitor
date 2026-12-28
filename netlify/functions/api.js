// Building monitoring API: stores the Air Conditioning Monitor data and the HVAC Fan Monitor data
// in two JSON files in a GitHub repo. The GitHub token stays on the server (Netlify environment
// variable), never in the browser.
//   GET  ?kind=hvac      -> data/hvac.json        (default: data/db.json, condensation)
//   POST {kind:"hvac"}   -> HVAC actions          (default: condensation actions)

const GH = "https://api.github.com";
const TOKEN = process.env.GITHUB_TOKEN;
const REPO = process.env.GITHUB_REPO;                  // "owner/repo"
const BRANCH = process.env.GITHUB_BRANCH || "data";    // keep data off the deployed branch
const COND_PATH = process.env.DATA_PATH || "data/db.json";
const HVAC_PATH = process.env.HVAC_DATA_PATH || "data/hvac.json";
const PUMP_PATH = process.env.PUMP_DATA_PATH || "data/pumps.json";
const ELEV_PATH = process.env.ELEV_DATA_PATH || "data/elevators.json";
const ALL_PATHS = [COND_PATH, HVAC_PATH, PUMP_PATH, ELEV_PATH];
const PIN = process.env.TEAM_PIN || "";
const PLAN_PATH = process.env.PLAN_DATA_PATH || "data/plan.json";
const MAIL_PATH = process.env.MAIL_DATA_PATH || "data/mail.json";   // automatic email settings
const MAIL_READY = !!(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
const ASSET_API_KEY = process.env.ASSET_API_KEY || "";   // lets another app (your asset rolling plan) read assets and push the plan
const PLAN_ORIGIN = process.env.PLAN_ORIGIN || "";       // allow that app's web address to call this API from a browser (CORS)
const EQUIP = require("./equipment.json");               // the Equipment List: fans, pumps, elevators
// AI provider: "anthropic" (default), "groq" or "openai" (any OpenAI-compatible service).
const AI_PROVIDER = (process.env.AI_PROVIDER || (process.env.GROQ_API_KEY && !process.env.ANTHROPIC_API_KEY ? "groq" : "anthropic")).toLowerCase();
const AI_KEY = AI_PROVIDER === "groq" ? (process.env.GROQ_API_KEY || process.env.AI_API_KEY || "")
  : AI_PROVIDER === "openai" ? (process.env.AI_API_KEY || process.env.OPENAI_API_KEY || "")
  : (process.env.ANTHROPIC_API_KEY || process.env.AI_API_KEY || "");
const AI_MODEL = process.env.ANALYSIS_MODEL || (AI_PROVIDER === "groq" ? "llama-3.3-70b-versatile" : AI_PROVIDER === "openai" ? "gpt-4o-mini" : "claude-sonnet-5-5");
const AI_URL = AI_PROVIDER === "groq" ? "https://api.groq.com/openai/v1/chat/completions"
  : AI_PROVIDER === "openai" ? (process.env.AI_BASE_URL || "https://api.openai.com/v1") .replace(/\/chat\/completions\/?$/, "").replace(/\/$/, "") + "/chat/completions"
  : "https://api.anthropic.com/v1/messages";
const MAX_BYTES = 900000;                              // GitHub contents API limit is about 1 MB

const SHIFTS = ["First", "Second", "Third"];
const AC = ["Operating", "Defective", "Under maintenance", "Energy savings shutdown"];
const TYPES = ["Fresh air fan", "Kitchen exhaust fan", "Toilet exhaust fan", "Supply fan", "Basement exhaust fan", "Jet fan", "Pressurization blower", "Smoke extraction fan", "Residential exhaust fan", "Room exhaust fan"];
const PUMP_ST = ["Running", "Standby", "Stopped", "Fault / tripped", "Defective", "Under maintenance"];
const PUMP_MODES = ["Auto", "Hand", "Off", "Test run"];
const PUMP_LV = ["", "Normal", "High", "Low"];
const ELEV_ST = ["In service", "Out of service", "Defective", "Under maintenance", "Shutdown"];
const PUMP_TYPES = ["Fire pump", "Jockey pump", "Transfer pump", "Booster pump", "Irrigation pump", "UV sterilizer", "Sewage pump", "Sump pit pump", "Elevator sump pump", "Jacuzzi pump", "Pool pump", "Water feature pump", "Other pump"];
const PUMP_GROUPS = ["Fire protection", "Domestic water", "Sewage and sump", "Pool and water features", "Other"];
const ELEV_TYPES = ["Passenger elevator", "Service elevator", "Other elevator"];
const ELEV_MODES = ["Normal", "Independent", "Fire service", "Inspection"];
const STATUS = ["Running", "Stopped", "Fault / tripped", "Under maintenance"];
const MODES = ["Auto / VFD", "Time control", "Hand", "Auto (fire alarm)", "Test run"];

const HDR = {
  Authorization: "Bearer " + TOKEN,
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "building-monitor",
};

async function why(r) {
  try { return String((await r.json()).message || "").slice(0, 200); } catch (e) { return ""; }
}

class HttpError extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

const EMPTY = (path) =>
  path === HVAC_PATH
    ? { units: [], data: {}, techs: [], lim: { co1: 25, co2: 50, t1: 35, t2: 40 } }
    : path === PLAN_PATH
    ? { rows: [], mapping: null, updated: 0, source: "" }
    : path === MAIL_PATH
    ? { enabled: false, to: "", cc: "", times: ["06:00", "14:00", "22:00"], sent: {}, last: null }
    : path === PUMP_PATH || path === ELEV_PATH
    ? { data: {}, techs: [], extra: [] }
    : { locs: [], data: {}, techs: [] };

async function load(path) {
  const r = await fetch(`${GH}/repos/${REPO}/contents/${path}?ref=${BRANCH}`, { headers: HDR });
  if (r.status === 404) return { db: EMPTY(path), sha: null };
  if (!r.ok) throw new HttpError(502, "GitHub read failed (" + r.status + "): " + (await why(r)));
  const j = await r.json();
  const db = Object.assign(EMPTY(path), JSON.parse(Buffer.from(j.content, "base64").toString("utf8")));
  return { db, sha: j.sha };
}

function save(path, db, sha, message) {
  const body = { message, content: Buffer.from(JSON.stringify(db)).toString("base64"), branch: BRANCH };
  if (sha) body.sha = sha;
  return fetch(`${GH}/repos/${REPO}/contents/${path}`, {
    method: "PUT",
    headers: { ...HDR, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// Read, change, write. Retries if someone else saved at the same moment.
async function mutate(path, fn, message) {
  for (let i = 0; i < 4; i++) {
    const { db, sha } = await load(path);
    fn(db);
    trim(db);
    const r = await save(path, db, sha, message);
    if (r.ok) return db;
    if (r.status !== 409 && r.status !== 422) throw new HttpError(502, "GitHub write failed (" + r.status + "): " + (await why(r)));
  }
  throw new HttpError(409, "Too many people saving at once. Please try again.");
}

// Keep each file under the size limit by dropping the oldest readings (they stay in git history).
function trim(db) {
  while (JSON.stringify(db).length > MAX_BYTES) {
    let oldest = null;
    for (const id in db.data) {
      const a = db.data[id];
      if (a.length && (oldest === null || a[0].t < db.data[oldest][0].t)) oldest = id;
    }
    if (oldest === null) break;
    db.data[oldest].shift();
  }
}

const clean = (v, max = 60) => String(v == null ? "" : v).replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max);
const num = (v) => (typeof v === "number" && isFinite(v) ? v : null);
const opt = (v, lo, hi, name) => {
  if (v == null) return null;
  if (num(v) === null || v < lo || v > hi) throw new HttpError(400, "Invalid " + name);
  return v;
};
const hhmm = (v) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v || "") ? v : "");
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

// ---- Condensation readings
function validCondReading(x) {
  const t = num(x && x.t), T = num(x && x.T), RH = num(x && x.RH);
  const S = x && x.S == null ? null : num(x && x.S);
  if (t === null || T === null || RH === null) throw new HttpError(400, "Invalid reading");
  if (T < -20 || T > 60) throw new HttpError(400, "Temperature out of range");
  if (RH < 1 || RH > 100) throw new HttpError(400, "RH must be 1 to 100");
  if (x.S != null && (S === null || S < -40 || S > 100)) throw new HttpError(400, "Surface temperature out of range");
  if (!SHIFTS.includes(x.sh)) throw new HttpError(400, "Invalid shift");
  const by = clean(x.by);
  if (!by) throw new HttpError(400, "Technician required");
  const as = x.as == null ? "Operating" : x.as;
  if (!AC.includes(as)) throw new HttpError(400, "Invalid AC status");
  const ac = clean(x.ac, 40);
  if (as !== "Operating" && !ac) throw new HttpError(400, "AC tag required");
  return { t, T, RH, S, by, sh: x.sh, ac, as };
}

// ---- HVAC fans
function validUnit(u) {
  if (!TYPES.includes(u && u.type)) throw new HttpError(400, "Invalid fan type");
  const tag = clean(u.tag, 40);
  if (!tag) throw new HttpError(400, "Tag required");
  return {
    type: u.type, tag, area: clean(u.area, 80), name: clean(u.name, 80),
    vfd: !!u.vfd, timer: !!u.timer, tsens: !!u.tsens, csens: !!u.csens,
    on: hhmm(u.on), off: hhmm(u.off),
    // optional details copied from the equipment list
    brand: clean(u.brand, 60), model: clean(u.model, 80), loc: clean(u.loc, 80), rate: clean(u.rate, 40),
    spec: clean(u.spec, 160), item: num(u.item), note: clean(u.note, 160),
  };
}

// ---- Pumps and elevators: units come from equipment.js in the browser; the server stores readings only.
function validPumpReading(x) {
  const t = num(x && x.t);
  if (t === null) throw new HttpError(400, "Invalid date");
  if (!PUMP_ST.includes(x.st)) throw new HttpError(400, "Invalid status");
  if (!PUMP_MODES.includes(x.mo)) throw new HttpError(400, "Invalid mode");
  if (!SHIFTS.includes(x.sh)) throw new HttpError(400, "Invalid shift");
  if (!PUMP_LV.includes(x.lv == null ? "" : x.lv)) throw new HttpError(400, "Invalid sump level");
  const by = clean(x.by);
  if (!by) throw new HttpError(400, "Technician required");
  return {
    t, st: x.st, mo: x.mo, sh: x.sh, by, lv: x.lv || "",
    psi: opt(x.psi, 0, 1000, "pressure"), a: opt(x.a, 0, 5000, "amps"),
    tp: opt(x.tp, -40, 250, "temperature"), rm: clean(x.rm, 200),
  };
}

// Equipment added by the team on top of the Equipment List.
function validEquip(u, pump) {
  if (!(pump ? PUMP_TYPES : ELEV_TYPES).includes(u && u.type)) throw new HttpError(400, "Invalid equipment type");
  const tag = clean(u.tag, 40);
  if (!tag) throw new HttpError(400, "Tag required");
  const o = { type: u.type, tag, area: clean(u.area, 80), name: clean(u.name, 80), brand: clean(u.brand, 60), rate: clean(u.rate, 40), custom: true };
  if (pump) {
    const grp = u.grp == null ? "Other" : u.grp;
    if (!PUMP_GROUPS.includes(grp)) throw new HttpError(400, "Invalid pump group");
    o.grp = grp;
    o.fire = u.type === "Fire pump" || u.type === "Jockey pump";
    o.vfd = false;
  }
  return o;
}

// ---- Asset rolling plan rows
function validPlanRow(x) {
  const y = num(x && x.year);
  const due = /^\d{4}-\d{2}-\d{2}$/.test((x && x.due) || "") ? x.due : "";
  const o = {
    tag: clean(x && x.tag, 60), name: clean(x && x.name, 120), action: clean(x && x.action, 100),
    year: y !== null && y >= 1990 && y <= 2100 ? Math.round(y) : null, due,
    cost: num(x && x.cost), cat: clean(x && x.cat, 60), loc: clean(x && x.loc, 100), status: clean(x && x.status, 40), priority: clean(x && x.priority, 20), note: clean(x && x.note, 160),
  };
  if (!o.tag && !o.name) return null;
  return o;
}

// The asset register: every fan, pump and elevator with its tag, details and last reading.
async function register() {
  const [hv, pm, el] = await Promise.all([load(HVAC_PATH), load(PUMP_PATH), load(ELEV_PATH)]);
  const cond = (s) => /^(defective|under maintenance)$/i.test(s) ? "Defective" : /^(running|standby|in service)$/i.test(s) ? "Operational" : "Not operational";
  const last = (a) => { const r = a && a[a.length - 1]; return r ? { at: r.t, status: r.st, condition: cond(r.st), mode: r.mo || "", by: r.by || "", shift: r.sh || "" } : null; };
  const rows = [];
  const mk = (cat, u, arr, src, id) => rows.push({
    assetId: id || u.id, tag: u.tag, name: u.name || "", category: cat, type: u.type, group: u.grp || "", area: u.area || u.loc || "",
    brand: u.brand || "", model: u.model || "", rating: u.rate || "", spec: u.spec || "", source: src,
    readingCount: (arr || []).length, lastReading: last(arr),
  });
  const regFan = {};
  EQUIP.fans.forEach((f) => { regFan[f.tag.toLowerCase()] = f; });
  const seen = new Set();
  hv.db.units.forEach((u) => { const r = regFan[u.tag.toLowerCase()]; seen.add(u.tag.toLowerCase()); mk("Fan", u, hv.db.data[u.id], r ? "equipment-list" : "added", r ? r.id : u.id); });
  EQUIP.fans.forEach((f) => { if (!seen.has(f.tag.toLowerCase())) mk("Fan", f, null, "equipment-list"); });
  EQUIP.pumps.forEach((u) => mk("Pump", u, pm.db.data[u.id], "equipment-list"));
  (pm.db.extra || []).forEach((u) => mk("Pump", u, pm.db.data[u.id], "added"));
  EQUIP.elevators.forEach((u) => mk("Elevator", u, el.db.data[u.id], "equipment-list"));
  (el.db.extra || []).forEach((u) => mk("Elevator", u, el.db.data[u.id], "added"));
  return rows;
}

function csvOf(rows) {
  const cols = ["assetId", "tag", "name", "category", "type", "group", "area", "brand", "model", "rating", "spec", "source", "readingCount", "lastStatus", "lastReadingAt"];
  const q = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
  return [cols.join(",")].concat(rows.map((r) => cols.map((c) => q(c === "lastStatus" ? r.lastReading && r.lastReading.status : c === "lastReadingAt" ? r.lastReading && new Date(r.lastReading.at).toISOString() : r[c])).join(","))).join("\r\n");
}

function validElevReading(x) {
  const t = num(x && x.t);
  if (t === null) throw new HttpError(400, "Invalid date");
  if (!ELEV_ST.includes(x.st)) throw new HttpError(400, "Invalid status");
  if (!ELEV_MODES.includes(x.mo)) throw new HttpError(400, "Invalid mode");
  if (!SHIFTS.includes(x.sh)) throw new HttpError(400, "Invalid shift");
  const by = clean(x.by);
  if (!by) throw new HttpError(400, "Technician required");
  return { t, st: x.st, mo: x.mo, sh: x.sh, by, tp: opt(x.tp, -40, 100, "temperature"), rm: clean(x.rm, 200) };
}

function validFanReading(x) {
  const t = num(x && x.t);
  if (t === null) throw new HttpError(400, "Invalid date");
  if (!STATUS.includes(x.st)) throw new HttpError(400, "Invalid status");
  if (!MODES.includes(x.mo)) throw new HttpError(400, "Invalid mode");
  if (!SHIFTS.includes(x.sh)) throw new HttpError(400, "Invalid shift");
  const by = clean(x.by);
  if (!by) throw new HttpError(400, "Technician required");
  return {
    t, st: x.st, mo: x.mo, sh: x.sh, by,
    hz: opt(x.hz, 0, 200, "VFD frequency"), a: opt(x.a, 0, 5000, "amps"),
    tp: opt(x.tp, -40, 200, "temperature"), co: opt(x.co, 0, 5000, "CO"),
    rm: clean(x.rm, 200),
  };
}

function validLimits(l) {
  const o = {};
  for (const k of ["co1", "co2", "t1", "t2"]) {
    if (num(l && l[k]) === null || l[k] < 0 || l[k] > 1000) throw new HttpError(400, "Invalid limit " + k);
    o[k] = l[k];
  }
  if (o.co1 > o.co2 || o.t1 > o.t2) throw new HttpError(400, "Watch limits must not be above alarm limits");
  return o;
}

exports.handler = async (event) => {
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  if (PLAN_ORIGIN) {
    headers["Access-Control-Allow-Origin"] = PLAN_ORIGIN;
    headers["Access-Control-Allow-Headers"] = "content-type,x-team-pin,x-api-key";
    headers["Access-Control-Allow-Methods"] = "GET,POST,OPTIONS";
  }
  const out = (code, obj) => ({ statusCode: code, headers, body: JSON.stringify(obj) });
  try {
    if (!TOKEN || !REPO) return out(500, { error: "Server not configured: set GITHUB_TOKEN and GITHUB_REPO in Netlify." });
    if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers, body: "" };
    let earlyKind = "";
    try { earlyKind = event.httpMethod === "POST" ? JSON.parse(event.body || "{}").kind : (event.queryStringParameters || {}).kind; } catch (e) {}
    const keyOk = !!ASSET_API_KEY && (event.headers["x-api-key"] || "") === ASSET_API_KEY && (earlyKind === "assets" || earlyKind === "plan");
    if (PIN && !keyOk && (event.headers["x-team-pin"] || "") !== PIN) return out(401, { error: "Wrong or missing PIN" });

    if (event.httpMethod === "GET") {
      const q = event.queryStringParameters || {};
      if (q.kind === "assets") {
        const rows = await register();
        if (q.format === "csv") return { statusCode: 200, headers: { ...headers, "Content-Type": "text/csv" }, body: csvOf(rows) };
        return out(200, { generated: Date.now(), count: rows.length, assets: rows });
      }
      if (q.kind === "mail") {
        const m = (await load(MAIL_PATH)).db;
        return out(200, { enabled: !!m.enabled, to: m.to || "", cc: m.cc || "", times: m.times || [], last: m.last || null, configured: MAIL_READY, from: MAIL_READY ? process.env.GMAIL_USER : "" });
      }
      const gp = q.kind === "plan" ? PLAN_PATH : q.kind === "hvac" ? HVAC_PATH : q.kind === "pump" ? PUMP_PATH : q.kind === "elev" ? ELEV_PATH : COND_PATH;
      const res = (await load(gp)).db;
      // The technician list is kept in the Air Conditioning Monitor file. Every other monitor shows those names too.
      if (gp !== COND_PATH && gp !== PLAN_PATH) {
        const c = (await load(COND_PATH)).db;
        res.techs = Array.from(new Set([].concat(c.techs || [], res.techs || [])));
      }
      return out(200, res);
    }
    if (event.httpMethod !== "POST") return out(405, { error: "Method not allowed" });

    const b = JSON.parse(event.body || "{}");
    if (b.kind === "plan") {
      if (b.action !== "setPlan") throw new HttpError(400, "Unknown action");
      const list = Array.isArray(b.rows) ? b.rows.slice(0, 2500).map(validPlanRow).filter(Boolean) : [];
      const mapping = b.mapping && typeof b.mapping === "object" ? JSON.parse(JSON.stringify(b.mapping).slice(0, 2000)) : null;
      const db = await mutate(PLAN_PATH, (d) => { d.rows = list; d.mapping = mapping; d.updated = Date.now(); d.source = clean(b.source, 120); }, "Update asset plan: " + list.length + " rows");
      return out(200, db);
    }
    if (b.kind === "mail") {
      if (b.action !== "save") throw new HttpError(400, "Unknown action");
      const em = (s) => String(s == null ? "" : s).split(/[,;\s]+/).filter(Boolean);
      const okMail = (x) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/.test(x) && x.length <= 120;
      const to = em(b.to), cc = em(b.cc);
      if (to.length + cc.length > 12) throw new HttpError(400, "Too many email addresses (12 at most)");
      const badMail = to.concat(cc).find((x) => !okMail(x));
      if (badMail) throw new HttpError(400, "Check this address: " + badMail);
      const times = Array.from(new Set(em(b.times))).sort();
      if (times.length > 8 || times.some((t) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(t))) throw new HttpError(400, "Times must look like 06:00, 14:00 (24-hour, up to 8)");
      if (b.enabled && !to.length && !cc.length) throw new HttpError(400, "Enter at least one email address before turning it on");
      await mutate(MAIL_PATH, (d) => { d.enabled = !!b.enabled; d.to = to.join(", "); d.cc = cc.join(", "); d.times = times; }, "Email report settings");
      return out(200, { ok: true });
    }
    if (b.kind === "analyze") {
      if (!AI_KEY) throw new HttpError(501, "AI analysis is not configured: set GROQ_API_KEY (or ANTHROPIC_API_KEY) in Netlify.");
      const rep = String(b.report == null ? "" : b.report).slice(0, 20000).trim();
      if (rep.length < 50) throw new HttpError(400, "Report text missing");
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 9000);
      try {
        const SYSTEM = "You are an assistant to the Chief Engineer of a luxury high-rise building. You read a shift monitoring report (condensation and air conditioning, fans, pumps, elevators) and write a short, practical analysis in plain text, under 330 words. Use these headings in capitals, each on its own line: SUMMARY, PRIORITIES, LIKELY CAUSES, RECOMMENDED ACTIONS, DATA GAPS. Under each heading use short sentences or lines starting with '- '. Use only facts in the report, never invent readings, and say when something is unclear. No markdown symbols other than the '- ' bullets.";
        const anth = AI_PROVIDER === "anthropic";
        const r = await fetch(AI_URL, {
          method: "POST",
          signal: ctl.signal,
          headers: anth
            ? { "x-api-key": AI_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" }
            : { authorization: "Bearer " + AI_KEY, "content-type": "application/json" },
          body: JSON.stringify(anth
            ? { model: AI_MODEL, max_tokens: 900, system: SYSTEM, messages: [{ role: "user", content: rep }] }
            : { model: AI_MODEL, max_tokens: 900, temperature: 0.3, messages: [{ role: "system", content: SYSTEM }, { role: "user", content: rep }] }),
        });
        if (!r.ok) throw new HttpError(502, "AI service failed (" + r.status + ")");
        const j = await r.json();
        const text = (anth
          ? ((j.content || []).filter((c) => c.type === "text").map((c) => c.text).join("\n") || "")
          : (((j.choices || [])[0] || {}).message || {}).content || "").trim();
        if (!text) throw new HttpError(502, "AI service returned no text");
        return out(200, { analysis: text.slice(0, 4000), model: AI_MODEL });
      } catch (e) {
        if (e.name === "AbortError") throw new HttpError(504, "AI analysis timed out");
        throw e;
      } finally { clearTimeout(timer); }
    }
    const hvac = b.kind === "hvac";
    const pump = b.kind === "pump", elev = b.kind === "elev";
    const path = hvac ? HVAC_PATH : pump ? PUMP_PATH : elev ? ELEV_PATH : COND_PATH;
    let db;

    // Technicians are shared by all monitors: change every file.
    if (b.action === "addTech" || b.action === "delTech") {
      const name = clean(b.name);
      if (!name) throw new HttpError(400, "Name required");
      const add = b.action === "addTech";
      const res = {};
      for (const p of ALL_PATHS) {
        res[p] = await mutate(p, (d) => {
          d.techs = add ? (d.techs.includes(name) ? d.techs : d.techs.concat(name)) : d.techs.filter((n) => n !== name);
        }, (add ? "Add" : "Remove") + " technician: " + name);
      }
      return out(200, res[path]);
    }

    if (pump || elev) {
      if (b.action === "addUnit") {
        const u = validEquip(b.unit, pump);
        db = await mutate(path, (d) => {
          d.extra = d.extra || [];
          if (d.extra.some((x) => x.tag.toLowerCase() === u.tag.toLowerCase())) return;
          u.id = (pump ? "pmp-x" : "elv-x") + rid();
          d.extra.push(u);
          d.data[u.id] = [];
        }, "Add equipment: " + u.tag);
      } else if (b.action === "delUnit") {
        db = await mutate(path, (d) => {
          d.extra = (d.extra || []).filter((x) => x.id !== b.id); // only added equipment can be deleted
          if (!/^(pmp|elv)-\d{1,4}$/.test(String(b.id))) delete d.data[b.id];
        }, "Delete added equipment");
      } else if (b.action === "addReading") {
        const rd = pump ? validPumpReading(b.reading) : validElevReading(b.reading);
        const id = String(b.unitId || "");
        db = await mutate(path, (d) => {
          const known = (pump ? /^pmp-\d{1,4}$/ : /^elv-\d{1,4}$/).test(id) || (d.extra || []).some((x) => x.id === id);
          if (!known) throw new HttpError(400, "Unknown unit");
          const a = (d.data[id] = d.data[id] || []);
          a.push(rd);
          a.sort((p, q) => p.t - q.t);
        }, (pump ? "Pump" : "Elevator") + " reading: " + rd.by + " (" + rd.sh + ")");
      } else {
        throw new HttpError(400, "Unknown action");
      }
    } else if (!hvac) {
      if (b.action === "addReading") {
        const rd = validCondReading(b.reading);
        db = await mutate(path, (d) => {
          if (!d.locs.some((l) => l.id === b.locId)) throw new HttpError(400, "Unknown location");
          (d.data[b.locId] = d.data[b.locId] || []).push(rd);
          d.data[b.locId].sort((p, q) => p.t - q.t);
        }, "Reading: " + rd.by + " (" + rd.sh + ")");
      } else if (b.action === "addLoc") {
        const name = clean(b.name);
        if (!name) throw new HttpError(400, "Name required");
        db = await mutate(path, (d) => {
          if (d.locs.some((l) => l.name.toLowerCase() === name.toLowerCase())) return;
          const id = "l" + rid();
          d.locs.push({ id, name });
          d.data[id] = [];
        }, "Add location: " + name);
      } else if (b.action === "delLoc") {
        db = await mutate(path, (d) => {
          d.locs = d.locs.filter((l) => l.id !== b.locId);
          delete d.data[b.locId];
        }, "Delete location");
      } else {
        throw new HttpError(400, "Unknown action");
      }
    } else {
      if (b.action === "addUnit") {
        const u = validUnit(b.unit);
        db = await mutate(path, (d) => {
          if (d.units.some((x) => x.tag.toLowerCase() === u.tag.toLowerCase())) return;
          u.id = "u" + rid();
          d.units.push(u);
          d.data[u.id] = [];
        }, "Add unit: " + u.tag);
      } else if (b.action === "addUnits") {
        // Bulk load from the equipment list. Existing tags are skipped, so it is safe to run twice.
        const list = Array.isArray(b.units) ? b.units.slice(0, 400).map(validUnit) : [];
        db = await mutate(path, (d) => {
          const have = new Set(d.units.map((x) => x.tag.toLowerCase()));
          for (const u of list) {
            if (have.has(u.tag.toLowerCase())) continue;
            have.add(u.tag.toLowerCase());
            u.id = "u" + rid();
            d.units.push(u);
            d.data[u.id] = [];
          }
        }, "Load " + list.length + " fan units from the equipment list");
      } else if (b.action === "delUnit") {
        db = await mutate(path, (d) => {
          d.units = d.units.filter((x) => x.id !== b.id);
          delete d.data[b.id];
        }, "Delete unit");
      } else if (b.action === "addReading") {
        const rd = validFanReading(b.reading);
        db = await mutate(path, (d) => {
          if (!d.units.some((x) => x.id === b.unitId)) throw new HttpError(400, "Unknown unit");
          const a = (d.data[b.unitId] = d.data[b.unitId] || []);
          a.push(rd);
          a.sort((p, q) => p.t - q.t);
        }, "Fan reading: " + rd.by + " (" + rd.sh + ")");
      } else if (b.action === "setLimits") {
        const lim = validLimits(b.lim);
        db = await mutate(path, (d) => { d.lim = lim; }, "Set alarm limits");
      } else {
        throw new HttpError(400, "Unknown action");
      }
    }
    return out(200, db);
  } catch (e) {
    return out(e.status || 500, { error: e.message });
  }
};

exports.internals = { load, mutate, MAIL_PATH, HttpError };
