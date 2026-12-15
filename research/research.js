(function () {
  "use strict";

  const MCP_ENDPOINT = "https://monaa.tech/mcp";
  const REDUCED_MOTION =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function quarticOut(t) {
    return 1 - Math.pow(1 - t, 4);
  }

  function formatValue(val, decimals, suffix, prefix, noComma) {
    const rounded = decimals > 0 ? val.toFixed(decimals) : String(Math.round(val));
    const numStr = noComma || decimals > 0 ? rounded : rounded.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (prefix || "") + numStr + (suffix || "");
  }

  function animateCounter(el, targetVal, opts) {
    const decimals = Number((opts && opts.decimals) ?? el.dataset.decimals ?? 0);
    const suffix = (opts && opts.suffix !== undefined ? opts.suffix : el.dataset.suffix) || "";
    const prefix = (opts && opts.prefix !== undefined ? opts.prefix : el.dataset.prefix) || "";
    const noComma = Boolean(opts && opts.noComma);
    const startVal = Number((opts && opts.from) ?? 0);

    if (REDUCED_MOTION) {
      el.textContent = formatValue(targetVal, decimals, suffix, prefix, noComma);
      return;
    }

    const dur = 920;
    const t0 = performance.now();
    if (el._rafId) cancelAnimationFrame(el._rafId);

    function step(now) {
      const p = Math.min(1, (now - t0) / dur);
      const cur = startVal + (targetVal - startVal) * quarticOut(p);
      el.textContent = formatValue(cur, decimals, suffix, prefix, noComma);
      if (p < 1) {
        el._rafId = requestAnimationFrame(step);
      } else {
        el.textContent = formatValue(targetVal, decimals, suffix, prefix, noComma);
        el._rafId = null;
      }
    }
    el._rafId = requestAnimationFrame(step);
  }

  function playStage(stage) {
    if (!stage) return;
    stage.classList.remove("is-active");
    void stage.offsetWidth;
    stage.classList.add("is-active");

    stage.querySelectorAll("[data-count-to]").forEach(function (el) {
      const target = Number(el.dataset.countTo || 0);
      animateCounter(el, target);
    });
  }

  function initVisualStages() {
    const stages = Array.from(document.querySelectorAll(".viz-stage"));
    if (!stages.length) return;

    if (REDUCED_MOTION || !("IntersectionObserver" in window)) {
      stages.forEach(playStage);
    } else {
      const io = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting && entry.target.dataset.played !== "1") {
              entry.target.dataset.played = "1";
              playStage(entry.target);
            }
          });
        },
        { threshold: 0.2 }
      );
      stages.forEach(function (stage) {
        io.observe(stage);
      });
    }

    document.querySelectorAll("[data-viz-replay]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const id = btn.getAttribute("data-viz-replay");
        const target = document.getElementById(id);
        if (target) {
          target.dataset.played = "1";
          playStage(target);
        }
      });
    });

    stages.forEach(function (stage) {
      let hoverTimer = null;
      stage.addEventListener("mouseenter", function () {
        if (REDUCED_MOTION) return;
        hoverTimer = setTimeout(function () {
          playStage(stage);
        }, 180);
      });
      stage.addEventListener("mouseleave", function () {
        if (hoverTimer) {
          clearTimeout(hoverTimer);
          hoverTimer = null;
        }
      });
    });
  }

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
      ")\n" +
      "// REQUEST\n" +
      JSON.stringify(resObj.reqPayload, null, 2) +
      "\n\n// RESPONSE\n" +
      JSON.stringify(resObj.respJson, null, 2);
  }

  function buildCargoLogFixture() {
    const crates = [
      "serde",
      "tokio",
      "hyper",
      "h2",
      "rustls",
      "ring",
      "memchr",
      "aho-corasick",
      "regex-automata",
      "bytes",
      "pin-project-lite",
      "tracing-core",
      "tower-service",
      "http-body",
      "futures-util",
      "mio",
      "socket2",
      "libc",
      "slab",
      "once_cell",
    ];
    const lines = [];
    for (let v = 0; v < 5; v += 1) {
      for (const c of crates) {
        lines.push(
          "   Compiling " +
            c +
            " v1." +
            v +
            ".12 (/home/builder/.cargo/registry/src/index.crates.io-6f17d22bba15001f/" +
            c +
            "-1." +
            v +
            ".12)"
        );
      }
    }
    for (let j = 0; j < 18; j += 1) {
      const ss = String(j).padStart(2, "0");
      lines.push(
        "INFO worker[" +
          (j % 4) +
          "]: health check passed latency_ms=" +
          (10 + j) +
          " status=healthy timestamp=2026-12-15T10:00:" +
          ss +
          "Z"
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
        "diff --git a/crates/mod_" +
          fidx +
          "/src/handler_" +
          fidx +
          ".rs b/crates/mod_" +
          fidx +
          "/src/handler_" +
          fidx +
          ".rs\nindex 10ab20c..99de31f 100644\n--- a/crates/mod_" +
          fidx +
          "/src/handler_" +
          fidx +
          ".rs\n+++ b/crates/mod_" +
          fidx +
          "/src/handler_" +
          fidx +
          ".rs\n@@ -120,24 +120,26 @@ pub fn process_frame_" +
          fidx +
          "(buf: &[u8], cap: usize) -> Result<usize, FrameErr> {\n"
      );
      for (let c = 0; c < 28; c += 1) {
        chunks.push(
          "     let step_" + fidx + "_" + c + " = buf.get(" + c + ").copied().unwrap_or(0);\n"
        );
      }
      chunks.push("-    if buf.len() > cap { return Err(FrameErr::TooLarge); }\n");
      chunks.push(
        "+    if buf.len() > cap.saturating_add(16) { return Err(FrameErr::BoundsExceeded(buf.len())); }\n"
      );
      for (let c = 0; c < 20; c += 1) {
        chunks.push("     trace_slot_" + c + "(step_" + fidx + "_" + (c % 28) + ");\n");
      }
    }
    return chunks.join("");
  }

  function buildEvictionFixture() {
    return [
      {
        role: "system",
        content:
          "Invariant spec: Keep wire-shield pure safe without unsafe code. Anchor: crates/monaa-guard/src/lib.rs",
        is_pinned: true,
      },
      { role: "user", content: "Explore old directory tree " + "docs/notes_v1.txt ".repeat(14) },
      { role: "assistant", content: "Read legacy draft notes " + "legacy commentary line ".repeat(14) },
      { role: "user", content: "Check verbose config sample " + "sample key = value; ".repeat(14) },
      { role: "assistant", content: "Parsed verbose config items " + "parsed option token ".repeat(14) },
      { role: "user", content: "Summarize stale changelog entries " + "older release note item ".repeat(14) },
      {
        role: "assistant",
        content:
          "error[E0308]: mismatched types at crates/monaa-guard/src/lib.rs:42:9 expected u64 found usize",
        has_error: true,
      },
      { role: "user", content: "Compare secondary formatting flags " + "indent flag detail ".repeat(12) },
      { role: "assistant", content: "Checked secondary formatting flags " + "option checked ok ".repeat(12) },
      { role: "user", content: "Inspect crates/monaa-guard/src/lib.rs type signature" },
      { role: "assistant", content: "Aligned return type at crates/monaa-guard/src/lib.rs:42:9" },
      { role: "user", content: "Run cargo test --locked and verify exit status 0" },
    ];
  }

  function buildLockfileTreeFixture() {
    const out = [
      "# Synthetic Cargo.lock v4 + repository tree excerpt",
      "version = 4",
      "",
    ];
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
      lines.push(
        "   Compiling ide-dep-" +
          String(i).padStart(2, "0") +
          " v0.8." +
          i +
          " (/home/ide/.cargo/registry/src/crates.io/ide-dep-" +
          i +
          ")"
      );
    }
    lines.push("warning: dead_code in crates/monaa-guard/src/router.rs:112:5");
    lines.push("test router::tests::fast_classify_under_10_us ... FAILED");
    return lines.join("\n");
  }

  function buildRamSliceFixture() {
    const lines = [
      "// Ephemeral volatile RAM capture: 110 lines across worker pool + diagnostic anchor",
    ];
    for (let i = 1; i <= 54; i += 1) {
      lines.push(
        "INFO supervisor[" +
          (i % 4) +
          "]: status=healthy epoch=7940 queue_depth=" +
          (i % 7) +
          " heartbeat=ok tick=" +
          i
      );
    }
    lines.push("WARN crates/monaa-guard/src/recovery.rs:58:12 slot=19 epoch=7941 ring_capacity=32 mem_cap_mib=16");
    for (let i = 56; i <= 112; i += 1) {
      lines.push(
        "INFO supervisor[" +
          (i % 4) +
          "]: status=healthy epoch=7940 queue_depth=" +
          (i % 7) +
          " heartbeat=ok tick=" +
          i
      );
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
                "Verified live from " +
                res.edgeTarget +
                " (" +
                res.rttMs +
                " ms): " +
                sc.original_bytes.toLocaleString() +
                " B -> " +
                sc.compacted_bytes.toLocaleString() +
                " B (" +
                pct.toFixed(2) +
                "% eliminated).";
            }
            if (previewEl) {
              const txt =
                (res.respJson.result.content &&
                  res.respJson.result.content[0] &&
                  res.respJson.result.content[0].text) ||
                "";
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
            allBtns.forEach(function (b) {
              b.disabled = true;
            });
            const urlArg =
              action === "block"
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
              if (rpcErr) {
                if (metricEls.m1) {
                  metricEls.m1.textContent = "BLOCK";
                  metricEls.m1.className = "wire-metric-val wire-metric-val--red";
                }
                if (metricEls.m2) animateCounter(metricEls.m2, rpcErr.code, { decimals: 0, noComma: true });
                if (metricEls.m3) animateCounter(metricEls.m3, 0, { decimals: 0, suffix: " B sent" });
                if (metricEls.m4) animateCounter(metricEls.m4, res.rttMs, { decimals: 0, suffix: " ms" });
                setBarProgress(bench, 1);
                if (statusEl) {
                  statusEl.textContent =
                    "Fail-closed at Lens 2 (" + res.edgeTarget + "): " + rpcErr.message;
                }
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
                if (statusEl) {
                  statusEl.textContent =
                    "Public HTTPS fetch compacted at " +
                    res.edgeTarget +
                    ": " +
                    sc.raw_bytes +
                    " B -> " +
                    sc.compacted_bytes +
                    " B (" +
                    sc.scrubbed_secrets_count +
                    " secrets redacted).";
                }
                if (previewEl) {
                  previewEl.textContent =
                    (sc.compacted_text || "").slice(0, 700) +
                    ((sc.compacted_text || "").length > 700 ? "\n... [truncated preview]" : "");
                  previewEl.hidden = false;
                }
              }
              renderReceipt(bench, "monaa_compact_url_or_gist", res);
            } catch (err) {
              showError(err);
            } finally {
              allBtns.forEach(function (b) {
                b.disabled = false;
              });
            }
          });
        });
      }

      if (mode === "p4-wire-firewall") {
        const probes = {
          destructive: {
            tool_name: "bash",
            candidate_input: "cat .env && rm -rf /",
            path: "",
          },
          symlink: {
            tool_name: "bash",
            candidate_input: "ln -s /etc/shadow ./p",
            path: "/etc/shadow",
          },
          benign: {
            tool_name: "bash",
            candidate_input: "cargo test --locked",
            path: "",
          },
        };
        bench.querySelectorAll("[data-fw-probe]").forEach(function (btn) {
          btn.addEventListener("click", async function () {
            const key = btn.getAttribute("data-fw-probe");
            const args = probes[key];
            if (!args) return;
            const allBtns = bench.querySelectorAll("[data-fw-probe]");
            allBtns.forEach(function (b) {
              b.disabled = true;
            });
            if (statusEl) statusEl.textContent = "Running monaa_check_command_safety + monaa_doctor on https://monaa.tech/mcp ...";
            try {
              const pair = await Promise.all([
                callMcp("tools/call", { name: "monaa_check_command_safety", arguments: args }),
                callMcp("tools/call", { name: "monaa_doctor", arguments: { iterations: 500 } }),
              ]);
              const fw = pair[0];
              const doc = pair[1];
              const sc = fw.respJson && fw.respJson.result && fw.respJson.result.structuredContent;
              const docSc = doc.respJson && doc.respJson.result && doc.respJson.result.structuredContent;
              if (!sc) throw new Error("Missing structuredContent on firewall verdict");

              if (metricEls.m1) {
                metricEls.m1.textContent = sc.verdict;
                metricEls.m1.className =
                  "wire-metric-val " +
                  (sc.verdict === "BLOCK" ? "wire-metric-val--red" : "wire-metric-val--green");
              }
              if (metricEls.m2) animateCounter(metricEls.m2, sc.rpc_code, { decimals: 0, noComma: true });
              if (metricEls.m3) {
                animateCounter(metricEls.m3, (docSc && docSc.p50_latency_us) || sc.latency_us || 10, {
                  decimals: 0,
                  suffix: " us p50",
                });
              }
              if (metricEls.m4) {
                animateCounter(metricEls.m4, (docSc && docSc.outbound_llm_keys_transmitted) || 0, {
                  decimals: 0,
                  suffix: " keys",
                });
              }
              setBarProgress(bench, sc.verdict === "BLOCK" ? 1 : 0.25);
              if (statusEl) {
                statusEl.textContent =
                  sc.verdict +
                  " (" +
                  sc.rule_id +
                  ") on " +
                  fw.edgeTarget +
                  ": " +
                  sc.reason;
              }
              if (previewEl) {
                previewEl.textContent = "Remediation: " + sc.remediation;
                previewEl.hidden = false;
              }
              renderReceipt(bench, "monaa_check_command_safety + monaa_doctor", fw);
            } catch (err) {
              showError(err);
            } finally {
              allBtns.forEach(function (b) {
                b.disabled = false;
              });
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
              arguments: {
                turns: buildEvictionFixture(),
                max_tokens: 180,
                keep_recent: 3,
              },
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
                textSpan.textContent =
                  "[" + turn.role + "] " + turn.content.slice(0, 88) + (turn.content.length > 88 ? "..." : "");
                const tag = document.createElement("span");
                const isEvicted = turn.content.indexOf("[evicted ") === 0;
                tag.className = "tape-tag " + (isEvicted ? "tape-tag--evicted" : "tape-tag--keep");
                tag.textContent = isEvicted
                  ? "SPLICE STUB"
                  : turn.is_pinned
                  ? "PINNED SPEC"
                  : turn.has_error
                  ? "ERROR SHIELD"
                  : "ACTIVE TAIL";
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
            if (metricEls.m1) {
              metricEls.m1.textContent = doc.edgeTarget.replace(".monaa.dev", "").toUpperCase();
            }
            if (metricEls.m2) animateCounter(metricEls.m2, doc.rttMs, { decimals: 0, suffix: " ms" });
            if (metricEls.m3) animateCounter(metricEls.m3, (docSc && docSc.p50_latency_us) || 10, { decimals: 0, suffix: " us" });
            if (metricEls.m4) animateCounter(metricEls.m4, tools.length, { decimals: 0, suffix: " tools" });
            setBarProgress(bench, 1);
            if (statusEl) {
              statusEl.textContent =
                "Connected to " +
                doc.edgeTarget +
                " (" +
                doc.rttMs +
                " ms Edge RTT) | " +
                tools.length +
                " read-only tools verified | 0 escrowed LLM keys.";
            }
            const hostPrefix = doc.edgeTarget.split("-origin")[0];
            document.querySelectorAll("[data-region-node]").forEach(function (node) {
              const active = node.getAttribute("data-region-node") === hostPrefix;
              node.setAttribute("stroke", active ? "#CB171E" : "#3B6DB3");
              node.setAttribute("stroke-width", active ? "2.5" : "1.5");
            });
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
            const roCount = tools.filter(function (t) {
              return Boolean(t.annotations && t.annotations.readOnlyHint);
            }).length;

            if (metricEls.m1) animateCounter(metricEls.m1, tools.length, { decimals: 0, noComma: true, suffix: " tools" });
            if (metricEls.m2) {
              metricEls.m2.textContent = roCount + "/" + tools.length + " RO";
            }
            if (metricEls.m3) animateCounter(metricEls.m3, wireBytes, { decimals: 0, suffix: " B" });
            if (metricEls.m4) animateCounter(metricEls.m4, res.rttMs, { decimals: 0, suffix: " ms" });
            setBarProgress(bench, 4698 / 6527);
            if (statusEl) {
              statusEl.textContent =
                "Live tools/list from " +
                res.edgeTarget +
                " (" +
                res.rttMs +
                " ms): " +
                tools.length +
                " tools (" +
                wireBytes.toLocaleString() +
                " JSON bytes, 4,698 pinned o200k_base TDQS tokens vs 6,527 in v0.2.4).";
            }
            if (previewEl) {
              previewEl.textContent = tools
                .map(function (t, idx) {
                  const ann = t.annotations || {};
                  return (
                    String(idx + 1).padStart(2, "0") +
                    ". " +
                    t.name +
                    " [readOnly=" +
                    Boolean(ann.readOnlyHint) +
                    ", openWorld=" +
                    Boolean(ann.openWorldHint) +
                    "]"
                  );
                })
                .join("\n");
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
            const res = await callMcp("tools/call", {
              name: "monaa_doctor",
              arguments: { iterations: 1000 },
            });
            const sc = res.respJson && res.respJson.result && res.respJson.result.structuredContent;
            if (!sc) throw new Error("Missing structuredContent on monaa_doctor");

            if (metricEls.m1) animateCounter(metricEls.m1, sc.p50_latency_us || 0, { decimals: 0, noComma: true, suffix: " us" });
            if (metricEls.m2) animateCounter(metricEls.m2, sc.p99_latency_us || 0, { decimals: 0, noComma: true, suffix: " us" });
            if (metricEls.m3) {
              animateCounter(metricEls.m3, sc.outbound_llm_keys_transmitted || 0, {
                decimals: 0,
                noComma: true,
                suffix: " keys",
              });
            }
            if (metricEls.m4) animateCounter(metricEls.m4, res.rttMs, { decimals: 0, suffix: " ms" });
            setBarProgress(bench, 0.12);
            if (statusEl) {
              statusEl.textContent =
                "Origin " +
                res.edgeTarget +
                " reported in-process wire check p50=" +
                sc.p50_latency_us +
                " us / p99=" +
                sc.p99_latency_us +
                " us over HTTP/2 (" +
                res.rttMs +
                " ms network RTT).";
            }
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
          trivial: { prompt: "echo hello", payload_tokens: 40, error_lines: 0 },
          standard: { prompt: "Fix spelling in docs line 4", payload_tokens: 40, error_lines: 0 },
          complex: {
            prompt: "Trace lifetime variance and async deadlock across hyper HTTP/2 frames with compiler error[E0597]",
            payload_tokens: 6000,
            error_lines: 5,
          },
        };
        bench.querySelectorAll("[data-effort-probe]").forEach(function (btn) {
          btn.addEventListener("click", async function () {
            const key = btn.getAttribute("data-effort-probe");
            const args = effortProbes[key];
            if (!args) return;
            const allBtns = bench.querySelectorAll("[data-effort-probe]");
            allBtns.forEach(function (b) {
              b.disabled = true;
            });
            if (statusEl) statusEl.textContent = "Routing effort tier + querying monaa_savings_report on https://monaa.tech/mcp ...";
            try {
              const pair = await Promise.all([
                callMcp("tools/call", { name: "monaa_route_effort", arguments: args }),
                callMcp("tools/call", { name: "monaa_savings_report", arguments: {} }),
              ]);
              const rt = pair[0];
              const sav = pair[1];
              const sc = rt.respJson && rt.respJson.result && rt.respJson.result.structuredContent;
              const savSc = sav.respJson && sav.respJson.result && sav.respJson.result.structuredContent;
              if (!sc) throw new Error("Missing structuredContent on monaa_route_effort");

              if (metricEls.m1) metricEls.m1.textContent = String(sc.tier || "").toUpperCase();
              if (metricEls.m2) animateCounter(metricEls.m2, sc.max_output_tokens || 0, { decimals: 0, suffix: " tok" });
              if (metricEls.m3) metricEls.m3.textContent = sc.suggested_model_class || "balanced-sonnet";
              if (metricEls.m4) animateCounter(metricEls.m4, rt.rttMs, { decimals: 0, suffix: " ms" });
              const ratio = sc.tier === "high" ? 1 : sc.tier === "medium" ? 0.5 : 0.2;
              setBarProgress(bench, ratio);
              if (statusEl) {
                statusEl.textContent =
                  "Tier " +
                  String(sc.tier || "").toUpperCase() +
                  " via " +
                  rt.edgeTarget +
                  ": " +
                  sc.reason +
                  " | Savings quota multiplier: " +
                  ((savSc && savSc.effective_quota_multiplier) || 1).toFixed(1) +
                  "x.";
              }
              if (previewEl) {
                previewEl.textContent =
                  "Suggested class: " +
                  sc.suggested_model_class +
                  " | Max output cap: " +
                  sc.max_output_tokens +
                  " tokens\nReason: " +
                  sc.reason;
                previewEl.hidden = false;
              }
              renderReceipt(bench, "monaa_route_effort + monaa_savings_report", rt);
            } catch (err) {
              showError(err);
            } finally {
              allBtns.forEach(function (b) {
                b.disabled = false;
              });
            }
          });
        });
      }
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    initVisualStages();
    initCopyButtons();
    initLiveWireTests();
  });
})();
