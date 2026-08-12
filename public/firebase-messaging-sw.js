/* global firebase */
importScripts("https://www.gstatic.com/firebasejs/12.17.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/12.17.1/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyDqBBmgbr3F6eHLP0YbAvHPuv5qGtfjp74",
  authDomain: "boardgame-hub-5jemd.firebaseapp.com",
  projectId: "boardgame-hub-5jemd",
  storageBucket: "boardgame-hub-5jemd.firebasestorage.app",
  messagingSenderId: "109163678519",
  appId: "1:109163678519:web:65e3c33c9775004b99e8b2",
});

firebase.messaging().onBackgroundMessage((payload) => {
  const title = payload.notification?.title || "GameHub";
  self.registration.showNotification(title, {
    body: payload.notification?.body || "You have a new update.",
    icon: "/icon.png",
    data: { href: payload.fcmOptions?.link || "/activity" },
  });
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(event.notification.data?.href || "/activity"));
});
