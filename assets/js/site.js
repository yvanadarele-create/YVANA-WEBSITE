/**
 * Site behaviour. Small on purpose.
 *
 * Everything here is an enhancement: the pages are complete and readable with
 * JavaScript switched off or failed. The reveal animation is applied by
 * adding a class to <html>, so content is never hidden by CSS that JS might
 * not arrive to undo.
 */
(function () {
  "use strict";

  /* --- mobile navigation ------------------------------------------------ */

  var toggle = document.querySelector(".nav__toggle");
  var nav = document.getElementById("nav");

  if (toggle && nav) {
    var setOpen = function (open) {
      nav.dataset.open = open ? "true" : "false";
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    };
    setOpen(false);

    toggle.addEventListener("click", function () {
      setOpen(nav.dataset.open !== "true");
    });

    // Close on navigation, on Escape, and when the viewport grows past the
    // breakpoint — otherwise a menu opened on a phone stays open when a
    // tablet is rotated, covering the page with an invisible panel.
    nav.addEventListener("click", function (e) {
      if (e.target.closest("a")) setOpen(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.dataset.open === "true") {
        setOpen(false);
        toggle.focus();
      }
    });
    var wide = window.matchMedia("(min-width: 54.0625rem)");
    var onWide = function (e) { if (e.matches) setOpen(false); };
    if (wide.addEventListener) wide.addEventListener("change", onWide);
    else if (wide.addListener) wide.addListener(onWide);
  }

  /* --- masthead hairline on scroll -------------------------------------- */

  var masthead = document.getElementById("masthead");
  if (masthead) {
    var onScroll = function () {
      masthead.dataset.scrolled = window.scrollY > 8 ? "true" : "false";
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  /* --- scroll reveal ----------------------------------------------------- */

  // Applied only where IntersectionObserver exists. Elements are marked with
  // data-reveal at runtime rather than in the markup, so a browser without
  // the observer, or a user who prefers reduced motion, simply sees the page.
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if ("IntersectionObserver" in window && !reduced) {
    var targets = document.querySelectorAll(
      "main section > .wrap > *, main .index__row, main .fact, main .video"
    );
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-in");
          io.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 }
    );
    Array.prototype.forEach.call(targets, function (el, i) {
      // The first screenful is never hidden: revealing content that is
      // already in view just makes the page look slow.
      if (el.getBoundingClientRect().top < window.innerHeight * 0.9) return;
      el.setAttribute("data-reveal", "");
      if (i % 3) el.setAttribute("data-reveal-delay", String(i % 3));
      io.observe(el);
    });
  }

  /* --- contact form ------------------------------------------------------ */

  /**
   * Posts to /api/contact, a function in this same deployment that hands the
   * message to Brevo. Same origin, so no CORS and no third-party form
   * service holding anyone's message.
   *
   * The mailto fallback below is kept and is not dead code: set ENDPOINT to
   * null and the form goes back to composing the message in the visitor's
   * own mail client rather than becoming a button that does nothing.
   */
  var ENDPOINT = "/api/contact";

  var form = document.getElementById("contact-form");
  var status = document.getElementById("cf-status");

  if (form && status) {
    var say = function (tone, html) {
      status.dataset.tone = tone;
      status.innerHTML = html;
    };

    form.addEventListener("submit", function (e) {
      e.preventDefault();

      var name = form.elements["name"].value.trim();
      var email = form.elements["email"].value.trim();
      var subject = form.elements["subject"].value;
      var message = form.elements["message"].value.trim();

      if (!name || !email || !message) {
        say("error", "Please fill in your name, your email and a message.");
        return;
      }
      // Deliberately loose: the only thing worth checking in a browser is
      // that it looks like an address at all. The real check is whether a
      // reply arrives.
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        say("error", "That email address does not look right.");
        return;
      }

      if (!ENDPOINT) {
        var body =
          "From: " + name + " <" + email + ">\n" +
          "Subject area: " + subject + "\n\n" +
          message;
        var href =
          "mailto:dareleyvana@harmonyverify.org" +
          "?subject=" + encodeURIComponent("[Site] " + subject) +
          "&body=" + encodeURIComponent(body);
        say("ok", "Opening your email client with this message ready to send.");
        window.location.href = href;
        return;
      }

      var btn = form.querySelector("button[type=submit]");
      if (btn) btn.disabled = true;
      say("", "Sending…");

      fetch(ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({
          name: name, email: email, subject: subject, message: message,
          // Hidden from people, irresistible to bots. Read by the function.
          website: (form.elements["website"] && form.elements["website"].value) || "",
        }),
      })
        .then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (data) {
            // The function explains itself; "the server returned 400" does not.
            if (!res.ok) throw new Error(data.error || "the server returned " + res.status);
            return data;
          });
        })
        .then(function () {
          form.reset();
          say("ok", "Thank you — your message was sent. I will reply as soon as I can.");
        })
        .catch(function (err) {
          say(
            "error",
            "That did not send (" + (err.message || "unknown error") +
              "). Please email <a href=\"mailto:dareleyvana@harmonyverify.org\">dareleyvana@harmonyverify.org</a> instead."
          );
        })
        .finally(function () {
          if (btn) btn.disabled = false;
        });
    });
  }
  /* --- latest videos ------------------------------------------------------ */

  /**
   * Fills the creator page's video grid from /api/videos, which reads the
   * channel's public RSS feed. Loaded at view time rather than build time,
   * so a new upload shows up without anyone redeploying the site.
   *
   * The thumbnail is a link, not an embedded player. Twelve YouTube iframes
   * on one page load twelve copies of YouTube's player and set cookies for a
   * visitor who has not asked to watch anything. A click gets them to the
   * video just as fast.
   */
  var videoBox = document.querySelector("[data-videos]");
  if (videoBox) {
    var esc = function (v) {
      return String(v == null ? "" : v)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    };
    var when = function (iso) {
      if (!iso) return "";
      var d = new Date(iso);
      if (isNaN(d.getTime())) return "";
      return d.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
    };
    var channel = "https://www.youtube.com/@yvqueen.official";
    var fallback = function (msg) {
      videoBox.innerHTML =
        '<p class="video__loading">' + esc(msg) +
        ' <a href="' + channel + '" rel="noopener">See the channel on YouTube</a></p>';
    };

    fetch("/api/videos", { headers: { accept: "application/json" } })
      .then(function (res) { return res.json(); })
      .then(function (data) {
        var list = (data && data.videos) || [];
        if (!list.length) {
          fallback(data && data.error ? "The videos could not be loaded." : "No videos published yet.");
          return;
        }
        videoBox.innerHTML = list
          .map(function (v) {
            return (
              '<figure class="video">' +
                '<a class="video__frame" href="' + esc(v.url) + '" rel="noopener" ' +
                   'aria-label="Watch: ' + esc(v.title) + '">' +
                  '<img src="' + esc(v.thumbnail) + '" alt="" loading="lazy" decoding="async" ' +
                       'width="480" height="360">' +
                  '<span class="video__play" aria-hidden="true">\u25B6</span>' +
                '</a>' +
                '<figcaption>' + esc(v.title) +
                  (when(v.published) ? ' <span class="video__date">' + esc(when(v.published)) + "</span>" : "") +
                "</figcaption>" +
              "</figure>"
            );
          })
          .join("");
      })
      .catch(function () {
        fallback("The videos could not be loaded.");
      });
  }
})();
