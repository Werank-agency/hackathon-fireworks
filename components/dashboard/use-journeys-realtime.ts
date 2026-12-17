"use client";

import { useEffect, useRef } from "react";
import {
  journeyRecordToSummary,
  type JourneyRecordLike,
} from "@/lib/journey-record";
import type { JourneySummary } from "@/lib/journey-types";

/**
 * Subscribes to the PocketBase `journeys` collection over SSE and forwards
 * create/update/delete events for the signed-in user.
 *
 * The PocketBase token lives in an httpOnly cookie, so the browser cannot open
 * the realtime socket directly. Instead we connect to our own `/api/realtime`
 * SSE proxy which authenticates with the cookie, filters events to the user and
 * forwards record changes. Reconnects with backoff if the connection drops.
 */
export function useJourneysRealtime({
  enabled,
  onEvent,
}: {
  enabled: boolean;
  onEvent: (event: {
    action: "create" | "update" | "delete";
    journey: JourneySummary;
  }) => void;
}) {
  const onEventRef = useRef(onEvent);
  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    if (typeof EventSource === "undefined") return;

    let source: EventSource | null = null;
    let closed = false;
    let attempt = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closed) return;
      source = new EventSource("/api/realtime");

      source.addEventListener("journey", (event) => {
        attempt = 0;
        try {
          const payload = JSON.parse((event as MessageEvent).data) as {
            action?: string;
            record?: JourneyRecordLike;
          };
          if (
            !payload.record ||
            (payload.action !== "create" &&
              payload.action !== "update" &&
              payload.action !== "delete")
          ) {
            return;
          }
          onEventRef.current({
            action: payload.action,
            journey: journeyRecordToSummary(payload.record),
          });
        } catch {
          // Ignore malformed events.
        }
      });

      source.addEventListener("ready", () => {
        attempt = 0;
      });

      source.onerror = () => {
        source?.close();
        source = null;
        if (closed) return;
        attempt += 1;
        const delay = Math.min(8000, 500 * 2 ** Math.min(attempt, 4));
        reconnectTimer = setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      source?.close();
    };
  }, [enabled]);
}
