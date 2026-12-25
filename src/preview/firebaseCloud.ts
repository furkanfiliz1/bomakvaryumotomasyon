// Firebase Web SDK config is public. This module is used only by pages-firebase.
// Never import production Firebase from the shared test build.
import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

export const testFirebaseConfig = {
  apiKey: 'AIzaSyCR7RK682eD-MJ79TnkbSyRcQODtfEW1HU',
  authDomain: 'bomakvaryum-test.firebaseapp.com',
  projectId: 'bomakvaryum-test',
  storageBucket: 'bomakvaryum-test.firebasestorage.app',
  messagingSenderId: '269724505931',
  appId: '1:269724505931:web:078181c0da2826c2897ace',
  measurementId: 'G-LSHSQVK3QG',
};
export const firebaseApp = initializeApp(testFirebaseConfig);
export const db = getFirestore(firebaseApp);
export default firebaseApp;
