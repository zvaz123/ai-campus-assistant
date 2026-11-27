/* AI Campus Assistant — service worker.
 * Нужен для установки сайта как приложения и для показа уведомлений.
 * Ничего не кэширует: персональные данные всегда берутся из сети. */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// Сетевой режим «как есть» (обработчик нужен некоторым браузерам для установки PWA)
self.addEventListener("fetch", () => {});

// Клик по уведомлению — открыть (или сфокусировать) чат
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      const win = wins.find((w) => "focus" in w);
      return win ? win.focus() : self.clients.openWindow("/chat");
    }),
  );
});
