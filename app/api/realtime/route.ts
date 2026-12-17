import { NextRequest } from "next/server";
import { getAuthToken, getCurrentUser, getPocketBaseUrl } from "@/lib/auth";

export const maxDuration = 300;

const encoder = new TextEncoder();

function sseEvent(event: string, data: unknown) {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

/**
 * Authenticated SSE proxy for PocketBase realtime.
 *
 * Opens a PocketBase realtime connection with the user's httpOnly cookie token,
 * subscribes to `journeys/*`, and forwards only the current user's records to
 * the browser as `journey` events.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  const token = await getAuthToken();
  if (!user || !token) {
    return new Response("Unauthorized", { status: 401 });
  }

  const base = getPocketBaseUrl().replace(/\/$/, "");
  const abortController = new AbortController();
  let upstreamReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  let pbAbort: AbortController | null = null;

  const cleanup = () => {
    abortController.abort();
    pbAbort?.abort();
    upstreamReader?.cancel().catch(() => {});
  };
  request.signal.addEventListener("abort", cleanup);

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(sseEvent(event, data));
        } catch {
          closed = true;
        }
      };
      const close = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // Already closed.
        }
        cleanup();
      };
      abortController.signal.addEventListener("abort", close);

      // Open the PocketBase realtime event stream.
      pbAbort = new AbortController();
      let upstream: Response;
      try {
        upstream = await fetch(`${base}/api/realtime`, {
          headers: { Accept: "text/event-stream" },
          signal: pbAbort.signal,
          cache: "no-store",
        });
      } catch {
        send("error", { message: "Could not reach realtime" });
        close();
        return;
      }
      if (!upstream.ok || !upstream.body) {
        send("error", { message: "Realtime unavailable" });
        close();
        return;
      }

      upstreamReader = upstream.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let subscribed = false;

      const subscribe = async (clientId: string) => {
        try {
          const res = await fetch(`${base}/api/realtime`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: token,
            },
            body: JSON.stringify({
              clientId,
              subscriptions: ["journeys/*"],
            }),
            signal: pbAbort?.signal,
            cache: "no-store",
          });
          subscribed = res.ok;
        } catch {
          subscribed = false;
        }
      };

      try {
        while (!closed) {
          const { value, done } = await upstreamReader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let boundary = buffer.search(/\r?\n\r?\n/);
          while (boundary >= 0) {
            const raw = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + (buffer[boundary] === "\r" ? 4 : 2));
            boundary = buffer.search(/\r?\n\r?\n/);

            let eventName = "message";
            let data = "";
            let id = "";
            for (const line of raw.split(/\r?\n/)) {
              if (line.startsWith("event:")) eventName = line.slice(6).trim();
              else if (line.startsWith("data:")) data += line.slice(5).trim();
              else if (line.startsWith("id:")) id = line.slice(3).trim();
            }
            if (!eventName && !data) continue;

            if (eventName === "PB_CONNECT") {
              const clientId = id || (() => {
                try {
                  return (JSON.parse(data) as { clientId?: string }).clientId ?? "";
                } catch {
                  return "";
                }
              })();
              if (clientId) {
                await subscribe(clientId);
                send("ready", { subscribed });
              }
              continue;
            }

            if (eventName === "PB_SSE_RECONNECT") {
              subscribed = false;
              continue;
            }

            if (eventName === "journeys/*") {
              try {
                const parsed = JSON.parse(data) as {
                  action?: string;
                  record?: { user?: string; id?: string };
                };
                if (parsed.record?.user === user.id) {
                  send("journey", parsed);
                }
              } catch {
                // Ignore malformed payloads.
              }
            }
          }
        }
      } catch {
        // Upstream closed or aborted.
      }

      close();
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
