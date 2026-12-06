// Standalone server for hosts that run a normal Node process (Render, Railway, Fly, a VPS).
// Same contract as the Vercel function: GET/POST /?url=<full target url>
const http = require("http");
const handler = require("./api/proxy.js");

http.createServer((req, res) => {
  if (req.url === "/health") { res.statusCode = 200; return res.end("ok"); }
  handler(req, res).catch((e) => { try { res.statusCode = 500; res.end("proxy error: " + e.message); } catch (_) {} });
}).listen(process.env.PORT || 3000, () => console.log("gd proxy listening on", process.env.PORT || 3000));
