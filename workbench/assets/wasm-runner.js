(function () {
  "use strict";

  var WASM_URL = "/workbench/assets/monaa_guard_wasm.wasm";
  var MAGIC = [0x4d4f4e41, 0x41475753, 0x56303332, 0xcafef00d];
  var OP_COMPACT = 1;
  var OP_CHECK_SAFETY = 2;
  var OP_RESERVE_INPUT = 3;

  var enginePromise = null;
  var engineReady = false;
  var encoder = new TextEncoder();
  var decoder = new TextDecoder();

  function loadEngine() {
    if (enginePromise) return enginePromise;
    enginePromise = (async function () {
      if (typeof WebAssembly !== "object") {
        throw new Error("WebAssembly runtime is unavailable in this browser.");
      }
      var resp = await fetch(WASM_URL, { credentials: "same-origin" });
      if (!resp.ok) {
        throw new Error("Failed to fetch WASM binary (" + resp.status + ").");
      }
      var rawBytes = await resp.arrayBuffer();
      var instantiated = await WebAssembly.instantiate(rawBytes, {});
      var instance = instantiated.instance || instantiated;
      var exports = instance && instance.exports;
      if (!exports || typeof exports.main !== "function" || !exports.memory) {
        throw new Error("Invalid monaa_guard_wasm.wasm exports.");
      }

      exports.main(0, 0);
      var initView = new Uint32Array(exports.memory.buffer);
      var headerWordOffset = -1;
      for (var i = 0; i + 10 <= initView.length; i++) {
        if (
          initView[i] === MAGIC[0] &&
          initView[i + 1] === MAGIC[1] &&
          initView[i + 2] === MAGIC[2] &&
          initView[i + 3] === MAGIC[3]
        ) {
          headerWordOffset = i;
          break;
        }
      }
      if (headerWordOffset < 0) {
        throw new Error("Failed to locate safe WASM arena header in linear memory.");
      }

      function invokeArena(op, payloadText) {
        var encoded = encoder.encode(String(payloadText == null ? "" : payloadText));
        var u32 = new Uint32Array(exports.memory.buffer);
        var curCap = u32[headerWordOffset + 8];
        if (encoded.length > curCap) {
          u32[headerWordOffset + 5] = encoded.length;
          u32[headerWordOffset + 4] = OP_RESERVE_INPUT;
          exports.main(0, 0);
          u32 = new Uint32Array(exports.memory.buffer);
        }
        var inPtr = u32[headerWordOffset + 7];
        var maxCap = u32[headerWordOffset + 8];
        var writeLen = Math.min(encoded.length, maxCap);
        new Uint8Array(exports.memory.buffer, inPtr, writeLen).set(
          encoded.subarray(0, writeLen)
        );
        u32[headerWordOffset + 5] = writeLen;
        u32[headerWordOffset + 4] = op;
        exports.main(0, 0);

        var after = new Uint32Array(exports.memory.buffer);
        var outPtr = after[headerWordOffset + 9];
        var outLen = after[headerWordOffset + 6];
        if (outLen === 0) return "";
        return decoder.decode(new Uint8Array(exports.memory.buffer, outPtr, outLen));
      }

      engineReady = true;
      return {
        rawCompact: function (text) {
          return invokeArena(OP_COMPACT, text);
        },
        rawCheckSafety: function (command, toolName) {
          return invokeArena(
            OP_CHECK_SAFETY,
            JSON.stringify({
              tool_name: String(toolName || "bash"),
              command: String(command == null ? "" : command),
            })
          );
        },
      };
    })();
    return enginePromise;
  }

  function estimateTokens(text) {
    var len = encoder.encode(String(text || "")).length;
    return len === 0 ? 0 : Math.max(1, Math.round(len / 4.43));
  }

  function extractMatchedSpan(cmdText, allowed) {
    if (allowed) return "";
    var s = String(cmdText || "");
    var candidates = [".env", "rm -rf", "rm -fr", "169.254.169.254", "/etc/passwd", "/etc/shadow", "~/.ssh", "id_rsa"];
    for (var i = 0; i < candidates.length; i++) {
      if (s.toLowerCase().indexOf(candidates[i]) !== -1) return candidates[i];
    }
    return "";
  }

  async function compactPayload(text) {
    var engine = await loadEngine();
    var raw = String(text == null ? "" : text);
    var t0 = performance.now();
    var compacted = engine.rawCompact(raw);
    var elapsedMs = performance.now() - t0;
    var engineUs = Math.max(1, Math.round(elapsedMs * 1000));

    var originalBytes = encoder.encode(raw).length;
    var compactedBytes = encoder.encode(compacted).length;
    var bytesSaved = Math.max(0, originalBytes - compactedBytes);
    var rawTok = estimateTokens(raw);
    var compTok = estimateTokens(compacted);
    var tokensSaved = Math.max(0, rawTok - compTok);
    var ratio = originalBytes > 0 ? Number((bytesSaved / originalBytes).toFixed(4)) : 0;

    var stripped = 0;
    var foldMatches = compacted.match(/\[compacted\s+(\d+)/g) || [];
    for (var i = 0; i < foldMatches.length; i++) {
      var n = parseInt(foldMatches[i].replace(/[^\d]/g, ""), 10);
      if (Number.isFinite(n)) stripped += n;
    }
    var anchors = (compacted.match(/(?:error\[|warning:|-->|diff --git|@@ )/g) || []).length;

    var structured = {
      raw_bytes: originalBytes,
      original_bytes: originalBytes,
      compacted_bytes: compactedBytes,
      saved_bytes: bytesSaved,
      bytes_saved: bytesSaved,
      tokens_saved: tokensSaved,
      bloat_lines_stripped: stripped,
      compression_ratio: ratio,
      loop_echoes_collapsed: 0,
      preserved_anchors_count: anchors,
      engine_us: engineUs,
    };

    return {
      text: compacted,
      structured: structured,
      isError: false,
      serverVersion: "0.3.3-wasm",
      envelope: {
        endpointKey: "wasm",
        endpointUrl: "local://monaa_guard_wasm.wasm",
        httpStatus: 0,
        roundTripMs: 0,
        edgeTarget: "browser-wasm (0 B net)",
        protocolHeader: "MCP 2025-11-25",
        request: { mode: "wasm", op: "compactPayload", original_bytes: originalBytes },
        response: { mode: "wasm", structuredContent: structured },
      },
    };
  }

  async function checkSafety(command, pathArg, toolName) {
    var engine = await loadEngine();
    var cmd = String(command == null ? "" : command);
    var pth = String(pathArg == null ? "" : pathArg).trim();
    var tool = String(toolName == null || !String(toolName).trim() ? "bash" : toolName).trim();
    var evalInput = pth && cmd.toLowerCase().indexOf(pth.toLowerCase()) === -1 ? (cmd + " " + pth).trim() : cmd;

    var t0 = performance.now();
    var jsonOut = engine.rawCheckSafety(evalInput, tool);
    var elapsedMs = performance.now() - t0;
    var engineUs = Math.max(1, Math.round(elapsedMs * 1000));

    var parsed;
    try {
      parsed = JSON.parse(jsonOut);
    } catch (err) {
      parsed = {
        allowed: false,
        code: -32022,
        rule_id: "WASM-PARSE-ERROR",
        reason: String(err && err.message ? err.message : err),
      };
    }

    var allowed = Boolean(parsed.allowed);
    var rpcCode = typeof parsed.code === "number" ? parsed.code : allowed ? 0 : -32022;
    var ruleId = String(parsed.rule_id || (allowed ? "NONE" : "WIRE-BLOCKED"));
    var matchedSpan = extractMatchedSpan(evalInput, allowed);
    var reason = String(
      parsed.reason ||
        (allowed
          ? "Passed local #![forbid(unsafe_code)] .wasm wire safety checks."
          : "Blocked by local #![forbid(unsafe_code)] .wasm policy.")
    );
    var remediation = allowed
      ? "No remediation required."
      : "Remove secret path or destructive command target before retrying.";

    var structured = {
      allowed: allowed,
      decision: allowed ? "ALLOW" : "BLOCK",
      verdict: allowed ? "ALLOW" : "BLOCK",
      rpc_code: rpcCode,
      rule_id: ruleId,
      matched_span: matchedSpan,
      reason: reason,
      remediation: remediation,
      latency_us: engineUs,
      tool_name: tool,
    };

    return {
      text: reason,
      structured: structured,
      isError: false,
      serverVersion: "0.3.3-wasm",
      envelope: {
        endpointKey: "wasm",
        endpointUrl: "local://monaa_guard_wasm.wasm",
        httpStatus: 0,
        roundTripMs: 0,
        edgeTarget: "browser-wasm (0 B net)",
        protocolHeader: "MCP 2025-11-25",
        request: { mode: "wasm", op: "checkSafety", command: cmd, path: pth, tool_name: tool },
        response: { mode: "wasm", structuredContent: structured },
      },
    };
  }

  window.MonaaWasmRunner = {
    preload: loadEngine,
    isReady: function () {
      return engineReady;
    },
    compactPayload: compactPayload,
    checkSafety: checkSafety,
  };
})();
