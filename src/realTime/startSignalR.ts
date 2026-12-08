// src/realTime/startSignalR.ts
import { NativeModules } from 'react-native';
import * as signalR from '@microsoft/signalr';
import eventBus from '../utils/eventBus';
import { getToken } from '../utils/storage';
import { HUB_URL } from '../configs/env';

const RETRY_MS_ONCLOSE = 8000;
const RETRY_MS_NOTOKEN = 5000;

let connection: signalR.HubConnection | null = null;
let starting = false;

async function resolveJwt(): Promise<string | null> {
  try {
    const t = await getToken();
    if (t && t.length > 10) return t.replace(/^Bearer\s+/i, '').trim();
  } catch {}
  return null;
}

function safeEmitConnected() {
  eventBus.emit('signalRConnected', undefined as any);
}

function wireServerEvents(conn: signalR.HubConnection) {
  const fortuneReadyEvents = ['reading_ready', 'fortuneReady', 'FortuneReady', 'fortuneReadyV2'];
  const unreadChangedEvents = ['unreadChanged', 'UnreadChanged'];

  for (const ev of fortuneReadyEvents) {
    conn.off(ev);
    conn.on(ev, (payload: any) => {
      eventBus.emit('fortuneNew', undefined as any);
      eventBus.emit('unreadRefresh', undefined as any);
      eventBus.emit('balanceGuncellendi', undefined as any);
      if (payload?.readingId) {
        NativeModules.FaleynaDevice?.notifyReadingReady?.(
          String(payload.readingId),
          'Faleyna',
          'Yorumun hazır! Açmak için dokun.'
        );
      }
    });
  }

  for (const ev of unreadChangedEvents) {
    conn.off(ev);
    conn.on(ev, (_payload: any) => {
      eventBus.emit('unreadRefresh', undefined as any);
    });
  }
}

function shouldReuseConnection(conn: signalR.HubConnection | null) {
  if (!conn) return false;
  return conn.state !== signalR.HubConnectionState.Disconnected;
}

export async function startSignalR(): Promise<void> {
  if (shouldReuseConnection(connection) || starting) return;
  starting = true;

  const firstJwt = await resolveJwt();
  if (!firstJwt) {
    starting = false;
    setTimeout(() => {
      startSignalR().catch(() => {});
    }, RETRY_MS_NOTOKEN);
    return;
  }

  if (connection && connection.state === signalR.HubConnectionState.Disconnected) {
    try {
      await connection.stop();
    } catch {}
    connection = null;
  }

  const conn = new signalR.HubConnectionBuilder()
    .withUrl(HUB_URL, {
      accessTokenFactory: async () => (await resolveJwt()) || '',
      withCredentials: false,
    })
    .withAutomaticReconnect([0, 2000, 5000, 10000, 20000])
    .configureLogging(signalR.LogLevel.None)
    .build();

  conn.onreconnected(async () => {
    safeEmitConnected();
    eventBus.emit('unreadRefresh', undefined as any);
  });

  conn.onclose(() => {
    connection = null;
    starting = false;
    setTimeout(() => {
      startSignalR().catch(() => {});
    }, RETRY_MS_ONCLOSE);
  });

  wireServerEvents(conn);

  try {
    await conn.start();
    connection = conn;
    safeEmitConnected();
  } catch {
    try {
      await conn.stop();
    } catch {}
    connection = null;
    setTimeout(() => {
      starting = false;
      startSignalR().catch(() => {});
    }, RETRY_MS_ONCLOSE * 2);
    return;
  } finally {
    starting = false;
  }
}

export async function stopSignalR(): Promise<void> {
  if (!connection) return;
  try {
    await connection.stop();
  } catch {}
  connection = null;
}
