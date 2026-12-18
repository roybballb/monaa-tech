(function () {
  "use strict";

  var INR_PER_USD = 86.5;
  var SUMMARY = {"tasks_total": 15, "pass_at_1_raw": 15, "pass_at_1_guarded": 15, "total_tool_turns": 105, "total_recovery_calls": 3, "recovery_rate_pct": 2.86, "total_raw_effective_tokens": 1004651.0, "total_guarded_effective_tokens": 114267.8, "et_reduction_pct": 88.6, "raw_compact_breaches_32k": 13, "guarded_compact_breaches_32k": 0, "raw_total_usd": 3.0355, "guarded_total_usd": 0.3627, "mode": "paired_deterministic_replay_with_live_unittest_and_mcp", "methodology_notes": "ET = 1.0*I_new + 0.1*C_prefix + 4.0*O_unthrottled; all held-out unit tests fail before solution.patch and pass after patch -p1."};
  var TASKS = [
  {
    "id": "task_01",
    "name": "py_gf256_rs_poly",
    "language": "python",
    "turns": 7,
    "recoveries": 0,
    "rawEt": 38957.2,
    "guardedEt": 10169.7,
    "etCutPct": 73.9,
    "rawHist": 28924,
    "guardedHist": 6771,
    "rawStall": false,
    "guardedStall": false,
    "rawUsdCached": 0.1184,
    "guardedUsdCached": 0.03204,
    "testCmd": "python3 -m unittest discover -s tests -v",
    "passAt1": true,
    "patchUrl": "https://github.com/monaa-research/monaa-guard/blob/main/benchmarks/closed_loop_15/tasks/task_01/solution.patch"
  },
  {
    "id": "task_02",
    "name": "py_yaml_indent",
    "language": "python",
    "turns": 7,
    "recoveries": 0,
    "rawEt": 55430.4,
    "guardedEt": 6127.8,
    "etCutPct": 88.95,
    "rawHist": 42040,
    "guardedHist": 3997,
    "rawStall": true,
    "guardedStall": false,
    "rawUsdCached": 0.16749,
    "guardedUsdCached": 0.01958,
    "testCmd": "python3 -m unittest discover -s tests -v",
    "passAt1": true,
    "patchUrl": "https://github.com/monaa-research/monaa-guard/blob/main/benchmarks/closed_loop_15/tasks/task_02/solution.patch"
  },
  {
    "id": "task_03",
    "name": "py_lru_evict",
    "language": "python",
    "turns": 7,
    "recoveries": 1,
    "rawEt": 90600.6,
    "guardedEt": 7966.8,
    "etCutPct": 91.21,
    "rawHist": 69073,
    "guardedHist": 5027,
    "rawStall": true,
    "guardedStall": false,
    "rawUsdCached": 0.27381,
    "guardedUsdCached": 0.02537,
    "testCmd": "python3 -m unittest discover -s tests -v",
    "passAt1": true,
    "patchUrl": "https://github.com/monaa-research/monaa-guard/blob/main/benchmarks/closed_loop_15/tasks/task_03/solution.patch"
  },
  {
    "id": "task_04",
    "name": "py_diff_hunk",
    "language": "python",
    "turns": 7,
    "recoveries": 0,
    "rawEt": 55319.4,
    "guardedEt": 8444.1,
    "etCutPct": 84.74,
    "rawHist": 41887,
    "guardedHist": 5534,
    "rawStall": true,
    "guardedStall": false,
    "rawUsdCached": 0.16723,
    "guardedUsdCached": 0.02661,
    "testCmd": "python3 -m unittest discover -s tests -v",
    "passAt1": true,
    "patchUrl": "https://github.com/monaa-research/monaa-guard/blob/main/benchmarks/closed_loop_15/tasks/task_04/solution.patch"
  },
  {
    "id": "task_05",
    "name": "py_cron_matcher",
    "language": "python",
    "turns": 7,
    "recoveries": 0,
    "rawEt": 53720.8,
    "guardedEt": 6298.3,
    "etCutPct": 88.28,
    "rawHist": 39262,
    "guardedHist": 4073,
    "rawStall": true,
    "guardedStall": false,
    "rawUsdCached": 0.1624,
    "guardedUsdCached": 0.02013,
    "testCmd": "python3 -m unittest discover -s tests -v",
    "passAt1": true,
    "patchUrl": "https://github.com/monaa-research/monaa-guard/blob/main/benchmarks/closed_loop_15/tasks/task_05/solution.patch"
  },
  {
    "id": "task_06",
    "name": "js_jsonc_strip",
    "language": "node",
    "turns": 7,
    "recoveries": 0,
    "rawEt": 105703.7,
    "guardedEt": 8461.4,
    "etCutPct": 92.0,
    "rawHist": 80453,
    "guardedHist": 5574,
    "rawStall": true,
    "guardedStall": false,
    "rawUsdCached": 0.31843,
    "guardedUsdCached": 0.02671,
    "testCmd": "node --test tests/jsonc.test.mjs",
    "passAt1": true,
    "patchUrl": "https://github.com/monaa-research/monaa-guard/blob/main/benchmarks/closed_loop_15/tasks/task_06/solution.patch"
  },
  {
    "id": "task_07",
    "name": "js_http_chunked",
    "language": "node",
    "turns": 7,
    "recoveries": 0,
    "rawEt": 104052.4,
    "guardedEt": 9504.7,
    "etCutPct": 90.87,
    "rawHist": 79493,
    "guardedHist": 6352,
    "rawStall": true,
    "guardedStall": false,
    "rawUsdCached": 0.31349,
    "guardedUsdCached": 0.02985,
    "testCmd": "node --test tests/chunked.test.mjs",
    "passAt1": true,
    "patchUrl": "https://github.com/monaa-research/monaa-guard/blob/main/benchmarks/closed_loop_15/tasks/task_07/solution.patch"
  },
  {
    "id": "task_08",
    "name": "js_semver_range",
    "language": "node",
    "turns": 7,
    "recoveries": 0,
    "rawEt": 104963.8,
    "guardedEt": 9075.6,
    "etCutPct": 91.35,
    "rawHist": 75718,
    "guardedHist": 6092,
    "rawStall": true,
    "guardedStall": false,
    "rawUsdCached": 0.31609,
    "guardedUsdCached": 0.02843,
    "testCmd": "node --test tests/semver.test.mjs",
    "passAt1": true,
    "patchUrl": "https://github.com/monaa-research/monaa-guard/blob/main/benchmarks/closed_loop_15/tasks/task_08/solution.patch"
  },
  {
    "id": "task_09",
    "name": "js_csv_rfc4180",
    "language": "node",
    "turns": 7,
    "recoveries": 1,
    "rawEt": 62134.1,
    "guardedEt": 7279.0,
    "etCutPct": 88.29,
    "rawHist": 46314,
    "guardedHist": 4370,
    "rawStall": true,
    "guardedStall": false,
    "rawUsdCached": 0.18841,
    "guardedUsdCached": 0.0233,
    "testCmd": "node --test tests/csv.test.mjs",
    "passAt1": true,
    "patchUrl": "https://github.com/monaa-research/monaa-guard/blob/main/benchmarks/closed_loop_15/tasks/task_09/solution.patch"
  },
  {
    "id": "task_10",
    "name": "js_ansi_clean",
    "language": "node",
    "turns": 7,
    "recoveries": 0,
    "rawEt": 48768.9,
    "guardedEt": 5972.1,
    "etCutPct": 87.75,
    "rawHist": 36260,
    "guardedHist": 3638,
    "rawStall": true,
    "guardedStall": false,
    "rawUsdCached": 0.14752,
    "guardedUsdCached": 0.01913,
    "testCmd": "node --test tests/ansi.test.mjs",
    "passAt1": true,
    "patchUrl": "https://github.com/monaa-research/monaa-guard/blob/main/benchmarks/closed_loop_15/tasks/task_10/solution.patch"
  },
  {
    "id": "task_11",
    "name": "rs_window_agg",
    "language": "rust",
    "turns": 7,
    "recoveries": 0,
    "rawEt": 45221.3,
    "guardedEt": 6751.3,
    "etCutPct": 85.07,
    "rawHist": 33135,
    "guardedHist": 4210,
    "rawStall": true,
    "guardedStall": false,
    "rawUsdCached": 0.13687,
    "guardedUsdCached": 0.02146,
    "testCmd": "rustc --edition 2021 --test tests/suite.rs -o ./run_tests && ./run_tests",
    "passAt1": true,
    "patchUrl": "https://github.com/monaa-research/monaa-guard/blob/main/benchmarks/closed_loop_15/tasks/task_11/solution.patch"
  },
  {
    "id": "task_12",
    "name": "rs_nat64_cidr",
    "language": "rust",
    "turns": 7,
    "recoveries": 1,
    "rawEt": 64200.5,
    "guardedEt": 10001.9,
    "etCutPct": 84.42,
    "rawHist": 48447,
    "guardedHist": 6136,
    "rawStall": true,
    "guardedStall": false,
    "rawUsdCached": 0.1948,
    "guardedUsdCached": 0.03166,
    "testCmd": "rustc --edition 2021 --test tests/suite.rs -o ./run_tests && ./run_tests",
    "passAt1": true,
    "patchUrl": "https://github.com/monaa-research/monaa-guard/blob/main/benchmarks/closed_loop_15/tasks/task_12/solution.patch"
  },
  {
    "id": "task_13",
    "name": "rs_bm25f_idf",
    "language": "rust",
    "turns": 7,
    "recoveries": 0,
    "rawEt": 25102.3,
    "guardedEt": 6513.8,
    "etCutPct": 74.05,
    "rawHist": 18266,
    "guardedHist": 3909,
    "rawStall": false,
    "guardedStall": false,
    "rawUsdCached": 0.07669,
    "guardedUsdCached": 0.02092,
    "testCmd": "rustc --edition 2021 --test tests/suite.rs -o ./run_tests && ./run_tests",
    "passAt1": true,
    "patchUrl": "https://github.com/monaa-research/monaa-guard/blob/main/benchmarks/closed_loop_15/tasks/task_13/solution.patch"
  },
  {
    "id": "task_14",
    "name": "rs_token_bucket",
    "language": "rust",
    "turns": 7,
    "recoveries": 0,
    "rawEt": 96603.3,
    "guardedEt": 5732.4,
    "etCutPct": 94.07,
    "rawHist": 73026,
    "guardedHist": 3547,
    "rawStall": true,
    "guardedStall": false,
    "rawUsdCached": 0.29104,
    "guardedUsdCached": 0.01842,
    "testCmd": "rustc --edition 2021 --test tests/suite.rs -o ./run_tests && ./run_tests",
    "passAt1": true,
    "patchUrl": "https://github.com/monaa-research/monaa-guard/blob/main/benchmarks/closed_loop_15/tasks/task_14/solution.patch"
  },
  {
    "id": "task_15",
    "name": "rs_path_sandbox",
    "language": "rust",
    "turns": 7,
    "recoveries": 0,
    "rawEt": 53872.3,
    "guardedEt": 5968.9,
    "etCutPct": 88.92,
    "rawHist": 40606,
    "guardedHist": 3559,
    "rawStall": true,
    "guardedStall": false,
    "rawUsdCached": 0.16284,
    "guardedUsdCached": 0.01913,
    "testCmd": "rustc --edition 2021 --test tests/suite.rs -o ./run_tests && ./run_tests",
    "passAt1": true,
    "patchUrl": "https://github.com/monaa-research/monaa-guard/blob/main/benchmarks/closed_loop_15/tasks/task_15/solution.patch"
  }
];

  var HEADS = [
    {
      id: "claude",
      label: "Claude",
      sub: "Anthropic Claude · Sonnet 5.5 / Opus 5.5 / Fable 5.2 · $3.00 / 1M ET",
      ratePer1MEt: 3.0,
      note: "90% prefix cache-read ($0.30/1M) + unthrottled output ($15/1M); exact results.json batch invoice $3.0355 -> $0.3627 · 0 Output Tokens Capped"
    },
    {
      id: "openai",
      label: "OpenAI",
      sub: "OpenAI GPT / Codex · GPT-5.x / 6.x · $2.50 / 1M ET",
      ratePer1MEt: 2.5,
      note: "Preserves prefix KV cache [0..lastToolIdx-1] & shields <272K context pricing cliff · 0 Output Tokens Capped"
    },
    {
      id: "gemini",
      label: "Gemini",
      sub: "Google Gemini · Gemini 3.1 Pro · $2.00 / 1M ET",
      ratePer1MEt: 2.0,
      note: "Keeps history below <200K 2x-surcharge cliff (max guarded 6,771 vs 80,453 raw tok) · 0 Output Tokens Capped"
    },
    {
      id: "deepseek",
      label: "DeepSeek",
      sub: "DeepSeek · DeepSeek V4.1 Flash / V4 Pro · $0.27 / 1M ET",
      ratePer1MEt: 0.27,
      note: "$0.003–$0.022/1M cache-hit stability vs ~50x cache-miss penalty when raw lockfile bloat thrashes KV cache"
    }
  ];

  var FILTERS = [
    { id: "all", label: "All 15" },
    { id: "python", label: "Python 5" },
    { id: "node", label: "Node.js 5" },
    { id: "rust", label: "Rust 5" }
  ];

  function fmtNum(v, decimals) {
    return Number(v).toLocaleString("en-US", {
      minimumFractionDigits: decimals || 0,
      maximumFractionDigits: decimals || 0
    });
  }

  function fmtUsd(v) {
    return "$" + (v < 0.01 ? v.toFixed(4) : v < 1 ? v.toFixed(3) : v.toFixed(2));
  }

  function fmtInr(usd) {
    var inr = usd * INR_PER_USD;
    return "₹" + (inr < 1 ? inr.toFixed(2) : inr < 10 ? inr.toFixed(2) : inr.toFixed(1));
  }

  function esc(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function mountExplorer(container) {
    if (!container || container.dataset.pteMounted === "1") return;
    container.dataset.pteMounted = "1";

    var activeHeadId = "claude";
    var activeLang = "all";

    function render() {
      var head = HEADS[0];
      for (var i = 0; i < HEADS.length; i++) {
        if (HEADS[i].id === activeHeadId) head = HEADS[i];
      }

      var filtered = [];
      for (var j = 0; j < TASKS.length; j++) {
        if (activeLang === "all" || TASKS[j].language === activeLang) {
          filtered.push(TASKS[j]);
        }
      }

      var rawEtSum = 0;
      var guardEtSum = 0;
      var rawStalls = 0;
      var guardStalls = 0;
      var recoveries = 0;
      var turnsSum = 0;
      var rawUsdSum = 0;
      var guardUsdSum = 0;

      for (var k = 0; k < filtered.length; k++) {
        var t = filtered[k];
        rawEtSum += t.rawEt;
        guardEtSum += t.guardedEt;
        if (t.rawStall) rawStalls++;
        if (t.guardedStall) guardStalls++;
        recoveries += t.recoveries;
        turnsSum += t.turns;
        if (head.id === "claude") {
          rawUsdSum += t.rawUsdCached;
          guardUsdSum += t.guardedUsdCached;
        } else {
          rawUsdSum += (t.rawEt * head.ratePer1MEt) / 1000000;
          guardUsdSum += (t.guardedEt * head.ratePer1MEt) / 1000000;
        }
      }

      var count = filtered.length || 1;
      var avgRawUsd = rawUsdSum / count;
      var avgGuardUsd = guardUsdSum / count;
      var cutPct = rawEtSum > 0 ? ((rawEtSum - guardEtSum) / rawEtSum) * 100 : 0;
      var recRate = turnsSum > 0 ? (recoveries / turnsSum) * 100 : 0;

      var headBtns = HEADS.map(function (h) {
        return '<button type="button" class="pte-head-btn" role="tab" data-pte-head="' + h.id + '" aria-selected="' + (h.id === head.id ? "true" : "false") + '">' + esc(h.label) + "</button>";
      }).join("");

      var filterBtns = FILTERS.map(function (f) {
        return '<button type="button" class="pte-filter-btn" data-pte-lang="' + f.id + '" aria-pressed="' + (f.id === activeLang ? "true" : "false") + '">' + esc(f.label) + "</button>";
      }).join("");

      var rowsHtml = filtered.map(function (t) {
        var rUsd = head.id === "claude" ? t.rawUsdCached : (t.rawEt * head.ratePer1MEt) / 1000000;
        var gUsd = head.id === "claude" ? t.guardedUsdCached : (t.guardedEt * head.ratePer1MEt) / 1000000;
        var stallBadge = t.rawStall
          ? '<span class="pte-badge-stall">1 → 0 cleared</span>'
          : '<span class="pte-badge-ok">0 / 0 &lt;32K</span>';
        return [
          "<tr>",
          '  <td><strong>' + esc(t.id) + "</strong> · " + esc(t.name) + '<div style="font-size:10px;color:#4A4945;margin-top:2px">' + esc(t.testCmd) + "</div></td>",
          '  <td><span class="pte-lang-pill">' + esc(t.language) + "</span></td>",
          "  <td>" + t.turns + " · " + t.recoveries + " rec</td>",
          "  <td>" + fmtNum(t.rawEt, 1) + " → <strong>" + fmtNum(t.guardedEt, 1) + '</strong> <span style="color:#065F46">(-' + t.etCutPct.toFixed(1) + "%)</span></td>",
          "  <td>" + fmtUsd(rUsd) + " → <strong>" + fmtUsd(gUsd) + '</strong><div style="font-size:10px;color:#4A4945">' + fmtInr(rUsd) + " → " + fmtInr(gUsd) + "</div></td>",
          "  <td>" + stallBadge + "</td>",
          '  <td><span class="pte-badge-ok">' + (t.passAt1 ? "pass@1 ✓" : "fail") + '</span> · <a class="pte-patch-link" href="' + esc(t.patchUrl) + '" target="_blank" rel="noopener noreferrer">solution.patch ↗</a></td>',
          "</tr>"
        ].join("\n");
      }).join("\n");

      container.innerHTML = [
        '<div class="pte-shell">',
        '  <div class="pte-head">',
        "    <div>",
        '      <div class="pte-eyebrow">Closed-Loop 15-Task Paired Unit-Test Explorer · Tier 3 Verification</div>',
        '      <h3 class="pte-title">Frontier "Cost Per Solved Task" Across 4 AI Model Heads (' + filtered.length + "/" + filtered.length + " pass@1)</h3>",
        '      <p class="pte-sub">Every task below fails held-out tests before patch and passes <code>100%</code> after replay through <code>monaa-guard mcp</code> with <strong>0 Output Tokens Capped</strong> (<code>ET = 1.0*I_new + 0.1*C_prefix + 4.0*O_unthrottled</code>).</p>',
        "    </div>",
        "  </div>",
        '  <div class="pte-controls-row">',
        '    <div class="pte-tab-group" role="tablist" aria-label="Frontier model cost heads">' + headBtns + "</div>",
        '    <div class="pte-filter-group" role="group" aria-label="Filter by repository language">' + filterBtns + "</div>",
        "  </div>",
        '  <div class="pte-provider-banner">',
        "    <strong>" + esc(head.sub) + "</strong>",
        "    <span>" + esc(head.note) + "</span>",
        "  </div>",
        '  <div class="pte-kpis">',
        '    <div class="pte-kpi"><div class="pte-kpi-label">Avg Cost / Solved Task</div><div class="pte-kpi-val">' + fmtUsd(avgRawUsd) + " → " + fmtUsd(avgGuardUsd) + '</div><div class="pte-kpi-sub">' + fmtInr(avgRawUsd) + " → " + fmtInr(avgGuardUsd) + " (₹" + INR_PER_USD + "/$)</div></div>",
        '    <div class="pte-kpi"><div class="pte-kpi-label">Effective Tokens (' + filtered.length + ' Tasks)</div><div class="pte-kpi-val">-' + cutPct.toFixed(1) + '% ET</div><div class="pte-kpi-sub">' + fmtNum(rawEtSum, 1) + " → " + fmtNum(guardEtSum, 1) + " ET</div></div>",
        '    <div class="pte-kpi"><div class="pte-kpi-label">Batch Invoice (' + filtered.length + ' Tasks)</div><div class="pte-kpi-val">' + fmtUsd(rawUsdSum) + " → " + fmtUsd(guardUsdSum) + '</div><div class="pte-kpi-sub">' + fmtInr(rawUsdSum) + " → " + fmtInr(guardUsdSum) + " · 0 Output Tokens Capped</div></div>",
        '    <div class="pte-kpi"><div class="pte-kpi-label">32K /compact Stalls</div><div class="pte-kpi-val">' + rawStalls + "/" + filtered.length + " → " + guardStalls + "/" + filtered.length + '</div><div class="pte-kpi-sub">' + filtered.length + "/" + filtered.length + " pass@1 · " + recRate.toFixed(2) + "% recovery (" + recoveries + "/" + turnsSum + ")</div></div>",
        "  </div>",
        '  <div class="pte-table-wrap">',
        '    <table class="pte-table">',
        "      <thead>",
        "        <tr><th>Task &amp; Test Suite</th><th>Lang</th><th>Turns / Rec</th><th>Effective Tokens (ET)</th><th>Cost / Solved Task</th><th>32K Stall</th><th>Outcome &amp; Patch</th></tr>",
        "      </thead>",
        "      <tbody>",
        rowsHtml,
        "      </tbody>",
        "    </table>",
        "  </div>",
        '  <div class="pte-footer-note">',
        '    <span>Source: <a href="https://github.com/monaa-research/monaa-guard/blob/main/benchmarks/closed_loop_15/results.json" target="_blank" rel="noopener noreferrer">benchmarks/closed_loop_15/results.json</a> · ' + SUMMARY.tasks_total + "/" + SUMMARY.tasks_total + ' pass@1 · 15/15 isolated Py/Node/Rust worktrees</span>',
        '    <a href="https://github.com/monaa-research/monaa-guard/blob/main/benchmarks/closed_loop_15/REPORT.md" target="_blank" rel="noopener noreferrer">Read Full Closed-Loop Report →</a>',
        "  </div>",
        "</div>"
      ].join("\n");

      container.querySelectorAll("[data-pte-head]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          activeHeadId = btn.getAttribute("data-pte-head") || "claude";
          render();
        });
      });

      container.querySelectorAll("[data-pte-lang]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          activeLang = btn.getAttribute("data-pte-lang") || "all";
          render();
        });
      });
    }

    render();
  }

  function mountAll() {
    var nodes = document.querySelectorAll("#homePerTaskMount, #workbenchPerTaskMount, .monaa-per-task-mount");
    for (var i = 0; i < nodes.length; i++) {
      mountExplorer(nodes[i]);
    }
  }

  window.MonaaPerTaskExplorer = {
    SUMMARY: SUMMARY,
    TASKS: TASKS,
    HEADS: HEADS,
    mountAll: mountAll
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountAll);
  } else {
    mountAll();
  }
})();
