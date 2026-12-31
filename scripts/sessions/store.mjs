import { Firestore, Timestamp } from "@google-cloud/firestore";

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
      async update(code, operation) {
        const next = operation(rooms.has(code) ? structuredClone(rooms.get(code)) : null);
        if (next.remove) rooms.delete(code);
        else if (next.room) rooms.set(code, next.room);
        return next.value;
      },
    };
  }

  if (!env.CULTURE_SESSION_DATABASE) return null;
  const db = new Firestore({
    projectId: env.CULTURE_SESSION_PROJECT,
    databaseId: env.CULTURE_SESSION_DATABASE,
  });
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
