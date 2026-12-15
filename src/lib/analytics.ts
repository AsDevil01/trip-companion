// Phones: tracking is wired for the web build first. The native build will use posthog-react-native.
export function initAnalytics(): void {}
export function setConsent(_on: boolean): void {}
export function track(_event: string, _props?: Record<string, unknown>): void {}
export function identify(_id: string, _props?: Record<string, unknown>): void {}
export function screen(_path: string, _params?: Record<string, unknown>): void {}
export function resetAnalytics(): void {}
export function pauseRecording(): void {}
