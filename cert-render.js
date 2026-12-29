/*
  Draws the certificate onto a canvas (A4 landscape) and builds the PDF.
  Used by certificate.html. Needs: assets/vendor/qrcode.js (global `qrcode`)
  and, for the PDF, assets/vendor/jspdf.umd.min.js (global `jspdf`).
*/
(function () {
  var W = 2480, H = 1754;            // A4 landscape at ~212 dpi
  var MM = W / 297;                  // pixels per millimetre
  var C = {
    ink: "#0C1C35", navy: "#15294A", steel: "#2C4F7D", sky: "#C3D3E8", mist: "#E2EAF4",
    paper: "#FFFFFF", gold: "#C9A24A", goldDeep: "#8C6A1F", text: "#14223A", muted: "#52617A",
    red: "#E2232A", yellow: "#FFE600", indigo: "#36347F", magenta: "#C455A0",
    // workshop certificates
    emeraldDeep: "#0A3F36", emerald: "#11705B", jade: "#79C6A9", mintLine: "#B9E0D0"
  };
  var SERIF = '"Source Serif 4", Georgia, "Times New Roman", serif';
  var SANS = '"Archivo", "Helvetica Neue", Arial, sans-serif';

  var CERT = {
    title: "Certificate of Participation",
    lead: "This is to certify that",
    theme: "The Smart Registry: Leveraging AI for Efficiency, Compliance & Service Delivery",
    line1: "participated in the 2026 Registry Lecture on Thursday, 19th November 2026, as follows:",
    lectures: [
      { title: "From Files to AI: Lessons from Two Eras of University Administration", by: "Keynote Address by Dr. Bola Adekola" },
      { title: "The Smart Registry: The Critical Nexus of Artificial Intelligence, Legal Intelligence and Emotional Capital", by: "Guest Lecture by Dr. Grace Olubunmi Babalola Esq." }
    ],
    // name runs: [text, "italic" or ""]; post-nominals go on a smaller line under the name
    signName: [["Emi’ Alawode, ", ""], ["JP", "italic"]],
    signPost: "FISOC, FICAN, MAHEP, MCIPR",
    signTitle: "Registrar, McPherson University",
    signSignature: "assets/img/sig-registrar.png",
    chairName: [["Tokunbo Olakunle", ""]],
    chairPost: "MCBA, MAUA (UK)",
    chairTitle: "Chairman, Local Organising Committee",
    chairSignature: "assets/img/sig-chair.png",
    verifyHost: "registry-program-mcpherson.vercel.app/verify",
    workshop: {
      label: "MAIDEN REGISTRY WEEK WORKSHOP",
      line1: "participated in the workshop",
      line3: "held during the Maiden McPherson University Registry Week, 16th–20th November 2026."
    }
  };

  function loadImage(src) {
    return new Promise(function (res, rej) {
      var im = new Image(); im.onload = function () { res(im); }; im.onerror = rej; im.src = src;
    });
  }
  function ensureFonts() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all([
      document.fonts.load('600 120px "Source Serif 4"'),
      document.fonts.load('italic 400 44px "Source Serif 4"'),
      document.fonts.load('italic 600 54px "Source Serif 4"'),
      document.fonts.load('400 44px "Source Serif 4"'),
      document.fonts.load('700 40px "Archivo"'),
      document.fonts.load('500 30px "Archivo"')
    ]).catch(function () {});
  }

  function spaced(ctx, text, x, y, tracking) {
    // centred text with letter-spacing (canvas letterSpacing isn't everywhere yet)
    var widths = [], total = 0;
    for (var i = 0; i < text.length; i++) { var w = ctx.measureText(text[i]).width; widths.push(w); total += w; }
    total += tracking * (text.length - 1);
    var cx = x - total / 2, prev = ctx.textAlign; ctx.textAlign = "left";
    for (var j = 0; j < text.length; j++) { ctx.fillText(text[j], cx, y); cx += widths[j] + tracking; }
    ctx.textAlign = prev;
  }
  function fitFont(ctx, text, weight, family, start, maxW, min) {
    var size = start;
    do { ctx.font = weight + " " + size + "px " + family; size -= 2; } while (ctx.measureText(text).width > maxW && size > min);
    return size + 2;
  }

  function drawQR(ctx, text, x, y, size) {
    var qr = qrcode(0, "M"); qr.addData(text); qr.make();
    var n = qr.getModuleCount(), quiet = 2, cell = size / (n + quiet * 2);
    ctx.fillStyle = "#FFFFFF"; ctx.fillRect(x, y, size, size);
    ctx.fillStyle = C.ink;
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
      if (qr.isDark(r, c)) ctx.fillRect(Math.floor(x + (c + quiet) * cell), Math.floor(y + (r + quiet) * cell), Math.ceil(cell), Math.ceil(cell));
    }
  }

  function squares(ctx, cx, y, s, gap) {
    var cols = [C.red, C.yellow, C.indigo, C.magenta], total = s * 4 + gap * 3, x = cx - total / 2;
    cols.forEach(function (col, i) {
      ctx.fillStyle = C.ink; ctx.fillRect(x + i * (s + gap) - 3, y - 3, s + 6, s + 6);
      ctx.fillStyle = "#FFFFFF"; ctx.fillRect(x + i * (s + gap), y, s, s);
      ctx.fillStyle = col; ctx.fillRect(x + i * (s + gap) + 3, y + 3, s - 6, s - 6);
    });
  }

  function diamond(ctx, x, y, r, fill) {
    ctx.save(); ctx.fillStyle = fill; ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill(); ctx.restore();
  }

  // word-wrap into at most maxLines, shrinking the font until it fits
  function wrap(ctx, text, weight, family, start, maxW, maxLines, min) {
    var words = String(text).split(/\s+/), size = start, lines;
    for (; size >= min; size -= 2) {
      ctx.font = weight + " " + size + "px " + family;
      lines = []; var cur = "";
      words.forEach(function (w) {
        var t = cur ? cur + " " + w : w;
        if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
      });
      if (cur) lines.push(cur);
      if (lines.length <= maxLines && lines.every(function (l) { return ctx.measureText(l).width <= maxW; })) break;
    }
    return { size: Math.max(size, min), lines: lines };
  }

  // workshop frame: emerald band with a woven lattice, jade + ink hairlines, crest-colour corner diamonds
  function workshopFrame(ctx) {
    var b = 11 * MM;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(b, b, W - 2 * b, H - 2 * b); ctx.clip("evenodd");
    ctx.fillStyle = C.emeraldDeep; ctx.fillRect(0, 0, W, H);
    // woven lattice: two families of diagonals, plus a finer offset set
    ctx.lineWidth = 2; ctx.strokeStyle = "rgba(121,198,169,0.34)";
    var step = 26;
    for (var d = -H; d < W + H; d += step) {
      ctx.beginPath(); ctx.moveTo(d, 0); ctx.lineTo(d + H, H); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(d, H); ctx.lineTo(d + H, 0); ctx.stroke();
    }
    ctx.lineWidth = 1; ctx.strokeStyle = "rgba(255,255,255,0.10)";
    for (var d2 = -H + step / 2; d2 < W + H; d2 += step) {
      ctx.beginPath(); ctx.moveTo(d2, 0); ctx.lineTo(d2 + H, H); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(d2, H); ctx.lineTo(d2 + H, 0); ctx.stroke();
    }
    ctx.restore();
    // edge lines on the band
    ctx.strokeStyle = C.jade; ctx.lineWidth = 3;
    ctx.strokeRect(1.6 * MM, 1.6 * MM, W - 3.2 * MM, H - 3.2 * MM);
    ctx.strokeStyle = C.jade; ctx.lineWidth = 5;
    ctx.strokeRect(b, b, W - 2 * b, H - 2 * b);
    ctx.strokeStyle = C.emerald; ctx.lineWidth = 1.5;
    ctx.strokeRect(b + 2.2 * MM, b + 2.2 * MM, W - 2 * (b + 2.2 * MM), H - 2 * (b + 2.2 * MM));
    // corner ornaments in the crest colours
    var cols = [C.red, C.yellow, C.indigo, C.magenta];
    [[b, b], [W - b, b], [b, H - b], [W - b, H - b]].forEach(function (pt, i) {
      diamond(ctx, pt[0], pt[1], 30, C.emeraldDeep);
      diamond(ctx, pt[0], pt[1], 26, C.jade);
      diamond(ctx, pt[0], pt[1], 17, "#FFFFFF");
      diamond(ctx, pt[0], pt[1], 12, cols[i]);
    });
  }

  /* data: { name, serial, verifyUrl, workshop? } ; assets: { crest } (Image) */
  function draw(canvas, data, assets) {
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext("2d");
    ctx.textBaseline = "alphabetic";

    // paper
    ctx.fillStyle = C.paper; ctx.fillRect(0, 0, W, H);

    // faint crest watermark
    if (assets.crest) {
      var wmH = H * 0.62, wmW = wmH * assets.crest.width / assets.crest.height;
      ctx.globalAlpha = 0.045; ctx.drawImage(assets.crest, (W - wmW) / 2, (H - wmH) / 2 + 40, wmW, wmH); ctx.globalAlpha = 1;
    }

    var isWs = !!data.workshop;
    var e = 6 * MM;
    var accent = isWs ? C.jade : C.gold;
    if (isWs) workshopFrame(ctx);
    else {
      // frame: navy edge, gold hairline, navy hairline
      ctx.fillStyle = C.ink;
      ctx.fillRect(0, 0, W, e); ctx.fillRect(0, H - e, W, e); ctx.fillRect(0, 0, e, H); ctx.fillRect(W - e, 0, e, H);
      ctx.strokeStyle = C.gold; ctx.lineWidth = 5;
      ctx.strokeRect(e + 3.5 * MM, e + 3.5 * MM, W - 2 * (e + 3.5 * MM), H - 2 * (e + 3.5 * MM));
      ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
      ctx.strokeRect(e + 5 * MM, e + 5 * MM, W - 2 * (e + 5 * MM), H - 2 * (e + 5 * MM));
    }

    var cx = W / 2;
    ctx.textAlign = "center";

    // crest
    var crestH = isWs ? 220 : 240, crestY = isWs ? 116 : 100;
    if (assets.crest) {
      var cw = crestH * assets.crest.width / assets.crest.height;
      ctx.drawImage(assets.crest, cx - cw / 2, crestY, cw, crestH);
    }

    // university name
    ctx.fillStyle = C.ink; ctx.font = "700 62px " + SANS;
    spaced(ctx, "McPHERSON UNIVERSITY", cx, crestY + crestH + 84, 11);
    ctx.fillStyle = C.muted; ctx.font = "italic 400 30px " + SERIF;
    ctx.fillText("Seriki Sotayo, Ogun State, Nigeria", cx, crestY + crestH + 130);

    // title
    ctx.fillStyle = C.ink; ctx.font = "600 110px " + SERIF;
    ctx.fillText(CERT.title, cx, 600);
    squares(ctx, cx, 634, 22, 10);

    if (isWs) {
      // workshop label with leaf rules either side
      ctx.fillStyle = C.emerald; ctx.font = "700 32px " + SANS;
      spaced(ctx, CERT.workshop.label, cx, 716, 8);
      var lw = 0; for (var k = 0; k < CERT.workshop.label.length; k++) lw += ctx.measureText(CERT.workshop.label[k]).width + 8;
      ctx.strokeStyle = C.jade; ctx.lineWidth = 3;
      [-1, 1].forEach(function (side) {
        var x0 = cx + side * (lw / 2 + 30), x1 = cx + side * (lw / 2 + 150);
        ctx.beginPath(); ctx.moveTo(x0, 705); ctx.lineTo(x1, 705); ctx.stroke();
        diamond(ctx, x0 + side * 4, 705, 9, C.emerald);
      });
    } else {
      // overarching theme
      ctx.fillStyle = C.ink;
      var thS = fitFont(ctx, CERT.theme, "700", SERIF, 44, W - 2 * (e + 24 * MM), 30);
      ctx.font = "700 " + thS + "px " + SERIF;
      ctx.fillText(CERT.theme, cx, 716);
    }

    // lead
    ctx.fillStyle = C.muted; ctx.font = "italic 400 42px " + SERIF;
    ctx.fillText(CERT.lead, cx, 802);

    // name
    var name = (data.name || "").trim();
    ctx.fillStyle = C.ink;
    var nameSize = fitFont(ctx, name, "600", SERIF, 108, W - 2 * (e + 30 * MM), 56);
    ctx.font = "600 " + nameSize + "px " + SERIF;
    ctx.fillText(name, cx, 918);
    var nw = Math.max(ctx.measureText(name).width + 120, 900);
    ctx.strokeStyle = accent; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx - nw / 2, 952); ctx.lineTo(cx + nw / 2, 952); ctx.stroke();

    // body
    var bodyW = W - 2 * (e + 18 * MM);
    if (isWs) {
      ctx.fillStyle = C.text; ctx.font = "400 40px " + SERIF;
      ctx.fillText(CERT.workshop.line1, cx, 1022);
      var wsLines = wrap(ctx, data.workshop, "italic 600", SERIF, 54, W - 2 * (e + 26 * MM), 2, 38);
      ctx.fillStyle = C.emerald; ctx.font = "italic 600 " + wsLines.size + "px " + SERIF;
      var wy = 1102;
      wsLines.lines.forEach(function (t) { ctx.fillText(t, cx, wy); wy += Math.round(wsLines.size * 1.22); });
      ctx.fillStyle = C.text;
      var l3 = fitFont(ctx, CERT.workshop.line3, "400", SERIF, 38, bodyW, 28);
      ctx.font = "400 " + l3 + "px " + SERIF;
      ctx.fillText(CERT.workshop.line3, cx, wy + 14);
    } else {
    ctx.fillStyle = C.text;
    var l1 = fitFont(ctx, CERT.line1, "400", SERIF, 40, bodyW, 30);
    ctx.font = "400 " + l1 + "px " + SERIF;
    ctx.fillText(CERT.line1, cx, 1022);
    var ly = 1094;
    CERT.lectures.forEach(function (lec) {
      ctx.fillStyle = C.steel;
      var ts = fitFont(ctx, lec.title, "italic 500", SERIF, 40, bodyW, 28);
      ctx.font = "italic 500 " + ts + "px " + SERIF;
      ctx.fillText(lec.title, cx, ly);
      ctx.fillStyle = C.muted; ctx.font = "500 27px " + SANS;
      ctx.fillText(lec.by, cx, ly + 44);
      ly += 112;
    });
    }

    // bottom row
    var baseY = isWs ? 1478 : 1500;
    // left: signatory
    var lx = W - e - 42 * MM;   // Registrar on the right
    ctx.textAlign = "center";
    if (assets.signature) {
      var sh = 100, sw = sh * assets.signature.width / assets.signature.height;
      ctx.drawImage(assets.signature, lx - sw / 2, baseY - sh + 6, sw, sh);
    }
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(lx - 230, baseY); ctx.lineTo(lx + 230, baseY); ctx.stroke();
    signatory(ctx, lx, baseY, CERT.signName, CERT.signPost, CERT.signTitle);

    // right: LOC chairman
    var rx = e + 42 * MM;       // LOC Chairman on the left
    if (assets.chairSignature) {
      var ch = 150, cw2 = ch * assets.chairSignature.width / assets.chairSignature.height;
      ctx.drawImage(assets.chairSignature, rx - cw2 / 2, baseY - ch + 18, cw2, ch);
    }
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(rx - 230, baseY); ctx.lineTo(rx + 230, baseY); ctx.stroke();
    signatory(ctx, rx, baseY, CERT.chairName, CERT.chairPost, CERT.chairTitle);

    // centre: QR + serial
    var qs = 180, qx = cx - qs / 2, qy = baseY - 146;
    drawQR(ctx, data.verifyUrl, qx, qy, qs);
    ctx.fillStyle = C.ink; ctx.font = "700 30px " + SANS; ctx.fillText(data.serial, cx, qy + qs + 48);
    ctx.fillStyle = C.muted; ctx.font = "500 22px " + SANS; ctx.fillText("Scan to verify, or visit", cx, qy + qs + 84);
    ctx.fillText(CERT.verifyHost, cx, qy + qs + 114);

    return canvas;
  }

  // name (with italic runs), smaller post-nominals line, then role
  function signatory(ctx, x, baseY, runs, post, title) {
    var fonts = runs.map(function (r) { return (r[1] === "italic" ? "italic " : "") + "700 36px " + SANS; });
    var widths = runs.map(function (r, i) { ctx.font = fonts[i]; return ctx.measureText(r[0]).width; });
    var total = widths.reduce(function (a, b) { return a + b; }, 0), cur = x - total / 2;
    ctx.save(); ctx.textAlign = "left"; ctx.fillStyle = C.ink;
    runs.forEach(function (r, i) { ctx.font = fonts[i]; ctx.fillText(r[0], cur, baseY + 52); cur += widths[i]; });
    ctx.restore();
    var y = baseY + 52;
    if (post) { ctx.fillStyle = C.ink; ctx.font = "500 24px " + SANS; y += 38; ctx.fillText(post, x, y); }
    ctx.fillStyle = C.muted; ctx.font = "500 27px " + SANS; ctx.fillText(title, x, y + 42);
  }

  function render(canvas, data, opts) {
    opts = opts || {};
    return ensureFonts().then(function () {
      return Promise.all([
        loadImage(opts.crestSrc || "assets/img/crest-hi.png").catch(function () { return null; }),
        (opts.signatureSrc || CERT.signSignature) ? loadImage(opts.signatureSrc || CERT.signSignature).catch(function () { return null; }) : null,
        (opts.chairSignatureSrc || CERT.chairSignature) ? loadImage(opts.chairSignatureSrc || CERT.chairSignature).catch(function () { return null; }) : null
      ]);
    }).then(function (imgs) {
      return draw(canvas, data, { crest: imgs[0], signature: imgs[1], chairSignature: imgs[2] });
    });
  }

  function toPdf(canvas, filename, workshop) {
    var doc = new window.jspdf.jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true });
    doc.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 297, 210);
    doc.setProperties({ title: workshop ? "Certificate of Participation, " + workshop + " (Registry Week workshop)" : "Certificate of Participation, 2026 Registry Lecture", creator: "McPherson University Registry" });
    doc.save(filename);
  }

  window.MCUCert = { render: render, toPdf: toPdf, size: { w: W, h: H } };
})();
