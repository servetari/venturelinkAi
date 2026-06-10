import { io, type Socket } from 'socket.io-client';
import { useAuthStore } from '@/store/auth';

const WS_BASE_URL =
  (import.meta.env.VITE_WS_BASE_URL as string | undefined) ?? 'http://localhost:3000';

let socket: Socket | null = null;

/**
 * Lazy singleton socket. Tek bağlantı; channel'lar `join:*` event'leriyle yönetiliyor.
 *
 * Backend `apps/api/src/shared/ws/hub.ts`:
 *   - path: /ws
 *   - auth: { token: <accessToken> }
 *   - server-side channels: user:<id>, thread:<id>, profile:<id>
 *   - client-emitted events: join:thread, leave:thread, join:profile
 *   - server-emitted events: dm:message, dm:status, dm:file, notification:new
 *
 * KRİTİK: `auth` bir fonksiyon olarak veriliyor — socket.io bunu HER (re)connect
 * öncesi yeniden çağırır. Böylece access token 15dk sonra dönse bile reconnect
 * taze token'la yapılır; aksi halde io() anında yakalanan eski token ile
 * reconnect handshake'i patlar ve bağlantı sessizce ölürdü (canlı mesaj gelmez).
 */
export function getSocket(): Socket {
  if (socket) {
    if (!socket.connected) socket.connect();
    return socket;
  }
  socket = io(WS_BASE_URL, {
    path: '/ws',
    auth: (cb) => cb({ token: useAuthStore.getState().accessToken ?? '' }),
    transports: ['websocket'],
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 500,
    reconnectionDelayMax: 5000,
  });
  return socket;
}

/** Token değişince eski bağlantıyı kapat, yeni token'la baştan kur. */
export function resetSocket() {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
}

export function joinThread(threadId: string) {
  getSocket().emit('join:thread', threadId);
}
export function leaveThread(threadId: string) {
  if (!socket) return;
  socket.emit('leave:thread', threadId);
}
export function joinProfile(profileId: string) {
  getSocket().emit('join:profile', profileId);
}
/** Ephemeral typing ping — server broadcasts to the rest of the thread. */
export function emitTyping(threadId: string) {
  if (!socket) return;
  socket.emit('dm:typing', threadId);
}
