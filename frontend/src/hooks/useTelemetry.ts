import { useEffect, useRef, useState, useCallback } from 'react';
import { TelemetryPacket, ConnectionStatus } from '../types';
import { RingBuffer } from '../lib/ringBuffer';

const WS_URL      = 'ws://localhost:8080';
const HISTORY_CAP = 1800; // 60s @ 30Hz
const STALE_MS    = 3000; // declare stale after 3s without a packet

export interface TelemetryState {
  latest:  TelemetryPacket | null;
  history: TelemetryPacket[];
  status:  ConnectionStatus;
}

export function useTelemetry(): TelemetryState {
  const [latest, setLatest]   = useState<TelemetryPacket | null>(null);
  const [status, setStatus]   = useState<ConnectionStatus>('connecting');
  // history lives in a ref to avoid O(n) re-renders on every 30Hz packet.
  // Components that need chart data read it via a version counter.
  const historyRef = useRef(new RingBuffer<TelemetryPacket>(HISTORY_CAP));
  const [historyVersion, setHistoryVersion] = useState(0);

  const wsRef         = useRef<WebSocket | null>(null);
  const attemptRef    = useRef(0);
  const reconnTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const staleTimerRef  = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastPacketRef  = useRef<number>(0);

  const scheduleReconnect = useCallback(() => {
    if (reconnTimerRef.current) return;
    const delay = Math.min(500 * Math.pow(2, attemptRef.current) + Math.random() * 500, 30_000);
    attemptRef.current++;
    reconnTimerRef.current = setTimeout(openWs, delay);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openWs = useCallback(() => {
    reconnTimerRef.current = null;
    setStatus('connecting');

    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;

    ws.onopen = () => {
      attemptRef.current = 0;
      setStatus('connected');
    };

    ws.onmessage = (evt) => {
      try {
        const pkt = JSON.parse(evt.data as string) as TelemetryPacket;
        lastPacketRef.current = Date.now();
        historyRef.current.push(pkt);
        setLatest(pkt);
        // Update chart data every 5th packet (~6 updates/sec) to avoid
        // cascading re-renders from a 30Hz state update.
        if (historyRef.current.length % 5 === 0) {
          setHistoryVersion(v => v + 1);
        }
      } catch {
        // Malformed JSON — ignore.
      }
    };

    ws.onclose = () => {
      setStatus('disconnected');
      scheduleReconnect();
    };

    ws.onerror = () => {
      // 'error' always precedes 'close'; reconnect is handled there.
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scheduleReconnect]);

  useEffect(() => {
    openWs();

    // Stale detection: if no packet arrives for STALE_MS, mark as stale.
    staleTimerRef.current = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN &&
          Date.now() - lastPacketRef.current > STALE_MS) {
        setStatus('stale');
      }
    }, 1000);

    return () => {
      wsRef.current?.close();
      if (reconnTimerRef.current)  clearTimeout(reconnTimerRef.current);
      if (staleTimerRef.current)   clearInterval(staleTimerRef.current);
    };
  // Run once on mount.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Expose history as a snapshot; historyVersion drives re-renders.
  const history = historyVersion >= 0 ? historyRef.current.toArray() : [];

  return { latest, history, status };
}
