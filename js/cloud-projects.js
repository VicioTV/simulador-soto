"use strict";

(function () {
  function client(fetcher, apiOrigin = "") {
    async function request(path, method = "GET", data) {
      let response;
      try {
        const base = apiOrigin ? new URL(apiOrigin).origin : "";
        response = await fetcher(`${base}/api/projects${path}`, {
          method, cache: "no-store", credentials: base ? "omit" : "same-origin",
          ...(data === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
        });
      } catch {
        throw new Error("No se pudo conectar con la biblioteca online. Tu diseño sigue abierto.");
      }
      let payload;
      try { payload = await response.json(); } catch { throw new Error("La biblioteca online no está disponible."); }
      if (!response.ok) {
        const error = new Error(payload.error ?? "No se pudo completar la operación online.");
        error.status = response.status;
        error.latest = payload.latest;
        throw error;
      }
      return payload;
    }
    const path = id => `/${encodeURIComponent(id)}`;
    return {
      list: async () => (await request("")).projects,
      open: async id => (await request(path(id))).project,
      create: async data => (await request("", "POST", data)).project,
      save: async (id, data) => (await request(path(id), "PUT", data)).project,
      remove: async (id, revision) => (await request(path(id), "DELETE", { revision })).project,
      restore: async (id, revision) => (await request(`${path(id)}/restore`, "POST", { revision })).project,
    };
  }

  function bind(project) {
    return { id: project.id, revision: project.revision, name: project.name, snapshot: JSON.stringify(project.data) };
  }

  function dirty(binding, draft, name) {
    return Boolean(binding && (binding.snapshot !== JSON.stringify(draft) || binding.name !== name.trim()));
  }

  async function signature(text) {
    const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
    return Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
  }

  async function encodeBinding(binding, rawDraft) {
    return JSON.stringify({ version: 1, ...binding, draftSignature: await signature(rawDraft) });
  }

  async function decodeBinding(text, rawDraft, validate) {
    if (typeof text !== "string" || typeof rawDraft !== "string") return null;
    try {
      const { version, id, revision, name, snapshot, draftSignature } = JSON.parse(text);
      if (version !== 1 || typeof id !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) ||
          !Number.isSafeInteger(revision) || revision < 1 || typeof name !== "string" || !name.trim() || name.length > 80 ||
          typeof snapshot !== "string" || snapshot.length > 2 ** 21 || draftSignature !== await signature(rawDraft)) return null;
      return { id, revision, name, snapshot: JSON.stringify(validate(JSON.parse(snapshot))) };
    } catch {
      return null;
    }
  }

  const api = { client, bind, dirty, encodeBinding, decodeBinding };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else window.SotoCloudProjects = api;
})();
