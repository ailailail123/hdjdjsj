import { EngineEventMap } from '../types/EngineTypes';

export type EventHandler<TPayload> = (payload: TPayload) => void;

export class EventBus<TEventMap extends object = EngineEventMap> {
  private readonly listeners = new Map<keyof TEventMap, Set<EventHandler<never>>>();

  public on<K extends keyof TEventMap>(
    event: K,
    handler: EventHandler<TEventMap[K]>,
  ): () => void {
    let handlers = this.listeners.get(event);
    if (!handlers) {
      handlers = new Set<EventHandler<never>>();
      this.listeners.set(event, handlers);
    }

    handlers.add(handler as EventHandler<never>);
    return () => {
      this.off(event, handler);
    };
  }

  public once<K extends keyof TEventMap>(
    event: K,
    handler: EventHandler<TEventMap[K]>,
  ): () => void {
    const unsubscribe = this.on(event, (payload) => {
      unsubscribe();
      handler(payload);
    });
    return unsubscribe;
  }

  public off<K extends keyof TEventMap>(
    event: K,
    handler: EventHandler<TEventMap[K]>,
  ): void {
    const handlers = this.listeners.get(event);
    if (!handlers) {
      return;
    }

    handlers.delete(handler as EventHandler<never>);
    if (handlers.size === 0) {
      this.listeners.delete(event);
    }
  }

  public emit<K extends keyof TEventMap>(
    ...args: undefined extends TEventMap[K]
      ? [event: K, payload?: TEventMap[K]]
      : [event: K, payload: TEventMap[K]]
  ): void {
    const [event, payload] = args;
    const handlers = this.listeners.get(event);
    if (!handlers || handlers.size === 0) {
      return;
    }

    const snapshot = Array.from(handlers) as Array<EventHandler<TEventMap[K]>>;
    for (const handler of snapshot) {
      handler(payload as TEventMap[K]);
    }
  }

  public clear(): void {
    this.listeners.clear();
  }
}
