import { connect } from "cloudflare:sockets";

/**
 * WebSocket -> TCP tunnel for Cloudflare Workers.
 *
 * Deploy with secrets/vars:
 *   TUNNEL_KEY      required. Shared secret. Clients pass ?key=... or
 *                   Authorization: Bearer <key>.
 *   DST_ALLOWLIST   optional. Comma separated host suffixes, e.g.
 *                   "example.com,cdn.example.net". Empty means any host.
 *   ALLOWED_PORTS   optional. Comma separated ports. Default "443".
 *
 * The worker refuses to start serving without TUNNEL_KEY, so a forgotten env
 * var cannot turn your account into an open relay.
 */

const DEFAULT_PORTS = [443];
const MAX_MESSAGE_BYTES = 256 * 1024;
const CONNECT_TIMEOUT_MS = 15000;

function json(status, body) {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function parseList(value) {
  return String(value || "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

function parsePorts(value) {
  const list = parseList(value);
  if (list.length === 0) {
    return DEFAULT_PORTS;
  }
  const ports = [];
  for (const entry of list) {
    const port = Number(entry);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error("invalid port in ALLOWED_PORTS: " + entry);
    }
    ports.push(port);
  }
  return ports;
}

function hostAllowed(host, allowlist) {
  if (allowlist.length === 0) {
    return true;
  }
  return allowlist.some((entry) => host === entry || host.endsWith("." + entry));
}

function validHost(host) {
  if (!host || host.length > 253) {
    return false;
  }
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i.test(host);
}

function requestKey(request, url) {
  const header = request.headers.get("Authorization") || "";
  if (header.toLowerCase().startsWith("bearer ")) {
    return header.slice(7).trim();
  }
  return url.searchParams.get("key") || "";
}

async function toBytes(data) {
  if (data instanceof ArrayBuffer) {
    return new Uint8Array(data);
  }
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  if (typeof data === "string") {
    return new TextEncoder().encode(data);
  }
  if (data && typeof data.arrayBuffer === "function") {
    return new Uint8Array(await data.arrayBuffer());
  }
  return new Uint8Array(0);
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms)),
  ]);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname !== "/apiws") {
      return json(404, { error: "not_found", hint: "connect to /apiws over websocket" });
    }

    if ((request.headers.get("Upgrade") || "").toLowerCase() !== "websocket") {
      return json(426, { error: "upgrade_required" });
    }

    const expectedKey = (env && env.TUNNEL_KEY) || "";
    if (!expectedKey) {
      return json(503, { error: "worker_not_configured", detail: "TUNNEL_KEY is not set" });
    }

    if (!safeEqual(requestKey(request, url), expectedKey)) {
      return json(403, { error: "forbidden" });
    }

    const dst = (url.searchParams.get("dst") || "").trim().toLowerCase();
    if (!validHost(dst)) {
      return json(400, { error: "bad_dst" });
    }

    let allowlist;
    let ports;
    try {
      allowlist = parseList(env.DST_ALLOWLIST);
      ports = parsePorts(env.ALLOWED_PORTS);
    } catch (err) {
      return json(500, { error: "worker_misconfigured", detail: String(err.message || err) });
    }

    if (!hostAllowed(dst, allowlist)) {
      return json(403, { error: "dst_not_allowed" });
    }

    const portRaw = url.searchParams.get("port");
    const port = portRaw === null ? ports[0] : Number(portRaw);
    if (!Number.isInteger(port) || !ports.includes(port)) {
      return json(400, { error: "port_not_allowed", allowed: ports });
    }

    let socket;
    try {
      socket = connect({ hostname: dst, port });
    } catch (err) {
      return json(502, { error: "connect_failed", detail: String(err.message || err) });
    }

    try {
      await withTimeout(socket.opened, CONNECT_TIMEOUT_MS);
    } catch {
      try {
        socket.close();
      } catch {}
      return json(504, { error: "connect_timeout" });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();

    const tcpReader = socket.readable.getReader();
    const tcpWriter = socket.writable.getWriter();
    let closed = false;

    const close = (code, reason) => {
      if (closed) {
        return;
      }
      closed = true;
      try {
        server.close(code, reason);
      } catch {}
      try {
        socket.close();
      } catch {}
    };

    server.addEventListener("message", async (event) => {
      if (closed) {
        return;
      }
      try {
        const bytes = await toBytes(event.data);
        if (bytes.byteLength === 0) {
          return;
        }
        if (bytes.byteLength > MAX_MESSAGE_BYTES) {
          close(1009, "message too large");
          return;
        }
        await tcpWriter.write(bytes);
      } catch {
        close(1011, "tcp write failed");
      }
    });

    server.addEventListener("close", () => close(1000, "client closed"));
    server.addEventListener("error", () => close(1011, "websocket error"));

    (async () => {
      try {
        while (!closed) {
          const { value, done } = await tcpReader.read();
          if (done) {
            break;
          }
          if (value && value.byteLength > 0) {
            server.send(value);
          }
        }
      } catch {
      } finally {
        try {
          tcpReader.releaseLock();
        } catch {}
        close(1000, "tcp closed");
      }
    })();

    socket.closed
      .catch(() => {})
      .finally(() => close(1000, "socket closed"));

    return new Response(null, { status: 101, webSocket: client });
  },
};
