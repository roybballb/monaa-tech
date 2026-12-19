(function () {
  "use strict";

  var DEFAULT_QR_URL = "https://monaa.tech";
  var DEFAULT_PROMPT = "npx -y monaa-guard doctor && npx -y monaa-guard setup --project";
  var LOGO_SRC = "/assets/logo.jpg";
  var cachedLogoImg = null;
  var redrawSubscribers = [];

  function ensureBrandLogo() {
    if (cachedLogoImg) return cachedLogoImg;
    var img = new Image();
    img.decoding = "async";
    img.addEventListener("load", function () {
      for (var i = 0; i < redrawSubscribers.length; i++) {
        try {
          redrawSubscribers[i]();
        } catch (_err) {}
      }
    });
    img.src = LOGO_SRC;
    cachedLogoImg = img;
    return cachedLogoImg;
  }

  function selectVersionSpec(len) {
    if (len <= 26) {
      return { version: 2, size: 25, eccBits: 0, dataCodewords: 28, ecCodewords: 16, align: 18 };
    }
    if (len <= 32) {
      return { version: 2, size: 25, eccBits: 1, dataCodewords: 34, ecCodewords: 10, align: 18 };
    }
    if (len <= 42) {
      return { version: 3, size: 29, eccBits: 0, dataCodewords: 44, ecCodewords: 26, align: 22 };
    }
    if (len <= 53) {
      return { version: 3, size: 29, eccBits: 1, dataCodewords: 55, ecCodewords: 15, align: 22 };
    }
    throw new Error("QR payload exceeds 53-byte V2/V3 limit");
  }

  function buildGf() {
    var exp = new Uint8Array(512);
    var log = new Uint8Array(256);
    var x = 1;
    for (var i = 0; i < 255; i++) {
      exp[i] = x;
      log[x] = i;
      x <<= 1;
      if (x >= 256) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) {
      exp[j] = exp[j - 255];
    }
    return {
      exp: exp,
      mul: function (a, b) {
        if (a === 0 || b === 0) return 0;
        return exp[log[a] + log[b]];
      }
    };
  }

  var GF = buildGf();

  function rsComputeEcc(data, ecLen) {
    var gen = [1];
    for (var i = 0; i < ecLen; i++) {
      var root = GF.exp[i % 255];
      var next = new Array(gen.length + 1).fill(0);
      for (var j = 0; j < gen.length; j++) {
        next[j] ^= gen[j];
        next[j + 1] ^= GF.mul(gen[j], root);
      }
      gen = next;
    }
    var work = new Uint8Array(data.length + ecLen);
    work.set(data, 0);
    for (var k = 0; k < data.length; k++) {
      var lead = work[k];
      if (lead !== 0) {
        for (var m = 0; m < gen.length; m++) {
          work[k + m] ^= GF.mul(gen[m], lead);
        }
      }
    }
    return work.slice(data.length);
  }

  function pushBits(bits, val, width) {
    for (var s = width - 1; s >= 0; s--) {
      bits.push(((val >> s) & 1) !== 0);
    }
  }

  function encodeByteCodewords(payloadBytes, capCodewords) {
    var capBits = capCodewords * 8;
    var bits = [];
    pushBits(bits, 0x4, 4);
    pushBits(bits, payloadBytes.length, 8);
    for (var i = 0; i < payloadBytes.length; i++) {
      pushBits(bits, payloadBytes[i], 8);
    }
    var term = Math.min(4, capBits - bits.length);
    for (var t = 0; t < term; t++) bits.push(false);
    while (bits.length % 8 !== 0) bits.push(false);

    var out = [];
    for (var b = 0; b < bits.length; b += 8) {
      var byte = 0;
      for (var bit = 0; bit < 8; bit++) {
        if (bits[b + bit]) byte |= 1 << (7 - bit);
      }
      out.push(byte);
    }
    var toggle = false;
    while (out.length < capCodewords) {
      out.push(toggle ? 0x11 : 0xec);
      toggle = !toggle;
    }
    return new Uint8Array(out);
  }

  function maskFn(id, r, c) {
    switch (id) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return ((r >> 1) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    }
  }

  function formatBits(eccBits, maskId) {
    var data = ((eccBits & 0x3) << 3) | (maskId & 0x7);
    var rem = data << 10;
    for (var s = 4; s >= 0; s--) {
      if ((rem >> (s + 10)) & 1) rem ^= 0x537 << s;
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function scorePenalty(modules, n) {
    var penalty = 0;
    for (var r = 0; r < n; r++) {
      var run = 1;
      for (var c = 1; c < n; c++) {
        if (modules[r * n + c] === modules[r * n + c - 1]) run++;
        else {
          if (run >= 5) penalty += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) penalty += 3 + (run - 5);
    }
    for (var c2 = 0; c2 < n; c2++) {
      var run2 = 1;
      for (var r2 = 1; r2 < n; r2++) {
        if (modules[r2 * n + c2] === modules[(r2 - 1) * n + c2]) run2++;
        else {
          if (run2 >= 5) penalty += 3 + (run2 - 5);
          run2 = 1;
        }
      }
      if (run2 >= 5) penalty += 3 + (run2 - 5);
    }
    for (var r3 = 0; r3 < n - 1; r3++) {
      for (var c3 = 0; c3 < n - 1; c3++) {
        var v = modules[r3 * n + c3];
        if (modules[r3 * n + c3 + 1] === v && modules[(r3 + 1) * n + c3] === v && modules[(r3 + 1) * n + c3 + 1] === v) {
          penalty += 3;
        }
      }
    }
    var darkCount = 0;
    for (var idx = 0; idx < modules.length; idx++) if (modules[idx]) darkCount++;
    var pct = Math.floor((darkCount * 100) / modules.length);
    var prev5 = Math.floor(pct / 5) * 5;
    var diff = Math.min(Math.abs(prev5 - 50), Math.abs(prev5 + 5 - 50));
    penalty += Math.floor(diff / 5) * 10;
    return penalty;
  }

  function encodeQR(text) {
    var payload = new TextEncoder().encode(text || DEFAULT_QR_URL);
    var spec = selectVersionSpec(payload.length);
    var dataCw = encodeByteCodewords(payload, spec.dataCodewords);
    var ecCw = rsComputeEcc(dataCw, spec.ecCodewords);
    var allBits = [];
    for (var i = 0; i < dataCw.length; i++) pushBits(allBits, dataCw[i], 8);
    for (var j = 0; j < ecCw.length; j++) pushBits(allBits, ecCw[j], 8);

    var n = spec.size;
    var base = new Uint8Array(n * n);
    var isFunc = new Uint8Array(n * n);

    function setFn(r, c, dark) {
      if (r >= 0 && c >= 0 && r < n && c < n) {
        base[r * n + c] = dark ? 1 : 0;
        isFunc[r * n + c] = 1;
      }
    }
    function placeFinder(top, left) {
      for (var dy = -1; dy <= 7; dy++) {
        for (var dx = -1; dx <= 7; dx++) {
          var dark = dy >= 0 && dy <= 6 && dx >= 0 && dx <= 6 &&
            (dy === 0 || dy === 6 || dx === 0 || dx === 6 || (dy >= 2 && dy <= 4 && dx >= 2 && dx <= 4));
          setFn(top + dy, left + dx, dark);
        }
      }
    }
    placeFinder(0, 0);
    placeFinder(0, n - 7);
    placeFinder(n - 7, 0);
    for (var dy = -2; dy <= 2; dy++) {
      for (var dx = -2; dx <= 2; dx++) {
        setFn(spec.align + dy, spec.align + dx, Math.max(Math.abs(dy), Math.abs(dx)) !== 1);
      }
    }
    for (var t = 8; t < n - 8; t++) {
      if (!isFunc[6 * n + t]) setFn(6, t, t % 2 === 0);
      if (!isFunc[t * n + 6]) setFn(t, 6, t % 2 === 0);
    }
    setFn(spec.version * 4 + 9, 8, true);

    for (var f = 0; f <= 8; f++) {
      if (f !== 6) {
        isFunc[8 * n + f] = 1;
        isFunc[f * n + 8] = 1;
      }
    }
    for (var fc = n - 8; fc < n; fc++) isFunc[8 * n + fc] = 1;
    for (var fr = n - 7; fr < n; fr++) isFunc[fr * n + 8] = 1;

    var bitIdx = 0;
    var rightCol = n - 1;
    var upward = true;
    while (rightCol > 0) {
      if (rightCol === 6) rightCol--;
      for (var step = 0; step < n; step++) {
        var row = upward ? n - 1 - step : step;
        for (var dc = 0; dc < 2; dc++) {
          var col = rightCol - dc;
          var idx = row * n + col;
          if (!isFunc[idx]) {
            base[idx] = bitIdx < allBits.length && allBits[bitIdx] ? 1 : 0;
            bitIdx++;
          }
        }
      }
      upward = !upward;
      rightCol -= 2;
    }

    var strip1 = [[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];
    var bestPenalty = 1e9;
    var bestModules = null;
    for (var maskId = 0; maskId < 8; maskId++) {
      var masked = new Uint8Array(base);
      for (var mr = 0; mr < n; mr++) {
        for (var mc = 0; mc < n; mc++) {
          var midx = mr * n + mc;
          if (!isFunc[midx] && maskFn(maskId, mr, mc)) masked[midx] ^= 1;
        }
      }
      var fbits = formatBits(spec.eccBits, maskId);
      for (var s1 = 0; s1 < 15; s1++) {
        var bit = (fbits >> (14 - s1)) & 1;
        masked[strip1[s1][0] * n + strip1[s1][1]] = bit;
      }
      for (var s2 = 0; s2 < 7; s2++) masked[(n - 1 - s2) * n + 8] = (fbits >> (14 - s2)) & 1;
      for (var s3 = 0; s3 < 8; s3++) masked[8 * n + (n - 8 + s3)] = (fbits >> (7 - s3)) & 1;

      var pen = scorePenalty(masked, n);
      if (pen < bestPenalty) {
        bestPenalty = pen;
        bestModules = masked;
      }
    }
    return { version: spec.version, size: n, modules: bestModules };
  }

  function roundRect(ctx, x, y, w, h, r, fillStyle, strokeStyle, lineWidth) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }
    if (strokeStyle) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth || 1;
      ctx.stroke();
    }
  }

  function renderShareCanvas(canvas, rawState) {
    if (!canvas) return null;
    var state = Object.assign({
      modeLabel: "20-TASK VERBATIM STUDY",
      reductionPct: 69.2,
      tokensSaved: 539759,
      usdSaved: 2.12,
      wireUs: 10,
      shieldDetail: "20/20 parity · $3.10->$0.98",
      scopeLabel: "20-task verbatim study · 36 agents",
      score: 95,
      qrUrl: DEFAULT_QR_URL,
      copyPrompt: DEFAULT_PROMPT
    }, rawState || {});

    var score = Math.max(0, Math.min(100, Math.round(Number(state.score) || 0)));
    var pct = Math.max(0, Math.min(100, Number(state.reductionPct) || 0));
    var tokens = Math.max(0, Math.round(Number(state.tokensSaved) || 0));
    var usd = Math.max(0, Number(state.usdSaved) || 0);
    var kbSaved = ((tokens * 4) / 1024).toFixed(1);

    canvas.width = 1200;
    canvas.height = 630;
    var ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = false;

    // Warm paper outer + inner ledger sheet
    ctx.fillStyle = "#FAF9F5";
    ctx.fillRect(0, 0, 1200, 630);
    roundRect(ctx, 36, 36, 1128, 558, 14, "#FFFFFF", "#DEDCD4", 1.5);
    ctx.fillStyle = "#CB171E";
    ctx.fillRect(36, 36, 1128, 6);

    // Brand Header with Official MONAA Logo Mark
    var serifFont = '"Bookman Old Style", "Lora", Georgia, serif';
    var monoFont = '"JetBrains Mono", ui-monospace, Menlo, monospace';
    var logoImg = ensureBrandLogo();
    if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(86, 66);
      ctx.arcTo(108, 66, 108, 94, 6);
      ctx.arcTo(108, 94, 80, 94, 6);
      ctx.arcTo(80, 94, 80, 66, 6);
      ctx.arcTo(80, 66, 108, 66, 6);
      ctx.closePath();
      ctx.clip();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(logoImg, 80, 66, 28, 28);
      ctx.restore();
      ctx.imageSmoothingEnabled = false;
      roundRect(ctx, 80, 66, 28, 28, 6, null, "#E8E5DC", 1);
      ctx.font = "700 22px " + serifFont;
      ctx.fillStyle = "#141413";
      ctx.fillText("monaa-guard", 118, 88);
    } else {
      ctx.font = "700 22px " + serifFont;
      ctx.fillStyle = "#CB171E";
      ctx.fillText("M.", 80, 88);
      ctx.fillStyle = "#141413";
      ctx.fillText(" monaa-guard", 108, 88);
    }

    ctx.font = "500 13px " + monoFont;
    ctx.fillStyle = "#4A4945";
    ctx.fillText(" · " + state.modeLabel + " · Pure Safe Rust · 100% Offline", 278, 88);

    ctx.strokeStyle = "#E8E5DC";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(80, 112);
    ctx.lineTo(740, 112);
    ctx.stroke();

    // Left Hero Narrative
    ctx.font = "600 12px " + monoFont;
    ctx.fillStyle = "#CB171E";
    ctx.fillText("VERIFIED LOCAL CONTEXT & WIRE RECEIPT", 80, 152);

    ctx.font = "700 42px " + serifFont;
    ctx.fillStyle = "#141413";
    ctx.fillText(pct.toFixed(1) + "% Token Bloat Cut", 80, 204);

    ctx.font = "400 17px " + serifFont;
    ctx.fillStyle = "#4A4945";
    ctx.fillText(state.scopeLabel + " · 0 outbound LLM keys", 80, 236);

    // Three Ledger Tiles
    var cards = [
      { x: 80, w: 206, title: "BLOAT REDUCTION", val: pct.toFixed(1) + "%", sub: tokens.toLocaleString("en-US") + " tok · " + kbSaved + " KB", valSize: 34 },
      { x: 304, w: 194, title: "EST. API AVOIDED", val: "$" + usd.toFixed(2), sub: "USD unthrottled output", valSize: 34 },
      { x: 516, w: 224, title: "WIRE SHIELD", val: "~" + state.wireUs + " µs p50", sub: state.shieldDetail, valSize: 25 }
    ];
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      roundRect(ctx, c.x, 264, c.w, 148, 10, "#FAF9F5", "#DEDCD4", 1);
      ctx.font = "600 11px " + monoFont;
      ctx.fillStyle = "#4A4945";
      ctx.fillText(c.title, c.x + 18, 294);
      ctx.font = "700 " + c.valSize + "px " + serifFont;
      ctx.fillStyle = "#141413";
      ctx.fillText(c.val, c.x + 18, 346);
      ctx.font = "500 12px " + monoFont;
      ctx.fillStyle = "#4A4945";
      ctx.fillText(c.sub, c.x + 18, 388);
    }

    // Direct Copy Prompt Bar
    roundRect(ctx, 80, 438, 660, 118, 10, "#FAF9F5", "rgba(20,20,19,0.22)", 1.2);
    ctx.font = "600 11px " + monoFont;
    ctx.fillStyle = "#4A4945";
    ctx.fillText("DIRECT COPY PROMPT — VERIFY & AUTO-WIRE IN <300ms", 102, 468);
    roundRect(ctx, 102, 482, 616, 44, 7, "#FFFFFF", "#DEDCD4", 1);
    var promptText = "$ " + state.copyPrompt;
    var promptSize = promptText.length > 44 ? 12.5 : 17;
    ctx.font = "600 " + promptSize + "px " + monoFont;
    while (promptSize > 9.5 && ctx.measureText(promptText).width > 580) {
      promptSize -= 0.5;
      ctx.font = "600 " + promptSize + "px " + monoFont;
    }
    var dollarW = ctx.measureText("$ ").width;
    ctx.fillStyle = "#CB171E";
    ctx.fillText("$", 118, 509);
    ctx.fillStyle = "#141413";
    ctx.fillText(state.copyPrompt, 118 + dollarW, 509);
    ctx.font = "500 11px " + monoFont;
    ctx.fillStyle = "#4A4945";
    ctx.fillText("Apache-2.0 · Zero API Keys · 22 RLVR gates · 183 passing tests", 102, 546);

    // Right Column: Setup Score Panel beside Scannable Offline QR
    roundRect(ctx, 768, 66, 352, 114, 10, "#FAF9F5", "#DEDCD4", 1.2);
    ctx.font = "600 11px " + monoFont;
    ctx.fillStyle = "#4A4945";
    ctx.fillText("SETUP & GUARD COVERAGE SCORE", 790, 92);
    ctx.font = "700 38px " + serifFont;
    ctx.fillStyle = "#141413";
    ctx.fillText(score + "/100", 790, 136);
    roundRect(ctx, 790, 154, 308, 10, 5, "#E8E5DC", null, 0);
    var fillColor = score >= 75 ? "#10B981" : (score >= 40 ? "#8AB4F2" : "#CB171E");
    roundRect(ctx, 790, 154, Math.max(8, Math.round((score * 308) / 100)), 10, 5, fillColor, null, 0);

    // Quiet-zone White QR Container + Exact Integer Modules (>= 4-module white quiet zone on all 4 sides)
    var qrBoxY = 194;
    var qrBoxH = 376;
    roundRect(ctx, 768, qrBoxY, 352, qrBoxH, 10, "#FFFFFF", "#DEDCD4", 1.2);
    var qr = encodeQR(state.qrUrl);
    var cell = qr.size <= 25 ? 8 : 7;
    var quietPx = cell * 4;
    var qrPx = qr.size * cell;
    var qrX = 768 + Math.floor((352 - qrPx) / 2);
    var qrY = qrBoxY + quietPx + 2;
    var qrBottom = qrY + qrPx;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(qrX - quietPx, qrY - quietPx, qrPx + quietPx * 2, qrPx + quietPx * 2);
    ctx.fillStyle = "#141413";
    for (var r = 0; r < qr.size; r++) {
      for (var col = 0; col < qr.size; col++) {
        if (qr.modules[r * qr.size + col]) {
          ctx.fillRect(qrX + col * cell, qrY + r * cell, cell, cell);
        }
      }
    }

    var urlY = qrBottom + quietPx + 20;
    var captionY = urlY + 24;
    var metaY = urlY + 46;
    ctx.textAlign = "center";
    ctx.font = "600 14px " + monoFont;
    ctx.fillStyle = "#141413";
    ctx.fillText(state.qrUrl, 944, urlY);
    ctx.font = "400 13px " + serifFont;
    ctx.fillStyle = "#4A4945";
    ctx.fillText("Scan for free local CLI & MCP Workbench", 944, captionY);
    ctx.font = "500 10.5px " + monoFont;
    ctx.fillText("#![forbid(unsafe_code)] · 100% Offline Rust", 944, metaY);
    ctx.textAlign = "left";
    return qr;
  }

  function mountWidget(container) {
    if (!container || container.dataset.mrcMounted === "1") return;
    container.dataset.mrcMounted = "1";

    var state = {
      modeLabel: container.dataset.modeLabel || "20-TASK VERBATIM STUDY",
      reductionPct: Number(Number(container.dataset.reductionPct || 67.9).toFixed(1)),
      tokensSaved: Math.round(Number(container.dataset.tokensSaved || 529669)),
      usdSaved: Number(Number(container.dataset.usdSaved || 2.08).toFixed(2)),
      wireUs: 10,
      shieldDetail: container.dataset.shieldDetail || "20/20 parity · $3.10->$1.02",
      scopeLabel: container.dataset.scopeLabel || "20-task verbatim study · 36 agents",
      score: Math.round(Number(container.dataset.score || 95)),
      qrUrl: DEFAULT_QR_URL,
      copyPrompt: DEFAULT_PROMPT
    };

    var presets = [
      { id: "study", label: "20-Task Verbatim (-67.9%)", pct: 67.9, tok: 529669, usd: 2.08, score: 95, scope: "20-task verbatim study · 36 agents", detail: "20/20 parity · $3.10->$1.02" },
      { id: "closed", label: "Closed-Loop 15 (-87.9% ET)", pct: 87.9, tok: 882278, usd: 2.65, score: 98, scope: "15-task pass@1 · 2.86% recovery", detail: "15/15 tests · 0/15 32K stalls" },
      { id: "clean", label: "Clean Corpus (-80.1%)", pct: 80.1, tok: 25433, usd: 0.08, score: 92, scope: "Pinned clean benchmark · ./bench.sh", detail: "6/6 cap survival · 10 µs wire" },
      { id: "audit", label: "Sample 30d Host Audit", pct: 74.5, tok: 184200, usd: 0.55, score: 85, scope: "30d offline scan · ~/.claude + .codex", detail: "3 .env blocks · 12 sessions" }
    ];

    container.innerHTML = [
      '<div class="mrc-shell">',
      '  <div class="mrc-head">',
      '    <div class="mrc-head-brand">',
      '      <img src="/assets/logo.jpg" alt="MONAA logo" class="mrc-brand-logo" width="32" height="32" loading="lazy" decoding="async">',
      '      <div>',
      '        <div class="mrc-eyebrow">Shareable Editorial Receipt Card</div>',
      '        <h3 class="mrc-title">Custom Score, Direct Copy Prompt &amp; Offline Scannable QR</h3>',
      '      </div>',
      '    </div>',
      '    <div class="mrc-presets" role="group" aria-label="Receipt card presets"></div>',
      '  </div>',
      '  <div class="mrc-grid">',
      '    <div class="mrc-canvas-frame">',
      '      <canvas class="mrc-canvas" width="1200" height="630" aria-label="MONAA-Guard custom 1200x630 share receipt card"></canvas>',
      '    </div>',
      '    <div class="mrc-controls">',
      '      <div class="mrc-inputs">',
      '        <div class="mrc-field"><label for="mrcScoreInput">Setup Score (0-100)</label><input id="mrcScoreInput" type="text" inputmode="numeric" value="' + Math.round(state.score) + '"></div>',
      '        <div class="mrc-field"><label for="mrcPctInput">Bloat Cut (%)</label><input id="mrcPctInput" type="text" inputmode="decimal" value="' + state.reductionPct.toFixed(1) + '"></div>',
      '        <div class="mrc-field"><label for="mrcTokInput">Tokens Saved</label><input id="mrcTokInput" type="text" inputmode="numeric" value="' + Math.round(state.tokensSaved) + '"></div>',
      '        <div class="mrc-field"><label for="mrcUsdInput">Est. USD Saved</label><input id="mrcUsdInput" type="text" inputmode="decimal" value="' + state.usdSaved.toFixed(2) + '"></div>',
      '      </div>',
      '      <div class="mrc-prompt-box">',
      '        <code class="mrc-prompt-code"><span>$</span> ' + DEFAULT_PROMPT + '</code>',
      '        <button type="button" class="mrc-copy-pill-btn" data-mrc-copy-prompt>Copy Prompt</button>',
      '      </div>',
      '      <div class="mrc-actions">',
      '        <button type="button" class="mrc-btn-primary" data-mrc-download>Download Custom Card (PNG)</button>',
      '        <button type="button" class="mrc-btn-secondary" data-mrc-copy-image>Copy Card Image</button>',
      '        <button type="button" class="mrc-btn-secondary" data-mrc-copy-receipt>Copy Share Receipt</button>',
      '      </div>',
      '      <div class="mrc-status" role="status" aria-live="polite">Ready · 1200x630 Warm-Paper editorial card rendered 100% locally in RAM.</div>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join("\n");

    var canvas = container.querySelector(".mrc-canvas");
    var presetsWrap = container.querySelector(".mrc-presets");
    var scoreInput = container.querySelector("#mrcScoreInput");
    var pctInput = container.querySelector("#mrcPctInput");
    var tokInput = container.querySelector("#mrcTokInput");
    var usdInput = container.querySelector("#mrcUsdInput");
    var statusEl = container.querySelector(".mrc-status");
    var copyPromptBtn = container.querySelector("[data-mrc-copy-prompt]");
    var dlBtn = container.querySelector("[data-mrc-download]");
    var copyImgBtn = container.querySelector("[data-mrc-copy-image]");
    var copyReceiptBtn = container.querySelector("[data-mrc-copy-receipt]");

    function redraw() {
      renderShareCanvas(canvas, state);
    }
    redrawSubscribers.push(redraw);
    ensureBrandLogo();

    presets.forEach(function (p, idx) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mrc-preset-btn";
      btn.setAttribute("aria-pressed", idx === 0 ? "true" : "false");
      btn.textContent = p.label;
      btn.addEventListener("click", function () {
        presetsWrap.querySelectorAll(".mrc-preset-btn").forEach(function (b) {
          b.setAttribute("aria-pressed", b === btn ? "true" : "false");
        });
        state.reductionPct = p.pct;
        state.tokensSaved = p.tok;
        state.usdSaved = p.usd;
        state.score = p.score;
        state.scopeLabel = p.scope;
        state.shieldDetail = p.detail;
        scoreInput.value = String(Math.round(p.score));
        pctInput.value = Number(p.pct).toFixed(1);
        tokInput.value = String(Math.round(p.tok));
        usdInput.value = Number(p.usd).toFixed(2);
        redraw();
      });
      presetsWrap.appendChild(btn);
    });

    function bindInput(el, key) {
      el.addEventListener("input", function () {
        state[key] = Number(el.value) || 0;
        redraw();
      });
    }
    bindInput(scoreInput, "score");
    bindInput(pctInput, "reductionPct");
    bindInput(tokInput, "tokensSaved");
    bindInput(usdInput, "usdSaved");

    copyPromptBtn.addEventListener("click", function () {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(DEFAULT_PROMPT).then(function () {
          copyPromptBtn.textContent = "✓ Copied";
          statusEl.textContent = "Copied `" + DEFAULT_PROMPT + "` to clipboard.";
          setTimeout(function () { copyPromptBtn.textContent = "Copy Prompt"; }, 1800);
        }).catch(function () {
          statusEl.textContent = "Run manually: " + DEFAULT_PROMPT;
        });
      } else {
        statusEl.textContent = "Run manually: " + DEFAULT_PROMPT;
      }
    });

    dlBtn.addEventListener("click", function () {
      canvas.toBlob(function (blob) {
        if (!blob) return;
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = "monaa-guard-share-card.png";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        statusEl.textContent = "Downloaded monaa-guard-share-card.png (1200x630 · scannable QR).";
      }, "image/png");
    });

    copyImgBtn.addEventListener("click", function () {
      canvas.toBlob(function (blob) {
        if (!blob) return;
        if (navigator.clipboard && typeof window.ClipboardItem === "function" && navigator.clipboard.write) {
          navigator.clipboard.write([new window.ClipboardItem({ "image/png": blob })]).then(function () {
            copyImgBtn.textContent = "✓ Image Copied";
            statusEl.textContent = "Copied 1200x630 PNG receipt card to clipboard.";
            setTimeout(function () { copyImgBtn.textContent = "Copy Card Image"; }, 1800);
          }).catch(function () {
            statusEl.textContent = "Clipboard image blocked in non-HTTPS preview; use Download Custom Card (PNG).";
          });
        } else {
          statusEl.textContent = "Clipboard image unsupported in this browser; use Download Custom Card (PNG).";
        }
      }, "image/png");
    });

    if (copyReceiptBtn) {
      copyReceiptBtn.addEventListener("click", function () {
        var tokens = Math.max(0, Math.round(Number(state.tokensSaved) || 0)).toLocaleString("en-US");
        var pct = (Number(state.reductionPct) || 0).toFixed(1);
        var usd = (Number(state.usdSaved) || 0).toFixed(2);
        var score = Math.max(0, Math.min(100, Math.round(Number(state.score) || 0)));
        var txt = [
          "monaa-guard v0.3.3 | " + pct + "% input bloat cut (" + tokens + " o200k_base tok, ~$" + usd + " saved) | Score " + score + "/100",
          "Wire-Shield: ~" + state.wireUs + " us p50 (" + state.shieldDetail + ") · 0 outbound LLM keys · #![forbid(unsafe_code)]",
          "Verify & wire in <300ms: $ npx -y monaa-guard doctor && npx -y monaa-guard setup --project · https://monaa.tech"
        ].join("\n");
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).then(function () {
            copyReceiptBtn.textContent = "✓ Receipt Copied";
            statusEl.textContent = "Copied 3-line Markdown/X share receipt to clipboard.";
            setTimeout(function () { copyReceiptBtn.textContent = "Copy Share Receipt"; }, 1800);
          }).catch(function () {
            statusEl.textContent = txt;
          });
        } else {
          statusEl.textContent = txt;
        }
      });
    }

    redraw();
  }

  function mountShareCards() {
    var nodes = document.querySelectorAll("#monaaShareCardMount, #workbenchShareMount, .monaa-share-card-mount");
    for (var i = 0; i < nodes.length; i++) {
      mountWidget(nodes[i]);
    }
  }

  window.MonaaReceiptCard = {
    encodeQR: encodeQR,
    renderShareCanvas: renderShareCanvas,
    mountShareCards: mountShareCards
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountShareCards);
  } else {
    mountShareCards();
  }
})();
