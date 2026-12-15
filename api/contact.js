/**
 * The contact form's backend.
 *
 * Takes a POST from /contact and sends it on through Brevo's transactional
 * API, so a message written on the site arrives as an ordinary email.
 *
 * TWO THINGS THAT LOOK LIKE DETAILS AND ARE NOT.
 *
 * 1. THE SENDER IS ALWAYS HER OWN ADDRESS, never the visitor's. Putting the
 *    visitor's address in `sender` would be forging a From header for a
 *    domain we cannot sign for: SPF and DKIM would both fail, DMARC with it,
 *    and the message would be filed as spam or rejected outright. The
 *    visitor's address goes in `replyTo`, which is what it is for — hitting
 *    reply still writes to them.
 *
 * 2. NOTHING FROM THE FORM IS EVER LOGGED. Not the message, not the address,
 *    not the name. A contact form is where someone writes something they
 *    would not post in public, and a log is a place that outlives the
 *    intention. Errors log their own cause and nothing the visitor typed.
 */

const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";

/** Her verified Brevo sender. The domain is authenticated; the address is not a guess. */
const OWNER = "dareleyvana@harmonyverify.org";
const OWNER_NAME = "Affriee Darele Yvana";

/** Generous for a person, small enough that nobody can post a novel. */
const LIMITS = { name: 120, email: 254, subject: 120, message: 5000 };

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      // The form is served from this same origin. Nothing else needs to post
      // here, so nothing else is invited to.
      "cache-control": "no-store",
    },
  });

/** Deliberately loose. The only real test of an address is whether a reply arrives. */
const looksLikeEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

const clean = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/**
 * A header cannot contain a newline. Someone putting one in the name field is
 * not filling in a form, so the whole submission is refused rather than
 * quietly repaired — a repaired injection attempt is still an attempt.
 */
const hasControlChars = (v) => /[\r\n\u0000-\u001f\u007f]/.test(v);

export default {
  async fetch(request) {
    if (request.method !== "POST") {
      return json(405, { error: "Send a POST." });
    }

    const key = process.env.BREVO_API_KEY;
    if (!key) {
      // Said plainly rather than returning a cheerful 200 the form would
      // report as success. A form that says it sent and did not is worse
      // than one that says it is broken.
      console.error("contact: BREVO_API_KEY is not set on this deployment");
      return json(503, {
        error: "The form is not configured to send yet. Please email directly.",
      });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json(400, { error: "That request was not readable JSON." });
    }

    // A field no human sees and no human fills in. Bots fill in everything.
    if (clean(body.website, 200) !== "" || clean(body.company, 200) !== "") {
      // Answered as success on purpose: a bot told it failed tries again,
      // and nothing was sent either way.
      return json(200, { ok: true });
    }

    const name = clean(body.name, LIMITS.name);
    const email = clean(body.email, LIMITS.email);
    const subject = clean(body.subject, LIMITS.subject) || "Message from the website";
    const message = clean(body.message, LIMITS.message);

    if (!name || !email || !message) {
      return json(400, { error: "Please include your name, your email and a message." });
    }
    if (!looksLikeEmail(email)) {
      return json(400, { error: "That email address does not look right." });
    }
    if (hasControlChars(name) || hasControlChars(email) || hasControlChars(subject)) {
      return json(400, { error: "That request could not be processed." });
    }

    const res = await fetch(BREVO_ENDPOINT, {
      method: "POST",
      headers: {
        "api-key": key,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: { name: OWNER_NAME, email: OWNER },
        to: [{ email: OWNER, name: OWNER_NAME }],
        // The whole point: she reads it and presses reply.
        replyTo: { email, name },
        subject: `[Site] ${subject} — ${name}`,
        textContent:
          `${message}\n\n` +
          `—\nFrom: ${name} <${email}>\n` +
          `Subject area: ${subject}\n` +
          `Sent from the contact form on affriee-darele-yvana.vercel.app`,
      }),
    });

    if (!res.ok) {
      // Brevo's status and its own error code, never the visitor's message.
      let code = "";
      try {
        const err = await res.json();
        code = typeof err?.code === "string" ? err.code : "";
      } catch {
        /* body was not JSON; the status alone is the signal */
      }
      console.error(`contact: brevo returned ${res.status}${code ? ` (${code})` : ""}`);
      return json(502, {
        error: "That did not send. Please email directly while I look at it.",
      });
    }

    return json(200, { ok: true });
  },
};
