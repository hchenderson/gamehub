import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  projectId: "boardgame-hub-5jemd",
  appId: "1:109163678519:web:65e3c33c9775004b99e8b2",
  storageBucket: "boardgame-hub-5jemd.firebasestorage.app",
  apiKey: "AIzaSyDqBBmgbr3F6eHLP0YbAvHPuv5qGtfjp74",
  authDomain: "boardgame-hub-5jemd.firebaseapp.com",
  messagingSenderId: "109163678519",
};

// Initialize Firebase
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
const db = getFirestore(app);

export { db };
