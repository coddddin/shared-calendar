/* cspell:disable */
// src/firebase.js
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyCXCl5UpNu1OzAl3mPPolejglK8FNvEgmM",
  authDomain: "sharedcalendar-6c71b.firebaseapp.com",
  projectId: "sharedcalendar-6c71b",
  storageBucket: "sharedcalendar-6c71b.firebasestorage.app",
  messagingSenderId: "854494966832",
  appId: "1:854494966832:web:07f5bbcc4608509ca4e9f5",
  measurementId: "G-Y9QE0XMW3N"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);