import { Firestore, Timestamp } from "@google-cloud/firestore";

function database(env) {
  return new Firestore({ projectId: env.CULTURE_SESSION_PROJECT, databaseId: env.CULTURE_SESSION_DATABASE });
}

export function createSessionStore(env) {
  if (env.CULTURE_SESSION_MODE === "memory") {
    if (env.K_SERVICE) throw new Error("Cloud Run sessions require durable storage.");
    const rooms = new Map();
    return {
      async create(code, room) {
        if (rooms.has(code)) return false;
        rooms.set(code, room);
        return true;
      },
      async list(now) {
        return [...rooms].filter(([, room]) => room.purgeAt > now)
          .sort(([, a], [, b]) => b.purgeAt - a.purgeAt);
      },
      async update(code, operation) {
        const next = operation(rooms.has(code) ? structuredClone(rooms.get(code)) : null);
        if (next.remove) rooms.delete(code);
        else if (next.room) rooms.set(code, next.room);
        return next.value;
      },
    };
  }

  if (!env.CULTURE_SESSION_DATABASE) return null;
  const db = database(env);
  const rooms = db.collection("cultureSpotSessions");
  const encode = room => ({ payload: JSON.stringify(room), purgeAt: Timestamp.fromMillis(room.purgeAt) });
  return {
    async create(code, room) {
      try {
        await rooms.doc(code).create(encode(room));
        return true;
      } catch (error) {
        if (error.code === 6) return false;
        throw error;
      }
    },
    async list(now) {
      const result = await rooms.where("purgeAt", ">", Timestamp.fromMillis(now)).orderBy("purgeAt", "desc").get();
      return result.docs.map(doc => [doc.id, JSON.parse(doc.get("payload"))]);
    },
    async update(code, operation) {
      const ref = rooms.doc(code);
      return db.runTransaction(async transaction => {
        const snapshot = await transaction.get(ref);
        const next = operation(snapshot.exists ? JSON.parse(snapshot.get("payload")) : null);
        if (next.remove) transaction.delete(ref);
        else if (next.room) transaction.set(ref, encode(next.room));
        return next.value;
      }, { maxAttempts: 10 });
    },
  };
}

export function createTeacherStore(env = process.env) {
  if (env.CULTURE_SESSION_MODE === "memory" && !env.K_SERVICE) {
    const entries = new Map();
    return {
      async put(id, value) {
        for (const [key, record] of entries) if (record.expires <= Date.now()) entries.delete(key);
        entries.set(id, value);
      },
      async get(id) { return entries.get(id); },
      async consume(id) {
        const value = entries.get(id);
        entries.delete(id);
        return value;
      },
      async remove(id) { entries.delete(id); },
    };
  }
  if (!env.CULTURE_SESSION_DATABASE) return null;
  const db = database(env);
  const records = db.collection("cultureSpotTeacherAuth");
  return {
    async put(id, value) {
      await records.doc(id).create({ value, purgeAt: Timestamp.fromMillis(value.expires) });
    },
    async get(id) { return (await records.doc(id).get()).get("value"); },
    async consume(id) {
      const ref = records.doc(id);
      return db.runTransaction(async transaction => {
        const snapshot = await transaction.get(ref);
        if (snapshot.exists) transaction.delete(ref);
        return snapshot.get("value");
      });
    },
    async remove(id) { await records.doc(id).delete(); },
  };
}
