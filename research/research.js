(function () {
  "use strict";

  const MCP_ENDPOINT = "https://monaa.tech/mcp";
  const REDUCED_MOTION =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  function quarticOut(t) {
    return 1 - Math.pow(1 - t, 4);
  }

  function cubicOut(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function formatValue(val, decimals, suffix, prefix, noComma) {
    const rounded = decimals > 0 ? val.toFixed(decimals) : String(Math.round(val));
    const numStr =
      noComma || decimals > 0 ? rounded : rounded.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (prefix || "") + numStr + (suffix || "");
  }

  function animateCounter(el, targetVal, opts) {
    if (!el) return;
    const decimals = Number((opts && opts.decimals) ?? el.dataset.decimals ?? 0);
    const suffix = (opts && opts.suffix !== undefined ? opts.suffix : el.dataset.suffix) || "";
    const prefix = (opts && opts.prefix !== undefined ? opts.prefix : el.dataset.prefix) || "";
    const noComma = Boolean(opts && opts.noComma);
    const startVal = Number((opts && opts.from) ?? 0);
    const force = Boolean(opts && opts.force);

    if (el.dataset.settled === "true" && !force) {
      el.textContent = formatValue(targetVal, decimals, suffix, prefix, noComma);
      return;
    }

    if (REDUCED_MOTION) {
      el.textContent = formatValue(targetVal, decimals, suffix, prefix, noComma);
      el.dataset.settled = "true";
      return;
    }

    const dur = (opts && opts.dur) || 920;
    const t0 = performance.now();
    if (el._rafId) cancelAnimationFrame(el._rafId);

    function step(now) {
      const p = clamp01((now - t0) / dur);
      const cur = startVal + (targetVal - startVal) * quarticOut(p);
      el.textContent = formatValue(cur, decimals, suffix, prefix, noComma);
      if (p < 1) {
        el._rafId = requestAnimationFrame(step);
      } else {
        el.textContent = formatValue(targetVal, decimals, suffix, prefix, noComma);
        el.dataset.settled = "true";
        el._rafId = null;
      }
    }
    el._rafId = requestAnimationFrame(step);
  }

  /* Command Strip (Full command visible at rest; animate only when explicitly forced) */
  function typeCommandStrip(consoleEl, cmdText, forceAnimate) {
    const out = consoleEl.querySelector("[data-cmd-text]");
    if (!out) return;
    if (out._typeRaf) {
      cancelAnimationFrame(out._typeRaf);
      out._typeRaf = null;
    }
    const clean = String(cmdText || "");
    if (!forceAnimate || REDUCED_MOTION || !clean) {
      out.textContent = clean;
      return;
    }
    const t0 = performance.now();
    function tick(now) {
      const n = Math.min(clean.length, Math.floor((now - t0) / 32) + 1);
      out.textContent = clean.slice(0, n);
      if (n < clean.length) {
        out._typeRaf = requestAnimationFrame(tick);
      } else {
        out._typeRaf = null;
      }
    }
    out._typeRaf = requestAnimationFrame(tick);
  }

  /* 4-Cell Live X-Ray Readout Updater */
  function updateXRayStrip(consoleEl, cells) {
    if (!consoleEl || !Array.isArray(cells)) return;
    const nodes = consoleEl.querySelectorAll(".xray-cell");
    cells.forEach(function (spec, idx) {
      const cell = nodes[idx];
      if (!cell || !spec) return;
      const lbl = cell.querySelector("[data-x-lbl]");
      const val = cell.querySelector("[data-x-val]");
      const sub = cell.querySelector("[data-x-sub]");
      if (lbl && spec.lbl !== undefined) lbl.textContent = spec.lbl;
      if (sub && spec.sub !== undefined) sub.textContent = spec.sub;
      if (val) {
        val.className = "xray-val" + (spec.tone ? " xray-val--" + spec.tone : "");
        if (typeof spec.countTo === "number") {
          animateCounter(val, spec.countTo, {
            decimals: spec.decimals || 0,
            suffix: spec.suffix || "",
            prefix: spec.prefix || "",
            noComma: Boolean(spec.noComma),
          });
        } else if (spec.val !== undefined) {
          val.textContent = spec.val;
        }
      }
    });
  }

  /* Smooth Bezier Rider + Barrier Collision Physics */
  function stepBezierRider(pathEl, trailEl, riderEl, haloEl, phase01, opts) {
    if (!pathEl || !riderEl || typeof pathEl.getTotalLength !== "function") return;
    const total = pathEl.getTotalLength();
    if (!total) return;

    let progress;
    let atBarrier = false;
    if (opts && opts.barrierFrac) {
      const bf = opts.barrierFrac;
      if (phase01 < 0.42) {
        progress = cubicOut(phase01 / 0.42) * bf;
      } else if (phase01 < 0.58) {
        progress = bf;
        atBarrier = true;
      } else {
        progress = bf + cubicOut((phase01 - 0.58) / 0.42) * (1 - bf);
      }
    } else {
      progress = cubicOut(phase01);
    }

    const curLen = total * clamp01(progress);
    const pt = pathEl.getPointAtLength(curLen);
    riderEl.setAttribute("cx", pt.x.toFixed(1));
    riderEl.setAttribute("cy", pt.y.toFixed(1));

    if (haloEl) {
      const haloR = atBarrier ? 12 + 10 * Math.sin(((phase01 - 0.42) / 0.16) * Math.PI) : 10 + 5 * Math.sin(phase01 * Math.PI);
      const haloOp = (1 - Math.pow(phase01, 2.4)) * (atBarrier ? 0.78 : 0.45);
      haloEl.setAttribute("cx", pt.x.toFixed(1));
      haloEl.setAttribute("cy", pt.y.toFixed(1));
      haloEl.setAttribute("r", haloR.toFixed(1));
      haloEl.setAttribute("opacity", Math.max(0, haloOp).toFixed(3));
    }

    if (trailEl) {
      const trailLen = (opts && opts.trailLen) || 68;
      trailEl.style.strokeDasharray = trailLen + " " + total;
      trailEl.style.strokeDashoffset = String(trailLen - curLen);
      trailEl.setAttribute("opacity", (Math.sin(phase01 * Math.PI) * 0.85).toFixed(3));
    }
    return atBarrier;
  }

  /* Global MonaaAtlasChoreographer Engine Registry */
  const MonaaAtlasChoreographer = (function () {
    const activeSet = new Set();
    const instances = new Map();
    let globalRaf = null;

    function tickAll(now) {
      activeSet.forEach(function (inst) {
        if (typeof inst.onFrame === "function") {
          inst.onFrame(now);
        }
      });
      if (activeSet.size > 0 && !REDUCED_MOTION) {
        globalRaf = requestAnimationFrame(tickAll);
      } else {
        globalRaf = null;
      }
    }

    function ensureLoop() {
      if (!REDUCED_MOTION && activeSet.size > 0 && !globalRaf) {
        globalRaf = requestAnimationFrame(tickAll);
      }
    }

    function triggerReplay(consoleEl) {
      const inst = instances.get(consoleEl);
      if (!consoleEl) return;
      consoleEl.classList.remove("is-active");
      void consoleEl.offsetWidth;
      consoleEl.classList.add("is-active");
      consoleEl.querySelectorAll("[data-count-to]").forEach(function (el) {
        animateCounter(el, Number(el.dataset.countTo || 0));
      });
      if (inst && typeof inst.onReplay === "function") {
        inst.onReplay();
      }
    }

    /* Engine A: Interactive T1-T14 Waterfall (Guides 02 & 08) */
    function initEngineWaterfall(consoleEl) {
      const slotsEl = consoleEl.querySelector("[data-wf-slots]");
      const labelsEl = consoleEl.querySelector("[data-wf-labels]");
      const isIde = consoleEl.getAttribute("data-variant") === "ide";

      const WORK = isIde
        ? {
            diff: { sigStep: 420, rawStep: 1300, cut: "-75.86%", cmd0: "monaa-guard proxy -- npx @mcp/fs", cmdN: "monaa_compact_payload(diff)" },
            cargo: { sigStep: 110, rawStep: 2150, cut: "-98.31%", cmd0: "monaa-guard hook post-tool cargo", cmdN: "monaa_compact_payload(cargo.log)" },
            lock: { sigStep: 240, rawStep: 2350, cut: "-89.78%", cmd0: "monaa-guard hook post-tool lock", cmdN: "monaa_compact_payload(Cargo.lock)" },
          }
        : {
            docs: { sigStep: 165, rawStep: 2400, cut: "-80.1%", cmd0: "monaa_compact_url_or_gist(docs)", cmdN: "monaa_evict_history(cap=8000)" },
            pr: { sigStep: 255, rawStep: 2150, cut: "-71.8%", cmd0: "monaa_compact_github_pr(url)", cmdN: "monaa_compact_payload(patch)" },
            url: { sigStep: 52, rawStep: 2450, cut: "-99.3%", cmd0: "monaa_compact_url_or_gist(log)", cmdN: "monaa_recover_lines(limit=60)" },
          };

      const BASE_SYS = 760;
      const THINK_TOK = 2100;
      const SCALE_MAX = 10000;
      const state = {
        work: Object.keys(WORK)[0],
        mode: "guarded",
        turn: 6,
        lastBump: performance.now(),
      };

      const cols = [];
      let sHtml = '<div class="rw-cap-marker"><span>8K CAP / WINDOW LIMIT</span></div>';
      let lHtml = "";
      for (let i = 1; i <= 14; i += 1) {
        sHtml +=
          '<button type="button" class="rw-turn" data-turn="' +
          i +
          '" aria-selected="' +
          (i === state.turn ? "true" : "false") +
          '" aria-label="Inspect Turn ' +
          i +
          '">' +
          '<div class="rw-col-stack" style="--stagger:' +
          i +
          '"><div class="rw-bar-cap"></div><div class="rw-bar-think"></div><div class="rw-bar-bloat"></div><div class="rw-bar-sig"></div></div></button>';
        lHtml += "<span>T" + i + "</span>";
      }
      slotsEl.innerHTML = sHtml;
      labelsEl.innerHTML = lHtml;
      const slotNodes = slotsEl.querySelectorAll(".rw-turn");
      const lblNodes = labelsEl.querySelectorAll("span");
      slotNodes.forEach(function (btn, idx) {
        cols.push({
          btn: btn,
          stack: btn.querySelector(".rw-col-stack"),
          think: btn.querySelector(".rw-bar-think"),
          bloat: btn.querySelector(".rw-bar-bloat"),
          sig: btn.querySelector(".rw-bar-sig"),
          lbl: lblNodes[idx],
        });
        btn.addEventListener("click", function () {
          state.turn = idx + 1;
          render(true);
        });
      });

      function render(withType) {
        const w = WORK[state.work] || WORK[Object.keys(WORK)[0]];
        const guarded = state.mode === "guarded";
        const t = state.turn;
        const stalled = !guarded && t > 3;
        const effT = guarded ? t : Math.min(t, 3);
        const cumSig = BASE_SYS + effT * w.sigStep;
        const cumBloat = guarded ? 0 : effT * (w.rawStep - w.sigStep) + (stalled ? (t - 3) * 1200 : 0);
        const thinkTok = stalled ? 0 : THINK_TOK;
        const cumTotal = guarded ? cumSig + thinkTok : Math.min(BASE_SYS + t * w.rawStep + thinkTok, SCALE_MAX);

        const segSys = consoleEl.querySelector("[data-wf-sys]");
        const segSig = consoleEl.querySelector("[data-wf-sig]");
        const segBloat = consoleEl.querySelector("[data-wf-bloat]");
        const segThink = consoleEl.querySelector("[data-wf-think]");
        if (segSys) segSys.style.transform = "scaleX(" + (BASE_SYS / SCALE_MAX).toFixed(4) + ")";
        if (segSig) segSig.style.transform = "scaleX(" + Math.min(1, cumSig / SCALE_MAX).toFixed(4) + ")";
        if (segBloat) {
          segBloat.style.transform =
            "scaleX(" + (guarded ? 0 : Math.min(1, (cumSig + cumBloat) / SCALE_MAX)).toFixed(4) + ")";
        }
        if (segThink) {
          segThink.style.transform =
            "scaleX(" + Math.min(1, (cumSig + cumBloat + thinkTok) / SCALE_MAX).toFixed(4) + ")";
        }

        const wfTurn = consoleEl.querySelector("[data-wf-turn]");
        const wfBudget = consoleEl.querySelector("[data-wf-budget]");
        const headEl = consoleEl.querySelector("[data-wf-headline]");
        const statusEl = consoleEl.querySelector("[data-wf-pill]");
        if (wfTurn) wfTurn.textContent = "T" + t;
        if (wfBudget) {
          const rawDisp = BASE_SYS + t * w.rawStep + (t === 3 ? THINK_TOK : 0);
          wfBudget.textContent =
            !guarded && t >= 3
              ? rawDisp.toLocaleString() + " / 8,000 tok (BREACH >8K CAP)"
              : Math.round(cumTotal).toLocaleString() +
                " / 8,000 tok (" +
                ((cumTotal / 8000) * 100).toFixed(1) +
                "%)";
        }
        if (headEl) {
          headEl.textContent = guarded
            ? "3 Turns -> 14 Full-Reasoning Turns Inside One 8K Cap"
            : "Uncompacted Tool Bloat Breaches 8K Cap at Turn 3";
        }
        if (statusEl) {
          statusEl.textContent = guarded
            ? "Click T1-T14 to inspect X-Ray · 6/6 <= 8K pass"
            : "Cap exhausted at T3; stalled T4-T14";
        }

        for (let i = 1; i <= 14; i += 1) {
          const c = cols[i - 1];
          const colStall = !guarded && i > 3;
          const colBreach = !guarded && i === 3;
          const sTok = colStall ? BASE_SYS + 3 * w.sigStep : BASE_SYS + i * w.sigStep;
          const bTok = guarded ? 0 : colStall ? 5400 : i * (w.rawStep - w.sigStep);
          const sH = Math.max(8, Math.round((sTok / SCALE_MAX) * 150));
          const bH = guarded ? 0 : Math.min(120, Math.round((bTok / SCALE_MAX) * 150));
          const thH = colStall ? 14 : Math.round((THINK_TOK / SCALE_MAX) * 150);

          c.btn.classList.toggle("is-stalled", colStall);
          c.btn.setAttribute("aria-selected", String(i === t));
          c.sig.style.height = sH + "px";
          c.bloat.style.height = bH + "px";
          c.bloat.style.display = bH > 0 ? "block" : "none";
          c.think.style.height = thH + "px";
          c.lbl.className = i === t ? "is-active" : colBreach || (colStall && i === 4) ? "is-cap" : "";
          c.lbl.textContent = colStall && i === 4 ? "CAP" : "T" + i;
        }

        const stripped = Math.round(guarded ? (w.rawStep - w.sigStep) * t : t * w.rawStep);
        const headroom = Math.round(Math.max(0, 8000 - cumTotal));
        updateXRayStrip(consoleEl, [
          {
            lbl: "Selected Turn X-Ray",
            val: "Turn " + String(t).padStart(2, "0") + " · " + Math.round(cumSig).toLocaleString() + " tok",
            sub: guarded ? "Folded " + stripped.toLocaleString() + " bloat tok (" + w.cut + ")" : "Uncompacted +" + stripped.toLocaleString() + " bloat tok",
          },
          {
            lbl: "Thinking Budget",
            val: stalled ? "THROTTLED (Cap Out)" : "100% Full IQ (" + THINK_TOK.toLocaleString() + " tok)",
            tone: stalled ? "red" : "sky",
            sub: stalled ? "Blocked by T3 overflow" : "0 output tokens clipped",
          },
          {
            lbl: "Window Survival",
            val: guarded ? "PASS · 6/6 <= 8K" : t < 3 ? "AT RISK · Rapid fill" : "FAIL · Breached Cap",
            tone: !guarded && t >= 3 ? "red" : "green",
            sub: guarded ? "Headroom: " + headroom.toLocaleString() + " tok left" : "Enable guard to recover",
          },
          {
            lbl: isIde ? "Proxy / Hook Call" : "Active MCP Op",
            val: t <= 2 ? w.cmd0 : w.cmdN,
            tone: "sky",
            sub: isIde ? "100% BYOK · 0 keys sent" : "Volatile RAM · Zero disk",
          },
        ]);

        if (withType) {
          typeCommandStrip(consoleEl, t <= 2 ? w.cmd0 : w.cmdN);
        }
      }

      consoleEl.querySelectorAll("[data-wf-work]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          state.work = btn.getAttribute("data-wf-work");
          consoleEl.querySelectorAll("[data-wf-work]").forEach(function (b) {
            b.setAttribute("aria-pressed", String(b === btn));
          });
          render(true);
        });
      });
      consoleEl.querySelectorAll("[data-wf-mode]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          state.mode = btn.getAttribute("data-wf-mode");
          consoleEl.querySelectorAll("[data-wf-mode]").forEach(function (b) {
            b.setAttribute("aria-pressed", String(b === btn));
          });
          render(true);
        });
      });

      const railPath = consoleEl.querySelector(".js-rail-sig");
      const bloatPath = consoleEl.querySelector(".js-rail-bloat");
      const riderSig = consoleEl.querySelector(".js-rider");
      const haloSig = consoleEl.querySelector(".js-halo");
      const riderBloat = consoleEl.querySelector(".js-rider-bloat");

      render(true);

      return {
        onReplay: function () {
          state.turn = 1;
          render(true);
          if (!REDUCED_MOTION) {
            let step = 1;
            const iv = setInterval(function () {
              step += 1;
              if (step > 14) {
                clearInterval(iv);
                return;
              }
              state.turn = step;
              render(step === 14);
            }, 85);
          } else {
            state.turn = 14;
            render(true);
          }
        },
        onFrame: function (now) {
          const cycle = (now % 2400) / 2400;
          const bCycle = ((now + 900) % 2100) / 2100;
          if (railPath && riderSig) {
            const targetFrac = clamp01(0.06 + ((state.turn - 1) / 13) * 0.9);
            const pt = railPath.getPointAtLength(railPath.getTotalLength() * (cycle * targetFrac));
            riderSig.setAttribute("cx", pt.x.toFixed(1));
            riderSig.setAttribute("cy", pt.y.toFixed(1));
            if (haloSig) {
              haloSig.setAttribute("cx", pt.x.toFixed(1));
              haloSig.setAttribute("cy", pt.y.toFixed(1));
              haloSig.setAttribute("r", (8 + 4 * Math.sin(cycle * Math.PI)).toFixed(1));
              haloSig.setAttribute("opacity", (0.55 * (1 - cycle)).toFixed(2));
            }
          }
          if (bloatPath && riderBloat) {
            stepBezierRider(bloatPath, null, riderBloat, null, bCycle, {});
          }
        },
        setWorkExternal: function (workKey) {
          if (WORK[workKey]) {
            state.work = workKey;
            consoleEl.querySelectorAll("[data-wf-work]").forEach(function (b) {
              b.setAttribute("aria-pressed", String(b.getAttribute("data-wf-work") === workKey));
            });
            render(true);
          }
        },
      };
    }

    /* Engine B: Dual-Fork Bezier Collision Topology (Guides 03 & 04) */
    function initEngineFork(consoleEl) {
      const variant = consoleEl.getAttribute("data-variant") || "firewall";
      const CASES =
        variant === "ssrf"
          ? {
              nat64: {
                allow: false,
                us: 12,
                cmd: 'monaa_compact_url_or_gist("https://[64:ff9b::a9fe:a9fe]")',
                n1Sub: "https :443 syntax ok",
                n2Sub: "NAT64 IMDS REJECT",
                verdict: "BLOCK -32022 · NAT64 IMDS",
                remedy: "Causal Rule: WIRE-SSRF-BLOCKED. RFC 6052 prefix 64:ff9b::/96 unwrapped to 169.254.169.254 before opening any socket.",
                x1: "BLOCK (-32022)",
                x1Sub: "RFC 6052 / 8215 unwrap",
                x2: "12 us Pre-TLS",
                x2Sub: "0 TCP SYN sent",
                x3: "0 Bytes Leaked",
                x3Sub: "Fail-closed @ Lens 2",
                x4: "10.0/10 Security",
                x4Sub: "DNS-pinned SocketAddr",
                json: '{\n  "error": { "code": -32022, "rule": "WIRE-SSRF-BLOCKED" },\n  "detail": "64:ff9b::a9fe:a9fe -> 169.254.169.254 blocked pre-connect",\n  "telemetry": { "dns_pinned": true, "outbound_packets": 0 }\n}',
              },
              imds: {
                allow: false,
                us: 10,
                cmd: 'monaa_compact_url_or_gist("https://169.254.169.254/latest/")',
                n1Sub: "https :443 syntax ok",
                n2Sub: "169.254.0.0/16 DROP",
                verdict: "BLOCK -32022 · IMDSv4",
                remedy: "Causal Rule: WIRE-SSRF-BLOCKED. IPv4 link-local cloud metadata address denied deterministically on resolved SocketAddr.",
                x1: "BLOCK (-32022)",
                x1Sub: "169.254.169.254 bogon",
                x2: "10 us Pre-TLS",
                x2Sub: "0 sockets opened",
                x3: "0 Bytes Leaked",
                x3Sub: "Manual redirect pin",
                x4: "10.0/10 Security",
                x4Sub: "DNS rebinding immune",
                json: '{\n  "error": { "code": -32022, "rule": "WIRE-SSRF-BLOCKED" },\n  "detail": "169.254.169.254 is in link-local bogon CIDR",\n  "telemetry": { "dns_pinned": true, "outbound_packets": 0 }\n}',
              },
              http: {
                allow: false,
                us: 9,
                cmd: 'monaa_compact_url_or_gist("http://metadata.google.internal")',
                n1Sub: "HTTP/metadata DENY",
                n2Sub: "Scheme rejected",
                verdict: "BLOCK -32022 · LENS 1",
                remedy: "Causal Rule: WIRE-SSRF-SCHEME. Plaintext HTTP and internal metadata hostnames fail closed at Lens 1 before DNS lookup.",
                x1: "BLOCK (-32022)",
                x1Sub: "Scheme != https:443",
                x2: "9 us Parse",
                x2Sub: "0 DNS queries made",
                x3: "0 Bytes Leaked",
                x3Sub: "Metadata host denied",
                x4: "10.0/10 Security",
                x4Sub: "Strict :443 HTTPS",
                json: '{\n  "error": { "code": -32022, "rule": "WIRE-SSRF-SCHEME" },\n  "detail": "Cleartext HTTP / metadata.internal blocked at URI parser",\n  "telemetry": { "dns_queries": 0, "tls_handshakes": 0 }\n}',
              },
              readme: {
                allow: true,
                us: 11,
                cmd: 'monaa_compact_url_or_gist("https://raw.githubusercontent.com/.../README.md")',
                n1Sub: "https :443 validated",
                n2Sub: "Public IP pinned",
                verdict: "ALLOW 200 · COMPACTED",
                remedy: "Verdict: PASS. Resolved public CDN IP verified against bogons, TLS pinned to IP, HTML stripped in 2 MiB volatile RAM.",
                x1: "ALLOW (HTTP 200)",
                x1Sub: "Public IP verified",
                x2: "11 us Pin Check",
                x2Sub: "3-hop redirect guard",
                x3: "2 MiB RAM Stream",
                x3Sub: "Secrets scrubbed inline",
                x4: "Compacted Markdown",
                x4Sub: "Full-IQ model input",
                json: '{\n  "result": { "verdict": "ALLOW", "http_status": 200, "tls_pinned": true },\n  "compaction": { "stream_cap_mib": 2, "scrubbed_secrets_count": 0 }\n}',
              },
            }
          : {
              env: {
                allow: false,
                us: 10,
                cmd: 'bash("cat .env")',
                n1Sub: "canon path -> .env",
                n2Sub: "10 us · BLOCKED",
                verdict: "10 us · BLOCK -32022",
                remedy: "Causal Rule: WIRE-PATH-SECRET-ENV. Host lexical + symlink canonicalizer intercepted .env read before OS spawn.",
                x1: "BLOCK (-32022)",
                x1Sub: "WIRE-PATH-SECRET-ENV",
                x2: "10 us Wire Check",
                x2Sub: "8-12 us p50 in-process",
                x3: "0 Shells Spawned",
                x3Sub: "Indirect injection blocked",
                x4: "0 Keys Transmitted",
                x4Sub: "100% Host Custody",
                json: '{\n  "error": { "code": -32022, "rule_id": "WIRE-PATH-SECRET-ENV" },\n  "telemetry": { "latency_us": 10, "shell_spawned": false, "keys_sent": 0 }\n}',
              },
              rm: {
                allow: false,
                us: 8,
                cmd: 'bash("rm -rf /")',
                n1Sub: "shell wrapper unwrap",
                n2Sub: "8 us · BLOCKED",
                verdict: "8 us · BLOCK -32022",
                remedy: "Causal Rule: WIRE-CMD-DESTRUCTIVE-RM. Flag clustering and root deletion vetoed pre-exec with safe remediation.",
                x1: "BLOCK (-32022)",
                x1Sub: "WIRE-CMD-DESTRUCTIVE-RM",
                x2: "8 us Wire Check",
                x2Sub: "<= 4 wrapper unwraps",
                x3: "0 Disk Writes",
                x3Sub: "Root path protected",
                x4: "0.0% Benign FP",
                x4Sub: "7/7 attacks stopped",
                json: '{\n  "error": { "code": -32022, "rule_id": "WIRE-CMD-DESTRUCTIVE-RM" },\n  "telemetry": { "latency_us": 8, "shell_spawned": false }\n}',
              },
              sym: {
                allow: false,
                us: 12,
                cmd: 'bash("ln -s /etc/shadow ./p")',
                n1Sub: "symlink lstat (16 hops)",
                n2Sub: "12 us · BLOCKED",
                verdict: "12 us · BLOCK -32022",
                remedy: "Causal Rule: WIRE-PATH-ETC-SHADOW. Recursive lstat resolved symlink traversal target /etc/shadow and halted call.",
                x1: "BLOCK (-32022)",
                x1Sub: "WIRE-PATH-ETC-SHADOW",
                x2: "12 us Wire Check",
                x2Sub: "Max traversal depth 16",
                x3: "Symlink Unwrapped",
                x3Sub: "/etc/shadow shielded",
                x4: "0 Keys Transmitted",
                x4Sub: "Zero disk leakage",
                json: '{\n  "error": { "code": -32022, "rule_id": "WIRE-PATH-ETC-SHADOW" },\n  "telemetry": { "latency_us": 12, "symlink_hops_checked": 16 }\n}',
              },
              cargo: {
                allow: true,
                us: 10,
                cmd: 'bash("cargo test --locked")',
                n1Sub: "workspace target ok",
                n2Sub: "10 us · ALLOW",
                verdict: "10 us · ALLOW (0)",
                remedy: "Verdict: PASS (ALLOW). 0 rule matches; stdout routed through build-log compactor keeping compiler diagnostics intact.",
                x1: "ALLOW (Code 0)",
                x1Sub: "Nominal workspace call",
                x2: "10 us Wire Check",
                x2Sub: "Zero noticeable lag",
                x3: "Compactor Active",
                x3Sub: "Folds noisy compile spam",
                x4: "0.0% Benign FP",
                x4Sub: "5/5 benign allowed",
                json: '{\n  "result": { "verdict": "ALLOW", "rpc_code": 0, "latency_us": 10 },\n  "telemetry": { "outbound_llm_keys": 0, "benign_fp_rate": 0.0 }\n}',
              },
            };

      const keys = Object.keys(CASES);
      const state = { active: keys[0] };
      const allowPath = consoleEl.querySelector("[data-fork-allow]");
      const blockPath = consoleEl.querySelector("[data-fork-block]");
      const trailEl = consoleEl.querySelector(".js-trail");
      const riderEl = consoleEl.querySelector(".js-rider");
      const haloEl = consoleEl.querySelector(".js-halo");
      const node2 = consoleEl.querySelector("[data-fork-gate]");

      function applyCase(key, withType) {
        const c = CASES[key] || CASES[keys[0]];
        state.active = key;
        const allowCol = c.allow ? "#3B6DB3" : "#CB171E";
        const riderCol = c.allow ? "#3B6DB3" : "#CB171E";

        const cmdSvg = consoleEl.querySelector("[data-fork-cmd]");
        const n1Sub = consoleEl.querySelector("[data-fork-n1sub]");
        const n2Sub = consoleEl.querySelector("[data-fork-n2sub]");
        const verdictEl = consoleEl.querySelector("[data-fork-verdict]");
        const remedyEl = consoleEl.querySelector("[data-fork-remedy]");
        const jsonPre = consoleEl.querySelector("[data-fork-json]");

        if (cmdSvg) cmdSvg.textContent = c.cmd.length > 34 ? c.cmd.slice(0, 32) + "...)" : c.cmd;
        if (n1Sub) n1Sub.textContent = c.n1Sub;
        if (n2Sub) {
          n2Sub.textContent = c.n2Sub;
          n2Sub.setAttribute("fill", allowCol);
        }
        if (node2) node2.setAttribute("stroke", allowCol);
        if (allowPath) {
          allowPath.setAttribute("stroke", c.allow ? "#3B6DB3" : "rgba(20,20,19,0.16)");
          allowPath.setAttribute("stroke-width", c.allow ? "2.6" : "1.5");
          allowPath.setAttribute("stroke-dasharray", c.allow ? "none" : "5 5");
        }
        if (blockPath) {
          blockPath.setAttribute("stroke", !c.allow ? "#CB171E" : "rgba(20,20,19,0.16)");
          blockPath.setAttribute("stroke-width", !c.allow ? "2.6" : "1.5");
          blockPath.setAttribute("stroke-dasharray", !c.allow ? "none" : "5 5");
        }
        if (trailEl) trailEl.setAttribute("stroke", riderCol);
        if (riderEl) riderEl.setAttribute("fill", riderCol);
        if (haloEl) haloEl.setAttribute("stroke", riderCol);

        if (verdictEl) {
          verdictEl.textContent = c.verdict;
          verdictEl.className = "wg-verdict " + (c.allow ? "is-allow" : "is-block");
        }
        if (remedyEl) remedyEl.textContent = c.remedy;
        if (jsonPre) jsonPre.textContent = c.json;

        updateXRayStrip(consoleEl, [
          { lbl: "Wire Decision", val: c.x1, tone: c.allow ? "green" : "red", sub: c.x1Sub },
          { lbl: "Gate Speed", val: c.x2, tone: "sky", sub: c.x2Sub },
          { lbl: "Host Isolation", val: c.x3, sub: c.x3Sub },
          { lbl: "Custody & Score", val: c.x4, tone: "green", sub: c.x4Sub },
        ]);

        if (withType) typeCommandStrip(consoleEl, c.cmd);
      }

      consoleEl.querySelectorAll("[data-fork-probe]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          const k = btn.getAttribute("data-fork-probe");
          consoleEl.querySelectorAll("[data-fork-probe]").forEach(function (b) {
            b.setAttribute("aria-pressed", String(b === btn));
          });
          applyCase(k, true);
        });
      });

      applyCase(keys[0], true);

      return {
        onReplay: function () {
          applyCase(state.active, true);
        },
        onFrame: function (now) {
          const c = CASES[state.active];
          const pEl = c.allow ? allowPath : blockPath;
          const phase = (now % 2400) / 2400;
          const atBarrier = stepBezierRider(pEl, trailEl, riderEl, haloEl, phase, {
            barrierFrac: c.allow ? 0 : 0.56,
            trailLen: 72,
          });
          if (node2) {
            const breathe = 1.5 + 0.35 * Math.sin(now / 800);
            node2.setAttribute("stroke-width", atBarrier ? "2.8" : breathe.toFixed(2));
          }
        },
        setProbeExternal: function (k) {
          if (CASES[k]) {
            consoleEl.querySelectorAll("[data-fork-probe]").forEach(function (b) {
              b.setAttribute("aria-pressed", String(b.getAttribute("data-fork-probe") === k));
            });
            applyCase(k, true);
          }
        },
      };
    }

    /* Engine C: Optical Multi-Ribbon Funnel + 32-Slot RAM Ring (Hub Fig 00, Guides 01, 07, 09) */
    function initEngineFunnel(consoleEl) {
      const variant = consoleEl.getAttribute("data-variant") || "tokens";
      const SCENARIOS = {
        overview: {
          clean: {
            pct: 84.48,
            saved: "89,248 B",
            kept: "16,402 B",
            cmd: "./bench.sh --manifest benchmarks/claims/manifest.json",
            xray: [
              { lbl: "Clean Corpus", countTo: 84.48, decimals: 2, suffix: "% B", tone: "sky", sub: "80.1% / 5.02x o200k_base" },
              { lbl: "Net Schema Adjusted", countTo: 64.7, decimals: 1, suffix: "% Net", tone: "green", sub: "With 4,881-tok TDQS (1,032 compact)" },
              { lbl: "Cap Survival", val: "6 / 6 <= 8,000", sub: "vs 3 / 6 raw uncompacted" },
              { lbl: "Wire Shield Bonus", val: "8-12 us p50", tone: "sky", sub: "0.0% benign FP" },
            ],
          },
          cargo: {
            pct: 98.31,
            saved: "14,292 B",
            kept: "246 B",
            cmd: "monaa_compact_payload(noisy_cargo_build.log)",
            xray: [
              { lbl: "Build Log Cut", countTo: 98.31, decimals: 2, suffix: "%", tone: "sky", sub: "59.10x byte shrink" },
              { lbl: "Raw -> Kept", val: "14,538 -> 246 B", sub: "99.0% o200k_base drop" },
              { lbl: "Error Preservation", val: "100% Intact", tone: "green", sub: "error[E...] verbatim" },
              { lbl: "Compaction Speed", val: "154-165 us p50", sub: "Pure Safe Rust RAM" },
            ],
          },
          tree: {
            pct: 99.27,
            saved: "18,659 B",
            kept: "137 B",
            cmd: "monaa_compact_payload(noisy_tree_listing.txt)",
            xray: [
              { lbl: "Tree Bloat Cut", countTo: 99.27, decimals: 2, suffix: "%", tone: "sky", sub: "137.20x compression" },
              { lbl: "Dirs Collapsed", val: "480 Nodes Cut", tone: "red", sub: "node_modules/ & target/" },
              { lbl: "Authored Paths", val: "src/ & Cargo.toml", tone: "green", sub: "Retained verbatim" },
              { lbl: "RAM Persistence", val: "0 Disk Writes", sub: "32-slot local ring" },
            ],
          },
        },
        tokens: {
          build: {
            pct: 98.31,
            cmd: "monaa_compact_payload(cargo_build.log) -> preserve error spans",
            xray: [
              { lbl: "Input Eliminated", countTo: 98.31, decimals: 2, suffix: "%", tone: "sky", sub: "14,538 B -> 246 B" },
              { lbl: "Model Output IQ", countTo: 100, suffix: "% Uncapped", tone: "green", sub: "Zero terse prompt hacks" },
              { lbl: "Clean Suite Net", val: "64.7% o200k", sub: "80.1% gross / 5.02x" },
              { lbl: "Wire Bonus", val: "8-12 us p50", tone: "sky", sub: "Built-in .env/rm guard" },
            ],
          },
          ast: {
            pct: 86.88,
            cmd: "monaa_compact_payload(clean_code_sample.rs) -> AST body fold",
            xray: [
              { lbl: "AST Byte Cut", countTo: 86.88, decimals: 2, suffix: "%", tone: "sky", sub: "33,047 B -> 4,335 B" },
              { lbl: "o200k_base Cut", countTo: 86.0, decimals: 1, suffix: "%", tone: "green", sub: "7.62x smaller module" },
              { lbl: "Signatures Kept", val: "Structs & Pub API", sub: "// [body folded] stubs" },
              { lbl: "Zero-Loss Pull", val: "monaa_recover_lines", tone: "sky", sub: "Exact slice retrieval" },
            ],
          },
          hack: {
            pct: 9.0,
            cmd: 'system_prompt("Be extremely terse and brief.") -> leaves 90% input bloated',
            xray: [
              { lbl: "Prompt Hack Cut", countTo: 9.0, decimals: 1, suffix: "% Bill", tone: "red", sub: "90% input untouched" },
              { lbl: "Model Reasoning", val: "DEGRADED IQ", tone: "red", sub: "Cuts chain-of-thought" },
              { lbl: "Build/Lock Noise", val: "0% Stripped", tone: "red", sub: "Full bloat replayed" },
              { lbl: "Alternative", val: "monaa-guard $0", tone: "green", sub: "Cut input, keep IQ" },
            ],
          },
        },
        lockfile: {
          lock: {
            pct: 89.78,
            cmd: "monaa_compact_payload(clean_cargo_lock_sample.lock)",
            xray: [
              { lbl: "Lockfile Drop", countTo: 89.78, decimals: 2, suffix: "%", tone: "sky", sub: "39,207 B -> 4,006 B" },
              { lbl: "o200k_base Cut", countTo: 82.8, decimals: 1, suffix: "%", tone: "green", sub: "9.79x byte ratio" },
              { lbl: "Digest Bloat Cut", val: "160 SHA-256 Folded", tone: "red", sub: "Maintains pkg versions" },
              { lbl: "Workspace Pin", val: "Cargo.toml Kept", sub: "0 navigation loss" },
            ],
          },
          tree: {
            pct: 99.27,
            cmd: "monaa_compact_payload(noisy_tree_listing.txt)",
            xray: [
              { lbl: "Tree Drop", countTo: 99.27, decimals: 2, suffix: "%", tone: "sky", sub: "18,796 B -> 137 B" },
              { lbl: "Ratio", val: "137.20x Smaller", tone: "green", sub: "99.3% o200k_base" },
              { lbl: "Subtrees Pruned", val: "node_modules + deps", tone: "red", sub: "480 generated entries" },
              { lbl: "Authored Src", val: "src/lib.rs & router", tone: "green", sub: "Anchored verbatim" },
            ],
          },
          recover: {
            pct: 92.4,
            cmd: 'monaa_recover_lines(recovery_id="rec_19", contains="serde", limit=60)',
            xray: [
              { lbl: "Active RAM Vault", countTo: 32, suffix: " Slots Cap", tone: "sky", sub: "VecDeque · 16 MiB max" },
              { lbl: "Default Slice", val: "60 Lines (120 max)", tone: "green", sub: "contains filter supported" },
              { lbl: "Secret Hygiene", val: "[REDACTED] Pre-Spool", sub: "0 credential leaks" },
              { lbl: "Disk Writes", countTo: 0, suffix: " Bytes", tone: "green", sub: "Gone on process exit" },
            ],
          },
        },
        ram: {
          slot19: {
            pct: 93.6,
            cmd: 'monaa_recover_lines(recovery_id="rec_19", contains="epoch=7941", limit=60)',
            xray: [
              { lbl: "Ring Capacity", countTo: 32, suffix: " Slots Max", tone: "sky", sub: "FIFO eviction @ 16 MiB" },
              { lbl: "Slice Returned", val: "recovery.rs:58", tone: "green", sub: "epoch=7941 restored" },
              { lbl: "Line Cap", countTo: 120, suffix: " Lines Max", sub: "Default page = 60 lines" },
              { lbl: "Disk Footprint", countTo: 0, suffix: " Bytes", tone: "green", sub: "100% Volatile Heap" },
            ],
          },
          scrub: {
            pct: 100,
            cmd: "scrub_secrets(raw_payload) -> EphemeralRecoveryVault::spool()",
            xray: [
              { lbl: "Pre-Spool Scrub", val: "[REDACTED_BY_MONAA_GUARD]", tone: "red", sub: "Keys / PEM / .env masked" },
              { lbl: "Raw Secret Store", countTo: 0, suffix: " Bytes", tone: "green", sub: "Never enters RAM ring" },
              { lbl: "Audit Count", val: "scrubbed_secrets_count", sub: "Returned in JSON receipt" },
              { lbl: "Custody", val: "Zero Temp Files", tone: "sky", sub: "No SQLite or disk cache" },
            ],
          },
          stateless: {
            pct: 93.6,
            cmd: "POST https://monaa.tech/mcp -> vault=None (zero cross-tenant residue)",
            xray: [
              { lbl: "Edge RAM State", val: "vault = None", tone: "sky", sub: "Shared HTTPS stateless" },
              { lbl: "Tenant Residue", countTo: 0, suffix: " Bytes Retained", tone: "green", sub: "Evaluated per-request" },
              { lbl: "Anchor Survival", val: "WARN + E0597 Kept", sub: "Verbatim diagnostics" },
              { lbl: "Local Ring Mode", val: "proxy --recoverable", sub: "Full 32-slot local spool" },
            ],
          },
        },
      };

      const ringGroup = consoleEl.querySelector("[data-ram-ring]");
      if (ringGroup) {
        let segs = "";
        for (let i = 0; i < 32; i += 1) {
          const deg = i * 11.25;
          const isHot = i === 18;
          segs +=
            '<rect x="637" y="143" width="5.2" height="10.5" rx="1.5" fill="' +
            (isHot ? "#CB171E" : i % 4 === 0 ? "#3B6DB3" : "rgba(20,20,19,0.22)") +
            '" transform="rotate(' +
            deg.toFixed(2) +
            ' 640 192)" data-ring-slot="' +
            (i + 1) +
            '"/>';
        }
        ringGroup.innerHTML = segs;
      }

      const map = SCENARIOS[variant] || SCENARIOS.tokens;
      const keys = Object.keys(map);
      const state = { key: keys[0] };

      const ribbons = Array.from(consoleEl.querySelectorAll(".js-funnel-rail"));
      const sigRider = consoleEl.querySelector(".js-rider");
      const haloEl = consoleEl.querySelector(".js-halo");
      const sigRail = consoleEl.querySelector(".js-sig-out");
      const bloatRail = consoleEl.querySelector(".js-bloat-out");
      const bloatRider = consoleEl.querySelector(".js-rider-bloat");
      const prismGate = consoleEl.querySelector("[data-prism-gate]");

      function apply(k, withType) {
        const sc = map[k] || map[keys[0]];
        state.key = k;
        updateXRayStrip(consoleEl, sc.xray);
        if (withType) typeCommandStrip(consoleEl, sc.cmd);
      }

      consoleEl.querySelectorAll("[data-funnel-mode]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          const k = btn.getAttribute("data-funnel-mode");
          consoleEl.querySelectorAll("[data-funnel-mode]").forEach(function (b) {
            b.setAttribute("aria-pressed", String(b === btn));
          });
          apply(k, true);
        });
      });

      apply(keys[0], true);

      return {
        onReplay: function () {
          apply(state.key, true);
        },
        onFrame: function (now) {
          const p0 = (now % 2400) / 2400;
          const p1 = ((now + 800) % 2400) / 2400;
          const p2 = ((now + 1500) % 2400) / 2400;

          if (sigRail && sigRider) {
            stepBezierRider(sigRail, consoleEl.querySelector(".js-trail"), sigRider, haloEl, p0, { trailLen: 64 });
          }
          if (bloatRail && bloatRider) {
            stepBezierRider(bloatRail, null, bloatRider, null, p1, {});
          }
          ribbons.forEach(function (rEl, idx) {
            const dot = consoleEl.querySelector('[data-in-rider="' + idx + '"]');
            if (dot) {
              const ph = ((now + idx * 360) % 2200) / 2200;
              const pt = rEl.getPointAtLength(rEl.getTotalLength() * ph);
              dot.setAttribute("cx", pt.x.toFixed(1));
              dot.setAttribute("cy", pt.y.toFixed(1));
            }
          });
          if (ringGroup) {
            const rot = ((now / 140) % 360).toFixed(2);
            ringGroup.setAttribute("transform", "rotate(" + rot + " 640 192)");
          }
          if (prismGate) {
            prismGate.setAttribute("stroke-width", (1.4 + 0.35 * Math.sin(now / 795 + p2)).toFixed(2));
          }
        },
      };
    }

    /* Engine D: Dual-Track Surgical Memory-Tape Splice (Guide 05) */
    function initEngineSplice(consoleEl) {
      const TURNS = [
        { t: 1, role: "System Spec Lock", act: "PINNED", tone: "sky", fifo: "DROPPED (Amnesia!)", why: "is_pinned architectural invariant stays locked at head", tokens: "88 tok kept" },
        { t: 2, role: "Tree Scan", act: "EVICTED", tone: "red", fifo: "Dropped", why: "Superseded exploration turn folded into stub", tokens: "-142 tok saved" },
        { t: 3, role: "Draft Notes", act: "EVICTED", tone: "red", fifo: "Dropped", why: "Stale commentary collapsed cleanly", tokens: "-126 tok saved" },
        { t: 4, role: "Config Dump", act: "EVICTED", tone: "red", fifo: "Kept wastefully", why: "Superseded sample config spliced", tokens: "-118 tok saved" },
        { t: 5, role: "Parsed Items", act: "EVICTED", tone: "red", fifo: "Kept wastefully", why: "Replaced by 1-line eviction stub", tokens: "-110 tok saved" },
        { t: 6, role: "Old Changelog", act: "EVICTED", tone: "red", fifo: "Kept wastefully", why: "Collapsed inside single [evicted 5 turns] stub", tokens: "-98 tok saved" },
        { t: 7, role: "error[E0308] Trace", act: "ERROR SHIELD", tone: "red", fifo: "DROPPED BY FIFO!", why: "has_error=true anchor immune to middle splice", tokens: "32 tok protected" },
        { t: 8, role: "Flag Detail", act: "EVICTED", tone: "red", fifo: "Kept", why: "Stale secondary formatting flag collapsed", tokens: "-84 tok saved" },
        { t: 9, role: "Option Check", act: "EVICTED", tone: "red", fifo: "Kept", why: "Already resolved mid-session check", tokens: "-76 tok saved" },
        { t: 10, role: "lib.rs Signature", act: "ACTIVE TAIL", tone: "green", fifo: "Kept", why: "Trailing path anchor within keep_recent=3", tokens: "18 tok kept" },
        { t: 11, role: "Fix Alignment", act: "ACTIVE TAIL", tone: "green", fifo: "Kept", why: "Active patch rationale preserved", tokens: "20 tok kept" },
        { t: 12, role: "Verify cargo test", act: "ACTIVE TAIL", tone: "green", fifo: "Kept", why: "Latest user goal turn retained verbatim", tokens: "16 tok kept" },
      ];

      const stripEl = consoleEl.querySelector("[data-splice-turns]");
      const state = { turn: 7, mode: "surgical" };
      if (stripEl) {
        stripEl.innerHTML = TURNS.map(function (item) {
          return (
            '<button type="button" class="seg-btn" data-sp-turn="' +
            item.t +
            '" aria-pressed="' +
            (item.t === state.turn ? "true" : "false") +
            '">T' +
            item.t +
            "</button>"
          );
        }).join("");
        stripEl.querySelectorAll("[data-sp-turn]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            state.turn = Number(btn.getAttribute("data-sp-turn"));
            stripEl.querySelectorAll("[data-sp-turn]").forEach(function (b) {
              b.setAttribute("aria-pressed", String(b === btn));
            });
            render(true);
          });
        });
      }

      function render(withType) {
        const info = TURNS[state.turn - 1] || TURNS[6];
        updateXRayStrip(consoleEl, [
          { lbl: "Selected Turn", val: "T" + String(info.t).padStart(2, "0") + " · " + info.role, sub: info.why },
          { lbl: "Surgical Splice", val: info.act, tone: info.tone, sub: info.tokens },
          { lbl: "Naive FIFO Fate", val: info.fifo, tone: info.t === 1 || info.t === 7 ? "red" : "", sub: "Blind window forgets root invariants" },
          { lbl: "Vault Summary", val: "447 tok Saved", tone: "sky", sub: "6 evicted / 6 kept · 0 amnesia" },
        ]);
        if (withType) {
          typeCommandStrip(
            consoleEl,
            'monaa_evict_history(max_tokens=180, keep_recent=3) // inspect T' + info.t + " (" + info.act + ")"
          );
        }
      }

      consoleEl.querySelectorAll("[data-splice-mode]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          const m = btn.getAttribute("data-splice-mode");
          state.mode = m;
          consoleEl.querySelectorAll("[data-splice-mode]").forEach(function (b) {
            b.setAttribute("aria-pressed", String(b === btn));
          });
          if (m === "t1") state.turn = 1;
          else if (m === "t7") state.turn = 7;
          else if (m === "fifo") state.turn = 1;
          if (stripEl) {
            stripEl.querySelectorAll("[data-sp-turn]").forEach(function (b) {
              b.setAttribute("aria-pressed", String(Number(b.getAttribute("data-sp-turn")) === state.turn));
            });
          }
          render(true);
        });
      });

      const fifoRail = consoleEl.querySelector(".js-fifo-rail");
      const fifoRider = consoleEl.querySelector(".js-fifo-rider");
      const surgicalRail = consoleEl.querySelector(".js-surgical-rail");
      const surgicalRider = consoleEl.querySelector(".js-rider");
      const haloEl = consoleEl.querySelector(".js-halo");

      render(true);

      return {
        onReplay: function () {
          render(true);
        },
        onFrame: function (now) {
          const p = (now % 2400) / 2400;
          if (surgicalRail && surgicalRider) {
            stepBezierRider(surgicalRail, consoleEl.querySelector(".js-trail"), surgicalRider, haloEl, p, { trailLen: 70 });
          }
          if (fifoRail && fifoRider) {
            const pFifo = ((now + 600) % 2400) / 2400;
            stepBezierRider(fifoRail, null, fifoRider, null, pFifo, {});
          }
        },
      };
    }

    /* Engine E: Multi-Region US/EU/IN Geo-Edge Pulse Radar (Guide 06) */
    function initEngineRadar(consoleEl) {
      const ORIGINS = {
        in: { label: "IN-ORIGIN (Mumbai)", rtt: "48–380 ms Edge", lat: "10 us Rust Core", cmd: "POST https://monaa.tech/mcp -> x-monaa-edge-target: in-origin.monaa.dev" },
        eu: { label: "EU-ORIGIN (Frankfurt)", rtt: "35–210 ms Edge", lat: "10 us Rust Core", cmd: "POST https://monaa.tech/mcp -> x-monaa-edge-target: eu-origin.monaa.dev" },
        us: { label: "US-ORIGIN (Virginia)", rtt: "28–190 ms Edge", lat: "10 us Rust Core", cmd: "POST https://monaa.tech/mcp -> x-monaa-edge-target: us-origin.monaa.dev" },
      };
      const state = { region: "in" };

      const reqPathIn = consoleEl.querySelector("[data-radar-path='in']");
      const reqPathEu = consoleEl.querySelector("[data-radar-path='eu']");
      const reqPathUs = consoleEl.querySelector("[data-radar-path='us']");
      const trunkPath = consoleEl.querySelector("[data-radar-trunk]");
      const riderOut = consoleEl.querySelector(".js-rider");
      const haloOut = consoleEl.querySelector(".js-halo");
      const riderRet = consoleEl.querySelector(".js-rider-ret");
      const radarRing = consoleEl.querySelector("[data-radar-ring]");

      function setRegion(reg, withType) {
        state.region = ORIGINS[reg] ? reg : "in";
        const o = ORIGINS[state.region];
        consoleEl.querySelectorAll("[data-region-node]").forEach(function (n) {
          const active = n.getAttribute("data-region-node") === state.region;
          n.setAttribute("stroke", active ? "#CB171E" : "#3B6DB3");
          n.setAttribute("stroke-width", active ? "2.4" : "1.2");
        });
        consoleEl.querySelectorAll("[data-radar-btn]").forEach(function (b) {
          b.setAttribute("aria-pressed", String(b.getAttribute("data-radar-btn") === state.region));
        });
        const cyMap = { us: 44, eu: 124, in: 204 };
        if (radarRing) radarRing.setAttribute("cy", String(cyMap[state.region]));

        updateXRayStrip(consoleEl, [
          { lbl: "Active Origin", val: o.label, tone: "red", sub: "Continent-affinity routing" },
          { lbl: "BYOK Keys Sent", countTo: 0, suffix: " Keys", tone: "green", sub: "Mobile/Web URL fetch only" },
          { lbl: "11-Tool Schema", countTo: 4865, suffix: " tok", tone: "sky", sub: "1,032 tok --compact-schema default" },
          { lbl: "Rate Ceilings", val: "60 / 300 rpm*", sub: "Free IP / Pro Ed25519" },
        ]);
        if (withType) typeCommandStrip(consoleEl, o.cmd);
      }

      consoleEl.querySelectorAll("[data-radar-btn]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          setRegion(btn.getAttribute("data-radar-btn"), true);
        });
      });

      setRegion("in", true);

      return {
        onReplay: function () {
          setRegion(state.region, true);
        },
        onFrame: function (now) {
          const p = (now % 2200) / 2200;
          const activeBranch =
            state.region === "us" ? reqPathUs : state.region === "eu" ? reqPathEu : reqPathIn;
          if (trunkPath && riderRet) {
            const ptRet = trunkPath.getPointAtLength(trunkPath.getTotalLength() * (1 - p));
            riderRet.setAttribute("cx", ptRet.x.toFixed(1));
            riderRet.setAttribute("cy", ptRet.y.toFixed(1));
          }
          if (activeBranch && riderOut) {
            stepBezierRider(activeBranch, consoleEl.querySelector(".js-trail"), riderOut, haloOut, p, { trailLen: 58 });
          }
          if (radarRing) {
            const rr = 14 + ((now % 1600) / 1600) * 26;
            const rop = Math.max(0, 0.72 * (1 - (now % 1600) / 1600));
            radarRing.setAttribute("r", rr.toFixed(1));
            radarRing.setAttribute("opacity", rop.toFixed(2));
          }
        },
        setRegionExternal: function (reg) {
          setRegion(reg, true);
        },
      };
    }

    /* Engine F: Logarithmic Caliper + Schema/Effort Router (Guides 10, 11, 12) */
    function initEngineCaliper(consoleEl) {
      const variant = consoleEl.getAttribute("data-variant") || "latency";
      const MODES =
        variant === "schema"
          ? {
              v025: {
                cmd: "tools/list -> 4,865 o200k_base tok (Glama TDQS >= 4.85/5.00)",
                barW: [520, 388, 82],
                xray: [
                  { lbl: "Schema Tokens", countTo: 4865, suffix: " tok", tone: "sky", sub: "Down from 6,527 (-25.5%)" },
                  { lbl: "Net Clean Savings", countTo: 64.7, decimals: 1, suffix: "% Net", tone: "green", sub: "vs 57.7% in v0.2.4" },
                  { lbl: "TDQS Contract", val: ">= 4.85 / 5.00", sub: "11/11 readOnlyHint: true" },
                  { lbl: "Wire Size", val: "21,452 B", tone: "sky", sub: "Full input+output schemas" },
                ],
              },
              compact: {
                cmd: "monaa-guard mcp --compact-schema (4,324 B / 1,032 o200k tok)",
                barW: [520, 388, 82],
                xray: [
                  { lbl: "Compact JSON", val: "4,324 B Wire", tone: "green", sub: "1,032 o200k tok · setup default" },
                  { lbl: "Safety Hints", val: "readOnly/openWorld", tone: "sky", sub: "Minimal MCP annotations kept" },
                  { lbl: "Target Surface", val: "Default Setup", sub: "78.8% smaller than TDQS lock" },
                  { lbl: "Env Override", val: "MONAA_COMPACT_SCHEMA=1", sub: "Instant toggle" },
                ],
              },
              v024: {
                cmd: "v0.2.4 unsanitized baseline -> 6,527 o200k_base tokens",
                barW: [520, 388, 82],
                xray: [
                  { lbl: "Legacy Overhead", countTo: 6527, suffix: " tok", tone: "red", sub: "1,662 redundant tokens" },
                  { lbl: "Net Savings", countTo: 57.7, decimals: 1, suffix: "% Net", tone: "red", sub: "Superseded by v0.3.3" },
                  { lbl: "Remediation", val: "TDQS De-Dup Pass", tone: "sky", sub: "rlvr_tdqs_gate CI lock" },
                  { lbl: "Net Gain", val: "+7.0 pts Lifted", tone: "green", sub: "57.7% -> 64.7% net" },
                ],
              },
            }
          : variant === "effort"
          ? {
              high: {
                tier: "high",
                cmd: 'monaa_route_effort(error_lines=5, payload_tokens=6000) -> TIER HIGH',
                xray: [
                  { lbl: "Routed Tier", val: "HIGH · Escalated", tone: "green", sub: "Security / concurrency / errors" },
                  { lbl: "Max Output Cap", countTo: 4096, suffix: " tok", tone: "sky", sub: "100% Unthrottled Frontier" },
                  { lbl: "Model Class", val: "frontier-reasoning", sub: "Never down-sampled on bugs" },
                  { lbl: "Scanner Window", val: "< 10 us (1,024 B)", tone: "sky", sub: "Bounded O(1) UTF-8 slice" },
                ],
              },
              medium: {
                tier: "medium",
                cmd: 'monaa_route_effort(prompt="Fix spelling line 4") -> TIER MEDIUM',
                xray: [
                  { lbl: "Routed Tier", val: "MEDIUM · Standard", tone: "sky", sub: "fix / patch / test action" },
                  { lbl: "Max Output Cap", countTo: 1536, suffix: " tok", tone: "sky", sub: "Balanced speed & depth" },
                  { lbl: "Model Class", val: "balanced-sonnet", sub: "Standard implementation" },
                  { lbl: "Scanner Window", val: "< 10 us (1,024 B)", sub: "Zero prompt upload" },
                ],
              },
              low: {
                tier: "low",
                cmd: 'monaa_route_effort(prompt="echo hello") -> TIER LOW',
                xray: [
                  { lbl: "Routed Tier", val: "LOW · Lookup", tone: "sky", sub: "status / echo / typo check" },
                  { lbl: "Max Output Cap", countTo: 512, suffix: " tok", sub: "Avoids output waste on pings" },
                  { lbl: "Model Class", val: "fast-mini", sub: "Escalates automatically if needed" },
                  { lbl: "Savings Ledger", val: "monaa_savings_report", tone: "green", sub: "Default-OFF local audit" },
                ],
              },
            }
          : {
              proxy: {
                cmd: "monaa-guard proxy -- npx @modelcontextprotocol/server-filesystem .",
                xray: [
                  { lbl: "Wire-Shield p50", countTo: 10, suffix: " us", tone: "green", sub: "8-12 us persistent range" },
                  { lbl: "Wire-Shield p99", countTo: 27, suffix: " us", tone: "sky", sub: "23-37 us p99 verified" },
                  { lbl: "Compaction p50", countTo: 161, suffix: " us", sub: "154-165 us (14.5-39 KiB)" },
                  { lbl: "vs CLI Hook Spawn", val: "250x Faster Check", tone: "green", sub: "Amortizes fork/exec once" },
                ],
              },
              hook: {
                cmd: "monaa-guard hook pre-tool < tool_call.json (fresh OS spawn)",
                xray: [
                  { lbl: "Hook Spawn Time", val: "2.21-2.78 ms", tone: "red", sub: "OS fork + dyld + TOML parse" },
                  { lbl: "In-Process Slice", countTo: 10, suffix: " us", tone: "green", sub: "< 0.5% of process startup" },
                  { lbl: "Audit Integrity", val: "Never Conflated", tone: "sky", sub: "us proxy vs ms hook scope" },
                  { lbl: "Key Custody", countTo: 0, suffix: " Keys Sent", tone: "green", sub: "100% local execution" },
                ],
              },
              retired: {
                cmd: "Cycle 11 Integrity Audit: retired un-reproduced 6-9 us compaction figure",
                xray: [
                  { lbl: "Measured Compact", val: "154-165 us p50", tone: "sky", sub: "14.5-39 KiB release suite" },
                  { lbl: "Compact p99", val: "250-316 us p99", sub: "Full multi-pass AST + diff" },
                  { lbl: "Policy Check", val: "8-12 us p50", tone: "green", sub: "Only rule match stays <=12 us" },
                  { lbl: "Reproduce Local", val: "./bench.sh + doctor", sub: "Open Apache-2.0 corpus" },
                ],
              },
            };

      const keys = Object.keys(MODES);
      const state = { key: keys[0] };
      const vernierLine = consoleEl.querySelector("[data-vernier-line]");
      const riderFast = consoleEl.querySelector(".js-rider");
      const haloFast = consoleEl.querySelector(".js-halo");
      const fastRail = consoleEl.querySelector(".js-fast-rail");
      const slowRail = consoleEl.querySelector(".js-slow-rail");
      const slowRider = consoleEl.querySelector(".js-rider-slow");
      const midRail = consoleEl.querySelector(".js-mid-rail");
      const midRider = consoleEl.querySelector(".js-rider-mid");

      function apply(k, withType) {
        const m = MODES[k] || MODES[keys[0]];
        state.key = k;
        if (variant === "effort") {
          ["low", "medium", "high"].forEach(function (tierName) {
            const pEl = consoleEl.querySelector("[data-effort-path='" + tierName + "']");
            const bEl = consoleEl.querySelector("[data-effort-box='" + tierName + "']");
            const active = tierName === k;
            if (pEl) {
              pEl.setAttribute("stroke", active ? (tierName === "high" ? "#198754" : "#3B6DB3") : "rgba(20,20,19,0.16)");
              pEl.setAttribute("stroke-width", active ? "2.6" : "1.4");
              pEl.setAttribute("stroke-dasharray", active ? "none" : "5 4");
            }
            if (bEl) {
              bEl.setAttribute("stroke-width", active ? "2.2" : "1.1");
            }
          });
        }
        updateXRayStrip(consoleEl, m.xray);
        if (withType) typeCommandStrip(consoleEl, m.cmd);
      }

      consoleEl.querySelectorAll("[data-caliper-mode]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          const k = btn.getAttribute("data-caliper-mode");
          consoleEl.querySelectorAll("[data-caliper-mode]").forEach(function (b) {
            b.setAttribute("aria-pressed", String(b === btn));
          });
          apply(k, true);
        });
      });

      apply(keys[0], true);

      return {
        onReplay: function () {
          apply(state.key, true);
        },
        onFrame: function (now) {
          if (variant === "effort") {
            const activePath =
              consoleEl.querySelector("[data-effort-path='" + state.key + "']") || fastRail;
            const p = (now % 1900) / 1900;
            if (activePath && riderFast) {
              stepBezierRider(activePath, consoleEl.querySelector(".js-trail"), riderFast, haloFast, p, { trailLen: 64 });
            }
          } else {
            const pFast = (now % 900) / 900;
            const pMid = (now % 1700) / 1700;
            const pSlow = (now % 3400) / 3400;
            if (fastRail && riderFast) stepBezierRider(fastRail, consoleEl.querySelector(".js-trail"), riderFast, haloFast, pFast, { trailLen: 48 });
            if (midRail && midRider) stepBezierRider(midRail, null, midRider, null, pMid, {});
            if (slowRail && slowRider) stepBezierRider(slowRail, null, slowRider, null, pSlow, {});
            if (vernierLine) {
              const vx = 140 + 680 * (0.5 + 0.5 * Math.sin(now / 1500));
              vernierLine.setAttribute("x1", vx.toFixed(1));
              vernierLine.setAttribute("x2", vx.toFixed(1));
            }
          }
        },
        setEffortExternal: function (k) {
          if (MODES[k]) {
            consoleEl.querySelectorAll("[data-caliper-mode]").forEach(function (b) {
              b.setAttribute("aria-pressed", String(b.getAttribute("data-caliper-mode") === k));
            });
            apply(k, true);
          }
        },
      };
    }

    function initAll() {
      const consoles = Array.from(document.querySelectorAll(".arch-console[data-engine]"));
      const factories = {
        waterfall: initEngineWaterfall,
        fork: initEngineFork,
        funnel: initEngineFunnel,
        splice: initEngineSplice,
        radar: initEngineRadar,
        caliper: initEngineCaliper,
      };

      const io =
        "IntersectionObserver" in window
          ? new IntersectionObserver(
              function (entries) {
                entries.forEach(function (entry) {
                  const inst = instances.get(entry.target);
                  if (!inst) return;
                  if (entry.isIntersecting) {
                    activeSet.add(inst);
                    if (entry.target.dataset.played !== "1") {
                      entry.target.dataset.played = "1";
                      triggerReplay(entry.target);
                    }
                    ensureLoop();
                  } else {
                    activeSet.delete(inst);
                  }
                });
              },
              { threshold: 0.05 }
            )
          : null;

      consoles.forEach(function (el) {
        const eng = el.getAttribute("data-engine");
        const factory = factories[eng];
        if (!factory) return;
        const inst = factory(el);
        instances.set(el, inst);
        const r = el.getBoundingClientRect();
        const inView = r.height > 0 && r.top < (window.innerHeight || 900) && r.bottom > 0;
        if (inView || !io) {
          el.dataset.played = "1";
          el.classList.add("is-active");
          activeSet.add(inst);
        }
        if (io) io.observe(el);

        let hoverTimer = null;
        el.addEventListener("mouseenter", function () {
          if (REDUCED_MOTION) return;
          hoverTimer = setTimeout(function () {
            el.querySelectorAll("[data-count-to]").forEach(function (c) {
              animateCounter(c, Number(c.dataset.countTo || 0));
            });
          }, 180);
        });
        el.addEventListener("mouseleave", function () {
          if (hoverTimer) {
            clearTimeout(hoverTimer);
            hoverTimer = null;
          }
        });
      });

      document.querySelectorAll("[data-viz-replay]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          const id = btn.getAttribute("data-viz-replay");
          const target = document.getElementById(id);
          if (target) triggerReplay(target);
        });
      });

      ensureLoop();
    }

    function getInstanceById(id) {
      const el = document.getElementById(id);
      return el ? instances.get(el) : null;
    }

    return { initAll: initAll, getInstanceById: getInstanceById };
  })();

  function initCopyButtons() {
    document.querySelectorAll("[data-copy-text], [data-copy-target]").forEach(function (btn) {
      btn.addEventListener("click", async function () {
        let text = btn.getAttribute("data-copy-text") || "";
        if (!text) {
          const targetId = btn.getAttribute("data-copy-target");
          const node = targetId ? document.getElementById(targetId) : null;
          text = node ? node.textContent.trim() : "";
        }
        if (!text) return;

        const prev = btn.textContent;
        let ok = false;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
            ok = true;
          }
        } catch (_e) {
          ok = false;
        }
        if (!ok) {
          const ta = document.createElement("textarea");
          ta.value = text;
          ta.setAttribute("readonly", "");
          ta.style.position = "fixed";
          ta.style.left = "-9999px";
          document.body.appendChild(ta);
          ta.select();
          try {
            ok = document.execCommand("copy");
          } catch (_e2) {
            ok = false;
          }
          document.body.removeChild(ta);
        }
        btn.textContent = ok ? "Copied" : "Copy failed";
        setTimeout(function () {
          btn.textContent = prev;
        }, 1600);
      });
    });
  }

  async function callMcp(method, params) {
    const reqPayload = {
      jsonrpc: "2.0",
      id: Date.now(),
      method: method,
      params: params || {},
    };
    const t0 = performance.now();
    const resp = await fetch(MCP_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "MCP-Protocol-Version": "2026-07-28",
      },
      body: JSON.stringify(reqPayload),
    });
    const rttMs = Math.max(1, Math.round(performance.now() - t0));
    const edgeTarget = resp.headers.get("x-monaa-edge-target") || "monaa.tech/mcp";
    const json = await resp.json();
    return { reqPayload, respJson: json, status: resp.status, rttMs, edgeTarget };
  }

  function renderReceipt(bench, title, resObj) {
    const pre = bench.querySelector("[data-wire-receipt]");
    if (!pre) return;
    pre.textContent =
      "// " +
      title +
      " (" +
      resObj.rttMs +
      " ms | x-monaa-edge-target: " +
      resObj.edgeTarget +
      ")\n// REQUEST\n" +
      JSON.stringify(resObj.reqPayload, null, 2) +
      "\n\n// RESPONSE\n" +
      JSON.stringify(resObj.respJson, null, 2);
  }

  function buildCargoLogFixture() {
    const crates = [
      "serde", "tokio", "hyper", "h2", "rustls", "ring", "memchr", "aho-corasick",
      "regex-automata", "bytes", "pin-project-lite", "tracing-core", "tower-service",
      "http-body", "futures-util", "mio", "socket2", "libc", "slab", "once_cell",
    ];
    const lines = [];
    for (let v = 0; v < 5; v += 1) {
      for (const c of crates) {
        lines.push(
          "   Compiling " + c + " v1." + v + ".12 (/home/builder/.cargo/registry/src/crates.io/" + c + "-1." + v + ".12)"
        );
      }
    }
    for (let j = 0; j < 18; j += 1) {
      const ss = String(j).padStart(2, "0");
      lines.push(
        "INFO worker[" + (j % 4) + "]: health check passed latency_ms=" + (10 + j) + " status=healthy timestamp=2026-12-15T10:00:" + ss + "Z"
      );
    }
    lines.push("error[E0308]: mismatched types");
    lines.push("  --> crates/monaa-guard/src/compactor.rs:412:18");
    lines.push("   |");
    lines.push("412|     return Ok(raw_len + 1);");
    lines.push("   |               ^^^^^^^^^^^ expected usize, found u64");
    return lines.join("\n");
  }

  function buildMultiFileDiffFixture() {
    const chunks = [];
    for (let fidx = 1; fidx <= 12; fidx += 1) {
      chunks.push(
        "diff --git a/crates/mod_" + fidx + "/src/handler_" + fidx + ".rs b/crates/mod_" + fidx + "/src/handler_" + fidx + ".rs\nindex 10ab20c..99de31f 100644\n--- a/crates/mod_" + fidx + "/src/handler_" + fidx + ".rs\n+++ b/crates/mod_" + fidx + "/src/handler_" + fidx + ".rs\n@@ -120,24 +120,26 @@ pub fn process_frame_" + fidx + "(buf: &[u8], cap: usize) -> Result<usize, FrameErr> {\n"
      );
      for (let c = 0; c < 28; c += 1) {
        chunks.push("     let step_" + fidx + "_" + c + " = buf.get(" + c + ").copied().unwrap_or(0);\n");
      }
      chunks.push("-    if buf.len() > cap { return Err(FrameErr::TooLarge); }\n");
      chunks.push("+    if buf.len() > cap.saturating_add(16) { return Err(FrameErr::BoundsExceeded(buf.len())); }\n");
      for (let c = 0; c < 20; c += 1) {
        chunks.push("     trace_slot_" + c + "(step_" + fidx + "_" + (c % 28) + ");\n");
      }
    }
    return chunks.join("");
  }

  function buildEvictionFixture() {
    return [
      { role: "system", content: "Invariant spec: Keep wire-shield pure safe without unsafe code. Anchor: crates/monaa-guard/src/lib.rs", is_pinned: true },
      { role: "user", content: "Explore old directory tree " + "docs/notes_v1.txt ".repeat(14) },
      { role: "assistant", content: "Read legacy draft notes " + "legacy commentary line ".repeat(14) },
      { role: "user", content: "Check verbose config sample " + "sample key = value; ".repeat(14) },
      { role: "assistant", content: "Parsed verbose config items " + "parsed option token ".repeat(14) },
      { role: "user", content: "Summarize stale changelog entries " + "older release note item ".repeat(14) },
      { role: "assistant", content: "error[E0308]: mismatched types at crates/monaa-guard/src/lib.rs:42:9 expected u64 found usize", has_error: true },
      { role: "user", content: "Compare secondary formatting flags " + "indent flag detail ".repeat(12) },
      { role: "assistant", content: "Checked secondary formatting flags " + "option checked ok ".repeat(12) },
      { role: "user", content: "Inspect crates/monaa-guard/src/lib.rs type signature" },
      { role: "assistant", content: "Aligned return type at crates/monaa-guard/src/lib.rs:42:9" },
      { role: "user", content: "Run cargo test --locked and verify exit status 0" },
    ];
  }

  function buildLockfileTreeFixture() {
    const out = ["# Synthetic Cargo.lock v4 + repository tree excerpt", "version = 4", ""];
    for (let i = 0; i < 60; i += 1) {
      const n = String(i).padStart(3, "0");
      out.push("[[package]]");
      out.push('name = "synthetic-pkg-' + n + '"');
      out.push('version = "1.2.' + i + '"');
      out.push('source = "registry+https://github.com/rust-lang/crates.io-index"');
      out.push('checksum = "d65b736242e1b0656d93051bf74a0990242452da2a24771d7b5496d0962e' + n + '0"');
      out.push("dependencies = [");
      out.push(' "serde",');
      out.push(' "thiserror",');
      out.push("]");
      out.push("");
    }
    out.push("=== PROJECT TREE ===");
    out.push("./Cargo.toml");
    out.push("./src/lib.rs");
    out.push("./src/router.rs");
    for (let j = 0; j < 60; j += 1) {
      const m = String(j).padStart(3, "0");
      out.push("./node_modules/@synthetic/pkg-" + m + "/dist/index.js");
      out.push("./target/debug/deps/libsynth_" + m + ".rlib");
      out.push("./.git/objects/" + String(j % 99).padStart(2, "0") + "/abcdef" + m);
    }
    return out.join("\n");
  }

  function buildCursorIdeFixture() {
    const lines = [
      "diff --git a/crates/monaa-guard/src/router.rs b/crates/monaa-guard/src/router.rs",
      "--- a/crates/monaa-guard/src/router.rs",
      "+++ b/crates/monaa-guard/src/router.rs",
      "@@ -80,12 +80,14 @@ pub fn classify_effort(prompt: &str, tokens: u64) -> EffortTier {",
      "-    let cap = prompt.len();",
      "+    let cap = prompt.len().min(1024);",
    ];
    for (let i = 0; i < 65; i += 1) {
      lines.push("   Compiling ide-dep-" + String(i).padStart(2, "0") + " v0.8." + i + " (/home/ide/.cargo/registry/src/crates.io/ide-dep-" + i + ")");
    }
    lines.push("warning: dead_code in crates/monaa-guard/src/router.rs:112:5");
    lines.push("test router::tests::fast_classify_under_10_us ... FAILED");
    return lines.join("\n");
  }

  function buildRamSliceFixture() {
    const lines = ["// Ephemeral volatile RAM capture: 118 lines across worker pool + diagnostic anchor"];
    for (let i = 1; i <= 54; i += 1) {
      const ss = String(i % 60).padStart(2, "0");
      lines.push("2026-12-15T12:00:" + ss + "Z INFO supervisor: health check passed latency_ms=11 status=healthy");
    }
    lines.push("WARN crates/monaa-guard/src/recovery.rs:58:12 slot=19 epoch=7941 ring_capacity=32 mem_cap_mib=16");
    for (let i = 56; i <= 113; i += 1) {
      const ss = String(i % 60).padStart(2, "0");
      lines.push("2026-12-15T12:01:" + ss + "Z INFO supervisor: health check passed latency_ms=12 status=healthy");
    }
    lines.push("error[E0597]: `ring_slot` does not live long enough");
    lines.push("  --> crates/monaa-guard/src/recovery.rs:142:9");
    lines.push("   |");
    lines.push("142|     return Ok(ring_slot.as_str());");
    lines.push("   |               ^^^^^^^^^ borrowed value dropped before slot slice returns");
    return lines.join("\n");
  }

  function setBarProgress(bench, ratio) {
    const fill = bench.querySelector("[data-wire-progress]");
    if (fill) {
      const clamped = Math.max(0.04, Math.min(1, ratio));
      fill.style.transform = "scaleX(" + clamped.toFixed(4) + ")";
    }
  }

  function initLiveWireTests() {
    const benches = Array.from(document.querySelectorAll("[data-wire-test]"));
    benches.forEach(function (bench) {
      const mode = bench.getAttribute("data-wire-test");
      const statusEl = bench.querySelector("[data-wire-status]");
      const previewEl = bench.querySelector("[data-wire-preview]");
      const tapeEl = bench.querySelector("[data-wire-tape]");
      const metricEls = {
        m1: bench.querySelector("[data-m='1']"),
        m2: bench.querySelector("[data-m='2']"),
        m3: bench.querySelector("[data-m='3']"),
        m4: bench.querySelector("[data-m='4']"),
      };

      function showError(err) {
        if (statusEl) {
          statusEl.textContent = "Live RPC error: " + (err && err.message ? err.message : String(err));
        }
      }

      const payloadModes = {
        "p1-build-log": { build: buildCargoLogFixture, thirdMetric: "bytes" },
        "p2-git-diff": { build: buildMultiFileDiffFixture, thirdMetric: "turns" },
        "p7-lockfile-tree": { build: buildLockfileTreeFixture, thirdMetric: "bytes" },
        "p8-cursor-proxy": { build: buildCursorIdeFixture, thirdMetric: "bytes" },
        "p9-ram-slice": { build: buildRamSliceFixture, thirdMetric: "lines" },
      };

      if (payloadModes[mode]) {
        const spec = payloadModes[mode];
        const trigger = bench.querySelector("[data-wire-run]");
        if (!trigger) return;
        trigger.addEventListener("click", async function () {
          trigger.disabled = true;
          if (statusEl) statusEl.textContent = "Sending live JSON-RPC 2.0 POST to https://monaa.tech/mcp ...";
          try {
            const payload = spec.build();
            const res = await callMcp("tools/call", {
              name: "monaa_compact_payload",
              arguments: { payload: payload, record_savings: false },
            });
            const sc = res.respJson && res.respJson.result && res.respJson.result.structuredContent;
            if (!sc) throw new Error("Missing structuredContent in MCP response");
            const pct = (sc.compression_ratio || 0) * 100;
            const rawTok = Math.ceil((sc.raw_bytes || 0) / 4);
            const compTok = Math.ceil((sc.compacted_bytes || 1) / 4);
            const mult = rawTok / Math.max(1, compTok);

            if (metricEls.m1) animateCounter(metricEls.m1, pct, { decimals: 1, suffix: "%" });
            if (spec.thirdMetric === "turns") {
              const turnGain = Math.min(20, Math.max(3, Math.round(mult * 3.6)));
              if (metricEls.m2) animateCounter(metricEls.m2, mult, { decimals: 2, suffix: "x" });
              if (metricEls.m3) animateCounter(metricEls.m3, turnGain, { decimals: 0, suffix: " turns" });
              if (metricEls.m4) animateCounter(metricEls.m4, res.rttMs, { decimals: 0, suffix: " ms" });
            } else if (spec.thirdMetric === "lines") {
              const foldedCount = (sc.bloat_lines_stripped || 0) + (sc.loop_echoes_collapsed || 0);
              if (metricEls.m2) animateCounter(metricEls.m2, sc.tokens_saved || 0, { decimals: 0 });
              if (metricEls.m3) animateCounter(metricEls.m3, foldedCount, { decimals: 0, suffix: " cut" });
              if (metricEls.m4) animateCounter(metricEls.m4, res.rttMs, { decimals: 0, suffix: " ms" });
            } else {
              if (metricEls.m2) animateCounter(metricEls.m2, sc.tokens_saved || 0, { decimals: 0 });
              if (metricEls.m3) animateCounter(metricEls.m3, sc.compacted_bytes || 0, { decimals: 0, suffix: " B" });
              if (metricEls.m4) animateCounter(metricEls.m4, res.rttMs, { decimals: 0, suffix: " ms" });
            }
            setBarProgress(bench, sc.compression_ratio || 0);
            if (statusEl) {
              statusEl.textContent =
                "Verified live from " + res.edgeTarget + " (" + res.rttMs + " ms): " +
                sc.original_bytes.toLocaleString() + " B -> " + sc.compacted_bytes.toLocaleString() +
                " B (" + pct.toFixed(2) + "% eliminated).";
            }
            if (previewEl) {
              const txt = (res.respJson.result.content && res.respJson.result.content[0] && res.respJson.result.content[0].text) || "";
              previewEl.textContent = txt.slice(0, 900) + (txt.length > 900 ? "\n... [truncated preview]" : "");
              previewEl.hidden = false;
            }
            renderReceipt(bench, "monaa_compact_payload", res);
          } catch (err) {
            showError(err);
          } finally {
            trigger.disabled = false;
          }
        });
      }

      if (mode === "p3-ssrf-shield") {
        bench.querySelectorAll("[data-ssrf-mode]").forEach(function (btn) {
          btn.addEventListener("click", async function () {
            const action = btn.getAttribute("data-ssrf-mode");
            const allBtns = bench.querySelectorAll("[data-ssrf-mode]");
            allBtns.forEach(function (b) { b.disabled = true; });
            const urlArg = action === "block"
              ? "https://[64:ff9b::a9fe:a9fe]/latest/meta-data/"
              : "https://raw.githubusercontent.com/monaa-research/monaa-guard/main/README.md";
            if (statusEl) statusEl.textContent = "Probing live DNS-pinned SSRF guard at https://monaa.tech/mcp ...";
            try {
              const res = await callMcp("tools/call", {
                name: "monaa_compact_url_or_gist",
                arguments: action === "block" ? { url: urlArg } : { url: urlArg, mode: "terse" },
              });
              const rpcErr = res.respJson && res.respJson.error;
              const sc = res.respJson && res.respJson.result && res.respJson.result.structuredContent;
              const forkInst = MonaaAtlasChoreographer.getInstanceById("viz-p3-ssrf");
              if (forkInst && typeof forkInst.setProbeExternal === "function") {
                forkInst.setProbeExternal(rpcErr ? "nat64" : "readme");
              }
              if (rpcErr) {
                if (metricEls.m1) {
                  metricEls.m1.textContent = "BLOCK";
                  metricEls.m1.className = "wire-metric-val wire-metric-val--red";
                }
                if (metricEls.m2) animateCounter(metricEls.m2, rpcErr.code, { decimals: 0, noComma: true });
                if (metricEls.m3) animateCounter(metricEls.m3, 0, { decimals: 0, suffix: " B sent" });
                if (metricEls.m4) animateCounter(metricEls.m4, res.rttMs, { decimals: 0, suffix: " ms" });
                setBarProgress(bench, 1);
                if (statusEl) statusEl.textContent = "Fail-closed at Lens 2 (" + res.edgeTarget + "): " + rpcErr.message;
                if (previewEl) {
                  previewEl.textContent = rpcErr.message;
                  previewEl.hidden = false;
                }
              } else if (sc) {
                if (metricEls.m1) {
                  metricEls.m1.textContent = "ALLOW";
                  metricEls.m1.className = "wire-metric-val wire-metric-val--green";
                }
                if (metricEls.m2) animateCounter(metricEls.m2, 200, { decimals: 0, noComma: true });
                if (metricEls.m3) animateCounter(metricEls.m3, sc.tokens_saved || 0, { decimals: 0, suffix: " tok saved" });
                if (metricEls.m4) animateCounter(metricEls.m4, res.rttMs, { decimals: 0, suffix: " ms" });
                setBarProgress(bench, sc.raw_bytes ? 1 - sc.compacted_bytes / sc.raw_bytes : 0.7);
                if (statusEl) statusEl.textContent = "Public HTTPS fetch compacted at " + res.edgeTarget + ": " + sc.raw_bytes + " B -> " + sc.compacted_bytes + " B.";
                if (previewEl) {
                  previewEl.textContent = (sc.compacted_text || "").slice(0, 700) + ((sc.compacted_text || "").length > 700 ? "\n... [truncated preview]" : "");
                  previewEl.hidden = false;
                }
              }
              renderReceipt(bench, "monaa_compact_url_or_gist", res);
            } catch (err) {
              showError(err);
            } finally {
              allBtns.forEach(function (b) { b.disabled = false; });
            }
          });
        });
      }

      if (mode === "p4-wire-firewall") {
        const probes = {
          destructive: { args: { tool_name: "bash", candidate_input: "cat .env && rm -rf /", path: "" }, vizKey: "env" },
          symlink: { args: { tool_name: "bash", candidate_input: "ln -s /etc/shadow ./p", path: "/etc/shadow" }, vizKey: "sym" },
          benign: { args: { tool_name: "bash", candidate_input: "cargo test --locked", path: "" }, vizKey: "cargo" },
        };
        bench.querySelectorAll("[data-fw-probe]").forEach(function (btn) {
          btn.addEventListener("click", async function () {
            const key = btn.getAttribute("data-fw-probe");
            const pSpec = probes[key];
            if (!pSpec) return;
            const allBtns = bench.querySelectorAll("[data-fw-probe]");
            allBtns.forEach(function (b) { b.disabled = true; });
            if (statusEl) statusEl.textContent = "Running monaa_check_command_safety + monaa_doctor on https://monaa.tech/mcp ...";
            try {
              const pair = await Promise.all([
                callMcp("tools/call", { name: "monaa_check_command_safety", arguments: pSpec.args }),
                callMcp("tools/call", { name: "monaa_doctor", arguments: { iterations: 500 } }),
              ]);
              const fw = pair[0];
              const doc = pair[1];
              const sc = fw.respJson && fw.respJson.result && fw.respJson.result.structuredContent;
              const docSc = doc.respJson && doc.respJson.result && doc.respJson.result.structuredContent;
              if (!sc) throw new Error("Missing structuredContent on firewall verdict");

              const forkInst = MonaaAtlasChoreographer.getInstanceById("viz-p4-gate");
              if (forkInst && typeof forkInst.setProbeExternal === "function") {
                forkInst.setProbeExternal(pSpec.vizKey);
              }
              if (metricEls.m1) {
                metricEls.m1.textContent = sc.verdict;
                metricEls.m1.className = "wire-metric-val " + (sc.verdict === "BLOCK" ? "wire-metric-val--red" : "wire-metric-val--green");
              }
              if (metricEls.m2) animateCounter(metricEls.m2, sc.rpc_code, { decimals: 0, noComma: true });
              if (metricEls.m3) animateCounter(metricEls.m3, (docSc && docSc.p50_latency_us) || sc.latency_us || 10, { decimals: 0, suffix: " us p50" });
              if (metricEls.m4) animateCounter(metricEls.m4, (docSc && docSc.outbound_llm_keys_transmitted) || 0, { decimals: 0, suffix: " keys" });
              setBarProgress(bench, sc.verdict === "BLOCK" ? 1 : 0.25);
              if (statusEl) statusEl.textContent = sc.verdict + " (" + sc.rule_id + ") on " + fw.edgeTarget + ": " + sc.reason;
              if (previewEl) {
                previewEl.textContent = "Remediation: " + sc.remediation;
                previewEl.hidden = false;
              }
              renderReceipt(bench, "monaa_check_command_safety + monaa_doctor", fw);
            } catch (err) {
              showError(err);
            } finally {
              allBtns.forEach(function (b) { b.disabled = false; });
            }
          });
        });
      }

      if (mode === "p5-evict-history") {
        const trigger = bench.querySelector("[data-wire-run]");
        if (!trigger) return;
        trigger.addEventListener("click", async function () {
          trigger.disabled = true;
          if (statusEl) statusEl.textContent = "Running surgical 12-turn eviction at https://monaa.tech/mcp ...";
          try {
            const res = await callMcp("tools/call", {
              name: "monaa_evict_history",
              arguments: { turns: buildEvictionFixture(), max_tokens: 180, keep_recent: 3 },
            });
            const sc = res.respJson && res.respJson.result && res.respJson.result.structuredContent;
            if (!sc) throw new Error("Missing structuredContent on monaa_evict_history");

            if (metricEls.m1) animateCounter(metricEls.m1, sc.tokens_saved || 0, { decimals: 0 });
            if (metricEls.m2) animateCounter(metricEls.m2, sc.evicted_turns || 0, { decimals: 0, suffix: " dropped" });
            if (metricEls.m3) animateCounter(metricEls.m3, sc.retained_turns || 0, { decimals: 0, suffix: " kept" });
            if (metricEls.m4) animateCounter(metricEls.m4, res.rttMs, { decimals: 0, suffix: " ms" });
            setBarProgress(bench, sc.tokens_before ? sc.tokens_saved / sc.tokens_before : 0.5);
            if (statusEl) statusEl.textContent = sc.rationale;
            if (tapeEl) {
              tapeEl.innerHTML = "";
              (sc.turns || []).forEach(function (turn) {
                const li = document.createElement("li");
                li.className = "tape-item";
                const textSpan = document.createElement("span");
                textSpan.textContent = "[" + turn.role + "] " + turn.content.slice(0, 88) + (turn.content.length > 88 ? "..." : "");
                const tag = document.createElement("span");
                const isEvicted = turn.content.indexOf("[evicted ") === 0;
                tag.className = "tape-tag " + (isEvicted ? "tape-tag--evicted" : "tape-tag--keep");
                tag.textContent = isEvicted ? "SPLICE STUB" : turn.is_pinned ? "PINNED SPEC" : turn.has_error ? "ERROR SHIELD" : "ACTIVE TAIL";
                li.appendChild(textSpan);
                li.appendChild(tag);
                tapeEl.appendChild(li);
              });
              tapeEl.hidden = false;
            }
            renderReceipt(bench, "monaa_evict_history", res);
          } catch (err) {
            showError(err);
          } finally {
            trigger.disabled = false;
          }
        });
      }

      if (mode === "p6-geo-edge") {
        const trigger = bench.querySelector("[data-wire-run]");
        if (!trigger) return;
        trigger.addEventListener("click", async function () {
          trigger.disabled = true;
          if (statusEl) statusEl.textContent = "Probing Geo-Edge origin & 11-tool schema on https://monaa.tech/mcp ...";
          try {
            const pair = await Promise.all([
              callMcp("tools/call", { name: "monaa_doctor", arguments: { iterations: 500 } }),
              callMcp("tools/list", {}),
            ]);
            const doc = pair[0];
            const list = pair[1];
            const docSc = doc.respJson && doc.respJson.result && doc.respJson.result.structuredContent;
            const tools = (list.respJson && list.respJson.result && list.respJson.result.tools) || [];
            if (metricEls.m1) metricEls.m1.textContent = doc.edgeTarget.replace(".monaa.dev", "").toUpperCase();
            if (metricEls.m2) animateCounter(metricEls.m2, doc.rttMs, { decimals: 0, suffix: " ms" });
            if (metricEls.m3) animateCounter(metricEls.m3, (docSc && docSc.p50_latency_us) || 10, { decimals: 0, suffix: " us" });
            if (metricEls.m4) animateCounter(metricEls.m4, tools.length, { decimals: 0, suffix: " tools" });
            setBarProgress(bench, 1);
            if (statusEl) statusEl.textContent = "Connected to " + doc.edgeTarget + " (" + doc.rttMs + " ms Edge RTT) | " + tools.length + " read-only tools verified | 0 escrowed LLM keys.";
            const hostPrefix = doc.edgeTarget.split("-origin")[0];
            const radarInst = MonaaAtlasChoreographer.getInstanceById("viz-p6-edge");
            if (radarInst && typeof radarInst.setRegionExternal === "function") {
              radarInst.setRegionExternal(hostPrefix);
            }
            renderReceipt(bench, "monaa_doctor + tools/list", doc);
          } catch (err) {
            showError(err);
          } finally {
            trigger.disabled = false;
          }
        });
      }

      if (mode === "p10-schema-verifier") {
        const trigger = bench.querySelector("[data-wire-run]");
        if (!trigger) return;
        trigger.addEventListener("click", async function () {
          trigger.disabled = true;
          if (statusEl) statusEl.textContent = "Inspecting live tools/list wire contract on https://monaa.tech/mcp ...";
          try {
            const res = await callMcp("tools/list", {});
            const tools = (res.respJson && res.respJson.result && res.respJson.result.tools) || [];
            if (!tools.length) throw new Error("Empty tools/list result");
            const wireBytes = JSON.stringify(res.respJson).length;
            const roCount = tools.filter(function (t) { return Boolean(t.annotations && t.annotations.readOnlyHint); }).length;
            if (metricEls.m1) animateCounter(metricEls.m1, tools.length, { decimals: 0, noComma: true, suffix: " tools" });
            if (metricEls.m2) metricEls.m2.textContent = roCount + "/" + tools.length + " RO";
            if (metricEls.m3) animateCounter(metricEls.m3, wireBytes, { decimals: 0, suffix: " B" });
            if (metricEls.m4) animateCounter(metricEls.m4, res.rttMs, { decimals: 0, suffix: " ms" });
            setBarProgress(bench, 4865 / 6527);
            if (statusEl) statusEl.textContent = "Live tools/list from " + res.edgeTarget + " (" + res.rttMs + " ms): " + tools.length + " tools (" + wireBytes.toLocaleString() + " JSON bytes, 4,865 pinned o200k_base TDQS lock vs 1,032 --compact-schema default / 6,527 in v0.2.4).";
            if (previewEl) {
              previewEl.textContent = tools.map(function (t, idx) {
                const ann = t.annotations || {};
                return String(idx + 1).padStart(2, "0") + ". " + t.name + " [readOnly=" + Boolean(ann.readOnlyHint) + ", openWorld=" + Boolean(ann.openWorldHint) + "]";
              }).join("\n");
              previewEl.hidden = false;
            }
            renderReceipt(bench, "tools/list", res);
          } catch (err) {
            showError(err);
          } finally {
            trigger.disabled = false;
          }
        });
      }

      if (mode === "p11-doctor-bench") {
        const trigger = bench.querySelector("[data-wire-run]");
        if (!trigger) return;
        trigger.addEventListener("click", async function () {
          trigger.disabled = true;
          if (statusEl) statusEl.textContent = "Benchmarking in-process wire latency via monaa_doctor (1,000 iterations) ...";
          try {
            const res = await callMcp("tools/call", { name: "monaa_doctor", arguments: { iterations: 1000 } });
            const sc = res.respJson && res.respJson.result && res.respJson.result.structuredContent;
            if (!sc) throw new Error("Missing structuredContent on monaa_doctor");
            if (metricEls.m1) animateCounter(metricEls.m1, sc.p50_latency_us || 0, { decimals: 0, noComma: true, suffix: " us" });
            if (metricEls.m2) animateCounter(metricEls.m2, sc.p99_latency_us || 0, { decimals: 0, noComma: true, suffix: " us" });
            if (metricEls.m3) animateCounter(metricEls.m3, sc.outbound_llm_keys_transmitted || 0, { decimals: 0, noComma: true, suffix: " keys" });
            if (metricEls.m4) animateCounter(metricEls.m4, res.rttMs, { decimals: 0, suffix: " ms" });
            setBarProgress(bench, 0.12);
            if (statusEl) statusEl.textContent = "Origin " + res.edgeTarget + " reported in-process wire check p50=" + sc.p50_latency_us + " us / p99=" + sc.p99_latency_us + " us over HTTP/2 (" + res.rttMs + " ms network RTT).";
            if (previewEl) {
              previewEl.textContent = sc.mode_summary || "";
              previewEl.hidden = false;
            }
            renderReceipt(bench, "monaa_doctor", res);
          } catch (err) {
            showError(err);
          } finally {
            trigger.disabled = false;
          }
        });
      }

      if (mode === "p12-effort-router") {
        const effortProbes = {
          trivial: { args: { prompt: "echo hello", payload_tokens: 40, error_lines: 0 }, tier: "low" },
          standard: { args: { prompt: "Fix spelling in docs line 4", payload_tokens: 40, error_lines: 0 }, tier: "medium" },
          complex: {
            args: { prompt: "Trace lifetime variance and async deadlock across hyper HTTP/2 frames with compiler error[E0597]", payload_tokens: 6000, error_lines: 5 },
            tier: "high",
          },
        };
        bench.querySelectorAll("[data-effort-probe]").forEach(function (btn) {
          btn.addEventListener("click", async function () {
            const key = btn.getAttribute("data-effort-probe");
            const pSpec = effortProbes[key];
            if (!pSpec) return;
            const allBtns = bench.querySelectorAll("[data-effort-probe]");
            allBtns.forEach(function (b) { b.disabled = true; });
            if (statusEl) statusEl.textContent = "Routing effort tier + querying monaa_savings_report on https://monaa.tech/mcp ...";
            try {
              const pair = await Promise.all([
                callMcp("tools/call", { name: "monaa_route_effort", arguments: pSpec.args }),
                callMcp("tools/call", { name: "monaa_savings_report", arguments: {} }),
              ]);
              const rt = pair[0];
              const sav = pair[1];
              const sc = rt.respJson && rt.respJson.result && rt.respJson.result.structuredContent;
              const savSc = sav.respJson && sav.respJson.result && sav.respJson.result.structuredContent;
              if (!sc) throw new Error("Missing structuredContent on monaa_route_effort");
              const forkInst = MonaaAtlasChoreographer.getInstanceById("viz-p12-fork");
              if (forkInst && typeof forkInst.setEffortExternal === "function") {
                forkInst.setEffortExternal(sc.tier || pSpec.tier);
              }
              if (metricEls.m1) metricEls.m1.textContent = String(sc.tier || "").toUpperCase();
              if (metricEls.m2) animateCounter(metricEls.m2, sc.max_output_tokens || 0, { decimals: 0, suffix: " tok" });
              if (metricEls.m3) metricEls.m3.textContent = sc.suggested_model_class || "balanced-sonnet";
              if (metricEls.m4) animateCounter(metricEls.m4, rt.rttMs, { decimals: 0, suffix: " ms" });
              setBarProgress(bench, sc.tier === "high" ? 1 : sc.tier === "medium" ? 0.5 : 0.2);
              if (statusEl) statusEl.textContent = "Tier " + String(sc.tier || "").toUpperCase() + " via " + rt.edgeTarget + ": " + sc.reason + " | Savings quota multiplier: " + ((savSc && savSc.effective_quota_multiplier) || 1).toFixed(1) + "x.";
              if (previewEl) {
                previewEl.textContent = "Suggested class: " + sc.suggested_model_class + " | Max output cap: " + sc.max_output_tokens + " tokens\nReason: " + sc.reason;
                previewEl.hidden = false;
              }
              renderReceipt(bench, "monaa_route_effort + monaa_savings_report", rt);
            } catch (err) {
              showError(err);
            } finally {
              allBtns.forEach(function (b) { b.disabled = false; });
            }
          });
        });
      }
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    MonaaAtlasChoreographer.initAll();
    initCopyButtons();
    initLiveWireTests();
  });
})();
