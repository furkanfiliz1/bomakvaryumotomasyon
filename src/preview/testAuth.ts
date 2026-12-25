import { deleteApp, initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { db, firebaseApp, testFirebaseConfig } from './firebaseCloud';

export const testAuth = getAuth(firebaseApp);
export const signInTest = (email: string, password: string) =>
  signInWithEmailAndPassword(testAuth, email.trim(), password);
export const signOutTest = () => signOut(testAuth);

function withTimeout<T>(work: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Error('Test Firebase yanıt vermedi. Firestore kurulumunu ve bağlantıyı kontrol edin.')),
      15000,
    );
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

// Fail closed if the test database permits unauthenticated reads. A separately
// named app cannot inherit an authenticated session from the test app.
export async function checkTestRules() {
  const probe = initializeApp(testFirebaseConfig, 'bom-test-access-check');
  try {
    const probeDb = getFirestore(probe);
    for (const name of ['sales', 'users']) {
      try {
        await withTimeout(getDocFromServer(doc(probeDb, name, '__qa_access_probe__')));
      } catch (e) {
        if ((e as { code?: string }).code === 'permission-denied') continue;
        throw e;
      }
      throw Error('Test Firestore oturumsuz okumaya açık. Önce Rules ayarlarını güvenli hale getirin.');
    }
  } finally {
    await deleteApp(probe);
  }
}
export async function checkTestAccess() {
  await withTimeout(getDocFromServer(doc(db, 'sales', '__qa_access_probe__')));
  await withTimeout(getDocFromServer(doc(db, 'users', '__qa_access_probe__')));
}
