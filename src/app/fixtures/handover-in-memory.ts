import type { Handed, SaveHandover } from '../save-handover';

export class HandoverInMemory implements SaveHandover {
  #handed = new Map<string, Handed>();
  give = async (key: string, handed: Handed) => void this.#handed.set(key, handed);
  latest = async (key: string) => this.#handed.get(key);
}
