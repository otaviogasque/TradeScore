import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';

// process.env.NEXT_PUBLIC_* must be accessed statically — Turbopack only inlines
// env vars when the key is a string literal, not via dynamic bracket access (process.env[name]).
const app = !getApps().length
    ? initializeApp({
        apiKey:            process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim()!,
        authDomain:        process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim()!,
        projectId:         process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim()!,
        storageBucket:     process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim()!,
        messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim()!,
        appId:             process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim()!,
        measurementId:     process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID?.trim(),
    })
    : getApp();

export const auth = getAuth(app);
