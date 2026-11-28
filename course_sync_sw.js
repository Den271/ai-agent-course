/* Service worker: синхронная пауза отладчика без COEP.
 * Worker делает sync XHR на /__course_debug_wait__?id=…,
 * главная вкладка отвечает postMessage {type:'course-debug-respond'}.
 */
'use strict';

const pending = new Map();

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type !== 'course-debug-respond') return;
  const messageId = String(data.messageId || '');
  const resolve = pending.get(messageId);
  if (!resolve) return;
  pending.delete(messageId);
  const body = data.body == null ? { cmd: 'continue' } : data.body;
  resolve(new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  }));
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (!url.pathname.endsWith('/__course_debug_wait__')) return;
  const messageId = url.searchParams.get('id') || '';
  if (!messageId) {
    event.respondWith(new Response(JSON.stringify({ cmd: 'stop', error: 'missing id' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    }));
    return;
  }
  event.respondWith(new Promise((resolve) => {
    pending.set(messageId, resolve);
    setTimeout(() => {
      if (!pending.has(messageId)) return;
      pending.delete(messageId);
      resolve(new Response(JSON.stringify({ cmd: 'stop', error: 'debug wait timeout' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }));
    }, 10 * 60 * 1000);
  }));
});
