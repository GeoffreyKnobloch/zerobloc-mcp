// ============================================================================
// ZeroBloc MCP by NEANT TV — Zero-Dependency MCP Stdio Transport (JSON-RPC 2.0)
//   Supports MCP 2024-11-05, 2025-03-26, 2025-06-18, 2025-11-25.
//   Supports Tools (with native multimodal inline image blocks!), Resources,
//   and Prompts. Strict stdout purity: all logs route exclusively to stderr.
// ============================================================================
import readline from "node:readline";

const SUPPORTED_PROTOCOL_VERSIONS = new Set([
  "2024-11-05",
  "2025-03-26",
  "2025-06-18",
  "2025-11-25"
]);

export function logStderr(tag, ...parts) {
  try {
    const line = parts.map((p) => (typeof p === "string" ? p : JSON.stringify(p))).join(" ");
    process.stderr.write(`[${tag}] ${line}\n`);
  } catch { /* ignore */ }
}

export function createStdioMcpServer({
  name,
  version = "1.1.0",
  instructions = "",
  tools = [],
  resources = [],
  prompts = []
}) {
  const toolMap = new Map();
  for (const t of tools) {
    if (!t || !t.name || typeof t.handler !== "function") {
      throw new Error(`Invalid MCP tool definition: ${t?.name || "(unnamed)"}`);
    }
    toolMap.set(t.name, t);
  }
  const resourceMap = new Map();
  for (const r of resources) {
    if (r?.uri) resourceMap.set(r.uri, r);
  }
  const promptMap = new Map();
  for (const p of prompts) {
    if (p?.name) promptMap.set(p.name, p);
  }

  function send(msg) {
    try {
      process.stdout.write(`${JSON.stringify(msg)}\n`);
    } catch (err) {
      logStderr(name, "stdout write failed:", err?.message || String(err));
    }
  }

  async function handleMessage(msg) {
    if (!msg || typeof msg !== "object") return null;
    const hasId = Object.prototype.hasOwnProperty.call(msg, "id") && msg.id !== null && msg.id !== undefined;
    if (!hasId) return null;

    const id = msg.id;
    const method = String(msg.method || "");

    try {
      if (method === "initialize") {
        const reqVer = String(msg.params?.protocolVersion || "");
        const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.has(reqVer) ? reqVer : "2025-03-26";
        const result = {
          protocolVersion,
          capabilities: {
            tools: { listChanged: false },
            resources: { subscribe: false, listChanged: false },
            prompts: { listChanged: false }
          },
          serverInfo: { name, version }
        };
        if (instructions) result.instructions = instructions;
        return { jsonrpc: "2.0", id, result };
      }

      if (method === "ping") return { jsonrpc: "2.0", id, result: {} };

      if (method === "tools/list") {
        return {
          jsonrpc: "2.0",
          id,
          result: {
            tools: Array.from(toolMap.values()).map((t) => {
              const def = {
                name: t.name,
                description: t.description,
                inputSchema: t.inputSchema || { type: "object", properties: {} }
              };
              if (t.annotations) def.annotations = t.annotations;
              return def;
            })
          }
        };
      }

      if (method === "resources/list") {
        return {
          jsonrpc: "2.0",
          id,
          result: {
            resources: Array.from(resourceMap.values()).map((r) => ({
              uri: r.uri,
              name: r.name,
              description: r.description,
              mimeType: r.mimeType || "text/markdown"
            }))
          }
        };
      }

      if (method === "resources/read") {
        const uri = String(msg.params?.uri || "");
        const r = resourceMap.get(uri);
        if (!r) {
          return { jsonrpc: "2.0", id, error: { code: -32002, message: `Resource not found: ${uri}` } };
        }
        const text = typeof r.read === "function" ? await r.read() : String(r.text || "");
        return {
          jsonrpc: "2.0",
          id,
          result: {
            contents: [{ uri: r.uri, mimeType: r.mimeType || "text/markdown", text }]
          }
        };
      }

      if (method === "prompts/list") {
        return {
          jsonrpc: "2.0",
          id,
          result: {
            prompts: Array.from(promptMap.values()).map((p) => ({
              name: p.name,
              description: p.description,
              arguments: Array.isArray(p.arguments) ? p.arguments : []
            }))
          }
        };
      }

      if (method === "prompts/get") {
        const pName = String(msg.params?.name || "");
        const p = promptMap.get(pName);
        if (!p) {
          return { jsonrpc: "2.0", id, error: { code: -32602, message: `Unknown prompt: ${pName}` } };
        }
        const args = msg.params?.arguments && typeof msg.params.arguments === "object" ? msg.params.arguments : {};
        const built = await p.render(args);
        return { jsonrpc: "2.0", id, result: built };
      }

      if (method === "tools/call") {
        const toolName = String(msg.params?.name || "");
        const args = msg.params?.arguments && typeof msg.params.arguments === "object" ? msg.params.arguments : {};
        const tool = toolMap.get(toolName);
        if (!tool) {
          return { jsonrpc: "2.0", id, error: { code: -32602, message: `Unknown tool: ${toolName}` } };
        }
        try {
          const out = await tool.handler(args);
          const content = [];
          if (out && typeof out === "object" && Array.isArray(out._inlineImages)) {
            const { _inlineImages, ...cleanData } = out;
            content.push({ type: "text", text: JSON.stringify(cleanData, null, 2) });
            for (const img of _inlineImages) {
              if (img?.data && img?.mimeType) {
                content.push({ type: "image", data: img.data, mimeType: img.mimeType });
              }
            }
          } else {
            const payload = typeof out === "string" ? out : JSON.stringify(out, null, 2);
            content.push({ type: "text", text: payload });
          }
          return {
            jsonrpc: "2.0",
            id,
            result: {
              content,
              isError: Boolean(out && typeof out === "object" && out.ok === false && out.error)
            }
          };
        } catch (err) {
          return {
            jsonrpc: "2.0",
            id,
            result: {
              content: [{
                type: "text",
                text: JSON.stringify({ ok: false, code: err?.code || "TOOL_ERROR", error: err?.message || String(err) }, null, 2)
              }],
              isError: true
            }
          };
        }
      }

      return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
    } catch (err) {
      return { jsonrpc: "2.0", id, error: { code: -32603, message: err?.message || "Internal server error" } };
    }
  }

  function start() {
    console.log = (...args) => logStderr(name, ...args);
    console.info = (...args) => logStderr(name, ...args);
    console.warn = (...args) => logStderr(name, ...args);

    const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
    rl.on("line", async (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      let parsed;
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
        return;
      }
      const resp = await handleMessage(parsed);
      if (resp) send(resp);
    });
    logStderr(name, `ready (v${version}, ${toolMap.size} tools, ${resourceMap.size} resources, ${promptMap.size} prompts)`);
  }

  return { handleMessage, start };
}
