import AsyncStorage from '@react-native-async-storage/async-storage';
import {apiBase} from './environment';

const SESSION_KEY = 'faleyna.session.v1';

export function newUuid() {
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function loadSession() {
  try {
    const raw = await AsyncStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function saveSession(session) {
  if (!session) {
    await AsyncStorage.removeItem(SESSION_KEY);
    return;
  }
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export async function apiRequest(path, {method = 'GET', body, session, onSessionChange} = {}) {
  const send = async activeSession => {
    const headers = {'Content-Type': 'application/json'};
    if (activeSession?.accessToken) {
      headers.Authorization = `Bearer ${activeSession.accessToken}`;
    }
    const response = await fetch(`${apiBase}/api/v1${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return response;
  };
  return sendWithRefresh(send, session, onSessionChange);
}

export async function apiMultipartRequest(path, {formData, session, onSessionChange} = {}) {
  const send = async activeSession => {
    const headers = {};
    if (activeSession?.accessToken) {
      headers.Authorization = `Bearer ${activeSession.accessToken}`;
    }
    return fetch(`${apiBase}/api/v1${path}`, {
      method: 'POST',
      headers,
      body: formData,
    });
  };
  return sendWithRefresh(send, session, onSessionChange);
}

async function sendWithRefresh(send, session, onSessionChange) {
  let current = session ?? (await loadSession());
  let response = await send(current);
  if (response.status === 401 && current?.refreshToken) {
    const refreshRes = await fetch(`${apiBase}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({refreshToken: current.refreshToken}),
    });
    if (refreshRes.ok) {
      const next = await refreshRes.json();
      await saveSession(next);
      onSessionChange?.(next);
      response = await send(next);
    } else {
      await saveSession(null);
      onSessionChange?.(null);
    }
  }
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!response.ok) {
    const error = new Error(json?.code || json?.title || `HTTP ${response.status}`);
    error.status = response.status;
    error.code = json?.code;
    throw error;
  }
  return json;
}

export function subscribeReadingUpdates(session, onReady) {
  if (!session?.accessToken) return () => {};
  const wsUrl = `${apiBase.replace(/^http/, 'ws')}/hubs/readings?access_token=${encodeURIComponent(session.accessToken)}`;
  let ws;
  try {
    ws = new WebSocket(wsUrl);
    ws.onopen = () => {
      ws.send('{"protocol":"json","version":1}\x1e');
    };
    ws.onmessage = event => {
      const frames = String(event.data || '').split('\x1e');
      for (const raw of frames) {
        if (!raw) continue;
        try {
          const msg = JSON.parse(raw);
          if (msg.type === 6) ws.send('{"type":6}\x1e');
          if (msg.type === 1 && msg.target === 'reading_ready') {
            onReady?.(msg.arguments?.[0]);
          }
        } catch {}
      }
    };
  } catch {}
  return () => {
    try {
      ws?.close();
    } catch {}
  };
}
