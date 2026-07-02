import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';

function requireEnv(name: string): string {
    const v = (process.env[name] ?? '').trim();
    if (!v) throw new Error(`Firebase: missing required environment variable: ${name}`);
    return v;
}

const app = !getApps().length
    ? initializeApp({
        apiKey:            requireEnv('NEXT_PUBLIC_FIREBASE_API_KEY'),
        authDomain:        requireEnv('NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN'),
        projectId:         requireEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID'),
        storageBucket:     requireEnv('NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET'),
        messagingSenderId: requireEnv('NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID'),
        appId:             requireEnv('NEXT_PUBLIC_FIREBASE_APP_ID'),
        measurementId:     process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID?.trim(),
    })
    : getApp();

export const auth = getAuth(app);
