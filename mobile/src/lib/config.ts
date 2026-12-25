import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * TheBox fork: the server address can be changed in the app (sign-in screen), so one build works
 * with a self-hosted SplitPro. It is read once at startup; after changing it the app is restarted.
 * EXPO_PUBLIC_API_URL sets the address a fresh install starts with.
 */
const SERVER_URL_KEY = 'server_url';

export const DEFAULT_API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'https://splitpro.app').replace(
  /\/+$/,
  '',
);

/** Adds http:// when no scheme is typed and drops trailing slashes. Null if it isn't a URL. */
export const normalizeServerUrl = (value: string): string | null => {
  const trimmed = value.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return null;
  }
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  try {
    const url = new URL(withScheme);
    return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}`;
  } catch {
    return null;
  }
};

const readStoredServerUrl = (): string | null => {
  try {
    if ('web' === Platform.OS) {
      return globalThis.localStorage?.getItem(SERVER_URL_KEY) ?? null;
    }
    return SecureStore.getItem(SERVER_URL_KEY);
  } catch {
    return null;
  }
};

/** Base URL of the SplitPro web app/API, without a trailing slash. */
export const API_URL = normalizeServerUrl(readStoredServerUrl() ?? '') ?? DEFAULT_API_URL;

/** Saves a new server address (null resets to the default). Takes effect after a restart. */
export const saveServerUrl = async (url: string | null) => {
  if ('web' === Platform.OS) {
    if (url) {
      globalThis.localStorage?.setItem(SERVER_URL_KEY, url);
    } else {
      globalThis.localStorage?.removeItem(SERVER_URL_KEY);
    }
    return;
  }
  if (url) {
    await SecureStore.setItemAsync(SERVER_URL_KEY, url);
  } else {
    await SecureStore.deleteItemAsync(SERVER_URL_KEY);
  }
};
