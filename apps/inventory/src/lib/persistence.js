import { kvGet, commitChanges } from './cloud.js';
import { diff } from './changes.js';

export class Persistence {
  #seen = new Map();
  #tail = Promise.resolve();

  async init() {
    await this.#tail;
    this.#seen.clear();
  }

  async read(key) {
    const value = await kvGet(key);
    this.#seen.set(key, structuredClone(value));
    return value;
  }

  write(key, value) { return this.writeMany([[key, value]]); }
  delete(key) { return this.writeMany([[key, null]], { deletes: [key] }); }

  writeMany(entries, { deletes = [] } = {}) {
    const values = structuredClone(entries);
    const run = this.#tail.then(async () => {
      const changes = [];
      for (const [key, value] of values) {
        if (!this.#seen.has(key)) await this.read(key);
        const patch = diff(this.#seen.get(key), value, [key]);
        if (patch) changes.push({ key, patch, value, remove:deletes.includes(key) });
      }
      if (changes.length) await commitChanges(changes);
      for (const [key, value] of values) this.#seen.set(key, value);
    });
    this.#tail = run.catch(() => {});
    return run;
  }
}
