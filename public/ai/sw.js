// Retire old /ai cache workers. New exports use versioned bundles and a network HTML shell.
// Do not reload open clients: that would discard a draft or interrupt an AI request.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    await self.clients.claim();
    await self.registration.unregister();
  })());
});
// No fetch handler: existing clients now obtain the current HTML/bundles from the network.
