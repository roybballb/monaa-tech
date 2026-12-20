(function () {
  "use strict";

  var mount = document.getElementById("monaaDualTierMount");
  if (!mount) return;

  var previewEndpoint =
    mount.getAttribute("data-preview-url") ||
    "https://monaa.tech/workbench/preview";

  var PRESETS = {
    pr86: {
      id: "pr86",
      label: "86-File OSS PR Diff (62,295 raw tok)",
      rawTokens: 62295,
      contextNote: "Uncapped real merged OSS PR diff (prisma/prisma#31490, 249,179 bytes, 86 changed files).",
      pro: {
        tokens: 1537,
        cutLabel: "-97.5%",
        ratioLabel: "6.16× smaller than Free",
        recallLabel: "100/100 paths",
        barPct: 2.5,
        summary: "Cloud Pro · Dynamic Multi-File Token Budgeting (92.9% aggregate cut across 100 uncapped OSS PRs · -38.4% extra tokens saved over Free · T1-T14+ context survival).",
        output:
          "Files changed (86): docs/architecture docs/adrs/ADR 207 - Family-instance capability views for the framework CLI.md, packages/2-sql-family/2-authoring/contract-psl/test/provider.capabilities.test.ts, ... (+83 exact full paths preserved) ..., upgrade-instructions/pending/docs-ga-fixes/extension/instructions.md\n" +
          "[folded 4312L (L1..L4312) — monaa_recover_lines(\"preview\", 1, 4312)]"
      },
      free: {
        tokens: 9469,
        cutLabel: "-84.8%",
        ratioLabel: "Apache-2.0 v0.3.3 baseline",
        recallLabel: "100/100 paths",
        barPct: 15.2,
        summary: "Free Local · Apache-2.0 (v0.3.3): uncrippled local compactor keeping every file manifest entry plus redundant per-file diff headers.",
        output:
          "Files changed (86): docs/architecture docs/adrs/ADR 207 - Family-instance capability views for the framework CLI.md, ... (+85 exact full paths) ...\n" +
          "diff --git a/docs/architecture ... b/docs/architecture ...\n--- a/...\n+++ b/...\n[folded 62L — monaa_recover_lines(\"preview\", ...)]\n" +
          "... (86 per-file header blocks retained in Free Local v0.3.3)"
      }
    },
    rust: {
      id: "rust",
      label: "Clean Rust Source (9,195 raw tok)",
      rawTokens: 9195,
      contextNote: "Pinned ./bench.sh clean_code_sample (o200k_base single-pass).",
      pro: {
        tokens: 1291,
        cutLabel: "-86.0%",
        ratioLabel: "80.1% / 5.02× suite clean",
        recallLabel: "100% signatures",
        barPct: 14.0,
        summary: "Cloud Pro preserves signatures, types, and error branches with dynamic token budgeting on large multi-file reads.",
        output: "pub fn verify_request(req: &Request) -> Result<Verdict, GuardError> { [body folded: lines 44..189] }\npub fn route_effort(prompt: &str) -> EffortReport { [body folded: lines 192..264] }"
      },
      free: {
        tokens: 1291,
        cutLabel: "-86.0%",
        ratioLabel: "80.1% / 5.02× suite clean",
        recallLabel: "100% signatures",
        barPct: 14.0,
        summary: "Free Local Apache-2.0 (v0.3.3): exact pinned ./bench.sh clean_code_sample score.",
        output: "pub fn verify_request(req: &Request) -> Result<Verdict, GuardError> { [body folded: lines 44..189] }\npub fn route_effort(prompt: &str) -> EffortReport { [body folded: lines 192..264] }"
      }
    },
    lock: {
      id: "lock",
      label: "Cargo.lock (12,179 raw tok)",
      rawTokens: 12179,
      contextNote: "Pinned ./bench.sh clean_cargo_lock_sample (o200k_base single-pass).",
      pro: {
        tokens: 2098,
        cutLabel: "-82.8%",
        ratioLabel: "5.80× smaller",
        recallLabel: "100% pkg@ver",
        barPct: 17.2,
        summary: "Cloud Pro folds checksum/source bloat while preserving exact crate versions and dependency edges.",
        output: "tokio@1.54.2 [deps folded]\nserde@1.0.230 [checksum folded]\nring@0.17.14 [checksum folded]"
      },
      free: {
        tokens: 2098,
        cutLabel: "-82.8%",
        ratioLabel: "5.80× smaller",
        recallLabel: "100% pkg@ver",
        barPct: 17.2,
        summary: "Free Local Apache-2.0 (v0.3.3): exact pinned ./bench.sh clean_cargo_lock_sample score.",
        output: "tokio@1.54.2 [deps folded]\nserde@1.0.230 [checksum folded]\nring@0.17.14 [checksum folded]"
      }
    },
    build: {
      id: "build",
      label: "Noisy Build Log (7,324 raw tok)",
      rawTokens: 7324,
      contextNote: "Pinned ./bench.sh noisy_cargo_build log (reported separately from clean suite).",
      pro: {
        tokens: 72,
        cutLabel: "-99.0%",
        ratioLabel: "101.7× smaller",
        recallLabel: "100% errors kept",
        barPct: 1.0,
        summary: "Compiler noise collapses to 72 tokens while preserving every error line and recovery range.",
        output: "[compacted 284 build progress lines]\nerror[E0308]: mismatched types\n  --> crates/core/src/router.rs:88:12"
      },
      free: {
        tokens: 72,
        cutLabel: "-99.0%",
        ratioLabel: "101.7× smaller",
        recallLabel: "100% errors kept",
        barPct: 1.0,
        summary: "Free Local Apache-2.0 (v0.3.3): full error-preserving build log compaction.",
        output: "[compacted 284 build progress lines]\nerror[E0308]: mismatched types\n  --> crates/core/src/router.rs:88:12"
      }
    },
    shield: {
      id: "shield",
      label: ".env Wire-Shield (BLOCK -32022)",
      rawTokens: 48,
      contextNote: "Deterministic fail-closed MCP wire check executed locally before payload egress.",
      isBlock: true,
      pro: {
        tokens: 0,
        cutLabel: "BLOCK -32022",
        ratioLabel: "10 µs p50 wire check",
        recallLabel: "0 secret bytes sent",
        barPct: 0,
        summary: "Live .env / API key pattern detected on-device. Payload is never forwarded to remote HTTP.",
        output: "{\"allowed\":false,\"decision\":\"BLOCK\",\"rpc_code\":-32022,\"rule_id\":\"WIRE-SECRET-ENV-PATH\",\"latency_us\":10,\"reason\":\"Sensitive .env / credential read blocked locally; 0 secret bytes transmitted.\"}"
      },
      free: {
        tokens: 0,
        cutLabel: "BLOCK -32022",
        ratioLabel: "10 µs p50 wire check",
        recallLabel: "0 secret bytes sent",
        barPct: 0,
        summary: "Identical fail-closed Wire-Shield protection ships forever in Apache-2.0 Free Local v0.3.3.",
        output: "{\"allowed\":false,\"decision\":\"BLOCK\",\"rpc_code\":-32022,\"rule_id\":\"WIRE-SECRET-ENV-PATH\",\"latency_us\":10,\"reason\":\"Sensitive .env / credential read blocked locally; 0 secret bytes transmitted.\"}"
      }
    }
  };

  var state = {
    tier: "pro", // Default active mode: Cloud Pro
    presetId: "pr86",
    customResult: null
  };

  function el(tag, attrs, text) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "className") node.className = attrs[k];
        else node.setAttribute(k, attrs[k]);
      });
    }
    if (text != null) node.textContent = text;
    return node;
  }

  function fmt(n) {
    return Number(n).toLocaleString("en-US");
  }

  function render() {
    var p = PRESETS[state.presetId];
    var isPro = state.tier === "pro";
    var view = state.customResult ? state.customResult : (isPro ? p.pro : p.free);
    var rawTok = state.customResult ? state.customResult.rawTokens : p.rawTokens;

    mount.innerHTML = "";
    var shell = el("div", { className: "dtp-shell" });

    var head = el("div", { className: "dtp-head" });
    var headLeft = el("div");
    headLeft.appendChild(el("div", { className: "dtp-eyebrow" }, "v0.3.3 Open-Core + Cloud Pro · Live Comparison"));
    headLeft.appendChild(
      el("h2", { className: "dtp-title" }, "Compare Cloud Pro vs Free Local (Apache-2.0)")
    );
    headLeft.appendChild(
      el("p", { className: "dtp-sub" }, view.summary)
    );
    head.appendChild(headLeft);

    var tablist = el("div", {
      className: "dtp-tablist",
      role: "tablist",
      "aria-label": "Compaction tier mode"
    });

    var proTab = el("button", {
      type: "button",
      id: "dtp-tab-pro",
      role: "tab",
      "aria-selected": isPro ? "true" : "false",
      "aria-controls": "dtp-tabpanel",
      tabindex: isPro ? "0" : "-1",
      className: "dtp-tab dtp-tab--pro"
    }, "★ Cloud Pro · Dynamic Multi-File (Default)");

    var freeTab = el("button", {
      type: "button",
      id: "dtp-tab-free",
      role: "tab",
      "aria-selected": isPro ? "false" : "true",
      "aria-controls": "dtp-tabpanel",
      tabindex: isPro ? "-1" : "0",
      className: "dtp-tab dtp-tab--free"
    }, "Free Local · Apache-2.0 (v0.3.3)");

    function selectTier(nextTier, focusEl) {
      state.tier = nextTier;
      state.customResult = null;
      render();
      if (focusEl) {
        var target = document.getElementById(nextTier === "pro" ? "dtp-tab-pro" : "dtp-tab-free");
        if (target) target.focus();
      }
    }

    proTab.addEventListener("click", function () { selectTier("pro", false); });
    freeTab.addEventListener("click", function () { selectTier("free", false); });
    tablist.addEventListener("keydown", function (ev) {
      if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") {
        ev.preventDefault();
        selectTier(state.tier === "pro" ? "free" : "pro", true);
      } else if (ev.key === "Home") {
        ev.preventDefault();
        selectTier("pro", true);
      } else if (ev.key === "End") {
        ev.preventDefault();
        selectTier("free", true);
      }
    });

    tablist.appendChild(proTab);
    tablist.appendChild(freeTab);
    head.appendChild(tablist);
    shell.appendChild(head);

    var panel = el("div", {
      id: "dtp-tabpanel",
      role: "tabpanel",
      "aria-labelledby": isPro ? "dtp-tab-pro" : "dtp-tab-free"
    });

    var presetRow = el("div", { className: "dtp-presets", role: "group", "aria-label": "Benchmark presets" });
    Object.keys(PRESETS).forEach(function (pid) {
      var btn = el("button", {
        type: "button",
        className: "dtp-preset-btn",
        "aria-pressed": (!state.customResult && state.presetId === pid) ? "true" : "false"
      }, PRESETS[pid].label);
      btn.addEventListener("click", function () {
        state.presetId = pid;
        state.customResult = null;
        render();
      });
      presetRow.appendChild(btn);
    });
    panel.appendChild(presetRow);

    var kpis = el("div", { className: "dtp-kpis" });
    function addKpi(val, lbl, cls) {
      var card = el("div", { className: "dtp-kpi" + (cls ? " " + cls : "") });
      card.appendChild(el("span", { className: "dtp-kpi-val", "data-kpi": lbl }, val));
      card.appendChild(el("span", { className: "dtp-kpi-lbl" }, lbl));
      kpis.appendChild(card);
    }
    addKpi(fmt(rawTok) + " tok", "Raw Input Tokens", "");
    addKpi(
      p.isBlock && !state.customResult ? "BLOCK -32022" : fmt(view.tokens) + " tok",
      isPro ? "Cloud Pro Output" : "Free Local Output",
      p.isBlock && !state.customResult ? "dtp-kpi--block" : (isPro ? "dtp-kpi--accent" : "")
    );
    addKpi(view.cutLabel, view.ratioLabel, p.isBlock && !state.customResult ? "dtp-kpi--block" : "");
    addKpi(view.recallLabel, isPro ? "92.9% cut / 100 PRs" : "80.1% / 5.02× clean", "");
    panel.appendChild(kpis);

    var meterWrap = el("div", { className: "dtp-meter-wrap" });
    var rawRow = el("div", { className: "dtp-meter-row" });
    rawRow.appendChild(el("span", null, "Raw Input"));
    rawRow.appendChild(el("span", null, fmt(rawTok) + " tok (100%)"));
    var rawTrack = el("div", { className: "dtp-track" });
    rawTrack.appendChild(el("div", { className: "dtp-fill dtp-fill--raw", style: "width:100%" }));
    meterWrap.appendChild(rawRow);
    meterWrap.appendChild(rawTrack);

    var outRow = el("div", { className: "dtp-meter-row", style: "margin-top:8px" });
    outRow.appendChild(el("span", null, isPro ? "★ Cloud Pro · Dynamic Multi-File" : "Free Local · Apache-2.0 (v0.3.3)"));
    outRow.appendChild(el("span", null, fmt(view.tokens) + " tok (" + view.barPct.toFixed(1) + "% kept)"));
    var outTrack = el("div", { className: "dtp-track" });
    outTrack.appendChild(
      el("div", {
        className: "dtp-fill " + (isPro ? "dtp-fill--pro" : "dtp-fill--free"),
        style: "width:" + Math.max(view.barPct > 0 ? 1.5 : 0, Math.min(100, view.barPct)) + "%"
      })
    );
    meterWrap.appendChild(outRow);
    meterWrap.appendChild(outTrack);
    panel.appendChild(meterWrap);

    panel.appendChild(el("pre", { className: "dtp-code-box", id: "dtp-output-box" }, view.output));

    var details = el("details", { className: "dtp-custom" });
    details.appendChild(el("summary", null, "Try Server-Side Live Preview (<= 64 KiB, 15 req/hr/IP, 0 Pro JS shipped)"));
    var cGrid = el("div", { className: "dtp-custom-grid" });
    var qInput = el("input", {
      type: "text",
      className: "dtp-input",
      placeholder: "Optional focus query (e.g. changed files in this PR diff)",
      value: "changed files in this PR diff",
      "aria-label": "Preview focus query"
    });
    var pArea = el("textarea", {
      className: "dtp-textarea",
      rows: "5",
      placeholder: "Paste a unified git diff or log (<= 64 KiB) to compare server-side in RAM...",
      "aria-label": "Preview payload text"
    });
    var runBtn = el("button", {
      type: "button",
      className: "dtp-preset-btn",
      style: "justify-self:start;background:#141413;color:#FFFFFF;border-color:#141413;"
    }, "Run " + (isPro ? "Cloud Pro" : "Free Local") + " Preview");
    var statusEl = el("div", { className: "dtp-note" }, "Runs server-side in RAM on " + previewEndpoint + " (no Pro code in browser JS).");

    runBtn.addEventListener("click", function () {
      var text = pArea.value || "";
      if (!text.trim()) {
        statusEl.textContent = "Paste a diff or log first.";
        return;
      }
      runBtn.disabled = true;
      statusEl.textContent = "Running server-side preview...";
      fetch(previewEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ mode: state.tier, payload: text, query: qInput.value || "" })
      })
        .then(function (r) {
          return r.json().then(function (j) { return { ok: r.ok, data: j }; });
        })
        .then(function (res) {
          if (!res.ok) {
            statusEl.textContent = "Preview rejected: " + (res.data.error || "request failed");
            return;
          }
          var d = res.data;
          state.customResult = {
            rawTokens: d.raw_tokens,
            tokens: d.compacted_tokens,
            cutLabel: "-" + d.reduction_pct + "%",
            ratioLabel: d.elapsed_ms + " ms server RAM",
            recallLabel: "Non-inflated",
            barPct: d.raw_tokens > 0 ? (d.compacted_tokens * 100) / d.raw_tokens : 0,
            summary: d.label + " (live server-side RAM preview).",
            output: d.compacted_text
          };
          render();
        })
        .catch(function () {
          statusEl.textContent = "Preview server unreachable right now; preset benchmarks above remain live.";
        })
        .finally(function () {
          runBtn.disabled = false;
        });
    });

    cGrid.appendChild(qInput);
    cGrid.appendChild(pArea);
    cGrid.appendChild(runBtn);
    cGrid.appendChild(statusEl);
    details.appendChild(cGrid);
    panel.appendChild(details);

    var ctaBar = el("div", { className: "dtp-cta-bar" });
    var ctaCopy = el("div");
    ctaCopy.appendChild(
      document.createTextNode("Start 7-Day Cloud Pro Trial ($0, no card) or Unlock Pro BYOK (₹9 India Manual · $3.90 Global MoR) → Run ")
    );
    ctaCopy.appendChild(el("code", null, "npx -y monaa-guard activate --key YOUR_KEY"));
    ctaCopy.appendChild(document.createTextNode(" or connect "));
    ctaCopy.appendChild(el("code", null, "https://monaa.tech/mcp?key=YOUR_KEY"));
    ctaBar.appendChild(ctaCopy);
    ctaBar.appendChild(
      el("a", { className: "dtp-cta-btn", href: "https://monaa.tech/guard" }, "Open /guard Checkout →")
    );
    panel.appendChild(ctaBar);

    panel.appendChild(
      el(
        "p",
        { className: "dtp-note" },
        state.customResult
          ? "Showing live server-side preview output."
          : p.contextNote + " Local CLI v0.3.4: run `npx -y monaa-guard activate --key YOUR_KEY` or `monaa-guard trial <email> --github <id>`."
      )
    );

    shell.appendChild(panel);
    mount.appendChild(shell);
  }

  render();
})();
