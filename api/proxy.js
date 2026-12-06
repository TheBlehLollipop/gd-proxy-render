// GD web port CORS proxy for Vercel (Node.js runtime, runs on AWS).
// Same contract as the old Cloudflare worker: GET/POST  /?url=<full target url>
// Needed because boomlings.com now answers Cloudflare Workers with a 403.
const ALLOWED = [/(^|\.)boomlings\.com$/i, /(^|\.)geometrydash\.com$/i, /(^|\.)b-cdn\.net$/i, /(^|\.)newgrounds\.com$/i, /(^|\.)ngfiles\.com$/i,
  // common hosts for custom songs
  /(^|\.)dropbox\.com$/i, /(^|\.)dropboxusercontent\.com$/i, /(^|\.)googleusercontent\.com$/i, /^drive\.google\.com$/i,
  /(^|\.)discordapp\.com$/i, /(^|\.)discordapp\.net$/i, /(^|\.)githubusercontent\.com$/i, /(^|\.)catbox\.moe$/i, /(^|\.)archive\.org$/i];
const PASS_REQ = ["range", "content-type", "accept", "accept-language", "if-none-match", "if-modified-since", "if-range"];
const DROP_RES = ["content-encoding", "content-length", "transfer-encoding", "connection", "set-cookie", "access-control-allow-origin"];
const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, HEAD, POST, OPTIONS", "access-control-allow-headers": "*", "access-control-expose-headers": "*" };

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks);
}

module.exports = async function handler(req, res) {
  for (const [k, v] of Object.entries(CORS)) res.setHeader(k, v);
  if (req.method === "OPTIONS") { res.statusCode = 204; return res.end(); }
  const i = (req.url || "").indexOf("?url=");
  const raw = i < 0 ? "" : req.url.slice(i + 5);
  let target;
  try { target = new URL(/^https?%3A/i.test(raw) ? decodeURIComponent(raw) : raw); } catch { res.statusCode = 400; return res.end("bad url"); }
  if (!/^https?:$/.test(target.protocol) || !ALLOWED.some((r) => r.test(target.hostname))) { res.statusCode = 403; return res.end("blocked"); }
  // Newgrounds blocks server-side downloads. Resolve the real file link through boomlings' song info,
  // and keep the GD CDN mirror as a last resort.
  const ng = /^(www\.)?newgrounds\.com$/i.test(target.hostname) && /^\/audio\/download\/(\d+)/.exec(target.pathname);
  const alts = [];
  if (ng) {
    try {
      const r = await fetch("https://www.boomlings.com/database/getGJSongInfo.php", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "" }, body: `secret=Wmfd2893gb7&songID=${ng[1]}` });
      const m = /~\|~10~\|~([^~]+)~\|~/.exec(await r.text());
      if (m) { const u = new URL(decodeURIComponent(m[1])); if (ALLOWED.some((a) => a.test(u.hostname))) alts.push(u); }
    } catch {}
    alts.push(new URL(`https://geometrydashcontent.b-cdn.net/songs/${ng[1]}.mp3`));
  }
  const headers = { "user-agent": "" };
  for (const h of PASS_REQ) if (req.headers[h]) headers[h] = req.headers[h];
  let up;
  try {
    const body = ["GET", "HEAD"].includes(req.method) ? undefined : await readBody(req);
    up = await fetch(target, { method: req.method, headers, body, redirect: "follow" }).catch(() => null);
    for (const alt of alts) {
      if (up && up.status < 400) break;
      up = await fetch(alt, { method: req.method, headers, redirect: "follow" }).catch(() => up);
    }
    if (!up) throw new Error("fetch failed");
  } catch (e) { res.statusCode = 502; return res.end("upstream error: " + e.message); }
  res.statusCode = up.status;
  up.headers.forEach((v, k) => { if (!DROP_RES.includes(k)) res.setHeader(k, v); });
  if (req.method === "HEAD" || !up.body) return res.end();
  const { Readable } = require("stream");
  Readable.fromWeb(up.body).on("error", () => res.end()).pipe(res);
};
