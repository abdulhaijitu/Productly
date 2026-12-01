// পুরোনো সাইটের (Lovable) service worker সরানোর জন্য।
// আগের সাইট দর্শকদের ব্রাউজারে /sw.js নামে একটা service worker বসিয়েছিল, যা পুরোনো পেজ
// ক্যাশ থেকে দেখাত। এই ফাইলটা তার জায়গা নিয়ে সব ক্যাশ মুছে নিজেকে সরিয়ে ফেলে,
// তারপর খোলা ট্যাবগুলো নতুন সাইট দিয়ে রিলোড করে। নতুন সাইট কোনো service worker ব্যবহার করে না।
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
    await self.registration.unregister();
    const clients = await self.clients.matchAll({ type: 'window' });
    for (const client of clients) client.navigate(client.url);
  })());
});
