/* Exercises every branch that does not need Brevo, plus the Brevo call with
   fetch stubbed, so the whole path is checked without sending anything. */
const mod = await import("../api/contact.js");
const fn = mod.default.fetch;

const post = (body, method = "POST") =>
  new Request("https://x/api/contact", {
    method,
    headers: { "content-type": "application/json" },
    body: method === "POST" ? JSON.stringify(body) : undefined,
  });

const check = async (label, req, wantStatus, wantIn) => {
  const res = await fn(req);
  const text = await res.text();
  const ok = res.status === wantStatus && (!wantIn || text.includes(wantIn));
  console.log(`${ok ? "ok  " : "FAIL"} ${label.padEnd(44)} ${res.status} ${text.slice(0, 68)}`);
  return ok;
};

let pass = 0, total = 0;
const t = async (...a) => { total++; if (await check(...a)) pass++; };

delete process.env.BREVO_API_KEY;
await t("GET is refused",                     post({}, "GET"), 405);
await t("no API key says so, does not fake ok", post({ name:"A", email:"a@b.co", message:"hi" }), 503, "not configured");

process.env.BREVO_API_KEY = "test-key-not-real";
await t("unreadable body",                    new Request("https://x", { method:"POST", body:"{{{" }), 400, "readable");
await t("missing message",                    post({ name:"A", email:"a@b.co" }), 400, "include your name");
await t("bad email",                          post({ name:"A", email:"nope", message:"hi" }), 400, "does not look right");
await t("newline in name is refused",         post({ name:"A\r\nBcc: x@y.z", email:"a@b.co", message:"hi" }), 400, "could not be processed");
await t("honeypot filled returns a quiet ok", post({ name:"A", email:"a@b.co", message:"hi", website:"spam.ru" }), 200, '"ok":true');

// Now stub fetch and check what is actually sent to Brevo.
let captured = null;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  captured = { url, headers: init.headers, body: JSON.parse(init.body) };
  return new Response(JSON.stringify({ messageId: "<x@brevo>" }), { status: 201 });
};
await t("a good message sends",               post({ name:"Dr Jane Roe", email:"j.roe@ucl.ac.uk", subject:"Product discussion", message:"Hello there." }), 200, '"ok":true');

console.log("\n--- what was sent to Brevo ---");
console.log("url        :", captured.url);
console.log("api-key    :", captured.headers["api-key"] === "test-key-not-real" ? "sent in header (value not printed)" : "MISSING");
console.log("sender     :", JSON.stringify(captured.body.sender));
console.log("to         :", JSON.stringify(captured.body.to));
console.log("replyTo    :", JSON.stringify(captured.body.replyTo));
console.log("subject    :", captured.body.subject);
total++; 
const senderIsOwner = captured.body.sender.email === "dareleyvana@harmonyverify.org";
const replyIsVisitor = captured.body.replyTo.email === "j.roe@ucl.ac.uk";
if (senderIsOwner && replyIsVisitor) { pass++; console.log("\nok   sender is her address, replyTo is the visitor's"); }
else console.log("\nFAIL sender/replyTo are the wrong way round");

// Brevo failing must not look like success.
globalThis.fetch = async () => new Response(JSON.stringify({ code: "unauthorized" }), { status: 401 });
await t("brevo 401 surfaces as a failure",    post({ name:"A", email:"a@b.co", message:"hi" }), 502, "did not send");
globalThis.fetch = realFetch;

console.log(`\n${pass}/${total} passed`);
process.exit(pass === total ? 0 : 1);
