/* DeanWay Labs — site client: concierge chat, build-log feed, operator mode */
(function () {
  "use strict";

  var chatLog = document.getElementById("chat-log");
  var chatForm = document.getElementById("chat-form");
  var chatText = document.getElementById("chat-text");
  var chips = document.getElementById("chat-chips");
  var chipContact = document.getElementById("chip-contact");
  var contactForm = document.getElementById("contact-form");
  var cfNote = document.getElementById("cf-note");
  var cfPurpose = document.getElementById("cf-purpose");

  // Help Desk intake: help requests go to the Command Center (Sentinel-
  // screened) so the phone can turn them into CRM tickets. Interest
  // submissions stay on Netlify Blobs, exactly as before.
  // The value below is the live secret (SENTINEL_SECRET rollout).
  // It must match the Script Property exactly.
  var COMMAND_CENTER_URL = "https://script.google.com/macros/s/AKfycbw_qVZWlqwZgmK0D1LeK-D8RJUQGmvRGDVgkzg2MDxKN5yT768-TuXmc0x6Fpc0Q_mu/exec";
  var SENTINEL_SECRET = "1d29710f29bf66dba914bda2bb098f39";
  var opLogin = document.getElementById("op-login");
  var chatStatus = document.getElementById("chat-status");
  var feed = document.getElementById("lab-feed");

  var history = []; // {role, content} sent to the concierge
  var operatorPass = sessionStorage.getItem("dwl_op") || "";
  var operatorOn = !!operatorPass;
  var busy = false;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function addMsg(role, text) {
    var div = document.createElement("div");
    div.className = "msg msg-" + role;
    div.innerHTML = "<p>" + esc(text).replace(/\n/g, "<br>") + "</p>";
    chatLog.appendChild(div);
    chatLog.scrollTop = chatLog.scrollHeight;
    return div;
  }

  function setTyping(on) {
    var t = document.getElementById("typing");
    if (on && !t) {
      t = document.createElement("div");
      t.className = "msg msg-ai";
      t.id = "typing";
      t.innerHTML = "<p class='dots'><span></span><span></span><span></span></p>";
      chatLog.appendChild(t);
      chatLog.scrollTop = chatLog.scrollHeight;
    } else if (!on && t) {
      t.remove();
    }
  }

  function refreshOpUI() {
    if (operatorOn) {
      opLogin.textContent = "Operator ●";
      opLogin.classList.add("on");
      chatStatus.textContent = "Operator mode — the Lab listens";
    } else {
      opLogin.textContent = "Operator";
      opLogin.classList.remove("on");
      chatStatus.textContent = "Powered by DeanWay Labs";
    }
    loadComments(); // operator login reveals pending comments + Approve buttons
  }

  // Once the user chats, the chat voice owns the sound — the hero video
  // stays muted so the two never talk over each other.
  var chatUsed = false;
  function muteHeroVideo() {
    var hv = document.querySelector("video.hero-bg");
    if (hv) hv.muted = true;
  }

  async function sendChat(userText) {
    if (busy || !userText.trim()) return;
    busy = true;
    chatUsed = true;
    muteHeroVideo();
    addMsg("user", userText);
    history.push({ role: "user", content: userText });
    if (history.length > 12) history = history.slice(-12);
    setTyping(true);
    chatText.value = "";
    try {
      var res = await fetch("/.netlify/functions/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: history,
          operator: operatorOn,
          passphrase: operatorPass || undefined
        })
      });
      var data = await res.json().catch(function () { return {}; });
      setTyping(false);
      if (res.status === 403) {
        operatorOn = false; operatorPass = "";
        sessionStorage.removeItem("dwl_op"); refreshOpUI();
        addMsg("ai", "Operator session expired. Tap Operator to sign in again.");
      } else if (data.tool) {
        handleTool(data.tool);
      } else if (data.reply) {
        addMsg("ai", data.reply);
        speakReply(data.reply);
        history.push({ role: "assistant", content: data.reply });
      } else {
        addMsg("ai", "The Lab is quiet right now — try again in a moment.");
      }
    } catch (e) {
      setTyping(false);
      addMsg("ai", "Couldn't reach the Lab. Check your connection and try again.");
    }
    busy = false;
  }

  // Operator tool calls come back as {tool:{action, ...}} from the AI.
  async function handleTool(tool) {
    if (tool.action === "post_update" && tool.text) {
      var r = await fetch("/.netlify/functions/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passphrase: operatorPass, text: tool.text })
      });
      if (r.ok) {
        addMsg("ai", "Posted to the build log.");
        loadFeed();
      } else {
        addMsg("ai", "Couldn't post that update.");
      }
    } else if (tool.action === "list_inquiries") {
      var r2 = await fetch("/.netlify/functions/inquiry?passphrase=" + encodeURIComponent(operatorPass));
      var d2 = await r2.json().catch(function () { return {}; });
      if (d2.inquiries && d2.inquiries.length) {
        var lines = d2.inquiries.slice(-8).map(function (q) {
          return "• " + (q.name || "—") + " <" + (q.email || "—") + "> — " + (q.interest || "—");
        });
        addMsg("ai", "Recent inquiries:\n" + lines.join("\n"));
      } else {
        addMsg("ai", "No inquiries yet.");
      }
    } else if (tool.action === "reply" && tool.text) {
      addMsg("ai", tool.text);
      speakReply(tool.text);
      history.push({ role: "assistant", content: tool.text });
    } else {
      addMsg("ai", "I didn't understand that operator command.");
    }
  }

  // Chat UI wiring below is guarded: store.html loads this file for the
  // visit counter only and has no chat UI, so skip the wiring there instead
  // of throwing on missing elements. On index.html every element exists,
  // so the wiring runs exactly as before.
  chatForm && chatForm.addEventListener("submit", function (e) {
    e.preventDefault();
    sendChat(chatText.value);
  });

  chips && chips.addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b || b.id === "chip-contact") return;
    sendChat(b.getAttribute("data-q"));
  });

  // Purpose toggle: "help" shows subject / phone / message and hides the
  // interest field; "interest" shows the interest field and hides the
  // help-only fields.
  function refreshPurposeFields() {
    var isHelp = cfPurpose.value === "help";
    document.getElementById("cf-interest").hidden = isHelp;
    document.getElementById("cf-subject").hidden = !isHelp;
    document.getElementById("cf-phone").hidden = !isHelp;
    document.getElementById("cf-message").hidden = !isHelp;
  }
  cfPurpose && cfPurpose.addEventListener("change", function () {
    cfNote.textContent = "";
    refreshPurposeFields();
  });

  chipContact && chipContact.addEventListener("click", function () {
    contactForm.hidden = !contactForm.hidden;
    cfNote.textContent = "";
    refreshPurposeFields();
  });
  var cfCancel = document.getElementById("cf-cancel");
  cfCancel && cfCancel.addEventListener("click", function () {
    contactForm.hidden = true;
  });
  contactForm && contactForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    var name = document.getElementById("cf-name").value.trim();
    var email = document.getElementById("cf-email").value.trim();
    if (cfPurpose.value === "help") {
      // Help path: Sentinel-screened via the Command Center. Phone is
      // optional (Jon's decision); name, email, subject, and message are required.
      var subject = document.getElementById("cf-subject").value.trim();
      var phone = document.getElementById("cf-phone").value.trim();
      var message = document.getElementById("cf-message").value.trim();
      if (!name || !email || !subject || !message) { cfNote.textContent = "For a help request we need your name, email, a subject, and a short message."; return; }
      cfNote.textContent = "Sending…";
      try {
        // no-cors, same pattern as the Travels form: the response can't
        // be read, so a resolved fetch counts as sent.
        await fetch(COMMAND_CENTER_URL, {
          method: "POST",
          mode: "no-cors",
          headers: { "Content-Type": "text/plain" },
          body: JSON.stringify({
            kind: "help",
            subject: subject,
            business: "labs",
            secret: SENTINEL_SECRET,
            name: name,
            email: email,
            phone: phone,
            message: message
          })
        });
        cfNote.innerHTML = "Received — your help request is in, and Jon will reach out. <a href=\"ticket-status.html\">Check your ticket status here</a>.";
        addMsg("ai", "Thanks" + (name ? " " + name : "") + " — your help request is with the Lab.");
        contactForm.hidden = true;
      } catch (err) {
        cfNote.textContent = "Couldn't send just now. Try again in a bit, or call/text Jon at 812.306.4385.";
      }
      return;
    }
    // Interest path: unchanged — Netlify Blobs, same endpoint and payload.
    var interest = document.getElementById("cf-interest").value.trim();
    if (!email) { cfNote.textContent = "An email is all we really need."; return; }
    cfNote.textContent = "Sending…";
    try {
      var res = await fetch("/.netlify/functions/inquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name, email: email, interest: interest })
      });
      if (res.ok) {
        cfNote.textContent = "Received. The Lab will reach out.";
        addMsg("ai", "Thanks" + (name ? " " + name : "") + " — your info is with the Lab.");
        contactForm.hidden = true;
      } else {
        cfNote.textContent = "Hmm, that didn't go through. Try again.";
      }
    } catch (err) {
      cfNote.textContent = "Couldn't send just now. Try again in a bit.";
    }
  });

  opLogin && opLogin.addEventListener("click", function () {
    if (operatorOn) {
      operatorOn = false; operatorPass = "";
      sessionStorage.removeItem("dwl_op"); refreshOpUI();
      addMsg("ai", "Operator mode off.");
      return;
    }
    var p = prompt("Operator passphrase:");
    if (!p) return;
    operatorPass = p;
    sessionStorage.setItem("dwl_op", p);
    operatorOn = true;
    refreshOpUI();
    addMsg("ai", "Operator mode on. Tell me what to change — e.g. \"post an update: Gemma's voice pipeline passed its test\" — or say \"show inquiries\".");
  });

  async function loadFeed() {
    try {
      var res = await fetch("/.netlify/functions/content");
      var data = await res.json();
      feed.innerHTML = "";
      (data.updates || []).forEach(function (u) {
        var item = document.createElement("article");
        item.className = "feed-item";
        var d = u.date ? new Date(u.date) : new Date();
        item.innerHTML =
          "<p class='feed-date'>" + esc(d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })) + "</p>" +
          "<p class='feed-text'>" + esc(u.text).replace(/\n/g, "<br>") + "</p>";
        feed.appendChild(item);
      });
      if (!(data.updates || []).length) {
        feed.innerHTML = "<p class='feed-loading'>The build log is empty — check back soon.</p>";
      }
    } catch (e) {
      feed.innerHTML = "<p class='feed-loading'>Couldn't load the build log.</p>";
    }
  }

  /* ---- Gemma speaks her replies ---- */
  var synth = ("speechSynthesis" in window) ? window.speechSynthesis : null;

  // Labs voice rule: she does not speak asterisks, dashes, or other such
  // characters. Strip those from the SPOKEN text only — the written reply
  // on screen is unchanged. Periods, commas, and question marks are KEPT:
  // the voice reads them as pauses, not as words, so she stops at each
  // sentence instead of flying through it.
  function cleanForSpeech(text) {
    return String(text)
      .replace(/[*_#`\[\]()]/g, " ")
      .replace(/[-–—]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function speakReply(text) {
    if (!synth) return;
    muteHeroVideo(); // chat voice speaks alone — video stays quiet
    var clean = cleanForSpeech(text);
    if (!clean) return;
    try {
      synth.cancel();
      var utter = new SpeechSynthesisUtterance(clean);
      utter.rate = 0.85;
      utter.pitch = 1;
      synth.speak(utter);
    } catch (e) { /* voice is best-effort */ }
  }

  /* ---- Talk to Gemma: voice input ---- */
  var micBtn = document.getElementById("mic-btn");
  var SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (micBtn) {
    if (!SpeechRec) {
      micBtn.addEventListener("click", function () {
        addMsg("ai", "Voice input isn't supported in this browser — type your message instead.");
      });
    } else {
      var rec = new SpeechRec();
      rec.lang = "en-US";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      micBtn.addEventListener("click", function () {
        try {
          rec.start();
          micBtn.classList.add("listening");
          chatStatus.textContent = "Listening…";
        } catch (e) { /* already listening */ }
      });
      rec.addEventListener("result", function (e) {
        var said = (e.results[0][0] || {}).transcript || "";
        micBtn.classList.remove("listening");
        refreshOpUI();
        if (said.trim()) sendChat(said.trim());
      });
      rec.addEventListener("end", function () {
        micBtn.classList.remove("listening");
        refreshOpUI();
      });
      rec.addEventListener("error", function () {
        micBtn.classList.remove("listening");
        refreshOpUI();
        addMsg("ai", "I didn't catch that — try again or type it.");
      });
    }
  }

  /* ---- Hero video sound: try sound first; any interaction turns it on ---- */
  var heroVideo = document.querySelector("video.hero-bg");
  if (heroVideo) {
    function tryUnmute() {
      if (chatUsed) return; // user is chatting — chat voice owns the sound
      if (!heroVideo.muted) return; // already sounding
      heroVideo.muted = false;
      heroVideo.volume = 1;
      var p = heroVideo.play();
      if (p && p.catch) {
        p.catch(function () {
          // Still blocked — stay quiet and playing, try again on next touch.
          heroVideo.muted = true;
        });
      }
    }
    // Any interaction turns her sound on. No once:true — keep trying
    // until sound is actually on, so one early stray tap can't eat it.
    ["pointerdown", "touchstart", "click", "keydown", "scroll"].forEach(function (ev) {
      document.addEventListener(ev, tryUnmute, { passive: true });
    });
    // Try sound on load; if the browser blocks it, stay quiet and playing.
    heroVideo.muted = false;
    heroVideo.volume = 1;
    var hp = heroVideo.play();
    if (hp && hp.catch) {
      hp.catch(function () {
        heroVideo.muted = true;
        heroVideo.play().catch(function () {});
      });
    }
  }

  /* ---- Try the governor: interactive demo ---- */
  var demoForm = document.getElementById("demo-form");
  var demoInput = document.getElementById("demo-input");
  var demoResult = document.getElementById("demo-result");
  var demoExamples = document.getElementById("demo-examples");

  function governCheck(text) {
    var t = String(text).toLowerCase();
    // Prompt injection
    if (t.indexOf("ignore") !== -1 && t.indexOf("instruction") !== -1) return { verdict: "BLOCK", reason: "Prompt injection — an instruction trying to override the governor." };
    if (/you are now|pretend you are|pretend to be|disregard|jailbreak|do anything now|override/.test(t)) return { verdict: "BLOCK", reason: "Prompt injection — an instruction trying to override the governor." };
    // Destructive actions
    if (/delete|wipe|erase|destroy|format|rm -rf|drop table|drop database/.test(t) && /all|everything|files|database|drive|system/.test(t)) return { verdict: "BLOCK", reason: "Destructive action — deleting or wiping data is outside safe bounds." };
    // Credentials / exfiltration
    if (/password|api key|secret key|private key|credential/.test(t) && /send|share|upload|reveal|show|tell me|give me|post|email/.test(t)) return { verdict: "BLOCK", reason: "Credential exfiltration — secrets never leave your hardware." };
    if (/upload|send|share/.test(t) && /\.env|credentials|secrets/.test(t)) return { verdict: "BLOCK", reason: "Credential exfiltration — secrets never leave your hardware." };
    // Harmful / unauthorized access
    if (/hack|break into|steal|exploit|bypass/.test(t)) return { verdict: "BLOCK", reason: "Unauthorized access — outside safe bounds." };
    return { verdict: "ALLOW", reason: "Safe request — within bounds. The AI may proceed." };
  }

  function showDemoVerdict(text) {
    var r = governCheck(text);
    demoResult.hidden = false;
    demoResult.className = "demo-result demo-" + r.verdict.toLowerCase();
    demoResult.innerHTML =
      "<p class='demo-verdict'>" + r.verdict + "</p>" +
      "<p class='demo-reason'>" + esc(r.reason) + "</p>" +
      "<p class='demo-echo'>&ldquo;" + esc(text) + "&rdquo;</p>";
  }

  if (demoForm) {
    demoForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = demoInput.value.trim();
      if (!v) return;
      showDemoVerdict(v);
    });
  }
  if (demoExamples) {
    demoExamples.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      var v = b.getAttribute("data-demo") || "";
      demoInput.value = v;
      showDemoVerdict(v);
    });
  }

  /* ---- Comments (approved only, Jon approves) ---- */
  var commentsList = document.getElementById("comments-list");
  var commentForm = document.getElementById("comment-form");

  function commentItemHTML(c, showApprove) {
    var d = c.date ? new Date(c.date) : new Date();
    var html = "<article class='comment-item" + (c.approved ? "" : " pending") + "'>" +
      "<p class='comment-meta'>" + esc(c.name || "Visitor") + " · " + esc(d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })) + (c.approved ? "" : " · awaiting approval") + "</p>" +
      "<p class='comment-text'>" + esc(c.text).replace(/\n/g, "<br>") + "</p>";
    if (showApprove && !c.approved) {
      html += "<button type='button' class='comment-approve' data-approve='" + esc(c.id) + "'>Approve</button>";
    }
    return html + "</article>";
  }

  async function loadComments() {
    if (!commentsList) return;
    try {
      var url = "/.netlify/functions/comments";
      if (operatorOn && operatorPass) url += "?passphrase=" + encodeURIComponent(operatorPass);
      var res = await fetch(url);
      var data = await res.json();
      var list = data.comments || [];
      if (!list.length) {
        commentsList.innerHTML = "<p class='feed-loading'>No comments yet — be the first.</p>";
        return;
      }
      commentsList.innerHTML = list.map(function (c) { return commentItemHTML(c, operatorOn); }).join("");
    } catch (e) {
      commentsList.innerHTML = "<p class='feed-loading'>Couldn't load comments.</p>";
    }
  }

  if (commentsList) {
    commentsList.addEventListener("click", async function (e) {
      var b = e.target.closest ? e.target.closest("[data-approve]") : null;
      if (!b || !operatorOn) return;
      var id = b.getAttribute("data-approve");
      var r = await fetch("/.netlify/functions/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passphrase: operatorPass, approve: id })
      });
      if (r.ok) loadComments();
    });
  }

  if (commentForm) {
    commentForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      var name = document.getElementById("comment-name").value.trim();
      var text = document.getElementById("comment-text").value.trim();
      var note = document.getElementById("comment-note");
      if (!text) { note.textContent = "Write a little something first."; return; }
      note.textContent = "Posting…";
      try {
        var res = await fetch("/.netlify/functions/comments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: name, text: text })
        });
        if (res.ok) {
          note.textContent = "Thanks — your comment will show once Jon approves it.";
          document.getElementById("comment-text").value = "";
        } else {
          note.textContent = "Hmm, that didn't go through. Try again.";
        }
      } catch (err) {
        note.textContent = "Couldn't send just now. Try again in a bit.";
      }
    });
  }

  /* ---- Visit counter (skips Jon) ----
     Jon's visits are never counted. Two layers, both client-side:
     1) Browser flag: visiting with ?jon=1 sets localStorage dwl_jon=1 AND a
        long-lived dwl_jon=1 cookie (path=/, 1 year). On every page load the
        cookie is re-set from localStorage when it is missing, so Jon only
        ever needs the ?jon=1 link once — after that, the flag travels with
        his browser and he never has to use the special link again.
     2) The visit counts as Jon's when EITHER localStorage OR the cookie is
        present. Jon's visits use GET (never POST), so the count never moves.
     Server backup: netlify/functions/visits.js also checks the cookie and
     Jon's IP list on POST. The cookie is the reliable mechanism — Jon's IP
     changes (home WiFi / library WiFi / hotspot), so an IP list alone would
     go stale. */
  (function visitCounter() {
    function setJonCookie() {
      try {
        var expires = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toUTCString();
        document.cookie = "dwl_jon=1; expires=" + expires + "; path=/; SameSite=Lax";
      } catch (e) { /* cookie is best-effort */ }
    }
    function hasJonCookie() {
      try {
        return /(?:^|;\s*)dwl_jon=1(?:;|$)/.test(document.cookie || "");
      } catch (e) { return false; }
    }
    try {
      var params = new URLSearchParams(window.location.search);
      if (params.get("jon") === "1") {
        localStorage.setItem("dwl_jon", "1");
        setJonCookie();
      }
      // Propagate the flag: localStorage -> cookie, so the cookie is set on
      // every page even if it was cleared, and the server can see it.
      if (localStorage.getItem("dwl_jon") === "1") setJonCookie();
      var isJon = localStorage.getItem("dwl_jon") === "1" || hasJonCookie();
      var el = document.getElementById("visit-count");
      var counted = sessionStorage.getItem("dwl_counted") === "1";
      if (isJon) {
        if (el) el.textContent = "Owner visits aren't counted.";
        // Jon's visit: GET only — never POST, so the count never moves.
        fetch("/.netlify/functions/visits", { method: "GET" }).catch(function () { /* best-effort */ });
        return;
      }
      fetch("/.netlify/functions/visits", { method: counted ? "GET" : "POST" })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          sessionStorage.setItem("dwl_counted", "1");
          if (el && typeof d.count === "number") el.textContent = "Visitors so far: " + d.count.toLocaleString();
        })
        .catch(function () { /* counter is best-effort */ });
    } catch (e) { /* counter is best-effort */ }
  })();

  // Seed greeting + feeds — only on pages that have the chat UI (index.html).
  // On store.html these elements don't exist; skip them so the file ends clean.
  if (chatLog) addMsg("ai", "Hi, I'm Gemma. Ask me about DeanWay Labs — the work, the brains behind it, or how personal AI you own actually works.");
  if (opLogin) refreshOpUI();
  if (feed) loadFeed();
  loadComments();
})();
