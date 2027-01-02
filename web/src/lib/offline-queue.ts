/**
 * A queue for taps that must reach the server even without signal (S4-03.1).
 *
 * run(item) gives the tap an idempotency key and sends it. With no signal
 * (the phone says offline, or the request fails at the network level) the
 * tap is saved on the phone instead and run() answers { queued: true }.
 * flush() sends saved taps in order, each with its own key, so a tap that
 * did reach the server before the signal dropped is answered from the
 * server's record instead of being done twice (Idempotency-Key, S4-03.2).
 * It stops at the first network failure to keep the order. A tap the
 * server answers with an error is dropped and reported through onRefused:
 * sending it again would get the same answer.
 */

export type Entry<T> = { key: string; item: T; queuedAt: number };

export type QueueOptions<T> = {
  /** The storage key suffix; one queue per name. */
  name: string;
  send: (item: T, key: string) => Promise<unknown>;
  storage?: Storage;
  online?: () => boolean;
  onRefused?: (item: T, error: unknown) => void;
};

export type RunResult = { queued: true } | { queued: false; result: unknown };

/** fetch rejects with a TypeError when the request never got an answer. */
export function isNetworkError(error: unknown): boolean {
  return error instanceof TypeError;
}

function newKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function browserOnline(): boolean {
  return typeof navigator === "undefined" || navigator.onLine !== false;
}

export function createOfflineQueue<T>(options: QueueOptions<T>) {
  const storageKey = `openow-queue-${options.name}`;
  const online = options.online ?? browserOnline;
  const listeners = new Set<() => void>();
  let flushing: Promise<void> | null = null;

  function storage(): Storage | null {
    try {
      return options.storage ?? window.localStorage;
    } catch {
      return null;
    }
  }

  function read(): Entry<T>[] {
    try {
      const raw = storage()?.getItem(storageKey);
      return raw ? (JSON.parse(raw) as Entry<T>[]) : [];
    } catch {
      return [];
    }
  }

  function write(entries: Entry<T>[]): void {
    try {
      storage()?.setItem(storageKey, JSON.stringify(entries));
    } catch {
      // Storage full or blocked: the tap still shows as saved for this visit.
    }
    listeners.forEach((listener) => listener());
  }

  function save(entry: Entry<T>): RunResult {
    write([...read(), entry]);
    return { queued: true };
  }

  async function run(item: T): Promise<RunResult> {
    const entry: Entry<T> = { key: newKey(), item, queuedAt: Date.now() };
    // Taps already waiting go first, so this one waits behind them.
    if (!online() || read().length > 0) return save(entry);
    try {
      return { queued: false, result: await options.send(item, entry.key) };
    } catch (error) {
      if (isNetworkError(error)) return save(entry);
      throw error;
    }
  }

  async function drain(force: boolean): Promise<void> {
    if (!force && !online()) return;
    for (;;) {
      const [next] = read();
      if (!next) return;
      try {
        await options.send(next.item, next.key);
      } catch (error) {
        if (isNetworkError(error)) return;
        options.onRefused?.(next.item, error);
      }
      write(read().filter((entry) => entry.key !== next.key));
    }
  }

  /** Send the saved taps in order. Concurrent calls share one run. */
  function flush({ force = false }: { force?: boolean } = {}): Promise<void> {
    flushing ??= drain(force).finally(() => {
      flushing = null;
    });
    return flushing;
  }

  return {
    run,
    flush,
    pending: read,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
