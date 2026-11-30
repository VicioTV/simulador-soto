"use strict";

(function () {
  const identityKey = "soto-folder-identity-v1";
  const adoptionKey = "soto-folder-local-adoption-v1";
  const folderIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const validFolder = folder => typeof folder?.id === "string" && folderIdPattern.test(folder.id) &&
    typeof folder.name === "string" && Boolean(folder.name.trim()) && folder.name.length <= 64;
  const owns = (folder, project) => Boolean(validFolder(folder) && project?.folderId === folder.id);

  function readIdentity(storage) {
    try {
      const folder = JSON.parse(storage.getItem(identityKey));
      return validFolder(folder) ? folder : null;
    } catch { return null; }
  }

  function saveIdentity(storage, folder) {
    if (!validFolder(folder)) throw new Error("La carpeta recibida no es válida.");
    storage.setItem(identityKey, JSON.stringify({ id: folder.id, name: folder.name }));
  }

  function folderStorage(storage, folder) {
    if (!storage) return undefined;
    const key = name => `soto-folder:${folder.id}:${name}`;
    return {
      getItem: name => storage.getItem(key(name)),
      setItem: (name, value) => storage.setItem(key(name), value),
      removeItem: name => storage.removeItem(key(name)),
    };
  }

  function adoptLocal(storage, folder, keys) {
    if (!storage) return;
    const own = folderStorage(storage, folder);
    const written = [];
    try {
      if (storage.getItem(adoptionKey) !== null) return;
      for (const key of keys) {
        const value = storage.getItem(key);
        if (value !== null && own.getItem(key) === null) {
          own.setItem(key, value);
          written.push(key);
        }
      }
      storage.setItem(adoptionKey, folder.id);
    } catch {
      for (const key of written) {
        try { own.removeItem(key); } catch { /* The original local backup remains intact. */ }
      }
    }
  }

  function client(fetcher, apiOrigin = "") {
    async function request(path, method = "GET", data) {
      let response;
      try {
        const base = apiOrigin ? new URL(apiOrigin).origin : "";
        response = await fetcher(`${base}/api${path}`, {
          method, cache: "no-store", credentials: base ? "omit" : "same-origin",
          signal: AbortSignal.timeout?.(12000),
          ...(data === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
        });
      } catch {
        throw new Error("No se pudo conectar con la biblioteca online. Tu diseño sigue abierto.");
      }
      let payload;
      try { payload = await response.json(); } catch {
        const error = new Error("La biblioteca online no está disponible.");
        if (!response.ok) error.status = response.status;
        throw error;
      }
      if (!response.ok) {
        const error = new Error(payload.error ?? "No se pudo completar la operación online.");
        error.status = response.status;
        error.latest = payload.latest;
        throw error;
      }
      return payload;
    }
    const path = id => `/projects/${encodeURIComponent(id)}`;
    return {
      folders: () => request("/folders"),
      identify: async name => {
        const { folder } = await request("/folders", "POST", { name });
        if (!validFolder(folder)) throw new Error("La carpeta recibida no es válida.");
        return folder;
      },
      list: async folderId => (await request(`/projects${folderId ? `?folderId=${encodeURIComponent(folderId)}` : ""}`)).projects,
      open: async id => (await request(path(id))).project,
      create: async data => (await request("/projects", "POST", data)).project,
      save: async (id, data) => (await request(path(id), "PUT", data)).project,
      remove: async (id, revision, actingFolderId) => (await request(path(id), "DELETE", { revision, actingFolderId })).project,
      restore: async (id, revision, actingFolderId) => (await request(`${path(id)}/restore`, "POST", { revision, actingFolderId })).project,
    };
  }

  function bind(project) {
    return { id: project.id, revision: project.revision, name: project.name, snapshot: JSON.stringify(project.data),
      ...(typeof project.folderId === "string" ? { folderId: project.folderId } : {}) };
  }

  function dirty(binding, draft, name) {
    return Boolean(binding && contentSignature(draft, name) !== savedSignature(binding));
  }

  async function flushBeforeFolderSwitch({ persist, queue, remember, pending }) {
    persist();
    await queue.flush(true);
    persist();
    await remember();
    return pending();
  }

  function contentSignature({ camera, selected, view, ...content }, name) {
    return JSON.stringify([name.trim(), content]);
  }

  const defaultProjectName = "Mi primer proyecto";
  const sameContent = (a, b) => contentSignature(a, "") === contentSignature(b, "");
  const defaultProject = ({ folder, items, fresh, draft, initial, pending }) => fresh && !pending && sameContent(draft, initial) ?
    items.find(item => owns(folder, item) && item.name === defaultProjectName) : undefined;

  function firstSave({ storage, folder, available, prepare, validate, write, accept, changed, id = () => crypto.randomUUID(),
    now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout, delay = 1200 }) {
    const key = "soto-cloud-first-post-v1";
    let payload = restore();
    let armed = Boolean(payload);
    let phase = armed ? "pending" : "";
    let due = 0;
    let attempts = 0;
    let epoch = 0;
    let running = false;
    let blocked = false;
    let timer;
    let error;

    function restore() {
      try {
        const entry = JSON.parse(storage.getItem(key));
        if (entry?.actingFolderId !== folder.id || !folderIdPattern.test(entry.idempotencyKey ?? "") ||
            typeof entry.name !== "string" || !entry.name.trim() || entry.name.length > 80) return null;
        return { ...entry, data: validate(entry.data) };
      } catch { return null; }
    }

    function wake() {
      clearTimer(timer);
      changed(phase, error);
      if (armed && !blocked && !running && attempts < 5 && available()) {
        timer = setTimer(() => void flush(), Math.max(0, due - now()));
      }
    }

    function enqueue() {
      if (!armed || (phase !== "offline" && !running)) due = now() + delay;
      armed = true;
      if (!phase) phase = "pending";
      wake();
    }

    function clearPayload() {
      try {
        if (payload && payload.idempotencyKey === restore()?.idempotencyKey) storage.removeItem(key);
      } catch { /* A later retry uses the same idempotency key. */ }
      payload = null;
    }

    async function flush(manual = false) {
      if (!armed || running || !available() || (!manual && (blocked || attempts >= 5))) return;
      if (manual) attempts = 0;
      const started = epoch;
      running = true;
      phase = "saving";
      wake();
      try {
        if (!payload) {
          const pending = restore() ?? { ...prepare(), actingFolderId: folder.id, idempotencyKey: id() };
          const serialized = JSON.stringify(pending);
          try {
            storage.setItem(key, serialized);
            if (storage.getItem(key) !== serialized) throw new Error("No se pudo registrar el primer guardado.");
          } catch {
            const failure = new Error("No se pudo registrar el primer guardado en este dispositivo.");
            failure.status = 400;
            throw failure;
          }
          payload = pending;
        }
        const project = await write(payload);
        if (started !== epoch) return;
        const durable = await accept(project);
        if (started !== epoch) return;
        if (durable) clearPayload();
        armed = false;
        phase = "";
        error = undefined;
        blocked = false;
      } catch (failure) {
        if (started !== epoch) return;
        error = failure;
        attempts++;
        blocked = Boolean(failure.status >= 400 && failure.status < 500 && failure.status !== 429);
        phase = failure.status === 409 && failure.latest ? "conflict" : blocked ? "invalid" : "offline";
        due = now() + Math.min(30000, 2000 * 2 ** (attempts - 1));
      } finally {
        running = false;
        wake();
      }
    }

    function reset() {
      epoch++;
      clearPayload();
      armed = blocked = false;
      attempts = 0;
      phase = "";
      error = undefined;
      wake();
    }

    function online() {
      attempts = 0;
      due = now();
      wake();
    }

    return { get pending() { return armed; }, get name() { return payload?.name; }, enqueue, flush, wake, reset, online };
  }

  const signatures = new WeakMap();
  function savedSignature(binding) {
    if (!signatures.has(binding)) signatures.set(binding, contentSignature(JSON.parse(binding.snapshot), binding.name));
    return signatures.get(binding);
  }

  function autosave({ available, write, accept, changed, now = Date.now,
    setTimer = setTimeout, clearTimer = clearTimeout, delay = 1200, retries = 5 }) {
    let epoch = 0;
    let job = null;
    let timer;
    let scheduledAt;
    let running = false;
    let conflict = false;
    let invalidKey;
    let failure;
    let attempts = 0;
    let due = 0;
    let retryAt = 0;

    function phase() {
      if (!job) return "";
      if (conflict) return "conflict";
      if (running) return "saving";
      if (job.key === savedSignature(job.binding)) return "saved";
      if (invalidKey === job.key) return "invalid";
      return failure ? "offline" : "pending";
    }

    function wake() {
      const current = phase();
      changed(current, failure);
      const shouldSchedule = available() && attempts < retries && ["pending", "offline"].includes(current);
      const next = shouldSchedule ? Math.max(due, retryAt) : undefined;
      if (next === scheduledAt) return;
      clearTimer(timer);
      scheduledAt = next;
      if (next !== undefined) timer = setTimer(() => {
        scheduledAt = undefined;
        void flush();
      }, Math.max(0, next - now()));
    }

    function observe(binding, draft, name) {
      if (!binding) return;
      const key = contentSignature(draft, name);
      if (key !== job?.key) {
        due = now() + delay;
        if (invalidKey !== undefined) failure = undefined;
        invalidKey = undefined;
        if (attempts >= retries) {
          attempts = 0;
          retryAt = 0;
        }
      }
      if (binding.conflict) conflict = true;
      job = { binding, draft, name, key };
      wake();
    }

    async function flush(manual = false) {
      const current = phase();
      if (!job || running || !available() || ["saved", "conflict"].includes(current) ||
          (!manual && (current === "invalid" || attempts >= retries))) return;
      const target = job;
      const started = epoch;
      if (manual) attempts = 0;
      running = true;
      wake();
      try {
        const project = await write(target);
        if (started === epoch) {
          attempts = 0;
          retryAt = 0;
          failure = undefined;
          invalidKey = undefined;
          accept(project, target);
        }
      } catch (error) {
        if (started !== epoch) return;
        failure = error;
        if (error.status === 409 || error.status === 404) conflict = true;
        else if (error.status >= 400 && error.status < 500 && error.status !== 429) invalidKey = target.key;
        else {
          attempts++;
          retryAt = now() + Math.min(30000, 2000 * 2 ** (attempts - 1));
        }
      } finally {
        running = false;
        wake();
      }
    }

    function reset() {
      epoch++;
      job = null;
      conflict = false;
      invalidKey = undefined;
      failure = undefined;
      attempts = 0;
      retryAt = 0;
      wake();
    }

    function online() {
      attempts = 0;
      due = retryAt = now();
      wake();
    }

    return { observe, reset, wake, flush, online };
  }

  async function signature(text) {
    const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
    return Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
  }

  async function encodeBinding(binding, rawDraft, draftName = binding.name) {
    return JSON.stringify({ version: 1, ...binding, draftName, draftSignature: await signature(rawDraft) });
  }

  async function decodeBinding(text, rawDraft, validate) {
    if (typeof text !== "string" || typeof rawDraft !== "string") return null;
    try {
      const { version, id, revision, name, snapshot, draftSignature, draftName, conflict, folderId } = JSON.parse(text);
      if (version !== 1 || typeof id !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) ||
          !Number.isSafeInteger(revision) || revision < 1 || typeof name !== "string" || !name.trim() || name.length > 80 ||
          typeof snapshot !== "string" || snapshot.length > 2 ** 21 || draftSignature !== await signature(rawDraft)) return null;
      return {
        id, revision, name, snapshot: JSON.stringify(validate(JSON.parse(snapshot))),
        ...(typeof folderId === "string" && folderIdPattern.test(folderId) ? { folderId } : {}),
        ...(typeof draftName === "string" && draftName.length <= 80 && draftName !== name ? { draftName } : {}),
        ...(conflict === true ? { conflict } : {}),
      };
    } catch {
      return null;
    }
  }

  const api = { client, bind, dirty, autosave, encodeBinding, decodeBinding, owns, readIdentity, saveIdentity, folderStorage, adoptLocal,
    flushBeforeFolderSwitch, defaultProjectName, sameContent, defaultProject, firstSave };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else window.SotoCloudProjects = api;
})();
