"use strict";

(function (model) {
  const key = "soto-simulator-projects-v1";
  const format = "soto-simulator-project";
  const maxBytes = 2 * 1024 * 1024;
  const maxProjects = 100;
  const namesEqual = (a, b) => a.toLocaleLowerCase("es") === b.toLocaleLowerCase("es");

  function initial() {
    return { version: 1, activeId: null, nextId: 1, items: [] };
  }

  function cleanName(value) {
    const name = typeof value === "string" ? value.trim() : "";
    if (!name || name.length > 80 || /[\u0000-\u001f\u007f]/u.test(name)) {
      throw new Error("Ingresá un nombre de entre 1 y 80 caracteres.");
    }
    return name;
  }

  function checkSize(text) {
    if (typeof text !== "string" || text.length > maxBytes || new TextEncoder().encode(text).byteLength > maxBytes) {
      throw new Error("El archivo supera el límite de 2 MB.");
    }
    return text;
  }

  function dateStamp(value) {
    const timestamp = typeof value === "string" ? Date.parse(value) : NaN;
    if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString() !== value) throw new Error("Fecha inválida.");
    return value;
  }

  function draftSignature(text) {
    if (typeof text !== "string") return "";
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    return `${text.length}:${(hash >>> 0).toString(16)}`;
  }

  function validate(library) {
    if (library?.version !== 1 || !Array.isArray(library.items) || library.items.length > maxProjects ||
        !Number.isSafeInteger(library.nextId) || library.nextId < 1) throw new Error("Biblioteca de proyectos inválida.");
    const ids = new Set();
    const names = [];
    const normalizeItem = item => {
      const { id, updatedAt, data } = item ?? {};
      if (typeof id !== "string" || !/^p-[1-9]\d*$/.test(id) || Number(id.slice(2)) >= library.nextId || ids.has(id)) {
        throw new Error("Identificador de proyecto inválido.");
      }
      const name = cleanName(item.name);
      ids.add(id);
      return { id, name, updatedAt: dateStamp(updatedAt), data: model.validate(data) };
    };
    const items = library.items.map(value => {
      const item = normalizeItem(value);
      const { name } = item;
      if (names.some(existing => namesEqual(existing, name))) throw new Error("Hay nombres de proyecto repetidos.");
      names.push(name);
      return item;
    });
    if (library.activeId !== null && !ids.has(library.activeId)) throw new Error("Proyecto activo inválido.");
    const result = { version: 1, activeId: library.activeId, nextId: library.nextId, items };
    if (library.deletedProject !== undefined) result.deletedProject = normalizeItem(library.deletedProject);
    if (library.expectedDraft !== undefined) {
      if (typeof library.expectedDraft !== "string" || !/^\d+:[a-f0-9]{1,8}$/.test(library.expectedDraft)) {
        throw new Error("Referencia al borrador inválida.");
      }
      result.expectedDraft = library.expectedDraft;
    }
    return result;
  }

  function read(storage) {
    let raw;
    try {
      raw = storage.getItem(key);
    } catch {
      return { data: initial(), issue: "El almacenamiento de proyectos no está disponible." };
    }
    if (raw === null) return { data: initial(), issue: "", raw };
    try {
      const { expectedDraft, ...data } = validate(JSON.parse(checkSize(raw)));
      const draft = expectedDraft ? storage.getItem(model.key) : null;
      if (draft !== null && draftSignature(draft) !== expectedDraft) {
        return { data: { ...data, activeId: null }, raw, issue: "",
          notice: "El borrador se abrió sin asociarlo a un proyecto. Tus proyectos siguen en la biblioteca." };
      }
      return { data, issue: "", raw };
    } catch {
      return { data: initial(), issue: "La biblioteca local es inválida. Se conservó su archivo original." };
    }
  }

  function active(library) {
    return library.items.find(item => item.id === library.activeId);
  }

  function uniqueName(library, input) {
    const base = cleanName(input);
    let name = base;
    let index = 2;
    while (library.items.some(item => namesEqual(item.name, name))) {
      const suffix = ` (${index++})`;
      name = base.slice(0, 80 - suffix.length).trimEnd() + suffix;
    }
    return name;
  }

  function saveProject(library, draft, input, { copy = false, now = new Date().toISOString() } = {}) {
    const current = copy ? undefined : active(library);
    const name = copy ? uniqueName(library, input) : cleanName(input);
    if (library.items.some(item => item.id !== current?.id && namesEqual(item.name, name))) {
      throw new Error("Ya hay un proyecto con ese nombre. Elegí otro o usá Guardar copia.");
    }
    if (!current && (library.items.length >= maxProjects || library.nextId >= Number.MAX_SAFE_INTEGER)) {
      throw new Error("La biblioteca alcanzó su límite de proyectos. Podés descargar un respaldo.");
    }
    const id = current?.id ?? `p-${library.nextId}`;
    const item = { id, name, updatedAt: dateStamp(now), data: model.validate(draft) };
    const items = current ? library.items.map(other => other.id === id ? item : other) : [...library.items, item];
    return { ...library, activeId: id, nextId: current ? library.nextId : library.nextId + 1, items };
  }

  function switchProject(library, draft, operation, { now = new Date().toISOString() } = {}) {
    let target;
    if (operation.kind === "open") {
      target = library.items.find(item => item.id === operation.id);
      if (!target) throw new Error("Elegí un proyecto guardado.");
    } else if (operation.kind === "import") {
      target = { name: cleanName(operation.name), data: model.validate(operation.data) };
    } else if (operation.kind !== "new") {
      throw new Error("Operación de proyecto inválida.");
    }
    const current = active(library);
    const snapshot = model.validate(draft);
    const pristine = JSON.stringify(snapshot) === JSON.stringify(model.forProject(snapshot).initial());
    const archived = current || !pristine ? saveProject(library, snapshot,
      current?.name ?? uniqueName(library, `Proyecto ${library.nextId}`), { now }) : library;
    if (operation.kind === "new") return { library: { ...archived, activeId: null }, draft: model.initial() };
    if (operation.kind === "import") {
      return { library: saveProject(archived, target.data, target.name, { copy: true, now }), draft: target.data };
    }
    const selected = archived.items.find(item => item.id === target.id);
    return { library: { ...archived, activeId: selected.id }, draft: model.validate(selected.data) };
  }

  function deleteProject(library, draft, id, { now = new Date().toISOString() } = {}) {
    if (!library.items.some(item => item.id === id)) throw new Error("Elegí un proyecto guardado para eliminar.");
    const current = active(library);
    const saved = current ? saveProject(library, draft, current.name, { now }) : library;
    const deletedProject = saved.items.find(item => item.id === id);
    const deletingCurrent = current?.id === id;
    return {
      library: { ...saved, items: saved.items.filter(item => item.id !== id), deletedProject,
        activeId: deletingCurrent ? null : saved.activeId },
      draft: deletingCurrent ? model.initial() : undefined,
    };
  }

  function restoreDeleted(library) {
    if (!library.deletedProject) throw new Error("No hay un proyecto eliminado para restaurar.");
    if (library.items.length >= maxProjects) throw new Error("La biblioteca alcanzó su límite de proyectos.");
    const { deletedProject, ...remaining } = library;
    const project = { ...deletedProject, name: uniqueName(library, deletedProject.name), data: model.validate(deletedProject.data) };
    return { library: { ...remaining, items: [...remaining.items, project] }, project };
  }

  function storageVersion(storage, expected) {
    let previous;
    try {
      previous = storage.getItem(key);
    } catch {
      throw new Error("No se pudo acceder al almacenamiento. El proyecto sigue abierto.");
    }
    if (expected !== undefined && previous !== expected) {
      throw new Error("La biblioteca cambió. Descargá un respaldo antes de recargar para conservar los cambios de esta pestaña.");
    }
    return previous;
  }

  function persist(storage, library, draft, expected) {
    const encodedDraft = draft === undefined ? null : JSON.stringify(model.validate(draft));
    const next = validate(library);
    delete next.expectedDraft;
    // In case the second write and rollback both fail, never associate the old draft with the new active project.
    if (encodedDraft !== null && next.activeId !== null) next.expectedDraft = draftSignature(encodedDraft);
    const encoded = checkSize(JSON.stringify(next));
    const previous = storageVersion(storage, expected);
    if (previous !== null) {
      try {
        validate(JSON.parse(checkSize(previous)));
      } catch {
        throw new Error("La biblioteca local es inválida. Se conservó su archivo original.");
      }
    }
    try {
      storage.setItem(key, encoded);
    } catch {
      throw new Error("No se pudo guardar la biblioteca. El proyecto sigue abierto.");
    }
    if (encodedDraft === null) return encoded;
    try {
      storage.setItem(model.key, encodedDraft);
    } catch {
      try {
        if (previous === null) storage.removeItem(key);
        else storage.setItem(key, previous);
      } catch {
        throw new Error("Falló el guardado del borrador y la recuperación de la biblioteca. El proyecto sigue abierto.");
      }
      throw new Error("No se pudo guardar el borrador. El proyecto sigue abierto.");
    }
    return encoded;
  }

  function backup(name, data) {
    return checkSize(JSON.stringify({ format, version: 1, name: cleanName(name), data: model.validate(data) }, null, 2));
  }

  function parseBackup(text) {
    let value;
    try {
      value = JSON.parse(checkSize(text));
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      throw new Error("El archivo no contiene un JSON válido.");
    }
    if (value?.format === format) {
      if (value.version !== 1) throw new Error("La versión del respaldo no se puede abrir.");
      return { name: cleanName(value.name), data: model.validate(value.data) };
    }
    return { name: "Proyecto importado", data: model.validate(value) };
  }

  const projects = { key, maxBytes, initial, validate, read, active, cleanName, saveProject, switchProject, deleteProject, restoreDeleted,
    persist, storageVersion, backup, parseBackup };
  if (typeof module !== "undefined" && module.exports) module.exports = projects;
  else window.SotoSimulatorProjects = projects;
})(typeof module !== "undefined" && module.exports ? require("./simulator-model.js") : window.SotoSimulatorModel);
