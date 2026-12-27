// A lost acknowledgement must survive a reload in this tab. Persist only the
// request id, scoped by sender, destination and digest, not a second draft.
export async function receipt(scope: string[], text: string, storage: Storage, create: () => string) {
  const bytes = new TextEncoder().encode(JSON.stringify([...scope, text]));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const key =
    "pithreads.pending:" + Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join("");
  const id = storage.getItem(key) ?? create();
  storage.setItem(key, id);
  return {
    id,
    done() {
      if (storage.getItem(key) === id) storage.removeItem(key);
    },
  };
}
