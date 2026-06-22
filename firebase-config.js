// Firebase 프로젝트: gna2-b327c
// Firestore Database 연동 (질문·답변 저장)

const firebaseConfig = {
  apiKey: "AIzaSyAWJmtkdZgHzU4kgmfA8zrNokKyNd8ZckE",
  authDomain: "gna2-b327c.firebaseapp.com",
  databaseURL: "https://gna2-b327c-default-rtdb.firebaseio.com",
  projectId: "gna2-b327c",
  storageBucket: "gna2-b327c.firebasestorage.app",
  messagingSenderId: "893348369523",
  appId: "1:893348369523:web:6d3b8aa1257ddfa5c94606",
  measurementId: "G-19DFX4XTFT"
};

let db;

function initFirebaseApp() {
  if (typeof firebase === 'undefined') {
    return false;
  }
  try {
    if (!firebase.apps.length) {
      firebase.initializeApp(firebaseConfig);
    }
    db = firebase.firestore();
    try {
      db.settings({ experimentalForceLongPolling: true, merge: true });
    } catch (e) {
      console.warn('Firestore settings:', e);
    }
    return true;
  } catch (e) {
    console.error('Firebase 초기화 실패:', e);
    return false;
  }
}

initFirebaseApp();
