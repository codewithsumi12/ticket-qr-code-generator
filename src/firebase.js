import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'firebase/auth';

const firebaseConfig = {
  apiKey: 'AIzaSyCbUVI8XmkUwJIeewk3ecJW9_Hu0AF2jvE',
  authDomain: 'ticket-qr-generator.firebaseapp.com',
  projectId: 'ticket-qr-generator',
  storageBucket: 'ticket-qr-generator.firebasestorage.app',
  messagingSenderId: '936033247989',
  appId: '1:936033247989:web:894a3c6ed6fa944b541bbc',
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export { GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged };
