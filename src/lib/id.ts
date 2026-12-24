/** An id for a new row, made on this device: what you just sent shows at once, and the server's copy lands on it. */
export function newId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (x) => {
    const r = Math.floor(Math.random() * 16);
    return (x === 'x' ? r : (r % 4) + 8).toString(16);
  });
}
