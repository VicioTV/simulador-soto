"use strict";

(function () {
  function client(fetcher, apiOrigin = "") {
    async function request(path, method = "GET", data) {
      let response;
      try {
        const base = apiOrigin ? new URL(apiOrigin).origin : "";
        response = await fetcher(`${base}/api/projects${path}`, {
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
    return Boolean(binding && contentSignature(draft, name) !== savedSignature(binding));
  }

  function contentSignature({ camera, selected, view, ...content }, name) {
    return JSON.stringify([name.trim(), content]);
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
      const { version, id, revision, name, snapshot, draftSignature, draftName, conflict } = JSON.parse(text);
      if (version !== 1 || typeof id !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) ||
          !Number.isSafeInteger(revision) || revision < 1 || typeof name !== "string" || !name.trim() || name.length > 80 ||
          typeof snapshot !== "string" || snapshot.length > 2 ** 21 || draftSignature !== await signature(rawDraft)) return null;
      return {
        id, revision, name, snapshot: JSON.stringify(validate(JSON.parse(snapshot))),
        ...(typeof draftName === "string" && draftName.length <= 80 && draftName !== name ? { draftName } : {}),
        ...(conflict === true ? { conflict } : {}),
      };
    } catch {
      return null;
    }
  }

  const api = { client, bind, dirty, autosave, encodeBinding, decodeBinding };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else window.SotoCloudProjects = api;
})();
