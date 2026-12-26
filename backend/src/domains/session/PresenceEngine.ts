type PresenceListener = (sessionId: string, isOnline: boolean) => void;

/**
 * In-process view of who is online.
 * Updated by heartbeats (local) and PresenceSync (expiry from Redis).
 */
export class PresenceEngine {
  private readonly online = new Set<string>();
  private readonly listeners = new Set<PresenceListener>();

  /**
   * @description Set online
   * @param {string} sessionId - Session id
   * @returns {void} Nothing
   */
  setOnline(sessionId: string): void {
    const was = this.online.has(sessionId);
    this.online.add(sessionId);
    if (!was) this.emit(sessionId, true);
  }

  /**
   * @description Set offline
   * @param {string} sessionId - Session id
   * @returns {void} Nothing
   */
  setOffline(sessionId: string): void {
    const was = this.online.has(sessionId);
    this.online.delete(sessionId);
    if (was) this.emit(sessionId, false);
  }

  /**
   * @description Is online
   * @param {string} sessionId - Session id
   * @returns {boolean} The result of is online
   */
  isOnline(sessionId: string): boolean {
    return this.online.has(sessionId);
  }

  /**
   * @description List online
   * @returns {string[]} The result of list online
   */
  listOnline(): string[] {
    return [...this.online];
  }

  /**
   * @description On change
   * @param {PresenceListener} listener - Listener
   * @returns {() => void} The result of on change
   */
  onChange(listener: PresenceListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * @description Emit presence
   * @param {string} sessionId - Session id
   * @param {boolean} isOnline - Is online
   * @returns {void} Nothing
   */
  private emit(sessionId: string, isOnline: boolean): void {
    for (const listener of this.listeners) {
      try {
        listener(sessionId, isOnline);
      } catch {
        /* ignore listener errors */
      }
    }
  }
}