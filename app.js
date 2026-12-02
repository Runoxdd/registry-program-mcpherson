(function () {
  var E = window.EVENT;
  if (!E) return;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ---------- links ---------- */
  function ext(a, url) { a.href = url; a.target = "_blank"; a.rel = "noopener"; }
  $all("[data-register]").forEach(function (a) { ext(a, E.registerUrl); });
  $all("[data-past]").forEach(function (a) { ext(a, E.pastLectureUrl); });
  $all("[data-rec]").forEach(function (a) { ext(a, E.lectureRecording || E.pastLectureUrl); });
  $all("[data-map]").forEach(function (a) { ext(a, E.mapUrl); });
  $all("[data-email]").forEach(function (el) { el.textContent = E.email; });
  $all("[data-mailto]").forEach(function (a) { a.href = "mailto:" + E.email; });
  if (E.whatsapp) {
    $all("[data-wa-number]").forEach(function (el) { el.textContent = E.whatsapp.display; });
    $all("[data-wa]").forEach(function (a) {
      ext(a, "https://wa.me/" + E.whatsapp.number + "?text=" + encodeURIComponent("Hello, I have an enquiry about the McPherson University Registry Lecture 2026."));
    });
  }

  if (E.onlineUrl) {
    var ol = $("#online-link");
    ext(ol, E.onlineUrl); ol.hidden = false;
    $("#online-text").textContent = "The lecture will be streamed live. Use the link below to join on the day.";
  }

  var gcal = $("#gcal");
  if (gcal) {
    var st = new Date(E.lectureStart).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    gcal.href = "https://calendar.google.com/calendar/render?action=TEMPLATE" +
      "&text=" + encodeURIComponent(E.lectureTitle + ": " + E.theme) +
      "&dates=" + st + "/" + st +
      "&details=" + encodeURIComponent(E.theme + ": " + E.subtheme + "\nRegister: " + E.registerUrl) +
      "&location=" + encodeURIComponent(E.venue + ", " + E.venueDetail);
  }

  /* ---------- speakers ---------- */
  var EXT = '<svg class="ext" viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5h-2v7h7v-2M7 2.5h2.5V5M9.5 2.5 5.5 6.5" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';
  function paras(text) { return text.split(/\n\n+/); }
  var LINK_RE = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
  function plain(text) { return text.replace(LINK_RE, "$1"); }
  function richPara(text) {
    var out = "", last = 0, m;
    LINK_RE.lastIndex = 0;
    while ((m = LINK_RE.exec(text))) {
      out += esc(text.slice(last, m.index)) +
        '<a class="bio-link" href="' + esc(m[2]) + '" target="_blank" rel="noopener">' + esc(m[1]) + EXT + "</a>";
      last = LINK_RE.lastIndex;
    }
    return out + esc(text.slice(last));
  }
  function nameHtml(sp) {
    if (!sp.link) return esc(sp.name);
    return '<a class="name-link" href="' + esc(sp.link.url) + '" target="_blank" rel="noopener" aria-label="' + esc(sp.name) + ' on ' + esc(sp.link.label) + ' (opens in a new tab)">' + esc(sp.name) + EXT + "</a>";
  }
  function bioHtml(sp) {
    if (!sp.bio) return '<p class="bio bio-pending">Biography to be published shortly.</p>';
    return '<p class="bio bio-excerpt">' + esc(plain(paras(sp.bio)[0])) + "</p>" +
      '<button class="text-link bio-open" type="button" data-bio="' + esc(sp.id) + '">Read full biography</button>';
  }
  $("#speaker-list").innerHTML = E.speakers.map(function (sp) {
    return (
      '<article class="speaker" id="speaker-' + esc(sp.id) + '">' +
        '<figure class="speaker-photo"><img src="' + esc(sp.photo) + '" alt="Portrait of ' + esc(sp.name) + '" loading="lazy" width="640" height="800"></figure>' +
        '<div class="speaker-body">' +
          '<p class="speaker-role">' + esc(sp.role) + "</p>" +
          "<h3>" + nameHtml(sp) + "</h3>" +
          (sp.postnominals ? '<p class="speaker-pn">' + esc(sp.postnominals) + "</p>" : "") +
          '<p class="speaker-title">' + esc(sp.title) + "</p>" +
          bioHtml(sp) +
        "</div>" +
      "</article>"
    );
  }).join("");

  /* ---------- biography pop-up ---------- */
  var dlg = $("#bio-dialog");
  var lastOpener = null;
  function openBio(id, opener) {
    var sp = E.speakers.filter(function (s) { return s.id === id; })[0];
    if (!sp) {
      var aw = (E.awardees || []).filter(function (x) { return x.id === id; })[0];
      if (!aw) return;
      sp = { name: aw.name, photo: aw.photo, role: "McU Registry Social Impact Awardee", title: "", bio: aw.bio, bioTitle: aw.bioTitle,
             link: aw.linkedin ? { label: "LinkedIn", url: aw.linkedin } : null,
             links: aw.linkedin ? [{ label: "LinkedIn", url: aw.linkedin }] : [] };
    }
    $("#bio-photo").src = sp.photo; $("#bio-photo").alt = "Portrait of " + sp.name;
    $("#bio-role").textContent = sp.role;
    $("#bio-name").innerHTML = nameHtml(sp);
    $("#bio-pn").textContent = sp.postnominals || ""; $("#bio-pn").hidden = !sp.postnominals;
    $("#bio-title").textContent = sp.title;
    $("#bio-tagline").textContent = sp.bioTitle || ""; $("#bio-tagline").hidden = !sp.bioTitle;
    $("#bio-links").innerHTML = (sp.links || []).map(function (l) {
      return '<a class="text-link" href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.label) + EXT + "</a>";
    }).join("");
    $("#bio-text").innerHTML = paras(sp.bio).map(function (p) { return "<p>" + richPara(p) + "</p>"; }).join("");
    lastOpener = opener || null;
    if (dlg.showModal) { dlg.showModal(); } else { dlg.setAttribute("open", ""); }
    dlg.scrollTop = 0; $(".bio-dialog-inner").scrollTop = 0;
    $("#bio-close").focus();
  }
  function closeBio() {
    if (dlg.close) { dlg.close(); } else { dlg.removeAttribute("open"); }
  }
  if (dlg) {
    dlg.addEventListener("close", function () { if (lastOpener) lastOpener.focus(); });
    $("#bio-close").addEventListener("click", closeBio);
    dlg.addEventListener("click", function (e) { if (e.target === dlg) closeBio(); });
    $all(".bio-open").forEach(function (b) {
      b.addEventListener("click", function () { openBio(b.getAttribute("data-bio"), b); });
    });
  }

  /* ---------- shared dialog helpers ---------- */
  function showDialog(d) { if (d.showModal) { d.showModal(); } else { d.setAttribute("open", ""); } }
  function hideDialog(d) { if (d.close) { d.close(); } else { d.removeAttribute("open"); } }
  $all("dialog").forEach(function (d) {
    $all("[data-close]", d).forEach(function (b) { b.addEventListener("click", function () { hideDialog(d); }); });
    d.addEventListener("click", function (e) { if (e.target === d) hideDialog(d); });
  });

  /* ---------- local organising committee ---------- */
  var cDlg = $("#committee-dialog");
  var members = E.committee || [];
  $("#committee-list").innerHTML = members.length
    ? '<ul class="committee-list">' + members.map(function (m) {
        var name = m.linkedin
          ? '<a class="name-link" href="' + esc(m.linkedin) + '" target="_blank" rel="noopener" aria-label="' + esc(m.name) + ' on LinkedIn (opens in a new tab)">' + esc(m.name) + EXT + "</a>"
          : esc(m.name);
        return '<li><span class="cm-name">' + name + "</span>" + (m.role ? '<span class="cm-role">' + esc(m.role) + "</span>" : "") + "</li>";
      }).join("") + "</ul>"
    : '<p class="committee-empty">The names of committee members will be published here shortly.</p>';
  var retired = E.committeeRetired || [];
  if (retired.length) {
    $("#committee-list").innerHTML +=
      '<h3 class="committee-sub">Retired membership</h3><ul class="committee-list is-retired">' +
      retired.map(function (m) {
        return '<li><span class="cm-name">' + esc(m.name) + "</span>" + (m.note ? '<span class="cm-note">' + esc(m.note) + "</span>" : "") + "</li>";
      }).join("") + "</ul>";
  }
  $all("[data-committee]").forEach(function (b) {
    b.addEventListener("click", function () {
      if (typeof setDd === "function") setDd(false);
      var mb = $("#menu-btn"); mb.setAttribute("aria-expanded", "false"); $("#site-nav").classList.remove("is-open");
      showDialog(cDlg); $("[data-close]", cDlg).focus();
    });
  });

  /* ---------- hero stats + awards note ---------- */
  var hs = $("#hero-stats");
  if (hs && E.stats) {
    hs.innerHTML = E.stats.map(function (st) {
      return '<div class="stat"><dt class="stat-value">' + esc(st.value) + '</dt><dd><span class="stat-label">' + esc(st.label) + "</span>" +
        (st.note ? '<span class="stat-note">' + esc(st.note) + "</span>" : "") + "</dd></div>";
    }).join("");
  }
  if (E.awardsNote) $all("[data-awards-note]").forEach(function (el) { el.textContent = E.awardsNote; el.hidden = false; });

  /* ---------- promo video ---------- */
  var pv = E.promoVideo, pp = $("#promo-player");
  if (pp && pv) {
    pp.style.setProperty("--ratio", pv.ratio || "16 / 9");
    if (pv.mp4) {
      pp.innerHTML =
        '<video id="promo-video" preload="none" playsinline' + (pv.poster ? ' poster="' + esc(pv.poster) + '"' : "") + '>' +
          '<source src="' + esc(pv.mp4) + '" type="video/mp4">' +
          (pv.captions ? '<track kind="captions" src="' + esc(pv.captions) + '" srclang="en" label="English">' : "") +
        "</video>" +
        '<button class="promo-play" type="button" aria-label="Play the video"><span class="play" aria-hidden="true"></span><span class="promo-play-label">Play video</span></button>';
      var vid = $("#promo-video"), pb = $(".promo-play", pp);
      pb.addEventListener("click", function () {
        vid.controls = true; pp.classList.add("is-playing");
        var r = vid.play(); if (r && r.catch) r.catch(function () {});
        vid.focus();
      });
      vid.addEventListener("ended", function () { pp.classList.remove("is-playing"); vid.controls = false; vid.load(); });
    } else {
      pp.classList.add("is-pending");
      pp.innerHTML =
        '<div class="promo-pending">' +
          '<span class="squares" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' +
          '<span class="play is-muted" aria-hidden="true"></span>' +
          '<p class="promo-pending-title">Video coming soon</p>' +
          '<p class="promo-pending-sub">2nd Annual Registry Lecture · 19 November 2026</p>' +
        "</div>";
    }
  }

  /* ---------- social impact awardees ---------- */
  var al = $("#awardee-list");
  if (al && E.awardees) {
    al.innerHTML = E.awardees.map(function (a) {
      if (!a.name) {
        return '<article class="awardee is-tba"><div class="awardee-photo awardee-tba" aria-hidden="true"><span class="squares"><i></i><i></i><i></i><i></i></span></div>' +
          '<div class="awardee-body"><p class="awardee-role">McU Registry Social Impact Awardee</p><h3>To be announced</h3></div></article>';
      }
      var name = a.linkedin
        ? '<a class="name-link" href="' + esc(a.linkedin) + '" target="_blank" rel="noopener" aria-label="' + esc(a.name) + ' on LinkedIn (opens in a new tab)">' + esc(a.name) + EXT + "</a>"
        : esc(a.name);
      return '<article class="awardee"><div class="awardee-photo"><img src="' + esc(a.photo) + '" alt="Portrait of ' + esc(a.name) + '" loading="lazy" width="480" height="480"></div>' +
        '<div class="awardee-body"><p class="awardee-role">McU Registry Social Impact Awardee</p><h3>' + name + "</h3>" +
        (a.bio ? '<button class="text-link bio-open awardee-bio-open" type="button" data-bio="' + esc(a.id) + '">Read biography</button>' : "") +
        "</div></article>";
    }).join("");
    $all(".awardee-bio-open", al).forEach(function (b) {
      b.addEventListener("click", function () { openBio(b.getAttribute("data-bio"), b); });
    });
  }

  /* ---------- day-by-day programme ---------- */
  var sched = $("#sched");
  if (sched && E.schedule) {
    var DOWS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    var nowOverride = new URLSearchParams(location.search).get("now"); // e.g. ?now=2026-11-16T08:10 for testing
    function nowMs() { return nowOverride ? new Date(nowOverride + ":00+01:00").getTime() : Date.now(); }
    function at(date, hm) { return new Date(date + "T" + hm + ":00+01:00").getTime(); }
    function watDate(ms) { var d = new Date(ms + 3600000); return d.toISOString().slice(0, 10); }
    function hm12(hm) {
      var h = +hm.slice(0, 2), m = hm.slice(3);
      if (h === 12 && m === "00") return { t: "12 noon", ap: "" };
      return { t: ((h % 12) || 12) + ":" + m, ap: h < 12 ? "am" : "pm" };
    }
    function range(s, e) {
      var a = hm12(s), b = hm12(e);
      if (a.ap && a.ap === b.ap) return a.t + "–" + b.t + " " + b.ap;
      return a.t + (a.ap ? " " + a.ap : "") + " – " + b.t + (b.ap ? " " + b.ap : "");
    }
    function dayInfo(date) {
      var d = new Date(date + "T12:00:00+01:00");
      return { dow: DOWS[d.getUTCDay()], short: DOWS[d.getUTCDay()].slice(0, 3), num: d.getUTCDate(), month: MONTHS[d.getUTCMonth()] };
    }

    var tabsHtml = '<div class="sched-tabs" role="tablist" aria-label="Choose a day">';
    var panelsHtml = "";
    E.schedule.forEach(function (day, i) {
      var di = dayInfo(day.date), lecture = day.sessions.some(function (s) { return s.highlight; });
      tabsHtml += '<button class="sched-tab' + (lecture ? " is-lecture" : "") + '" type="button" role="tab" id="stab-' + day.date + '" aria-controls="sday-' + day.date + '" aria-selected="false" tabindex="-1" data-date="' + day.date + '">' +
        '<span class="st-day">Day ' + (i + 1) + '</span><span class="st-dow">' + di.short + '</span><span class="st-num">' + di.num + "</span>" +
        (lecture ? '<span class="st-flag">Lecture</span>' : '<span class="st-today" hidden>Today</span>') + "</button>";
      panelsHtml += '<div class="sched-panel" role="tabpanel" id="sday-' + day.date + '" aria-labelledby="stab-' + day.date + '">' +
        '<h3 class="sched-day-title">Day ' + (i + 1) + ", " + di.dow + " " + di.num + " " + di.month + "</h3>" +
        '<ol class="sessions">' + day.sessions.map(function (s, k) {
          return '<li class="session' + (s.highlight ? " is-highlight" : "") + '" data-start="' + at(day.date, s.start) + '" data-end="' + at(day.date, s.end) + '">' +
            '<div class="session-time"><time datetime="' + day.date + "T" + s.start + '+01:00">' + range(s.start, s.end) + '</time><span class="session-status" hidden></span></div>' +
            '<div class="session-body"><h4>' + esc(s.title) + "</h4>" +
            '<p class="session-meta"><span class="sm-label">Venue</span> ' + esc(s.venue) + "</p>" +
            (s.by ? '<p class="session-meta"><span class="sm-label">Facilitator</span> ' +
              (s.byUrl ? '<a class="text-link fac-link" href="' + esc(s.byUrl) + '" target="_blank" rel="noopener">' + esc(s.by) + EXT + "</a>" : esc(s.by)) + "</p>" : "") +
            "</div></li>";
        }).join("") + "</ol></div>";
    });
    sched.innerHTML = tabsHtml + "</div>" + panelsHtml;
    sched.classList.add("is-tabbed");

    var stabs = $all(".sched-tab", sched);
    function pick(date, focus) {
      stabs.forEach(function (t) {
        var on = t.getAttribute("data-date") === date;
        t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
        if (on && focus) t.focus();
      });
    }
    stabs.forEach(function (t, i) {
      t.addEventListener("click", function () { pick(t.getAttribute("data-date")); });
      t.addEventListener("keydown", function (e) {
        var n = null;
        if (e.key === "ArrowRight") n = stabs[(i + 1) % stabs.length];
        if (e.key === "ArrowLeft") n = stabs[(i - 1 + stabs.length) % stabs.length];
        if (e.key === "Home") n = stabs[0];
        if (e.key === "End") n = stabs[stabs.length - 1];
        if (n) { e.preventDefault(); pick(n.getAttribute("data-date"), true); }
      });
    });
    $all("[data-goto-day]").forEach(function (a) {
      a.addEventListener("click", function () { pick(a.getAttribute("data-goto-day")); });
    });

    var lastDay = E.schedule[E.schedule.length - 1], lastSess = lastDay.sessions[lastDay.sessions.length - 1];
    var weekOver = function () { return nowMs() > at(lastDay.date, lastSess.end); };
    function refresh() {
      var now = nowMs(), today = watDate(now), over = weekOver();
      stabs.forEach(function (t) {
        var flag = $(".st-today", t); if (flag) flag.hidden = t.getAttribute("data-date") !== today;
        t.classList.toggle("is-today", t.getAttribute("data-date") === today);
      });
      $all(".sched-panel", sched).forEach(function (panel) {
        var nextMarked = false;
        $all(".session", panel).forEach(function (li) {
          var st = +li.getAttribute("data-start"), en = +li.getAttribute("data-end"), lab = $(".session-status", li);
          var state = over ? "" : now >= en ? "ended" : now >= st ? "now" : "";
          if (!state && !nextMarked && watDate(st) === today) { state = "next"; nextMarked = true; }
          li.classList.toggle("is-now", state === "now");
          li.classList.toggle("is-ended", state === "ended");
          lab.hidden = !state;
          lab.className = "session-status" + (state ? " is-" + state : "");
          lab.textContent = state === "now" ? "Happening now" : state === "next" ? "Up next" : state === "ended" ? "Ended" : "";
        });
      });
      return today;
    }
    var today = refresh();
    var hasToday = E.schedule.some(function (d) { return d.date === today; });
    var lectureDay = E.schedule.filter(function (d) { return d.sessions.some(function (s) { return s.highlight; }); })[0];
    pick(hasToday ? today : (weekOver() && lectureDay ? lectureDay.date : E.schedule[0].date));
    setInterval(refresh, 60000);
  }

  /* ---------- former registrars ---------- */
  var rDlg = $("#registrars-dialog");
  var regs = E.formerRegistrars || [];
  if (rDlg) {
    $("#registrars-list").innerHTML = '<ul class="committee-list registrar-list">' + regs.map(function (m) {
      var name = m.linkedin
        ? '<a class="name-link" href="' + esc(m.linkedin) + '" target="_blank" rel="noopener" aria-label="' + esc(m.name) + ' on LinkedIn (opens in a new tab)">' + esc(m.name) + EXT + "</a>"
        : esc(m.name);
      return '<li><span class="cm-name">' + name + '</span><span class="reg-meta"><span class="cm-role">' + esc(m.role) + '</span><span class="reg-years">' + esc(m.years) + "</span></span></li>";
    }).join("") + "</ul>";
    $all("[data-registrars]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (typeof setDd === "function") setDd(false);
        $("#menu-btn").setAttribute("aria-expanded", "false"); $("#site-nav").classList.remove("is-open");
        showDialog(rDlg); $("[data-close]", rDlg).focus();
      });
    });
  }

  /* ---------- throwbacks: one tab per past edition ---------- */
  var TB = E.throwbacks || [];
  var album = TB.filter(function (t) { return t.year === "2025"; })[0];
  if (album && album.albumUrl) $all("[data-album]").forEach(function (a) { ext(a, album.albumUrl); });
  var tbEl = $("#tb");
  if (tbEl && TB.length) {
    var PLAY = '<span class="play" aria-hidden="true"></span>';
    var html = TB.length > 1 ? '<div class="tb-tabs" role="tablist" aria-label="Choose a year">' + TB.map(function (t, i) {
      return '<button class="tb-tab" type="button" role="tab" id="tbt-' + esc(t.year) + '" aria-controls="tbp-' + esc(t.year) + '" aria-selected="' + (i === 0) + '"' + (i ? ' tabindex="-1"' : "") + ">" +
        '<span class="tb-year">' + esc(t.year) + '</span><span class="tb-ed">' + esc(t.edition) + "</span></button>";
    }).join("") + "</div>" : "";
    html += TB.map(function (t, i) {
      var media = "";
      var cards = (t.clips || []).map(function (c) {
        return '<figure class="tb-clip"><div class="tb-clip-frame"><video controls preload="none" playsinline' + (c.poster ? ' poster="' + esc(c.poster) + '"' : "") + ' aria-label="' + esc(t.year + " Registry Week, " + c.label) + '">' +
          '<source src="' + esc(c.mp4) + '" type="video/mp4"></video></div>' +
          '<figcaption><span class="tb-clip-label">' + esc(c.label) + '</span><span class="tb-clip-sub">' + esc(c.sub || "") + "</span></figcaption></figure>";
      }).join("");
      (t.booklets || (t.booklet ? [t.booklet] : [])).forEach(function (bk) {
        cards += '<figure class="tb-clip tb-booklet"><a class="tb-clip-frame" href="' + esc(bk.pdf) + '" target="_blank" rel="noopener" aria-label="Open the ' + esc(t.year + " " + (bk.label || "booklet")) + ' (PDF)">' +
          '<img src="' + esc(bk.cover) + '" alt="" loading="lazy" width="910" height="1287"><span class="tb-booklet-badge">PDF</span></a>' +
          '<figcaption><span class="tb-clip-label">' + esc(bk.label || "Booklet") + '</span><span class="tb-clip-sub"><a class="text-link" href="' + esc(bk.pdf) + '" target="_blank" rel="noopener">Open the PDF</a>' +
          (bk.sub ? ' <span class="tb-pdf-size">' + esc(bk.sub) + "</span>" : "") + "</span></figcaption></figure>";
      });
      if (cards) media += '<div class="tb-clips">' + cards + "</div>";
      if (t.photos && t.photos.length) {
        media += '<div class="gallery">' + t.photos.map(function (ph, k) {
          return '<button class="g-item' + (k === 0 ? " is-lead" : "") + '" type="button" data-tb="' + i + '" data-index="' + k + '" aria-label="View photo: ' + esc(ph.caption) + '">' +
            '<img src="' + esc(ph.src) + '-sm.jpg" alt="' + esc(ph.caption) + '" loading="lazy" width="900" height="600"></button>';
        }).join("") + "</div>";
      }
      var albums = t.albums || (t.albumUrl ? [{ label: "View the full photo album", sub: "Google Photos", url: t.albumUrl }] : []);
      var pressCount = (E.press || []).filter(function (p) { return p.year === t.year; }).length;
      if (albums.length || t.photoCredit || pressCount) {
        media += '<div class="album-row">' +
          (t.photoCredit ? '<p class="photo-credit">' + esc(t.photoCredit) + "</p>" : "") +
          albums.map(function (al) {
            return '<a class="album-link" href="' + esc(al.url) + '" target="_blank" rel="noopener"><span class="al-title">' + esc(al.label) + '</span><span class="al-sub">' + esc(al.sub || "") + "</span></a>";
          }).join("") +
          (pressCount ? '<a class="album-link" href="#press"><span class="al-title">In the press</span><span class="al-sub">' + pressCount + (pressCount === 1 ? " story" : " stories") + "</span></a>" : "") +
          "</div>";
      }
      return '<div class="tb-panel" role="' + (TB.length > 1 ? "tabpanel" : "region") + '" id="tbp-' + esc(t.year) + '"' + (TB.length > 1 ? ' aria-labelledby="tbt-' + esc(t.year) + '"' : "") + (i ? " hidden" : "") + ">" +
        '<div class="maiden-head"><div class="maiden-copy">' +
          '<p class="maiden-kicker">' + esc(t.edition) + ", " + esc(t.year) + "</p>" +
          "<h3>" + esc(t.title) + "</h3>" +
          (t.theme ? '<p class="maiden-theme">' + esc(t.theme) + "</p>" : "") +
          '<p class="maiden-meta">' + esc([t.date, t.venue].filter(Boolean).join(" · ")) + "</p>" +
        "</div>" +
        (t.recording ? '<div class="maiden-actions"><a class="maiden-link" href="' + esc(t.recording) + '" target="_blank" rel="noopener">' + PLAY +
          '<span class="maiden-link-text"><span class="maiden-link-title">Watch the full lecture</span><span class="maiden-link-sub">Recording on YouTube</span></span></a></div>' : "") +
        "</div>" + media + "</div>";
    }).join("");
    tbEl.innerHTML = html;

    var tbTabs = $all(".tb-tab", tbEl);
    function pickYear(tab, focus) {
      tbTabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
      });
      $all("video", tbEl).forEach(function (v) { if (!v.paused) v.pause(); });
      if (focus) tab.focus();
    }
    tbTabs.forEach(function (t, i) {
      t.addEventListener("click", function () { pickYear(t); });
      t.addEventListener("keydown", function (e) {
        var n = null;
        if (e.key === "ArrowRight") n = tbTabs[(i + 1) % tbTabs.length];
        if (e.key === "ArrowLeft") n = tbTabs[(i - 1 + tbTabs.length) % tbTabs.length];
        if (n) { e.preventDefault(); pickYear(n, true); }
      });
    });
    // only one clip plays at a time
    $all("video", tbEl).forEach(function (v) {
      v.addEventListener("play", function () { $all("video").forEach(function (o) { if (o !== v && !o.paused) o.pause(); }); });
    });

    var lb = $("#lightbox"), lbImg = $("#lb-img"), cur = 0, curSet = [], lbOpener = null;
    function showPhoto(k) {
      cur = (k + curSet.length) % curSet.length;
      var ph = curSet[cur];
      lbImg.src = ph.src + ".jpg"; lbImg.alt = ph.caption;
      $("#lb-caption").textContent = ph.caption;
      $("#lb-count").textContent = (cur + 1) + " of " + curSet.length;
    }
    $all(".g-item", tbEl).forEach(function (b) {
      b.addEventListener("click", function () {
        curSet = TB[+b.getAttribute("data-tb")].photos;
        lbOpener = b; showPhoto(+b.getAttribute("data-index")); showDialog(lb); $(".lb-close").focus();
      });
    });
    $("#lb-prev").addEventListener("click", function () { showPhoto(cur - 1); });
    $("#lb-next").addEventListener("click", function () { showPhoto(cur + 1); });
    lb.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") showPhoto(cur - 1);
      if (e.key === "ArrowRight") showPhoto(cur + 1);
    });
    lb.addEventListener("close", function () { if (lbOpener) lbOpener.focus(); });
    var tx = null;
    lb.addEventListener("touchstart", function (e) { tx = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener("touchend", function (e) {
      if (tx === null) return;
      var dx = e.changedTouches[0].clientX - tx; tx = null;
      if (Math.abs(dx) > 50) showPhoto(cur + (dx < 0 ? 1 : -1));
    });
  }

  /* ---------- social media icons ---------- */
  var SOCIAL_ICONS = {"facebook": "M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z", "youtube": "M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z", "instagram": "M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077", "tiktok": "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"};
  if (E.social && E.social.length) {
    var socialHtml = E.social.map(function (so) {
      var d = SOCIAL_ICONS[so.key] || "";
      return '<li><a class="social-link" href="' + esc(so.url) + '" target="_blank" rel="noopener" aria-label="McU on ' + esc(so.name) + ' (' + esc(so.handle) + ')" title="' + esc(so.name) + ': ' + esc(so.handle) + '">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' + d + '"/></svg></a></li>';
    }).join("");
    Array.prototype.forEach.call(document.querySelectorAll("[data-social]"), function (el) {
      el.innerHTML = socialHtml; el.hidden = false;
    });
  }

  /* ---------- press coverage ---------- */
  var pl = $("#press-list");
  if (pl && E.press && E.press.length) {
    pl.innerHTML = E.press.map(function (p) {
      var host = "";
      try { host = new URL(p.url).hostname.replace(/^www\./, ""); } catch (e) {}
      return '<li><a class="press-card" href="' + esc(p.url) + '" target="_blank" rel="noopener">' +
        '<span class="press-meta"><span class="press-outlet">' + esc(p.outlet) + '</span><span class="press-year">' + esc(p.year) + "</span></span>" +
        '<span class="press-title">' + esc(p.title) + "</span>" +
        '<span class="press-read">Read on ' + esc(host || p.outlet) + EXT + "</span></a></li>";
    }).join("");
  } else if (pl) { $("#press").hidden = true; }

  /* ---------- registry dropdown ---------- */
  var dd = $("#registry-dd");
  if (dd) {
    var ddBtn = $(".dd-btn", dd);
    function setDd(open) { ddBtn.setAttribute("aria-expanded", String(open)); dd.classList.toggle("is-open", open); }
    ddBtn.addEventListener("click", function (e) { e.stopPropagation(); setDd(ddBtn.getAttribute("aria-expanded") !== "true"); });
    document.addEventListener("click", function (e) { if (!dd.contains(e.target)) setDd(false); });
    dd.addEventListener("keydown", function (e) { if (e.key === "Escape") { setDd(false); ddBtn.focus(); } });
    dd.addEventListener("focusout", function (e) { if (!dd.contains(e.relatedTarget)) setDd(false); });
  }

  /* ---------- copy email ---------- */
  $all(".copy-btn").forEach(function (b) {
    b.addEventListener("click", function () {
      function done() { b.textContent = "Copied"; setTimeout(function () { b.textContent = "Copy address"; }, 1800); }
      function fallback() {
        var r = document.createRange(); r.selectNodeContents($(".email-value"));
        var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(E.email).then(done, fallback);
      } else { fallback(); }
    });
  });

  /* ---------- countdown ---------- */
  var start = new Date(E.lectureStart).getTime();
  var dayEnd = new Date(E.lectureDate + "T23:59:59+01:00").getTime();
  var cd = $("#countdown"), label = $("#cd-label");
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function tick() {
    var now = Date.now();
    if (now > dayEnd) {
      cd.classList.add("is-done");
      label.textContent = "The 2nd Annual Registry Lecture held on 19 November 2026. Thank you for attending.";
      return false;
    }
    if (now >= start) {
      cd.classList.add("is-done");
      label.textContent = "The lecture is under way today at the Lecture Theatre" + (E.onlineUrl ? " and online." : ".");
      return true;
    }
    var t = Math.floor((start - now) / 1000);
    $('[data-cd="d"]').textContent = Math.floor(t / 86400);
    $('[data-cd="h"]').textContent = pad(Math.floor(t % 86400 / 3600));
    $('[data-cd="m"]').textContent = pad(Math.floor(t % 3600 / 60));
    $('[data-cd="s"]').textContent = pad(t % 60);
    return true;
  }
  if (tick()) { var iv = setInterval(function () { if (!tick()) clearInterval(iv); }, 1000); }

  /* ---------- directions tabs ---------- */
  var routes = $("#routes");
  if (routes) {
    var tabs = $all('[role="tab"]', routes);
    routes.classList.add("is-tabbed");
    function select(tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
      });
      if (focus) tab.focus();
    }
    tabs.forEach(function (t, i) {
      t.addEventListener("click", function () { select(t); });
      t.addEventListener("keydown", function (e) {
        var n = null;
        if (e.key === "ArrowRight") n = tabs[(i + 1) % tabs.length];
        if (e.key === "ArrowLeft") n = tabs[(i - 1 + tabs.length) % tabs.length];
        if (e.key === "Home") n = tabs[0];
        if (e.key === "End") n = tabs[tabs.length - 1];
        if (n) { e.preventDefault(); select(n, true); }
      });
    });
    select(tabs[0]);
  }

  /* ---------- mobile nav ---------- */
  var btn = $("#menu-btn"), nav = $("#site-nav");
  btn.addEventListener("click", function () {
    var open = btn.getAttribute("aria-expanded") === "true";
    btn.setAttribute("aria-expanded", String(!open));
    nav.classList.toggle("is-open", !open);
  });
  $all("a", nav).forEach(function (a) {
    a.addEventListener("click", function () {
      btn.setAttribute("aria-expanded", "false"); nav.classList.remove("is-open");
    });
  });
})();
