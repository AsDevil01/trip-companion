import AsyncStorage from '@react-native-async-storage/async-storage';

// Small persisted key-value helpers (localStorage on web, AsyncStorage on phones).
export async function getItem<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export async function setItem<T>(key: string, value: T): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage can be unavailable (private mode); the app keeps working without it
  }
}
