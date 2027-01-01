// The part of Firestore the match store and push service use, in memory. Like
// the real one it refuses undefined values and nested arrays, and can run a
// transaction again before committing it.
function check(value, insideArray = false) {
  if (value === undefined) throw new Error('Firestore refuses undefined values.');
  if (value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    if (insideArray) throw new Error('Firestore refuses nested arrays.');
    value.forEach(item => check(item, true));
  } else Object.values(value).forEach(item => check(item));
}

export function memoryFirestore() {
  const collections = new Map(), listeners = new Map();
  const state = { attempts: 1 };
  const docsOf = name => collections.get(name) ?? collections.set(name, new Map()).get(name);
  const write = ({ name, id }, value) => {
    check(value);
    docsOf(name).set(id, structuredClone(value));
    for (const next of listeners.get(name + '/' + id) ?? []) queueMicrotask(() => next(snapshot(name, id)));
  };
  const snapshot = (name, id) => {
    const value = structuredClone(docsOf(name).get(id));
    return { exists: value !== undefined, ref: ref(name, id), data: () => value };
  };
  const ref = (name, id) => ({ name, id,
    get: async () => snapshot(name, id),
    set: async value => write({ name, id }, value),
    create: async value => { if (docsOf(name).has(id)) throw new Error('exists'); write({ name, id }, value); },
    delete: async () => { docsOf(name).delete(id); },
    onSnapshot(next) {
      const key = name + '/' + id, set = listeners.get(key) ?? listeners.set(key, new Set()).get(key);
      set.add(next);
      queueMicrotask(() => next(snapshot(name, id)));
      return () => set.delete(next);
    },
  });
  return {
    // How many times each transaction runs before its last attempt is saved.
    set attempts(count) { state.attempts = count; },
    stored: (name, id) => structuredClone(docsOf(name).get(id)),
    store: (name, id, value) => write({ name, id }, value),
    collection: name => ({
      doc: id => ref(name, id),
      where: (field, operator, wanted) => ({ get: async () => ({
        docs: [...docsOf(name)].filter(([, value]) => operator === '==' ? value[field] === wanted : value[field]?.includes(wanted))
          .map(([id]) => snapshot(name, id)),
      }) }),
    }),
    async runTransaction(work) {
      let writes, result;
      for (let attempt = 0; attempt < state.attempts; attempt++) {
        writes = [];
        result = await work({
          get: async target => snapshot(target.name, target.id),
          set: (target, value) => { check(value); writes.push([target, value]); },
          create: (target, value) => { check(value); writes.push([target, value]); },
        });
      }
      for (const [target, value] of writes) write(target, value);
      return result;
    },
  };
}
