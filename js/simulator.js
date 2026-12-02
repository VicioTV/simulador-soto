"use strict";

(async function () {
  const profiles = window.SotoSimulatorModel;
  const projects = window.SotoSimulatorProjects;
  const cloudApi = window.SotoCloudProjects;
  const cloud = cloudApi.client(window.fetch.bind(window), window.SotoCloudApiOrigin);
  let model, width, bay, eave, overhang, ridge;
  const $ = id => document.getElementById(id);
  const canvas = $("scene");
  const origin = { slot: 0, col: 0, row: 0, type: "chapa" };
  const cellOf = (slot = state.selected) => state.modules.find(module => module.slot === slot) ?? origin;
  const selectedBounds = () => model.bounds(cellOf());
  const compactMedia = matchMedia("(max-width: 760px), (max-width: 1100px) and (max-height: 520px)");
  const mobileSheet = $("mobile-sheet");
  const mobileBuild = $("mobile-build-tools");
  const mobileView = $("mobile-view-tools");
  const buildCategories = [...document.querySelectorAll("[data-build-category]")];
  let buildCategory = "";
  let joiningFromBuild = false;
  const cameraButtons = [...document.querySelectorAll("[data-camera]")];
  const orbitHoldButtons = [...document.querySelectorAll("[data-orbit-hold]")];
  const movementButtons = [...document.querySelectorAll("[data-walk], [data-look]")];
  for (const control of [...movementButtons, ...orbitHoldButtons, $("walk-stick"), $("look-stick")]) {
    for (const eventName of ["contextmenu", "selectstart", "dragstart"]) {
      control.addEventListener(eventName, event => event.preventDefault());
    }
  }
  const number = (value, decimals = 0) => value.toLocaleString("es-AR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const unitCount = count => `${count} ${count === 1 ? "módulo" : "módulos"}`;
  const stepText = [
    "La huella marca 8 × 4 m entre los cuatro puntos de apoyo.",
    "Los cuatro apoyos aparecen como símbolos en la huella.",
    "Cuatro columnas marcan los 3 m de altura lateral.",
    "Dos marcos a 15° definen el perfil. La cumbrera queda a 4,07 m.",
    "Las líneas longitudinales y diagonales representan correas y arriostramientos.",
    "La chapa cubre la estructura. El módulo está completo.",
  ];
  const gridStepText = [
    "La huella de 6 × 3 m marca las cuatro esquinas del módulo.",
    "Cuatro bases de hormigón reciben los pilares.",
    "Cuatro pilares alcanzan los 3 m de altura lateral.",
    "Los herrajes marcan la unión entre los pilares y las vigas.",
    "Las vigas longitudinales enlazan los pilares.",
    "Los marcos, la cumbrera y las correas forman la estructura de techo.",
    "La chapa cubre la estructura. El módulo está completo.",
  ];
  const typeText = {
    chapa: "Cubierta opaca con aleros laterales.",
    transparente: "Faldones translúcidos para explorar el ingreso de luz.",
    solar: "Cubierta opaca con paneles representados sobre un faldón.",
    patio: "Sin cubierta. Conserva los marcos y tres vigas longitudinales.",
    patio_libre: "Superficie al aire libre, sin cubierta ni estructura propia.",
    piscina: "Vaso esquemático de 5 × 2,40 m al aire libre.",
    hidroponia: "Cubierta translúcida y hileras de cultivo hidropónico.",
    frutal: "Árboles frutales al aire libre, sin estructura propia.",
    granja: "Cubierta de chapa, refugio y corral. Admite paredes y alambrados.",
    acuaponia: "Estanque y bancales ilustrativos bajo cubierta translúcida.",
    habitacion: "Cama de 1,60 × 2 m y lugar para guardado.",
    banio: "Ducha, inodoro y lavatorio en una zona del ambiente.",
    cocina: "Mesada de 60 cm de profundidad, heladera y comedor.",
    living: "Sofá, mesa baja y mueble para pantalla.",
    quincho: "Parrilla esquemática y mesa de comedor.",
    recreacion: "Mesa de juego y estante, con espacio alrededor.",
    garage: "Auto de 1,80 × 4,40 m. La abertura lateral se puede editar.",
    gallinero: "Refugio y corral con cubierta de chapa.",
    cultivo: "Bancales de cultivo al aire libre.", indoor: "Bancales bajo cubierta en un ambiente cerrado.",
    oficina: "Mesa de trabajo, silla y estante.",
  };
  const objectNames = {
    bed: "Cama", wardrobe: "Placard", shower: "Ducha", toilet: "Inodoro", vanity: "Lavatorio", counter: "Mesada",
    fridge: "Heladera", dining: "Comedor", sofa: "Sofá", coffee: "Mesa baja", media: "Mueble para pantalla", grill: "Parrilla",
    game: "Mesa de juego", shelf: "Estante", car: "Auto", tree: "Árbol", shelter: "Refugio", pen: "Corral",
    tray: "Bancal", pond: "Estanque", wardrobe_compact: "Placard compacto", counter_compact: "Mesada compacta",
    vanity_compact: "Lavatorio compacto", chair: "Silla", table: "Mesa", pool: "Piscina",
  };
  const planButtons = { wall: "draw-wall", mesh: "draw-mesh", door: "draw-door", window: "draw-window", move: "move-opening", select: "select-plan",
    erase: "erase-wall", addObject: "add-object" };
  const resizeButtons = [...document.querySelectorAll("[data-resize-opening]")];
  const contextualOpenings = [...document.querySelectorAll("[data-selection-opening]")];

  function getStorage() {
    try { return window.localStorage; } catch { return undefined; }
  }

  const rawStorage = getStorage();
  const reset = window.SotoResetEpoch.resetOnce(rawStorage);

  function choosePerson(changing = false, notice = "") {
    const dialog = $("folder-dialog");
    const form = $("folder-form");
    const input = $("folder-name");
    const submit = $("folder-continue");
    const cancel = $("folder-cancel");
    input.value = "";
    cancel.hidden = !changing;
    status("folder-error", notice);
    dialog.showModal();
    return new Promise(resolve => {
      function finish(folder) {
        form.removeEventListener("submit", identify);
        cancel.removeEventListener("click", cancelChoice);
        dialog.removeEventListener("cancel", escape);
        dialog.close();
        resolve(folder);
      }
      function cancelChoice() { if (!submit.disabled) finish(null); }
      function escape(event) {
        event.preventDefault();
        if (changing) cancelChoice();
      }
      async function identify(event) {
        event.preventDefault();
        if (submit.disabled) return;
        submit.disabled = cancel.disabled = true;
        status("folder-error");
        try {
          const folder = await cloud.identify(input.value);
          try { cloudApi.saveIdentity(rawStorage, folder); } catch {
            if (changing) throw new Error("No se pudo recordar el nombre en este dispositivo.");
          }
          finish(folder);
        } catch (error) {
          status("folder-error", error.message, true);
        } finally {
          submit.disabled = cancel.disabled = false;
        }
      }
      form.addEventListener("submit", identify);
      cancel.addEventListener("click", cancelChoice);
      dialog.addEventListener("cancel", escape);
    });
  }

  const person = cloudApi.readIdentity(rawStorage) ?? await choosePerson();
  cloudApi.adoptLocal(rawStorage, person, [profiles.key, projects.key]);
  const storage = cloudApi.folderStorage(rawStorage, person);
  const restore = profiles.load(storage);
  const projectRestore = projects.read(storage);
  let library = projectRestore.data;
  let libraryVersion = projectRestore.raw;
  let state = restore.data;
  const preserveInvalid = restore.invalid;
  const savedProject = projects.active(library);
  let canResumeDefault = false;
  try {
    canResumeDefault = !restore.issue && !projectRestore.issue && library.items.length === 0 && !library.deletedProject &&
      storage.getItem(profiles.key) === null;
    if (!preserveInvalid && !restore.issue && savedProject && storage.getItem(profiles.key) === null) {
      state = profiles.validate(savedProject.data);
    }
  } catch { /* Keep the restored draft if the storage becomes unavailable. */ }
  let pendingSlot = null;
  let directPlacement = false;
  let hoverSlot = null;
  let scene;
  let joining = [];
  let scenePieces = [];
  let drawing = null;
  let directSelection = null;
  let moduleUndo = null;
  let tutorialClosing = false;
  const editingReady = () => state.stage === model.lastStage && !tutorialClosing;
  let cloudProjects = [];
  let ownCloudProjects = [];
  let folders = [person];
  let hasUnassigned = false;
  let browsingFolder = person.id;
  let foreignProject = null;
  let suspendedDraft = null;
  let cloudBinding = null;
  let cloudEpoch = 0;
  let cloudBusy = false;
  let projectSwitching = false;
  let headerOptions = "";
  let folderSwitching = false;
  let pendingCloudCreation = null;
  let cloudSavePhase = "";
  let cloudSaveError;
  let cloudReady = false;
  let firstSavePhase = "";
  let firstSaveError;
  const cloudBindingKey = "soto-cloud-binding-v1";
  let storedCloudBinding = null;
  let bindingWrite = 0;
  const cloudUndoKey = "soto-cloud-deleted-v1";
  let deletedCloudProject = null;
  try {
    const entry = JSON.parse(storage.getItem(cloudUndoKey));
    if (cloudApi.owns(person, entry) && typeof entry.id === "string" && /^[0-9a-f-]{36}$/i.test(entry.id) &&
        Number.isSafeInteger(entry.revision) && entry.revision > 0) deletedCloudProject = entry;
  } catch { /* The current tab can retain its own undo even without storage. */ }

  function useProfile() {
    model = profiles.forProject(state);
    ({ width, bay, eave, overhang } = model.dimensions);
    ridge = model.roofHeight(width / 2);
    document.querySelector(".sim-dimensions").textContent = `M01 · ${width} × ${bay} m`;
    $("module-type").replaceChildren(...Object.entries(model.types).map(([id, label]) => new Option(label, id)));
    $("module-finish").replaceChildren(...Object.entries(model.finishes).map(([id, label]) => new Option(label, id)));
    $("catalog-object").replaceChildren(new Option("Elegí qué colocar", ""), ...Object.entries(objectNames)
      .sort((a, b) => a[1].localeCompare(b[1], "es")).filter(([kind]) => Object.hasOwn(model.catalog, kind))
      .map(([kind, name]) => new Option(name, kind)));
  }
  useProfile();
  $("storage-message").textContent = preserveInvalid ?
    "Se conservó el borrador local inválido. Podés seguir en esta pestaña y descargar un respaldo." : reset.issue || restore.issue;
  function save() {
    if (foreignProject) return;
    observeCloud();
    if (preserveInvalid) return;
    if (!projectRestore.issue) {
      try {
        projects.storageVersion(storage, libraryVersion);
      } catch (error) {
        $("storage-message").textContent = error.message;
        return;
      }
    }
    if (!profiles.save(storage, state)) {
      $("storage-message").textContent = "El navegador no pudo guardar el avance de esta pestaña.";
      return;
    }
    if (cloudBinding) void rememberCloudBinding();
    const current = projects.active(library);
    if (current && !projectRestore.issue) {
      try {
        const next = projects.saveProject(library, state, current.name);
        libraryVersion = projects.persist(storage, next, undefined, libraryVersion);
        library = next;
      } catch (error) {
        $("storage-message").textContent = "Se guardó el borrador, pero no se pudo actualizar el proyecto en la biblioteca.";
        return;
      }
    }
    $("storage-message").textContent = "";
  }

  function renderProjects({ updateName = true } = {}) {
    const current = projects.active(library);
    if (updateName && !cloudBinding) $("cloud-name").value = current?.name || firstSave.name || cloudApi.defaultProjectName;
    cloudActions();
    renderCloudCurrent();
  }

  function requireProjectStorage() {
    if (projectRestore.issue) throw new Error(projectRestore.issue);
    if (preserveInvalid) throw new Error("El borrador local es inválido y se conservó. Podés descargar un respaldo.");
  }

  function saveNamedProject(copy = false) {
    if (foreignProject) return;
    try {
      requireProjectStorage();
      const input = $("cloud-name").value;
      const next = projects.saveProject(library, state, copy && !input.trim() ? "Proyecto" : input, { copy });
      libraryVersion = projects.persist(storage, next, state, libraryVersion);
      if (library.activeId !== next.activeId) {
        clearModuleUndo();
        detachCloud();
      }
      library = next;
      renderProjects();
      $("storage-message").textContent = "";
      status("project-status", copy ? `Copia guardada · ${projects.active(library).name}` : "");
    } catch (error) {
      status("project-status", error.message, true);
      renderProjects();
    }
  }

  function applyProjectDraft(draft, undo = null) {
    cancelWallDrawing();
    closeMobileBuild();
    pendingSlot = null;
    directPlacement = false;
    hoverSlot = null;
    scene?.endWalk();
    state = draft;
    tutorialClosing = false;
    if (model !== profiles.forProject(draft)) useProfile();
    moduleUndo = undo;
    scene?.restoreCamera();
    status("draw-status");
    status("draw-measure");
    status("type-update");
    status("group-error");
    status("module-removal-status");
    $("join-range").value = "";
    $("storage-message").textContent = "";
    render();
  }

  function changeProject(operation, message) {
    if (foreignProject) return false;
    try {
      requireProjectStorage();
      const next = projects.switchProject(library, state, operation);
      libraryVersion = projects.persist(storage, next.library, next.draft, libraryVersion);
      library = next.library;
      detachCloud();
      applyProjectDraft(next.draft);
      fitCompactProject();
      renderProjects();
      const name = projects.active(library)?.name;
      status("project-status", name ? `${message} · ${name}` : message);
      if (compactMedia.matches) closeMobileSheet(canvas);
      return true;
    } catch (error) {
      status("project-status", error.message, true);
      return false;
    }
  }

  $("project-new").addEventListener("click", () => void switchProjectView(
    () => changeProject({ kind: "new" }, "Nuevo proyecto abierto.")));

  $("project-export").addEventListener("click", () => {
    try {
      const name = $("cloud-name").value.trim() || cloudApi.defaultProjectName;
      const backup = projects.backup(name, state);
      const url = URL.createObjectURL(new Blob([backup], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      const filename = name.toLocaleLowerCase("es").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
      link.download = `${filename || "proyecto-soto"}.json`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      status("project-status", "Descarga de respaldo iniciada.");
    } catch (error) {
      status("project-status", error.message, true);
    }
  });
  $("project-import").addEventListener("click", () => $("project-file").click());
  $("project-file").addEventListener("change", async event => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      if (file.size > projects.maxBytes) throw new Error("El archivo supera el límite de 2 MB.");
      const imported = projects.parseBackup(await file.text());
      await switchProjectView(() => changeProject({ kind: "import", ...imported }, "Respaldo importado"));
    } catch (error) {
      status("project-status", error.message, true);
    }
  });

  function detachCloud() {
    cloudEpoch++;
    canResumeDefault = false;
    firstSave.reset();
    cloudBinding = null;
    pendingCloudCreation = null;
    bindingWrite++;
    try {
      if (storedCloudBinding !== null && storage.getItem(cloudBindingKey) === storedCloudBinding) {
        storage.removeItem(cloudBindingKey);
        storedCloudBinding = null;
      }
    } catch { /* An unavailable browser store cannot confirm an association. */ }
    cloudAutosave.reset();
  }

  async function rememberCloudBinding() {
    if (foreignProject || !cloudApi.owns(person, cloudBinding) || projects.active(library) || preserveInvalid) return;
    const write = ++bindingWrite;
    const rawDraft = JSON.stringify(model.validate(state));
    const draftName = $("cloud-name").value;
    try {
      if (storage.getItem(model.key) !== rawDraft) return;
      const encoded = await cloudApi.encodeBinding(cloudBinding, rawDraft, draftName);
      if (bindingWrite !== write || storage.getItem(model.key) !== rawDraft || storage.getItem(cloudBindingKey) !== storedCloudBinding) return;
      storage.setItem(cloudBindingKey, encoded);
      storedCloudBinding = encoded;
      return true;
    } catch { /* The online project is still usable in this tab. */ }
  }

  async function resumeCloudBinding() {
    const started = cloudEpoch;
    const draft = state;
    try {
      storedCloudBinding = storage.getItem(cloudBindingKey);
      if (projects.active(library) || preserveInvalid || restore.issue) return;
      const rawDraft = storage.getItem(model.key);
      if (rawDraft !== JSON.stringify(model.validate(draft))) return;
      const resumed = await cloudApi.decodeBinding(storedCloudBinding, rawDraft, profiles.validate);
      if (!cloudApi.owns(person, resumed) || started !== cloudEpoch || state !== draft) return;
      cloudBinding = resumed;
      if (firstSave.pending) firstSave.reset();
      $("cloud-name").value = resumed.draftName ?? resumed.name;
      observeCloud();
    } catch { /* Keep the loaded draft separate from named online projects. */ }
  }

  function renderCloudCurrent() {
    const labels = {
      saved: "Guardado online",
      saving: "Guardando online…",
      pending: "Guardado online pendiente",
      offline: "Sin conexión. Guardado online pendiente.",
      conflict: "Conflicto online. Guardá una copia o volvé a abrir el proyecto.",
      invalid: cloudSaveError?.message ?? "Revisá el proyecto antes de guardarlo online.",
    };
    $("profile-name").textContent = person.name;
    $("cloud-current").textContent = foreignProject ?
      `${foreignProject.name} · ${foreignProject.folderName ?? "Sin asignar"} · Sólo lectura` : cloudBinding ?
      labels[cloudSavePhase] ?? labels.saved : projects.active(library) ? "Guardado en este dispositivo" :
      (firstSaveError?.message && firstSavePhase === "invalid" ? firstSaveError.message : labels[firstSavePhase]) ??
      "Se guarda en tu carpeta al empezar a construir.";
    const pill = $("mobile-cloud");
    const short = { saved: "Guardado online", saving: "Guardando…", pending: "Pendiente", offline: "Sin conexión",
      conflict: "Conflicto", invalid: "Revisar guardado" };
    const phase = foreignProject ? "readonly" : cloudBinding ? cloudSavePhase : firstSavePhase;
    if (pill.dataset.phase !== phase) {
      pill.dataset.phase = phase;
      pill.textContent = foreignProject ? "Sólo lectura" : short[phase] ?? short.saved;
    }
    pill.hidden = !foreignProject && (!compactMedia.matches || (!cloudBinding && !firstSavePhase));
    $("cloud-form").hidden = Boolean(foreignProject);
    $("foreign-actions").hidden = !foreignProject;
    renderHeaderProjects();
  }

  function renderHeaderProjects() {
    const select = $("header-project");
    const local = projects.active(library);
    const name = $("cloud-name").value.trim();
    const current = foreignProject ? { value: `foreign:${foreignProject.id}`, name: `${foreignProject.name} · Solo lectura` } :
      cloudBinding ? { value: `online:${cloudBinding.id}`, name: name || cloudBinding.name } :
        local ? { value: `local:${local.id}`, name: local.name } :
          { value: "draft", name: name || cloudApi.defaultProjectName };
    const online = ownCloudProjects.filter(item => cloudApi.owns(person, item) && `online:${item.id}` !== current.value);
    const saved = foreignProject ? [] : library.items.filter(item => `local:${item.id}` !== current.value);
    const options = JSON.stringify([current, online.map(({ id, name }) => [id, name]), saved.map(({ id, name }) => [id, name])]);
    if (options !== headerOptions) {
      headerOptions = options;
      select.replaceChildren(new Option(current.name, current.value, true, true));
      for (const [label, prefix, items] of [["Mi carpeta", "online", online], ["Este dispositivo", "local", saved]]) {
        if (!items.length) continue;
        const group = document.createElement("optgroup");
        group.label = label;
        group.append(...items.map(item => new Option(item.name, `${prefix}:${item.id}`)));
        select.append(group);
      }
    }
    select.value = current.value;
    select.title = current.name;
  }

  function observeCloud() {
    if (!foreignProject && cloudApi.owns(person, cloudBinding)) cloudAutosave.observe(cloudBinding, model.validate(state), $("cloud-name").value);
    else renderCloudCurrent();
  }

  function renderCloud(selectId) {
    const list = $("cloud-list");
    const selected = selectId ?? list.value;
    const date = new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeStyle: "short" });
    list.replaceChildren(new Option("Elegí un proyecto", ""), ...cloudProjects.map(project =>
      new Option(`${project.name} · ${date.format(new Date(project.updatedAt))}`, project.id)));
    list.value = cloudProjects.some(project => project.id === selected) ? selected : "";
    cloudActions();
    renderCloudCurrent();
  }

  function cloudActions() {
    const selected = cloudProjects.find(project => project.id === $("cloud-list").value);
    $("folder-list").disabled = cloudBusy;
    $("cloud-list").disabled = cloudBusy;
    $("cloud-open").disabled = cloudBusy || !selected;
    const active = activeProject();
    const undo = deletedProject();
    const busy = cloudBusy || projectSwitching || folderSwitching;
    $("cloud-delete").hidden = !active;
    $("cloud-delete").disabled = busy || !active;
    $("cloud-save").hidden = active?.source !== "local";
    $("cloud-copy").hidden = !active;
    for (const id of ["cloud-save", "cloud-copy", "cloud-restore"]) $(id).disabled = busy || Boolean(foreignProject);
    for (const id of ["folder-change", "cloud-refresh", "foreign-copy", "foreign-return"]) $(id).disabled = cloudBusy;
    $("folder-change").disabled ||= folderSwitching;
    $("cloud-restore").hidden = !undo;
    $("cloud-restore").setAttribute("aria-label", undo ? `Deshacer eliminación de ${undo.project.name}` : "Deshacer eliminación");
    $("cloud-restore").title = undo?.project.name ?? "";
    $("header-project").disabled = cloudBusy || projectSwitching || folderSwitching;
    $("restart").disabled = cloudBusy || projectSwitching || folderSwitching || Boolean(foreignProject);
    $("cloud-open").disabled ||= projectSwitching || folderSwitching;
    $("folder-change").disabled ||= projectSwitching;
    $("project-new").disabled = busy;
    $("project-import").disabled = busy;
  }

  function activeProject() {
    if (foreignProject) return undefined;
    if (cloudApi.owns(person, cloudBinding)) return { source: "online", project: cloudBinding };
    const project = projects.active(library);
    return project ? { source: "local", project } : undefined;
  }

  function deletedProject() {
    if (foreignProject) return undefined;
    const local = library.deletedProject;
    const online = cloudApi.owns(person, deletedCloudProject) ? deletedCloudProject : null;
    if (local && (!online || local.updatedAt > online.updatedAt)) return { source: "local", project: local };
    return online ? { source: "online", project: online } : undefined;
  }

  async function refreshCloud(selectId) {
    if (browsingFolder === person.id) ownCloudProjects = cloudProjects = await cloud.list(person.id);
    else [cloudProjects, ownCloudProjects] = await Promise.all([cloud.list(browsingFolder), cloud.list(person.id)]);
    renderCloud(selectId);
  }

  function cacheOwnProject(project) {
    const { data, ...summary } = project;
    ownCloudProjects = [summary, ...ownCloudProjects.filter(item => item.id !== summary.id)];
    if (browsingFolder === person.id) cloudProjects = ownCloudProjects;
  }

  function renderFolders() {
    const list = $("folder-list");
    list.replaceChildren(...folders.map(folder => new Option(
      folder.id === person.id ? `${folder.name} (mi carpeta)` : folder.name, folder.id)));
    if (hasUnassigned) list.add(new Option("Sin asignar", "unassigned"));
    if (![...list.options].some(option => option.value === browsingFolder)) browsingFolder = person.id;
    list.value = browsingFolder;
  }

  async function refreshFolders() {
    const result = await cloud.folders();
    const own = result.folders.find(folder => folder.id === person.id) ?? person;
    folders = [own, ...result.folders.filter(folder => folder.id !== person.id)];
    hasUnassigned = result.hasUnassigned;
    renderFolders();
  }

  async function refreshAfterWrite(selectId) {
    try { await refreshCloud(selectId); } catch {
      // The write was acknowledged. A list failure does not undo it.
      cloudActions();
    }
  }

  async function cloudAction(run, quietly = false) {
    if (cloudBusy) return;
    cloudBusy = true;
    cloudActions();
    if (!quietly) status("cloud-status", "Conectando con la biblioteca online…");
    try {
      return await run();
    } catch (error) {
      if (quietly) throw error;
      const extra = error.latest ? " Tu diseño sigue abierto. Podés guardar una copia o abrir la versión de la biblioteca." : "";
      status("cloud-status", error.message + extra, true);
    } finally {
      cloudBusy = false;
      cloudActions();
      cloudAutosave.wake();
      firstSave.wake();
    }
  }

  function persistDevice(libraryData, draft) {
    requireProjectStorage();
    libraryVersion = projects.persist(storage, libraryData, draft, libraryVersion);
    library = libraryData;
  }

  function archiveNamedDraft() {
    const local = projects.active(library);
    if (local) persistDevice(projects.saveProject(library, state, local.name), state);
  }

  function acceptCloudSave(project, input) {
    if (!cloudApi.owns(person, project)) throw new Error("El proyecto pertenece a otra carpeta.");
    cloudBinding = cloudApi.bind(project);
    if ($("cloud-name").value === input) $("cloud-name").value = project.name;
    const remembered = rememberCloudBinding();
    observeCloud();
    return remembered;
  }

  const cloudAutosave = cloudApi.autosave({
    available: () => !cloudBusy && !foreignProject && cloudApi.owns(person, cloudBinding),
    write: ({ binding, draft, name }) => cloudAction(() => {
      let cleanName;
      try { cleanName = projects.cleanName(name); } catch (error) {
        error.status = 400;
        throw error;
      }
      if (!cloudApi.owns(person, binding)) throw new Error("El proyecto pertenece a otra carpeta.");
      return cloud.save(binding.id, { actingFolderId: person.id, name: cleanName, data: draft, revision: binding.revision });
    }, true),
    accept: (project, target) => {
      acceptCloudSave(project, target.name);
      cacheOwnProject(project);
      renderCloud();
    },
    changed: (phase, error) => {
      cloudSavePhase = phase;
      cloudSaveError = error;
      if (phase === "conflict" && cloudBinding && !cloudBinding.conflict) {
        cloudBinding = { ...cloudBinding, conflict: true };
        void rememberCloudBinding();
      }
      renderCloudCurrent();
    },
  });

  const firstSave = cloudApi.firstSave({
    storage,
    folder: person,
    available: () => cloudReady && !cloudBusy && !foreignProject && !cloudBinding &&
      !projects.active(library) && !preserveInvalid && !projectRestore.issue,
    prepare: () => {
      requireStoredDraft(state, "No se pudo guardar tu borrador en este dispositivo antes del primer guardado online.");
      const input = $("cloud-name");
      const name = projects.cleanName(input.value.trim() || cloudApi.defaultProjectName);
      input.value = name;
      return { name, data: profiles.validate(state) };
    },
    validate: profiles.validate,
    write: payload => cloudAction(() => cloud.create(payload), true),
    accept: async project => {
      const remembered = acceptCloudSave(project, project.name);
      cacheOwnProject(project);
      renderCloud(project.id);
      status("cloud-status");
      return remembered;
    },
    changed: (phase, error) => {
      firstSavePhase = phase;
      firstSaveError = error;
      renderCloudCurrent();
    },
  });

  async function createCloud() {
    if (foreignProject) return;
    const input = $("cloud-name").value;
    const name = projects.cleanName(input);
    const draft = model.validate(state);
    const started = cloudEpoch;
    archiveNamedDraft();
    const signature = JSON.stringify({ name, data: draft });
    if (pendingCloudCreation?.signature !== signature) pendingCloudCreation = { signature, id: crypto.randomUUID() };
    const project = await cloud.create({ actingFolderId: person.id, name, data: draft, idempotencyKey: pendingCloudCreation.id });
    if (started === cloudEpoch) pendingCloudCreation = null;
    if (started === cloudEpoch) {
      try {
        if (projects.active(library)) persistDevice(projects.switchProject(library, state, { kind: "new" }).library, state);
        firstSave.reset();
        cloudAutosave.reset();
        acceptCloudSave(project, input);
        renderProjects({ updateName: false });
      } catch {
        status("cloud-status", "Guardado online. Abrí el proyecto desde la lista para seguir editando esa versión.");
        await refreshAfterWrite(project.id);
        return;
      }
    }
    status("cloud-status", "");
    await refreshAfterWrite(project.id);
  }

  async function openCloud(id) {
    if (!id) return;
    const before = state;
    const input = $("cloud-name").value;
    const started = cloudEpoch;
    const project = await cloud.open(id);
    if (started !== cloudEpoch) return;
    if (state !== before || $("cloud-name").value !== input) {
      throw new Error("El diseño cambió mientras se abría el proyecto. Volvé a elegir Abrir online.");
    }
    const draft = profiles.validate(project.data);
    if (!cloudApi.owns(person, project)) {
      if (!foreignProject) {
        save();
        suspendedDraft = { state, undo: moduleUndo };
      }
      foreignProject = project;
      cloudEpoch++;
      cloudAutosave.reset();
      applyProjectDraft(draft);
      fitCompactProject();
      renderCloud(id);
      status("cloud-status", "");
      if (compactMedia.matches) closeMobileSheet(canvas);
      return;
    }
    activateOwnCloud(project, draft);
  }

  function activateOwnCloud(project, draft = profiles.validate(project.data)) {
    if (!cloudApi.owns(person, project)) throw new Error("El proyecto pertenece a otra carpeta.");
    const current = suspendedDraft?.state ?? state;
    const currentWasSaved = cloudApi.owns(person, cloudBinding) && !cloudApi.dirty(cloudBinding, profiles.validate(current), $("cloud-name").value);
    const archived = projects.active(library) || !currentWasSaved ?
      projects.switchProject(library, current, { kind: "new" }).library : library;
    persistDevice(archived, draft);
    foreignProject = suspendedDraft = null;
    detachCloud();
    applyProjectDraft(draft);
    fitCompactProject();
    cloudBinding = cloudApi.bind(project);
    cacheOwnProject(project);
    $("cloud-name").value = project.name;
    void rememberCloudBinding();
    observeCloud();
    renderProjects();
    renderCloud(project.id);
    status("cloud-status", `Proyecto abierto · ${project.name}`);
    if (compactMedia.matches) closeMobileSheet(canvas);
  }

  function returnOwnDraft() {
    if (!foreignProject || cloudBusy) return;
    const previous = suspendedDraft;
    foreignProject = suspendedDraft = null;
    cloudEpoch++;
    cloudAutosave.reset();
    applyProjectDraft(previous.state, previous.undo);
    observeCloud();
    renderCloud();
    status("cloud-status", "Volviste a tu proyecto.");
    if (compactMedia.matches) closeMobileSheet(canvas);
  }

  async function copyForeign() {
    if (!foreignProject) return;
    const source = foreignProject;
    const signature = `foreign:${source.id}:${source.revision}`;
    if (pendingCloudCreation?.signature !== signature) pendingCloudCreation = { signature, id: crypto.randomUUID() };
    const copy = await cloud.create({
      actingFolderId: person.id, name: source.name, data: source.data, idempotencyKey: pendingCloudCreation.id,
    });
    if (foreignProject !== source) return;
    browsingFolder = person.id;
    renderFolders();
    activateOwnCloud(copy);
    await refreshAfterWrite(copy.id);
  }

  async function deleteCloud(project) {
    if (foreignProject || !cloudApi.owns(person, project)) return;
    requireProjectStorage();
    storeCloudUndo(await cloud.remove(project.id, project.revision, person.id));
    detachCloud();
    cloudProjects = cloudProjects.filter(item => item.id !== project.id);
    ownCloudProjects = ownCloudProjects.filter(item => item.id !== project.id);
    renderCloud();
    const draft = profiles.initial();
    persistDevice(library, draft);
    applyProjectDraft(draft);
    fitCompactProject();
    renderProjects();
    status("cloud-status", `Proyecto eliminado online · ${project.name}`);
  }

  function storeCloudUndo(entry) {
    deletedCloudProject = entry;
    try {
      if (entry) storage.setItem(cloudUndoKey, JSON.stringify(entry));
      else storage.removeItem(cloudUndoKey);
    } catch { /* Keep the undo in memory when storage is unavailable. */ }
  }

  $("cloud-form").addEventListener("submit", event => {
    event.preventDefault();
    if (activeProject()?.source === "local") void cloudAction(createCloud);
  });
  $("cloud-copy").addEventListener("click", () => {
    const active = activeProject();
    if (!active) return;
    void switchProjectView(() => active.source === "local" ? saveNamedProject(true) : cloudAction(createCloud, true));
  });
  $("cloud-name").addEventListener("input", () => {
    observeCloud();
    if (cloudBinding) void rememberCloudBinding();
  });
  $("cloud-name").addEventListener("change", event => {
    const active = activeProject();
    if (active?.source === "local" && event.target.value.trim() !== active.project.name) saveNamedProject();
  });
  window.addEventListener("online", () => {
    cloudAutosave.online();
    firstSave.online();
    if (!cloudReady) void cloudAction(initializeCloud);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) void cloudAutosave.flush();
  });
  $("cloud-list").addEventListener("change", cloudActions);
  $("folder-list").addEventListener("change", () => {
    browsingFolder = $("folder-list").value;
    cloudProjects = [];
    renderCloud();
    void cloudAction(async () => {
      await refreshCloud();
      status("cloud-status", cloudProjects.length ? "" : "Esta carpeta está vacía.");
    });
  });
  function pendingOwnChanges(draft = suspendedDraft?.state ?? state) {
    return cloudApi.owns(person, cloudBinding) && cloudApi.dirty(cloudBinding, profiles.validate(draft), $("cloud-name").value);
  }

  function requireStoredDraft(draft = state, message = "No se pudo guardar tu borrador antes de cambiar de nombre. Volvé a tu proyecto y descargá un respaldo.") {
    if (storage?.getItem(profiles.key) !== JSON.stringify(profiles.validate(draft))) {
      const error = new Error(message);
      error.status = 400;
      throw error;
    }
  }

  function saveBeforeNavigation(localMessage) {
    return cloudApi.flushBeforeFolderSwitch({
      persist: () => { save(); requireStoredDraft(state, localMessage); },
      queue: { flush: async () => { await firstSave.flush(true); await cloudAutosave.flush(true); } },
      remember: rememberCloudBinding,
      pending: () => pendingOwnChanges() || firstSave.pending,
    });
  }

  async function switchPerson() {
    if (cloudBusy || folderSwitching || projectSwitching) return;
    closeProfile(true);
    status("header-project-status");
    folderSwitching = true;
    cloudActions();
    scene?.stopMoving();
    try {
      let pending;
      if (foreignProject) {
        requireStoredDraft(suspendedDraft.state);
        pending = pendingOwnChanges();
      } else {
        pending = await saveBeforeNavigation();
      }
      await cloudAction(async () => {
        const notice = pending ? "Quedaron cambios pendientes online. Tu borrador está guardado en este dispositivo." : "";
        const next = await choosePerson(true, notice);
        if (next && next.id !== person.id) {
          cloudEpoch++;
          cloudReady = false;
          cloudAutosave.reset();
          window.location.reload();
        } else status("cloud-status", "");
      });
    } catch (error) {
      status("header-project-status", error.message, true);
      status("cloud-status", error.message, true);
    } finally {
      folderSwitching = false;
      cloudActions();
    }
  }
  $("folder-change").addEventListener("click", () => void switchPerson());
  $("foreign-copy").addEventListener("click", () => void cloudAction(copyForeign));
  $("foreign-return").addEventListener("click", returnOwnDraft);
  async function switchProjectView(open) {
    if (cloudBusy || folderSwitching || projectSwitching) return false;
    closeProfile();
    projectSwitching = true;
    cloudActions();
    status("header-project-status");
    scene?.stopMoving();
    try {
      if (!foreignProject) {
        const pending = await saveBeforeNavigation("No se pudo guardar tu borrador en este dispositivo. Descargá un respaldo.");
        if (pending) throw new Error("No se pudo guardar online. Tu borrador sigue abierto.");
      }
      return await open();
    } catch (error) {
      status("header-project-status", error.message, true);
      status("cloud-status", error.message, true);
      return false;
    } finally {
      projectSwitching = false;
      cloudActions();
      renderHeaderProjects();
    }
  }

  $("header-project").addEventListener("change", event => {
    const choice = event.target.value;
    renderHeaderProjects();
    const [source, id] = choice.split(":");
    if (source === "online" && ownCloudProjects.some(project => project.id === id && cloudApi.owns(person, project))) {
      if (foreignProject || cloudBinding?.id !== id) void switchProjectView(() => cloudAction(() => openCloud(id), true));
    } else if (!foreignProject && source === "local" && id !== library.activeId) {
      void switchProjectView(() => {
        if (!changeProject({ kind: "open", id }, "Proyecto abierto")) {
          throw new Error($("project-status").textContent || "No se pudo abrir el proyecto.");
        }
      });
    }
  });
  $("cloud-open").addEventListener("click", () => {
    const id = $("cloud-list").value;
    if (id && (foreignProject || cloudBinding?.id !== id)) void switchProjectView(() => cloudAction(() => openCloud(id), true));
  });
  $("cloud-refresh").addEventListener("click", () => void cloudAction(async () => {
    if (!cloudReady) return initializeCloud();
    await refreshFolders();
    await refreshCloud();
    status("cloud-status", cloudProjects.length ? "" : "Esta carpeta está vacía.");
  }));
  $("cloud-delete").addEventListener("click", () => {
    const active = activeProject();
    if (!active || !window.confirm(`¿Eliminar “${$("cloud-name").value.trim() || active.project.name}”? Podés deshacer la última eliminación.`)) return;
    void switchProjectView(() => {
      const current = activeProject();
      if (!current || current.project.id !== active.project.id || current.source !== active.source) return;
      if (current.source === "online") return cloudAction(() => deleteCloud(current.project), true);
      const next = projects.deleteProject(library, state, current.project.id);
      persistDevice(next.library, next.draft);
      detachCloud();
      applyProjectDraft(next.draft);
      fitCompactProject();
      renderProjects();
      status("project-status", `Proyecto eliminado · ${current.project.name}`);
      $("cloud-restore").focus({ preventScroll: true });
    });
  });
  $("cloud-restore").addEventListener("click", () => void cloudAction(async () => {
    const target = deletedProject();
    if (!target) return;
    if (target.source === "local") {
      const next = projects.restoreDeleted(library);
      persistDevice(next.library);
      renderProjects({ updateName: false });
      status("cloud-status", `Proyecto restaurado · ${next.project.name}`);
      return;
    }
    const restored = await cloud.restore(target.project.id, target.project.revision, person.id);
    storeCloudUndo(null);
    cacheOwnProject(restored);
    status("cloud-status", `Proyecto restaurado online · ${restored.name}`);
    await refreshAfterWrite(restored.id);
  }));

  renderProjects();
  renderFolders();
  renderCloud();
  status("project-status", projectRestore.issue || projectRestore.notice || "", Boolean(projectRestore.issue));
  async function initializeCloud() {
    await resumeCloudBinding();
    await refreshFolders();
    await refreshCloud();
    const candidate = () => cloudApi.defaultProject({
      folder: person, items: cloudProjects, fresh: canResumeDefault && !cloudBinding && !foreignProject,
      draft: profiles.validate(state), initial: profiles.initial(), pending: firstSave.pending,
    });
    const existing = candidate();
    if (existing) {
      const project = await cloud.open(existing.id);
      if (candidate()?.id === existing.id) activateOwnCloud(project);
    }
    canResumeDefault = false;
    cloudReady = true;
    status("cloud-status", cloudProjects.length ? "" : "Esta carpeta está vacía.");
  }
  void cloudAction(initializeCloud);

  function update(next, message, stayInPlan = false) {
    if (foreignProject) return;
    const startsProject = !cloudBinding && !projects.active(library) && !cloudApi.sameContent(profiles.validate(state), profiles.validate(next));
    if (!stayInPlan) cancelWallDrawing();
    const content = ["stage", "modules", "partitions", "openings", "poses", "removedWalls", "removedObjects", "addedObjects"];
    if (moduleUndo && content.some(key => state[key] !== next[key])) clearModuleUndo();
    state = next;
    render();
    save();
    if (startsProject) firstSave.enqueue();
    if (message) $("action-message").textContent = message;
  }

  function status(id, message = "", error = false) {
    $(id).textContent = message;
    $(id).dataset.error = String(error);
    if (id === "draw-status" && compactMedia.matches) {
      const note = $("mobile-draw-status");
      note.textContent = error ? message : "";
      note.dataset.error = String(error);
    }
  }

  function clearModuleUndo() {
    moduleUndo = null;
    $("undo-module-delete").hidden = true;
    status("module-removal-status");
  }

  function renderLayers(free) {
    const canDraw = free && scene?.available() && !foreignProject;
    $("draw-tools").hidden = !canDraw;
    for (const button of buildCategories) {
      button.disabled = !free || Boolean(foreignProject) ||
        (button.dataset.buildCategory === "modules" ? !model.openSlots(state).length : !canDraw);
    }
    $("select-plan").disabled = !canDraw;
    $("module-select").disabled = !free || pendingSlot !== null;
    $("module-type").disabled = !free || Boolean(foreignProject) || pendingSlot !== null;
    $("view-layers").hidden = !compactMedia.matches && (!free || !scene?.available() || Boolean(drawing));
    for (const id of ["toggle-interiors", "toggle-walls", "toggle-roof"]) $(id).disabled = !free || !scene?.available() || Boolean(drawing);
    const interiors = state.view.wallsHidden && state.view.roofHidden;
    $("toggle-interiors").setAttribute("aria-pressed", String(interiors));
    $("toggle-interiors").textContent = interiors ? "Mostrar exterior" : "Ver interiores";
    for (const [button, hidden, name] of [
      [$("toggle-walls"), state.view.wallsHidden, "paredes"],
      [$("toggle-roof"), state.view.roofHidden, "cubierta"],
    ]) {
      button.setAttribute("aria-pressed", String(hidden));
      button.textContent = `${hidden ? "Mostrar" : "Ocultar"} ${name}`;
    }
  }

  const partitionMode = mode => mode === "wall" || mode === "mesh";
  const partitionName = id => `${state.partitions.find(item => item.id === id)?.material === "mesh" ? "Alambrado" : "Tabique"} ${id.slice(2)}`;
  const activeSelection = () => drawing ? drawing.selection : directSelection;
  const selectionWalls = () => drawing?.walls ?? model.openingPlan(state);

  function wallName(key) {
    if (key.startsWith("internal:")) return partitionName(key.slice(9));
    if (model.grid) {
      const face = selectionWalls().find(wall => wall.key === key)?.face;
      return { north: "Pared norte", south: "Pared sur", east: "Pared este", west: "Pared oeste" }[face] ?? "Pared";
    }
    if (key.startsWith("left:")) return "Pared lateral izquierda";
    if (key.startsWith("right:")) return "Pared lateral derecha";
    const segment = selectionWalls().find(wall => wall.key === key);
    return segment?.fixed > Number(key.slice(4)) * bay ? "Pared del frente" : "Pared del fondo";
  }

  function selectionDetails(selection) {
    if (selection?.kind === "opening") {
      return selectionWalls().find(wall => wall.key === selection.key)?.openings.find(item => item.id === selection.id);
    }
    if (selection?.kind === "wall") return selectionWalls().find(wall => wall.key === selection.key);
    if (selection?.kind === "partition") return state.partitions.find(item => item.id === selection.id);
    return scenePieces.find(item => item.id && item.id === selection?.id);
  }

  function renderPlanContext() {
    const canUndo = Boolean(drawing?.chainHistory?.length);
    $("undo-wall-drawing").hidden = !canUndo;
    $("close-wall-drawing").hidden = !canUndo || drawing.chainHistory.length < 3 || wallPointsMatch(drawing.anchor, drawing.chainStart);
    const selection = activeSelection();
    const detail = selectionDetails(selection);
    const visible = Boolean(detail && !foreignProject && (!drawing || drawing.mode === "select"));
    $("plan-selection").hidden = !visible;
    canvas.parentElement.classList.toggle("has-direct-selection", visible && !drawing);
    const remove = $("selection-delete");
    const finish = $("finish-plan");
    if (visible && drawing && ["wall", "partition"].includes(selection.kind)) {
      if (finish.previousElementSibling !== remove) finish.before(remove);
    } else {
      const actions = $("plan-selection").querySelector(".sim-plan-actions");
      if (remove.parentElement !== actions) actions.append(remove);
    }
    if (!visible) return;
    const opening = selection.kind === "opening";
    const object = selection.kind === "object";
    const wall = selection.kind === "wall";
    $("selection-name").textContent = opening ?
      `${detail.kind === "door" ? "Puerta" : "Ventana"} · ${number(detail.width, 2)} × ${number(detail.height, 2)} m` :
      object ? objectNames[detail.kind] : wall ? wallName(selection.key) : `${partitionName(selection.id)} · ${number(detail.length, 2)} m`;
    $("selection-move").hidden = wall;
    $("selection-duplicate").hidden = wall;
    $("selection-material").hidden = selection.kind !== "partition";
    $("selection-material").textContent = detail.material === "mesh" ? "Convertir en pared" : "Convertir en alambrado";
    $("selection-rotate").hidden = !object;
    for (const button of contextualOpenings) button.hidden = !(wall || selection.kind === "partition");
    for (const button of resizeButtons) button.hidden = !opening;
  }

  function drawingUi(active) {
    if (active) scene?.stopMoving();
    const mode = drawing?.mode;
    const newWall = partitionMode(mode) && !drawing.partitionId && !drawing.copy;
    for (const [action, button] of Object.entries(planButtons)) $(button).setAttribute("aria-pressed", String(mode === action && (!partitionMode(action) || newWall)));
    $("finish-plan").hidden = !active;
    $("mobile-edit-module").hidden = !compactMedia.matches || mode !== "select";
    $("object-catalog").hidden = !compactMedia.matches && (mode !== "addObject" || Boolean(drawing.copy));
    canvas.parentElement.classList.toggle("is-drawing", active);
    $("camera-help").textContent = partitionMode(mode) ? "Vista en planta · el trazo se alinea a lo ancho o a lo largo" :
      mode ? "Puertas en naranja · ventanas en celeste · Esc termina" : "Arrastrá para girar · rueda o pellizco para acercar";
    canvas.setAttribute("aria-label", partitionMode(mode) ? "Plano de dibujo con norte arriba. Marcá los puntos del trazado. También podés usar las flechas y Enter." :
      mode ? "Plano del módulo. Marcá una pared o abertura. También podés usar las flechas y Enter." :
        "Modelo tridimensional. Usá las flechas para girar y más o menos para acercar o alejar.");
    renderLayers(editingReady());
    renderPlanContext();
    scene?.layers();
    scene?.refreshMarks();
  }

  function cancelWallDrawing(focus = false) {
    clearDirectSelection();
    if (!drawing) return;
    const mode = drawing.mode;
    drawing = null;
    if (buildCategory === "manage") closeMobileBuild();
    status("draw-measure");
    status("draw-status", focus ? (partitionMode(mode) ? "Dibujo terminado." : "Edición en planta terminada.") : "");
    drawingUi(false);
    if (focus) planButtonFor(mode).focus({ preventScroll: true });
  }

  function clearDirectSelection() {
    if (!directSelection) return;
    directSelection = null;
    status("draw-status");
    renderPlanContext();
    scene?.refreshMarks();
  }

  function planButtonFor(mode) {
    if (!compactMedia.matches || mode === "select") return $(planButtons[mode] ?? "select-plan");
    const category = partitionMode(mode) || mode === "erase" ? "walls" :
      mode === "addObject" || mode === "object" ? "objects" : "openings";
    return buildCategories.find(button => button.dataset.buildCategory === category);
  }

  function wallPointsMatch(a, b) {
    return Math.hypot(a.x - b.x, a.z - b.z) < .001;
  }

  function undoWallSegment() {
    const previous = drawing?.chainHistory?.pop();
    if (!previous) return;
    drawing.anchor = previous.anchor;
    drawing.chainStart = previous.chainStart;
    drawing.keyboard = previous.anchor;
    drawing.cursor = null;
    drawing.draft = null;
    status("draw-measure");
    status("draw-status", "Tramo deshecho. Marcá el próximo punto.");
    update({ ...state, partitions: previous.partitions }, "", true);
    canvas.focus({ preventScroll: true });
  }

  function closeWallDrawing() {
    if (!drawing?.chainHistory || drawing.chainHistory.length < 3 || wallPointsMatch(drawing.anchor, drawing.chainStart)) return;
    markWallPoint(drawing.chainStart, true, 0, true);
    canvas.focus({ preventScroll: true });
  }

  function markWallPoint(worldPoint, commit, hitRadius, requireClosure = false) {
    if (!drawing || !worldPoint) return;
    const id = drawing.partitionId ?? drawing.copy?.id;
    const original = id ? state.partitions.find(partition => partition.id === id) : null;
    const slot = original?.slot ?? drawing.slot;
    let point;
    try {
      const start = drawing.chainStart;
      if (start) {
        const axis = Math.abs(worldPoint.x - drawing.anchor.x) >= Math.abs(worldPoint.z - drawing.anchor.z) ? "x" : "z";
        if (Math.hypot(worldPoint.x - start.x, worldPoint.z - start.z) <= hitRadius) worldPoint = start;
        else if (Math.abs(worldPoint[axis] - start[axis]) <= hitRadius) worldPoint = { ...worldPoint, [axis]: start[axis] };
      }
      point = model.planPoint(state, worldPoint, drawingModules());
      if (original) model.drawingPoint(slot, point, state);
    } catch (error) {
      if (commit) status("draw-status", error.message, true);
      drawing.cursor = null;
      drawing.draft = null;
      status("draw-measure");
      scene?.refreshMarks();
      return;
    }
    drawing.cursor = point;
    drawing.keyboard = { x: worldPoint.x, z: worldPoint.z };
    if (!drawing.anchor) {
      if (commit) {
        drawing.anchor = point;
        status("draw-status", "Inicio marcado. Marcá el final.");
      }
      scene?.refreshMarks();
      return;
    }
    const mode = drawing.mode;
    try {
      let next;
      let segments;
      let length;
      if (original) {
        const value = model.partitionBetween(model.drawingPoint(slot, drawing.anchor, state), model.drawingPoint(slot, point, state));
        next = drawing.copy ? model.duplicatePartition(state, id, value) : model.changePartition(state, id, value);
        segments = [{ ...value, slot }];
        length = value.length;
      } else {
        next = model.drawPartition(state, drawing.anchor, point, mode === "mesh" ? "mesh" : undefined);
        ({ segments, length } = next);
      }
      if (commit) {
        if (drawing.copy) {
          drawing.selection = { kind: "partition", id: next.id };
          const duplicated = next.data.partitions.find(item => item.id === next.id);
          finishSelectionChange(next.data, duplicated.material === "mesh" ? "Alambrado duplicado." : "Tabique duplicado.");
        } else if (drawing.partitionId) finishSelectionChange(next.data, `${partitionName(next.id)} movido.`);
        else {
          const axis = segments[0].axis;
          const forward = point[axis] > drawing.anchor[axis];
          const endpoint = (segment, end) => {
            const cell = model.bounds(cellOf(segment.slot));
            return {
              x: cell.x + segment.x + (end && axis === "x" ? segment.length : 0),
              z: cell.z + segment.z + (end && axis === "z" ? segment.length : 0),
            };
          };
          const from = endpoint(forward ? segments[0] : segments.at(-1), !forward);
          const to = endpoint(forward ? segments.at(-1) : segments[0], forward);
          if (requireClosure && (!wallPointsMatch(from, drawing.anchor) || !wallPointsMatch(to, drawing.chainStart))) {
            throw new Error("Marcá una esquina alineada con el primer punto para cerrar el trazado.");
          }
          (drawing.chainHistory ??= []).push({ anchor: drawing.chainStart ? drawing.anchor : from, chainStart: drawing.chainStart, partitions: state.partitions });
          drawing.chainStart ??= from;
          drawing.anchor = to;
          drawing.keyboard = drawing.anchor;
          drawing.cursor = null;
          drawing.draft = null;
          status("draw-measure");
          const label = mode === "mesh" ? "Alambrado creado" : "Tabique creado";
          status("draw-status", "Marcá el próximo punto o tocá Terminar.");
          update(next.data, `${label} · ${number(length, 2)} m`, true);
        }
        return;
      }
      const previous = drawing.draft?.segments;
      if (previous?.length === segments.length && segments.every((segment, index) =>
        ["slot", "axis", "x", "z", "length"].every(key => segment[key] === previous[index][key]))) return;
      drawing.draft = { segments };
      status("draw-measure", `${number(length, 2)} m`);
    } catch (error) {
      drawing.draft = null;
      status("draw-measure", error.message, true);
      if (commit) status("draw-status", requireClosure ? error.message : "Marcá otro punto final.", true);
    }
    scene?.refreshMarks();
  }

  function drawingModules() {
    if (drawing.mode === "select") return state.modules;
    if (partitionMode(drawing.mode) && !drawing.partitionId && !drawing.copy) return model.wallDrawingModules(state);
    return ["object", "addObject"].includes(drawing.mode) ? [cellOf(drawing.slot)] : model.planModules(state);
  }

  function startPlan(mode) {
    if (!editingReady() || foreignProject) return;
    if (drawing?.mode === mode && !drawing.partitionId && !drawing.copy) {
      cancelWallDrawing(true);
      return;
    }
    const selected = state.modules.find(module => module.slot === state.selected);
    if (!scene?.available() || !selected) return;
    if (!["select", "addObject"].includes(mode) && !model.partitionable(selected.type)) {
      status("draw-status", "Este tipo de módulo no admite paredes ni alambrados.", true);
      return;
    }
    cancelWallDrawing();
    if (pendingSlot !== null) cancelPlacement();
    scene.endWalk();
    const { x, z } = model.bounds(selected);
    const keyboard = { x: x + width / 2, z: z + bay / 2 };
    drawing = { mode, slot: selected.slot, anchor: null, cursor: null, draft: null, keyboard, walls: model.openingPlan(state), source: null };
    hoverSlot = null;
    canvas.style.cursor = "";
    drawingUi(true);
    status("draw-status", partitionMode(mode) ? "Marcá el inicio sobre el piso." :
      mode === "select" ? "Tocá una pared, una abertura o un objeto." :
        mode === "erase" ? "Tocá una pared para borrarla junto con sus aberturas." :
          mode === "addObject" ? "Elegí un objeto y marcá su lugar en el piso." :
            mode === "move" ? "Elegí la puerta o ventana que querés mover." : "Marcá una pared para colocar. Podés agregar varias.");
    if (mode === "addObject") {
      $("catalog-object").focus({ preventScroll: true });
      return;
    }
    canvas.focus({ preventScroll: true });
    if (!compactMedia.matches) canvas.scrollIntoView({ block: "nearest" });
  }
  for (const [mode, button] of Object.entries(planButtons)) $(button).addEventListener("click", () => {
    const before = drawing;
    startPlan(mode);
    if (compactMedia.matches && drawing !== before) closeMobileBuild(canvas);
  });
  $("finish-plan").addEventListener("click", () => cancelWallDrawing(true));
  $("undo-wall-drawing").addEventListener("click", undoWallSegment);
  $("close-wall-drawing").addEventListener("click", closeWallDrawing);
  function markOpeningPoint(point, commit, hitRadius) {
    const { mode, walls, source } = drawing;
    drawing.keyboard = { x: point.x, z: point.z };
    if (mode === "move" && !source) {
      drawing.marker = model.openingAtPoint(walls, point, hitRadius);
      if (commit) {
        if (drawing.marker) {
          drawing.source = drawing.marker;
          status("draw-status", "Abertura elegida. Marcá la pared y el lugar donde querés moverla.");
        } else {
          status("draw-status", "Tocá el marcador naranja o celeste de una abertura.", true);
        }
      }
      scene?.refreshMarks();
      return;
    }
    const opening = source?.opening ?? model.openingPreset(mode);
    const available = drawing.targetWall ? walls.filter(wall => wall.key === drawing.targetWall) : walls;
    const target = model.openingTarget(available, point, opening.width, hitRadius);
    if (!target) {
      drawing.draft = null;
      if (commit) status("draw-status", "Marcá sobre una pared del módulo.", true);
      status("draw-measure");
      scene?.refreshMarks();
      return;
    }
    if (!commit && drawing.draft?.key === target.wall.key && drawing.draft.center === target.center) return;
    drawing.draft = { key: target.wall.key, wall: target.wall, center: target.center, width: opening.width, valid: false };
    const label = opening.kind === "door" ? "Puerta" : "Ventana";
    try {
      if (!target.fits) throw new Error("La abertura no entra en esta pared.");
      const next = drawing.copy ? model.duplicateOpening(state, source.wall.key, opening.id, target.wall.key, target.center) :
        source ? model.moveOpening(state, source.wall.key, opening.id, target.wall.key, target.center) :
        model.changeOpening(state, target.wall.key, "", { ...opening, center: target.center });
      drawing.draft.valid = true;
      if (commit) {
        drawing.source = null;
        drawing.marker = null;
        drawing.draft = null;
        drawing.walls = model.openingPlan(next.data);
        if (drawing.selection) {
          drawing.selection = { kind: "opening", key: target.wall.key, id: next.id };
          finishSelectionChange(next.data, `${label} ${drawing.copy ? "duplicada" : "movida"}.`);
          return;
        }
        update(next.data, "", true);
        status("draw-measure");
        status("draw-status", `${label} ${source ? "movida. Elegí otra abertura." : "colocada. Marcá otra pared o terminá."}`);
        return;
      }
      status("draw-measure", `${label} · ${number(opening.width, 2)} m`);
    } catch (error) {
      status("draw-measure", error.message, true);
      if (commit) status("draw-status", "Elegí otro lugar en la pared.", true);
    }
    scene?.refreshMarks();
  }

  function markPlanPoint(point, commit, hitRadius = .26) {
    if (!drawing || !point) return;
    if (partitionMode(drawing.mode)) return markWallPoint(point, commit, hitRadius);
    if (drawing.mode === "object") return markObjectPoint(point, commit);
    if (drawing.mode === "erase") return markErasePoint(point, commit, hitRadius);
    if (drawing.mode === "addObject") return markAddObjectPoint(point, commit);
    if (drawing.mode !== "select") return markOpeningPoint(point, commit, hitRadius);
    drawing.keyboard = { x: point.x, z: point.z };
    if (commit) {
      const target = model.planModuleAt(state, point, drawing.walls);
      const switching = target && target.slot !== drawing.slot;
      if (switching) {
        drawing.slot = target.slot;
        drawing.walls = model.openingPlan(model.select(state, target.slot));
      }
      const cell = model.bounds(cellOf(drawing.slot));
      const visiblePieces = scenePieces.filter(piece => piece.x + piece.w / 2 >= cell.x && piece.x - piece.w / 2 <= cell.right &&
        piece.z + piece.d / 2 >= cell.z && piece.z - piece.d / 2 <= cell.far);
      drawing.selection = model.planSelection(drawing.walls, visiblePieces, point, hitRadius);
      status("draw-status", drawing.selection ? "" : "Tocá una pared, una abertura o un objeto.", !target && !drawing.selection);
      if (switching) return selectViewedModule(target.slot, true);
      renderPlanContext();
    }
    scene?.refreshMarks();
  }

  function finishSelectionChange(next, message) {
    if (!drawing) {
      update(next, "", true);
      status("draw-status", message);
      return;
    }
    Object.assign(drawing, { mode: "select", source: null, marker: null, eraseTarget: null, draft: null, anchor: null, partitionId: null, copy: null,
      walls: model.openingPlan(next) });
    update(next, "", true);
    drawingUi(true);
    status("draw-measure");
    status("draw-status", message);
  }

  function markErasePoint(point, commit, hitRadius) {
    drawing.keyboard = { x: point.x, z: point.z };
    const target = model.wallAtPoint(drawing.walls, point, hitRadius);
    drawing.eraseTarget = target;
    status("draw-measure", target ? `Borrar ${wallName(target.key).toLocaleLowerCase("es")}` : "");
    if (commit && target) {
      try {
        const name = wallName(target.key);
        const next = model.deleteWall(state, target.key);
        drawing.walls = model.openingPlan(next);
        drawing.eraseTarget = null;
        update(next, "", true);
        status("draw-measure");
        const article = target.key.startsWith("internal:") ? "el" : "la";
        status("draw-status", `Se eliminó ${article} ${name.toLocaleLowerCase("es")} con sus aberturas.`);
      } catch (error) { status("draw-status", error.message, true); }
    } else if (commit) status("draw-status", "Tocá una pared para borrarla.", true);
    scene?.refreshMarks();
  }

  function markAddObjectPoint(point, commit) {
    drawing.keyboard = { x: point.x, z: point.z };
    const copied = drawing.copy ? selectionDetails(drawing.copy) : null;
    const kind = copied?.kind ?? $("catalog-object").value;
    if (!kind) {
      if (commit) status("draw-status", "Elegí un objeto de la lista.", true);
      return;
    }
    const pose = { x: Math.round(point.x * 10) / 10, z: Math.round(point.z * 10) / 10, turns: copied?.turns ?? 0 };
    if (!commit && drawing.draft?.pose.x === pose.x && drawing.draft.pose.z === pose.z) return;
    drawing.draft = { pose, valid: false };
    try {
      const next = copied ? model.duplicateObject(state, copied.id, pose) : model.addObject(state, kind, pose);
      drawing.draft.valid = true;
      if (commit) {
        if (copied) {
          drawing.selection = { kind: "object", id: next.id };
          finishSelectionChange(next.data, "Objeto duplicado.");
          return;
        }
        drawing.draft = null;
        update(next.data, "", true);
        status("draw-status", `Objeto añadido · ${objectNames[kind]}. Tocá otro lugar para añadir uno más.`);
      }
      status("draw-measure");
    } catch (error) {
      status("draw-measure", error.message, true);
    }
    scene?.refreshMarks();
  }
  $("catalog-object").addEventListener("change", () => {
    if (compactMedia.matches && $("catalog-object").value && (drawing?.mode !== "addObject" || drawing.copy)) startPlan("addObject");
    if (drawing?.mode !== "addObject") return;
    drawing.draft = null;
    status("draw-measure");
    status("draw-status", $("catalog-object").value ? "Tocá el piso para colocar el objeto." : "Elegí un objeto de la lista.");
    scene?.refreshMarks();
    if (compactMedia.matches && $("catalog-object").value) closeMobileBuild(canvas);
    else if (!compactMedia.matches) canvas.focus();
  });

  function markObjectPoint(point, commit) {
    const object = selectionDetails(drawing.selection);
    if (!object) return;
    drawing.keyboard = { x: point.x, z: point.z };
    const pose = { x: Math.round(point.x * 10) / 10, z: Math.round(point.z * 10) / 10, turns: object.turns ?? 0 };
    if (!commit && drawing.draft?.pose.x === pose.x && drawing.draft.pose.z === pose.z) return;
    drawing.draft = { pose, valid: false };
    try {
      const next = model.moveObject(state, object.id, pose);
      if (commit) {
        finishSelectionChange(next, "Objeto movido.");
        return;
      }
      drawing.draft.valid = true;
      status("draw-measure");
    } catch (error) {
      status("draw-measure", error.message, true);
    }
    scene?.refreshMarks();
  }

  $("selection-move").addEventListener("click", () => {
    const selection = activeSelection();
    const detail = selectionDetails(selection);
    if (!detail || selection.kind === "wall") return;
    if (!drawing) {
      startPlan("select");
      if (!drawing) return;
      drawing.selection = selection;
    }
    if (selection.kind === "partition") Object.assign(drawing, { mode: "wall", partitionId: selection.id });
    else if (selection.kind === "object") drawing.mode = "object";
    else Object.assign(drawing, { mode: "move", source: { wall: drawing.walls.find(wall => wall.key === selection.key), opening: detail } });
    drawingUi(true);
    status("draw-status", selection.kind === "partition" ? "Marcá el nuevo inicio y el final del tabique." :
      selection.kind === "object" ? "Marcá el lugar del objeto." : "Marcá la nueva ubicación sobre una pared.");
    canvas.focus({ preventScroll: true });
  });
  $("selection-duplicate").addEventListener("click", () => {
    const selection = activeSelection();
    const detail = selectionDetails(selection);
    if (!detail || selection.kind === "wall") return;
    if (!drawing) {
      startPlan("select");
      if (!drawing) return;
      drawing.selection = selection;
    }
    drawing.copy = selection;
    if (selection.kind === "partition") drawing.mode = "wall";
    else if (selection.kind === "object") drawing.mode = "addObject";
    else Object.assign(drawing, { mode: "move", source: { wall: drawing.walls.find(wall => wall.key === selection.key), opening: detail } });
    drawingUi(true);
    status("draw-status", selection.kind === "partition" ? "Marcá el inicio y el final de la copia." :
      selection.kind === "object" ? "Marcá dónde colocar la copia." : "Tocá una pared para colocar la copia.");
    canvas.focus({ preventScroll: true });
  });
  $("selection-material").addEventListener("click", () => {
    const selection = activeSelection();
    const detail = selectionDetails(selection);
    if (!detail || selection.kind !== "partition") return;
    const mesh = detail.material !== "mesh";
    try {
      const next = model.setPartitionMaterial(state, selection.id, mesh ? "mesh" : undefined);
      finishSelectionChange(next, mesh ? "Tabique convertido en alambrado." : "Alambrado convertido en pared.");
    } catch (error) { status("draw-status", error.message, true); }
  });
  $("selection-delete").addEventListener("click", () => {
    const selection = activeSelection();
    if (!selection) return;
    try {
      const next = selection.kind === "opening" ? model.changeOpening(state, selection.key, selection.id, null).data :
        selection.kind === "object" ? model.deleteObject(state, selection.id) :
          model.deleteWall(state, selection.kind === "partition" ? model.partitionKey(selection.id) : selection.key);
      if (drawing) drawing.selection = null;
      else directSelection = null;
      finishSelectionChange(next, selection.kind === "opening" ? "Abertura eliminada." :
        selection.kind === "object" ? "Objeto eliminado." : "Pared y aberturas eliminadas.");
    } catch (error) { status("draw-status", error.message, true); }
  });
  $("selection-rotate").addEventListener("click", () => {
    const selection = activeSelection();
    const object = selectionDetails(selection);
    if (!object || selection.kind !== "object") return;
    try {
      const next = model.moveObject(state, object.id, { x: object.x, z: object.z, turns: ((object.turns ?? 0) + 1) % 4 });
      finishSelectionChange(next, "Objeto girado 90°.");
    } catch (error) { status("draw-status", error.message, true); }
  });
  for (const button of resizeButtons) button.addEventListener("click", () => {
    const selection = activeSelection();
    const opening = selectionDetails(selection);
    if (!opening || selection.kind !== "opening") return;
    const [field, delta] = button.dataset.resizeOpening.split(":");
    const value = { ...opening, [field]: Number((opening[field] + Number(delta)).toFixed(4)) };
    try {
      finishSelectionChange(model.changeOpening(state, selection.key, selection.id, value).data, "Medida actualizada.");
    } catch (error) { status("draw-status", error.message, true); }
  });

  for (const button of contextualOpenings) button.addEventListener("click", () => {
    const selection = activeSelection();
    const key = selection?.kind === "partition" ? model.partitionKey(selection.id) : selection?.key;
    if (!key) return;
    startPlan(button.dataset.selectionOpening);
    if (drawing) drawing.targetWall = key;
  });

  function render() {
    const free = editingReady();
    const readOnly = Boolean(foreignProject);
    const floatingPlacement = directPlacement && pendingSlot !== null;
    $("direct-placement").hidden = !floatingPlacement;
    canvas.parentElement.classList.toggle("has-direct-placement", floatingPlacement);
    const placementActions = $("placement-actions");
    const placementHost = $(floatingPlacement ? "direct-placement" : "placement");
    if (placementActions.parentElement !== placementHost) placementHost.append(placementActions);
    $("confirm-add").textContent = floatingPlacement ? "Añadir módulo" : "Colocar módulo";
    const pieces = model.piecesFor(state);
    scenePieces = pieces;
    $("tutorial").hidden = free;
    canvas.parentElement.classList.toggle("has-tutorial", !free);
    $("free-mode").hidden = !free;
    $("undo-module-delete").hidden = !moduleUndo || readOnly;
    renderLayers(free);
    renderPlanContext();
    $("walk-toggle").hidden = !free;
    $("walk-toggle").disabled = !free || !scene?.available();
    for (const id of ["module-finish", "delete-module", "next-stage"]) $(id).disabled = readOnly;
    $("restart").disabled = readOnly || cloudBusy || projectSwitching || folderSwitching;
    if (free) {
      const space = model.selectedSpace(state);
      const selected = state.modules.find(module => module.slot === state.selected);
      const typeCounts = new Map();
      const typePositions = new Map();
      for (const item of state.modules) typeCounts.set(item.type, (typeCounts.get(item.type) ?? 0) + 1);
      $("module-select").replaceChildren(...state.modules.map(item => {
        const position = (typePositions.get(item.type) ?? 0) + 1;
        typePositions.set(item.type, position);
        const name = `${model.types[item.type]}${typeCounts.get(item.type) > 1 ? ` ${position}` : ""}`;
        return new Option(name, item.slot);
      }));
      $("module-select").value = state.selected;
      $("module-type").value = selected.type;
      $("module-finish-field").hidden = !model.grid || (!model.enclosed(selected.type) && !model.partitionsFor(selected.slot, state.partitions).length);
      $("module-finish").value = selected.finish ?? "claro";
      $("type-description").textContent = typeText[selected.type];
      const interior = model.enclosed(selected.type) ? ` · Interior de referencia ${number(width - model.wall * 2, 2)} × ${number(bay - model.wall * 2, 2)} m` : "";
      const connected = space.count > 1 ? ` · ${unitCount(space.count)} conectados` : "";
      $("space-measures").textContent = `${width} × ${bay} m nominales por módulo${interior}${connected}`;
      $("scene-label").textContent = `${model.label(selected.slot)} · ${model.types[selected.type]}`;
      const totals = model.totals(state.modules);
      $("scene-metrics").textContent = `${unitCount(totals.count)} · ${totals.width} × ${totals.length} m · ${number(totals.area)} m² ${model.grid ? "ocupados" : "totales"}`;
      $("scene-areas").textContent = `${number(totals.coveredArea)} m² cubiertos · ${number(totals.openArea)} m² abiertos · ${model.grid ? `${totals.columns} pilares` : `${totals.frames} marcos`}`;
      const range = $("join-range");
      const previousRange = range.value;
      joining = model.joinOptions(state);
      range.replaceChildren(...joining.map(({ first, last, count }) => new Option(
        model.grid ? `${model.types[cellOf(last).type]} · ${model.label(last)} · ${unitCount(count)} al unir` :
          `${unitCount(count)} · ${model.label(first)} a ${model.label(last)}`, `${first}:${last}`,
      )));
      if (joining.some(({ first, last }) => previousRange === `${first}:${last}`)) range.value = previousRange;
      $("space-group").hidden = !joining.length && space.count === 1;
      range.disabled = readOnly || !joining.length;
      $("join-space").disabled = readOnly || !joining.length;
      $("split-space").disabled = readOnly || space.count === 1;
      const slots = model.openSlots(state);
      $("add-module").disabled = readOnly || !slots.length || pendingSlot !== null;
      $("add-module").textContent = state.modules.length === model.maxModules ? "Límite de 30 módulos" :
        slots.length ? "Añadir módulo" : "Sin lados libres";
      $("placement").hidden = pendingSlot === null || floatingPlacement;
      if (pendingSlot !== null && !floatingPlacement) renderDirections(slots);

    } else {
      $("step-title").textContent = `Tutorial: ${model.stageTitles[state.stage]}`;
      $("step-description").textContent = (model.grid ? gridStepText : stepText)[state.stage];
      $("next-stage").textContent = tutorialClosing ? "Terminar" : "Siguiente";
      $("next-stage").hidden = readOnly;
      $("previous-stage").hidden = readOnly || state.stage === 0 || tutorialClosing;
      $("scene-label").textContent = `M01 · ${model.stageTitles[state.stage]}`;
      $("scene-metrics").textContent = tutorialClosing ? `M01 completo · ${width} × ${bay} m` :
        `${state.stage === 0 ? "En replanteo" : "En montaje"} · ${width} × ${bay} m previstos`;
      $("scene-areas").textContent = "";
    }
    renderMobileBuild();
    scene?.rebuild(pieces);
  }

  function renderDirections(slots) {
    $("placement-directions").replaceChildren(...slots.map(slot => {
      const label = document.createElement("label");
      const input = document.createElement("input");
      Object.assign(input, { type: "radio", name: "position", checked: slot === pendingSlot });
      input.addEventListener("change", () => {
        preview(slot);
        $("placement-directions").querySelector(":checked")?.focus({ preventScroll: true });
      });
      label.append(input, model.placementLabel(state, slot));
      return label;
    }));
  }

  function preview(slot, direct = false) {
    if (!editingReady() || foreignProject) return;
    if (!model.openSlots(state).includes(slot)) return;
    const start = pendingSlot === null;
    cancelWallDrawing();

    scene?.endWalk();
    pendingSlot = slot;
    directPlacement = direct;
    hoverSlot = null;
    if (direct) closeMobileBuild();
    else scene?.fit(true);
    render();
    if (!direct && compactMedia.matches) showMobileBuild("modules");
    if (start && !direct) $("placement-directions").querySelector(":checked")?.focus();
    $("action-message").textContent = `Ubicación elegida · ${model.placementLabel(state, slot)}. Confirmá para colocar el módulo.`;
  }

  function cancelPlacement() {
    if (pendingSlot === null) return;
    const wasDirect = directPlacement;
    pendingSlot = null;
    directPlacement = false;
    hoverSlot = null;
    render();
    if (wasDirect) canvas.focus({ preventScroll: true });
    else if (compactMedia.matches) closeMobileBuild(buildCategories.find(button => button.dataset.buildCategory === "modules"));
    else $("add-module").focus();
    $("action-message").textContent = "Ubicación cancelada.";
  }

  $("next-stage").addEventListener("click", () => {
    if (foreignProject) return;
    if (tutorialClosing) {
      tutorialClosing = false;
      render();
      canvas.focus({ preventScroll: true });
      $("action-message").textContent = "M01 completo. Modo libre habilitado.";
      return;
    }
    if (editingReady()) return;
    const next = model.advance(state);
    tutorialClosing = next.stage === model.lastStage;
    update(next);
  });
  $("previous-stage").addEventListener("click", () => {
    if (foreignProject || tutorialClosing || state.stage === 0 || editingReady()) return;
    update(model.previous(state));
    if ($("previous-stage").hidden) $("next-stage").focus({ preventScroll: true });
  });
  $("module-select").addEventListener("change", event => {
    cancelWallDrawing();
    status("draw-status");

    $("group-error").textContent = "";
    selectViewedModule(Number(event.target.value));
    scene?.centerSelected();
  });

  function selectViewedModule(slot, stayInPlan = false) {
    const next = model.select(state, slot);
    if (foreignProject) {
      state = next;
      render();
    } else update(next, `${model.label(slot)} seleccionado.`, stayInPlan);
  }
  $("module-type").addEventListener("change", event => {
    cancelWallDrawing();
    status("draw-status");
    const type = event.target.value;
    const changed = Object.keys(state.poses).some(id => id.startsWith(`${state.selected}:`));
    const next = model.retype(state, type);

    if (next === state) {
      render();
      const hasPartitions = model.partitionsFor(state.selected, state.partitions).length;
      status("type-update", hasPartitions && !model.partitionable(type) ?
        "Eliminá los tabiques antes de elegir un uso que no los admita." :
        "Revisá los objetos que se cruzarían con el nuevo uso.", true);
      return;
    }
    update(next, `Uso de ${model.label(state.selected)} actualizado a ${model.types[type]}.`);
    status("type-update", changed ? "El nuevo uso incorpora su equipamiento inicial. Las aberturas personalizadas se conservan." : "");
  });
  $("module-finish").addEventListener("change", event => update(model.refinish(state, event.target.value)));
  $("join-space").addEventListener("click", () => {
    const [first, last] = $("join-range").value.split(":").map(Number);
    const next = model.join(state, first, last);
    if (next === state) {
      $("group-error").textContent = "Elegí un tramo contiguo que incluya completos los ambientes existentes.";
      return;
    }

    $("group-error").textContent = "";
    update(next, `Se quitaron las divisiones internas entre ${model.label(first)} y ${model.label(last)}.`);
    if ($("join-space").disabled) $("split-space").focus();
  });
  $("split-space").addEventListener("click", () => {
    $("group-error").textContent = "";
    const next = model.separate(state);
    if (next === state) {
      $("group-error").textContent = "Revisá los objetos que impiden restituir las divisiones antes de separar.";
      return;
    }

    update(next, "Se restituyeron las divisiones. Cada módulo conserva su equipamiento.");
    $("join-range").focus();
  });
  function startModulePlacement() {
    if (!editingReady() || foreignProject) return;
    if (pendingSlot !== null) {
      if (directPlacement) preview(pendingSlot);
      $("placement-directions").querySelector(":checked")?.focus();
      return;
    }
    const slots = model.openSlots(state);
    preview(model.grid ? slots.find(slot => model.placementLabel(state, slot) === "Sur") ?? slots[0] : slots[1]);
  }
  $("add-module").addEventListener("click", startModulePlacement);
  $("cancel-add").addEventListener("click", cancelPlacement);
  $("confirm-add").addEventListener("click", () => {
    const slot = pendingSlot;
    const next = model.add(state, slot);
    if (next === state) {
      status("type-update", "Reubicá el objeto que ocupa el lugar del nuevo apoyo antes de ampliar.", true);
      return;
    }
    pendingSlot = null;
    directPlacement = false;
    hoverSlot = null;
    scene?.endWalk();
    update(next, `${model.label(next.selected)} colocado.`);
    if (compactMedia.matches) closeMobileBuild(canvas);
    else $("module-type").focus();
  });
  $("delete-module").addEventListener("click", () => {
    if (foreignProject) return;
    const name = model.label(state.selected);
    try {
      const snapshot = model.validate(state);
      const next = model.removeModule(snapshot);
      const interior = snapshot.modules.some(module => module.slot === snapshot.selected - 1) &&
        snapshot.modules.some(module => module.slot === snapshot.selected + 1);
      const consequence = snapshot.modules.length === 1 ?
        "Se quitará su contenido y volverás al tutorial." : interior && !model.grid ?
          "Se quitará su contenido. Al unir las caras vecinas, tiene prioridad la pared personalizada del lado fijo." :
          "Se quitará su contenido.";
      if (!window.confirm(`¿Eliminar “${name}”? ${consequence}`)) return;
      applyProjectDraft(next, snapshot);
      save();
      status("module-removal-status", `Módulo eliminado · ${name}`);
      $("undo-module-delete").focus();
    } catch (error) {
      status("module-removal-status", error.message, true);
    }
  });
  $("undo-module-delete").addEventListener("click", () => {
    if (foreignProject || !moduleUndo) return;
    applyProjectDraft(moduleUndo);
    save();
    status("module-removal-status", "Se restauró el tramo anterior.");
    if (compactMedia.matches) $("select-plan").focus({ preventScroll: true });
    else $("delete-module").focus({ preventScroll: true });
  });
  function closeProfile(restoreFocus = false) {
    const menu = $("profile-menu");
    if (!menu.open) return;
    menu.open = false;
    if (restoreFocus) menu.querySelector("summary").focus();
  }

  document.addEventListener("pointerdown", event => {
    if (!$("profile-menu").contains(event.target)) closeProfile();
  });
  $("restart").addEventListener("click", () => {
    if (foreignProject) return;
    closeProfile(true);
    void switchProjectView(() => {
      if (!changeProject({ kind: "new" }, "Tutorial reiniciado en un nuevo proyecto.")) {
        throw new Error($("project-status").textContent || "No se pudo reiniciar el tutorial.");
      }
      $("step-title").focus();
    });
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    if ($("folder-dialog").open) return;
    if ($("profile-menu").open) {
      event.preventDefault();
      closeProfile(true);
      return;
    }
    if (mobileSheet.open) {
      event.preventDefault();
      closeMobileSheet();
      return;
    }
    if (buildCategory) {
      if (pendingSlot !== null) cancelPlacement();
      closeMobileBuild(buildCategories.find(button => button.dataset.buildCategory === buildCategory) ?? $("mobile-edit-module"));
    } else if (pendingSlot !== null) cancelPlacement();
    else if (drawing) cancelWallDrawing(true);
    else if (directSelection) clearDirectSelection();
    else scene?.endWalk();
  });
  $("walk-toggle").addEventListener("click", () => {
    if (!scene) return;
    closeMobileBuild();
    if (scene.endWalk()) return;
    cancelWallDrawing();

    if (pendingSlot !== null) cancelPlacement();
    scene.startWalk();
    canvas.focus({ preventScroll: true });
  });

  function changeView(view) {
    clearDirectSelection();
    state = model.setView(state, view);
    if (moduleUndo) moduleUndo = { ...moduleUndo, view: state.view };
    renderLayers(true);
    scene?.layers();
    save();
  }
  for (const [id, key] of [["toggle-walls", "wallsHidden"], ["toggle-roof", "roofHidden"]]) {
    $(id).addEventListener("click", () => changeView({ [key]: !state.view[key] }));
  }
  $("toggle-interiors").addEventListener("click", () => {
    const show = state.view.wallsHidden && state.view.roofHidden;
    changeView({ wallsHidden: !show, roofHidden: !show });
  });

  function renderMobileBuild() {
    const free = editingReady() && !foreignProject;
    const placing = free && pendingSlot !== null;
    const managing = free && buildCategory === "manage";
    const connecting = managing && joiningFromBuild;
    $("mobile-modules").dataset.step = placing ? "placement" : connecting ? "join" : "main";
    $("mobile-module-connect").hidden = !compactMedia.matches || $("space-group").hidden;
    $("mobile-module-back").hidden = !connecting || placing;
    for (const button of buildCategories) {
      const expanded = free && button.dataset.buildCategory === buildCategory;
      button.setAttribute("aria-expanded", String(expanded));
      $(button.getAttribute("aria-controls")).hidden = !expanded && !(managing && button.dataset.buildCategory === "modules");
    }
    $("mobile-edit-module").setAttribute("aria-expanded", String(managing));
  }

  function showMobileBuild(category) {
    if (!compactMedia.matches || foreignProject || (!editingReady() && !moduleUndo)) return;
    scene?.endWalk();
    scene?.stopMoving();
    buildCategory = category;
    joiningFromBuild = false;
    status("mobile-draw-status");
    renderMobileBuild();
  }

  function closeMobileBuild(focus) {
    if (!buildCategory) return;
    buildCategory = "";
    joiningFromBuild = false;
    status("mobile-draw-status");
    renderMobileBuild();
    focus?.focus({ preventScroll: true });
  }

  function fitCompactProject() {
    if (!compactMedia.matches || drawing || canvas.parentElement.classList.contains("is-walking")) return;
    scene?.fit(pendingSlot !== null, false);
  }

  function showMobileProject() {
    if (!compactMedia.matches) return;
    closeMobileBuild();
    cancelWallDrawing();
    scene?.stopMoving();
    $("mobile-project").setAttribute("aria-expanded", "true");
    if (!mobileSheet.open) mobileSheet.showModal();
    $("mobile-sheet-body").scrollTop = 0;
    $("mobile-close").focus({ preventScroll: true });
  }

  function closeMobileSheet(focus = $("mobile-project")) {
    if (!mobileSheet.open) return;
    mobileSheet.close();
    $("mobile-project").setAttribute("aria-expanded", "false");
    focus?.focus({ preventScroll: true });
  }

  function setupMobileUi() {
    const project = document.querySelector(".sim-projects");
    const foot = document.querySelector(".sim-foot");
    const groups = [
      ["mobile-project-pane", project, foot],
      ["mobile-modules", $("free-mode")],
      ["mobile-walls", $("draw-wall"), $("draw-mesh"), $("erase-wall")],
      ["mobile-openings", $("draw-door"), $("draw-window"), $("move-opening")],
      ["mobile-objects", $("add-object"), $("object-catalog")],
      ["mobile-build-undo", $("undo-module-delete"), $("module-removal-status")],
      ["mobile-view-tools", $("view-layers"), $("module-type-picker"), $("select-plan"), $("type-update")],
      ["mobile-walk", $("walk-toggle")],
      ["mobile-metrics", $("scene-metrics")],
    ];
    const moves = groups.flatMap(([id, ...nodes]) => nodes.map(node => {
      const anchor = document.createComment("desktop");
      node.before(anchor);
      return { node, anchor, destination: $(id) };
    }));
    let projectWasOpen = project.open;

    function layout() {
      const compact = compactMedia.matches;
      scene?.stopMoving();
      closeMobileSheet(canvas);
      closeMobileBuild(canvas);
      mobileView.hidden = !compact;
      mobileBuild.hidden = !compact;
      document.body.classList.toggle("compact-ui", compact);
      if (compact) projectWasOpen = project.open;
      project.open = compact || projectWasOpen;
      for (const { node, anchor, destination } of moves) {
        if (compact) destination.append(node);
        else anchor.after(node);
      }
      $("object-catalog").hidden = !compact && (drawing?.mode !== "addObject" || Boolean(drawing.copy));
      if ($("walk-toggle").getAttribute("aria-pressed") === "true") $("walk-toggle").textContent = compact ? "Salir" : "Vista general";
      render();
      if (drawing) drawingUi(true);
      fitCompactProject();
      renderCloudCurrent();
    }

    $("mobile-project").addEventListener("click", showMobileProject);
    for (const button of buildCategories) button.addEventListener("click", () => {
      if (button.dataset.buildCategory === "modules") {
        startModulePlacement();
        return;
      }
      if (pendingSlot !== null) cancelPlacement();
      showMobileBuild(buildCategory === button.dataset.buildCategory ? "" : button.dataset.buildCategory);
      if (buildCategory === "objects" && drawing?.mode !== "addObject") $("catalog-object").value = "";
    });
    $("mobile-edit-module").addEventListener("click", () => {
      if (buildCategory === "manage") closeMobileBuild();
      else showMobileBuild("manage");
    });
    $("mobile-module-connect").addEventListener("click", () => {
      joiningFromBuild = true;
      renderMobileBuild();
      ($("join-range").disabled ? $("split-space") : $("join-range")).focus({ preventScroll: true });
    });
    $("mobile-module-back").addEventListener("click", () => {
      joiningFromBuild = false;
      renderMobileBuild();
      $("mobile-module-connect").focus({ preventScroll: true });
    });
    $("mobile-close").addEventListener("click", () => closeMobileSheet());
    let backdropDown = false;
    mobileSheet.addEventListener("pointerdown", event => { backdropDown = event.target === mobileSheet; });
    mobileSheet.addEventListener("click", event => {
      if (backdropDown && event.target === mobileSheet) closeMobileSheet();
    });
    mobileSheet.addEventListener("cancel", event => {
      event.preventDefault();
      closeMobileSheet();
    });
    compactMedia.addEventListener("change", layout);
    matchMedia("(orientation: portrait)").addEventListener("change", () => {
      scene?.stopMoving();
      closeMobileBuild();
    });
    layout();
  }
  function createScene() {
    const T = window.THREE;
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x171b19);
    const world = new T.Scene();
    world.fog = new T.Fog(0x171b19, 45, 185);
    const camera = new T.PerspectiveCamera(43, 1, 0.08, 600);
    const ray = new T.Raycaster();
    ray.params.Line.threshold = .035;
    const floor = new T.Plane(new T.Vector3(0, 1, 0), 0);
    const up = new T.Vector3(0, 1, 0);
    const nextPoint = new T.Vector3();
    const direction = new T.Vector3();
    const solid = new T.Group();
    const marks = new T.Group();
    const pickTargets = [];
    world.add(solid, marks);

    world.add(new T.HemisphereLight(0xdde7e4, 0x676151, 2.15));
    const sun = new T.DirectionalLight(0xffe7c8, 2.15);
    sun.position.set(5, 12, -8);
    world.add(sun);

    const grid = new T.GridHelper(320, 320, 0x626655, 0x41453e);
    grid.position.set(4, -0.035, 2);
    grid.material.transparent = true;
    grid.material.opacity = .62;
    world.add(grid);
    const terrain = new T.Mesh(new T.PlaneGeometry(390, 390), new T.MeshBasicMaterial({ color: 0x242923 }));
    terrain.rotation.x = -Math.PI / 2;
    terrain.position.y = -.055;
    world.add(terrain);

    const color = (shade, extra = {}) => new T.MeshStandardMaterial({ color: shade, roughness: .8, ...extra });
    const surfaces = {
      footing: color(0xaaa29a), column: color(0x9b6e50), frame: color(0xb77950), purlin: color(0x6a6b62),
      hardware: color(0x536369, { metalness: .45, roughness: .38 }),
      stake: new T.MeshBasicMaterial({ color: 0xffa36a }),
      roof: color(0xb7b7aa, { metalness: .27, side: T.DoubleSide }),
      seam: color(0x757c73), glass: color(0x88d8cf, { opacity: .33, transparent: true, depthWrite: false, side: T.DoubleSide }),
      solar: color(0x304e71, { metalness: .15, side: T.DoubleSide }), solarGrid: color(0x728ca1),
      court: color(0x57554a), soil: color(0x594531), tray: color(0x858c78), leaf: color(0x76935b),
      brightLeaf: color(0xa1aa62), trunk: color(0x6b4c34), shelter: color(0x8c6447), fence: color(0x997d64),
      pond: color(0x4e9ea4, { metalness: .15, side: T.DoubleSide }),
      pool: color(0x258dce, { roughness: .25, metalness: .1 }),
      wall: color(0xc0ab90), wood: color(0x955e39), linen: color(0xe3dac5), upholstery: color(0x586e62),
      wallClear: color(0xe1d8c9), wallWood: color(0x9e6b45), wallMetal: color(0xa2aaa7, { metalness: .45 }),
      window: color(0x97d5e1, { opacity: .54, transparent: true, depthWrite: false }),
      ceramic: color(0xe2ded1), dark: color(0x363a36), car: color(0x487d8d), black: color(0x202322),
      highlight: new T.LineBasicMaterial({ color: 0xffa36a }),
      selectedModule: new T.MeshBasicMaterial({ color: 0xffa36a, depthTest: false, depthWrite: false, transparent: true, opacity: .9 }),
      slot: new T.LineDashedMaterial({ color: 0xb6b3a5, dashSize: .25, gapSize: .17 }),
      invalid: new T.LineBasicMaterial({ color: 0xff806c }),
      planGrid: new T.LineBasicMaterial({ color: 0x7e8174, transparent: true, opacity: .52 }),
      planPoint: new T.MeshBasicMaterial({ color: 0xffc29b, side: T.DoubleSide }),
      planFloor: new T.MeshBasicMaterial({ color: 0x303630, side: T.DoubleSide }),
      planExisting: new T.MeshBasicMaterial({ color: 0xc0b599, side: T.DoubleSide }),
      planFence: new T.MeshBasicMaterial({ color: 0x96b3aa, side: T.DoubleSide }),
      fenceWire: new T.LineBasicMaterial({ color: 0xb8c7c6, transparent: true, opacity: .82, depthWrite: false }),
      fencePost: color(0x8d9d9a, { metalness: .35, roughness: .48 }),
      planValid: new T.MeshBasicMaterial({ color: 0xffa36a, side: T.DoubleSide }),
      planDoor: new T.MeshBasicMaterial({ color: 0xffa36a, side: T.DoubleSide, depthTest: false }),
      planWindow: new T.MeshBasicMaterial({ color: 0x8fd9eb, side: T.DoubleSide, depthTest: false }),
      planOpeningSelected: new T.MeshBasicMaterial({ color: 0xffecbb, side: T.DoubleSide, depthTest: false }),
      planOpeningValid: new T.MeshBasicMaterial({ color: 0xb8e4a4, side: T.DoubleSide, depthTest: false }),
      planOpeningInvalid: new T.MeshBasicMaterial({ color: 0xff7272, side: T.DoubleSide, depthTest: false }),
      preview: new T.MeshBasicMaterial({ color: 0xff9c63, opacity: .17, transparent: true, depthWrite: false, side: T.DoubleSide }),
      hover: new T.MeshBasicMaterial({ color: 0xc1b9a4, opacity: .10, transparent: true, depthWrite: false, side: T.DoubleSide }),
      base: new T.MeshBasicMaterial({ color: 0x1d211d, side: T.DoubleSide }),
    };
    let walkObstacles = [];

    function clear(group) {
      for (const child of [...group.children]) {
        group.remove(child);
        child.traverse(object => object.geometry?.dispose());
      }
    }

    function mesh(geometry, material, group = solid) {
      const object = new T.Mesh(geometry, material);
      group.add(object);
      return object;
    }

    function box(x, y, z, sx, sy, sz, material, group = solid) {
      const object = mesh(new T.BoxGeometry(sx, sy, sz), material, group);
      object.position.set(x, y, z);
      return object;
    }

    function beam(ax, ay, az, bx, by, bz, size, material) {
      const origin = new T.Vector3(ax, ay, az);
      const end = new T.Vector3(bx, by, bz);
      direction.subVectors(end, origin);
      const object = box((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, size, direction.length(), size, material);
      object.quaternion.setFromUnitVectors(up, direction.normalize());
      return object;
    }

    function quad(xa, xb, za, zb, ya, yb, material, group = solid) {
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.Float32BufferAttribute([xa, ya, za, xa, ya, zb, xb, yb, zb, xb, yb, za], 3));
      geo.setIndex([0, 1, 2, 0, 2, 3]);
      geo.computeVertexNormals();
      return mesh(geo, material, group);
    }

    function outline(module, material, count = 1) {
      const { x, z, right } = model.bounds(module);
      const end = z + count * bay;
      const points = [[x, z], [right, z], [right, end], [x, end], [x, z]];
      const geometry = new T.BufferGeometry().setFromPoints(points.map(([x, zz]) => new T.Vector3(x, .033, zz)));
      const line = new T.Line(geometry, material);
      line.computeLineDistances();
      line.renderOrder = 1;
      marks.add(line);
    }

    function markSelectedModule() {
      const module = cellOf();
      const { x, z, right, far } = model.bounds(module);
      const corners = [[x, z], [right, z], [right, far], [x, far]];
      const segment = (a, b) => {
        const start = new T.Vector3(...a);
        const end = new T.Vector3(...b);
        const delta = end.clone().sub(start);
        const edge = mesh(new T.CylinderGeometry(.018, .018, delta.length(), 6), surfaces.selectedModule, marks);
        edge.position.copy(start).add(end).multiplyScalar(.5);
        edge.quaternion.setFromUnitVectors(up, delta.normalize());
        edge.renderOrder = 10;
      };
      for (let i = 0; i < corners.length; i++) {
        const [ax, az] = corners[i];
        const [bx, bz] = corners[(i + 1) % corners.length];
        segment([ax, .045, az], [bx, .045, bz]);
        if (model.structural(module.type)) {
          segment([ax, .045, az], [ax, eave, az]);
          segment([ax, eave, az], [bx, eave, bz]);
        }
      }
      if (model.structural(module.type) && model.covered(module.type)) {
        const center = (x + right) / 2;
        for (const zz of [z, far]) {
          segment([x, eave, zz], [center, ridge, zz]);
          segment([center, ridge, zz], [right, eave, zz]);
        }
        segment([center, ridge, z], [center, ridge, far]);
      }
    }

    function addSupports(supports) {
      for (const piece of supports) {
        if (state.stage === 0 && piece.kind === "footing") box(piece.x, .045, piece.z, .15, .09, .15, surfaces.stake);
        if (state.stage >= (piece.kind === "footing" ? 1 : 2)) {
          box(piece.x, piece.base + piece.h / 2, piece.z, piece.w, piece.h, piece.d, surfaces[piece.kind]);
        }
        if (model.grid && state.stage >= 3 && piece.kind === "column") {
          const hardware = box(piece.x, eave + .025, piece.z, .31, .08, .29, surfaces.hardware);
          hardware.userData.planOccluder = true;
          for (const offset of [-.126, .126]) {
            const flange = box(piece.x + offset, eave + .115, piece.z, .055, .15, .29, surfaces.hardware);
            flange.userData.planOccluder = true;
          }
        }
      }
    }

    function addFrame(frame, nearbyFrames) {
      const { x, z, right } = model.frameBounds(frame);
      if (state.stage >= (model.grid ? 5 : 3)) {
        const leftReach = nearbyFrames.some(other => other.z === z && other.right === x) ? 0 : -overhang;
        const rightReach = nearbyFrames.some(other => other.z === z && other.x === right) ? width : width + overhang;
        const start = solid.children.length;
        beam(x + leftReach, model.roofHeight(leftReach), z, x + width / 2, ridge, z, .15, surfaces.frame);
        beam(x + width / 2, ridge, z, x + rightReach, model.roofHeight(rightReach), z, .15, surfaces.frame);
        for (const part of solid.children.slice(start)) part.userData.planOccluder = true;
      }
    }

    function addRoof(x, z, left, right, material, ridges) {
      for (const [xa, xb] of [[left, width / 2], [width / 2, right]]) {
        quad(x + xa, x + xb, z, z + bay, model.roofSkinHeight(xa), model.roofSkinHeight(xb), material);
        if (ridges) {
          for (let zz = z + .18; zz < z + bay; zz += .32) {
            beam(x + xa, model.roofHeight(xa) + .11, zz, x + xb, model.roofHeight(xb) + .11, zz, .018, surfaces.seam);
          }
        }
      }
    }

    function addSolar(originX, z) {
      for (const [xa, xb] of (model.grid ? [[3.3, 4.49], [4.61, 5.8]] : [[4.6, 6.45], [6.58, 8.43]])) {
        for (let panel = 0; panel < (model.grid ? 2 : 3); panel++) {
          const za = z + .27 + panel * 1.2;
          const zb = za + 1.03;
          const ya = model.roofHeight(xa) + .16;
          const yb = model.roofHeight(xb) + .16;
          quad(originX + xa, originX + xb, za, zb, ya, yb, surfaces.solar);
          beam(originX + xa, ya + .01, (za + zb) / 2, originX + xb, yb + .01, (za + zb) / 2, .027, surfaces.solarGrid);
          for (const fraction of [1 / 3, 2 / 3]) {
            const x = xa + (xb - xa) * fraction;
            beam(originX + x, model.roofHeight(x) + .17, za, originX + x, model.roofHeight(x) + .17, zb, .027, surfaces.solarGrid);
          }
        }
      }
    }

    function wireFence(x, z, w, d, h, base, axis, group) {
      const transverse = axis === "x";
      const span = transverse ? w : d;
      const points = [];
      const add = (along, y) => {
        const offset = along - span / 2;
        points.push(transverse ? x + offset : x, base + y, transverse ? z : z + offset);
      };
      const spacing = .20;
      for (let step = -Math.ceil(span / spacing); step <= Math.ceil(h / spacing); step++) {
        const offset = step * spacing;
        const first = Math.max(0, -offset);
        const last = Math.min(span, h - offset);
        if (last - first < .001) continue;
        add(first, first + offset);
        add(last, last + offset);
        add(span - first, first + offset);
        add(span - last, last + offset);
      }
      add(0, h);
      add(span, h);
      add(0, 0);
      add(span, 0);
      const geometry = new T.BufferGeometry();
      geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
      group.add(new T.LineSegments(geometry, surfaces.fenceWire));
      if (base > 0) return;
      const thickness = Math.min(.065, span / 2);
      const bays = Math.ceil(span / 2.2);
      for (let index = 0; index <= bays; index++) {
        const position = thickness / 2 + (span - thickness) * (index / bays) - span / 2;
        box(transverse ? x + position : x, base + h / 2, transverse ? z : z + position, thickness, h, thickness, surfaces.fencePost, group);
      }
    }

    function finishWall(geometry, faces) {
      if (!faces) return surfaces.wall;
      const materials = [surfaces.wall, surfaces.wallClear, surfaces.wallWood, surfaces.wallMetal];
      const finishIndex = { claro: 1, madera: 2, chapa: 3 };
      const normals = geometry.getAttribute("normal");
      const indices = geometry.getIndex();
      const count = indices?.count ?? normals.count;
      geometry.clearGroups();
      let last = -1;
      let start = 0;
      for (let triangle = 0; triangle < count; triangle += 3) {
        const vertex = indices ? indices.getX(triangle) : triangle;
        const nx = normals.getX(vertex);
        const nz = normals.getZ(vertex);
        const side = Math.abs(nx) > .99 ? (nx > 0 ? "px" : "nx") : Math.abs(nz) > .99 ? (nz > 0 ? "pz" : "nz") : "";
        const material = finishIndex[faces[side]] ?? 0;
        if (material === last) continue;
        if (last >= 0) geometry.addGroup(start, triangle - start, last);
        start = triangle;
        last = material;
      }
      if (last >= 0) geometry.addGroup(start, count - start, last);
      return materials;
    }

    function objectParts({ kind: itemKind, renderKind: kind = itemKind, x, z, w, d, h, base, roofProfile, material, axis, finishFaces }, group = solid) {
      if (material === "mesh" && kind !== "window") {
        wireFence(x, z, w, d, h, base, axis, group);
        return;
      }
      if (roofProfile) {
        const shape = new T.Shape();
        shape.moveTo(roofProfile[0][0], base);
        for (const [profileX, profileY] of roofProfile) shape.lineTo(profileX, profileY);
        shape.lineTo(roofProfile.at(-1)[0], base);
        shape.closePath();
        const geometry = new T.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
        const wallMesh = mesh(geometry, finishWall(geometry, finishFaces), group);
        wallMesh.position.z = z - d / 2;
        return;
      }
      // Fractions keep all visible parts within the same footprint used for walking collisions.
      const part = (surface, sx, sy, sz, px = 0, py = 0, pz = 0) =>
        box(x + w * px, base + h * (py + sy / 2), z + d * pz, w * sx, h * sy, d * sz, surfaces[surface], group);
      const table = (finish = "wood", topWidth = 1, topDepth = 1) => {
        part(finish, topWidth, .12, topDepth, 0, .88);
        for (const xx of [-.37, .37]) for (const zz of [-.37, .37]) part("wood", .08, .88, .095, xx * topWidth, 0, zz * topDepth);
      };
      const top = surface => part(surface, 1, .09, 1, 0, .91);
      switch (kind) {
        case "wall":
        case "lintel": {
          const geometry = new T.BoxGeometry(w, h, d);
          mesh(geometry, finishWall(geometry, finishFaces), group).position.set(x, base + h / 2, z);
          break;
        }
        case "window":
          part("window", 1, 1, 1);
          if (w > d) {
            for (const yy of [0, .97]) part("wall", 1, .03, 1, 0, yy);
            for (const xx of [-.49, .49]) part("wall", .02, 1, 1, xx);
          } else {
            for (const yy of [0, .97]) part("wall", 1, .03, 1, 0, yy);
            for (const zz of [-.49, .49]) part("wall", 1, 1, .02, 0, 0, zz);
          }
          break;
        case "bed":
          part("wood", 1, .42, 1);
          part("linen", .97, .26, .96, 0, .42);
          part("wood", 1, 1, .07, 0, 0, -.465);
          for (const xx of [-.23, .23]) part("linen", .39, .13, .24, xx, .68, -.29);
          part("upholstery", .96, .05, .53, 0, .68, .21);
          break;
        case "wardrobe":
        case "fridge":
          part(kind === "wardrobe" ? "wood" : "ceramic", 1, 1, .96, 0, 0, -.02);
          part("dark", .035, .22, .06, .15, .42, .47);
          break;
        case "shower":
          part("ceramic", 1, .06, 1);
          part("glass", .035, .93, 1, -.48, .07);
          part("glass", 1, .93, .035, 0, .07, -.48);
          break;
        case "toilet":
          part("ceramic", .7, .55, .6, 0, 0, .15);
          part("ceramic", 1, .18, .64, 0, .48, .14);
          part("ceramic", .9, 1, .27, 0, 0, -.34);
          break;
        case "vanity":
        case "counter":
          part("wood", 1, .91, .96, 0, 0, -.02);
          top("ceramic");
          part("dark", .28, .025, .55, -.23, .975);
          break;
        case "dining":
          table("wood", 1, .55);
          for (const xx of [-.28, .28]) for (const zz of [-.41, .41]) part("upholstery", .23, .55, .16, xx, 0, zz);
          break;
        case "chair":
          for (const xx of [-.37, .37]) for (const zz of [-.37, .37]) part("dark", .12, .44, .12, xx, 0, zz);
          part("wood", 1, .09, 1, 0, .44);
          for (const xx of [-.38, .38]) part("dark", .1, .44, .10, xx, .53, -.43);
          part("wood", .91, .18, .13, 0, .82, -.43);
          break;
        case "table":
          table();
          break;
        case "coffee":
          table();
          break;
        case "sofa":
          part("upholstery", 1, .56, 1);
          part("upholstery", 1, .44, .22, 0, .56, -.39);
          for (const xx of [-.44, .44]) part("upholstery", .12, .24, .75, xx, .56, .09);
          break;
        case "media":
          part("wood", 1, .42, 1);
          part("dark", .77, .52, .14, 0, .48);
          break;
        case "grill":
          part("shelter", 1, .47, 1);
          part("dark", .89, .04, .88, 0, .47);
          part("wood", 1, .28, .12, 0, .51, -.44);
          part("wood", .62, .15, .77, 0, .79, -.11);
          part("wood", .28, .06, .35, 0, .94, -.12);
          break;
        case "game":
          table("upholstery");
          for (const xx of [-.485, .485]) part("wood", .03, .095, 1, xx, .905);
          for (const zz of [-.48, .48]) part("wood", 1, .095, .04, 0, .905, zz);
          break;
        case "shelf":
          for (const xx of [-.47, .47]) part("wood", .06, 1, 1, xx);
          for (const yy of [.06, .38, .70, .94]) part("wood", 1, .06, 1, 0, yy);
          break;
        case "car":
          part("car", 1, .40, .89, 0, .19);
          part("dark", .48, .29, .76, .04, .59);
          part("car", .37, .12, .74, .06, .88);
          for (const xx of [-.32, .32]) for (const zz of [-.42, .42]) {
            const wheel = mesh(new T.CylinderGeometry(.28, .28, .15, 12), surfaces.black, group);
            wheel.rotation.x = Math.PI / 2;
            wheel.position.set(x + w * xx, .28, z + d * zz);
          }
          break;
        case "tree": {
          part("trunk", .12, .64, .12);
          const crown = mesh(new T.IcosahedronGeometry(1, 1), surfaces.leaf, group);
          crown.position.set(x, h * .72, z);
          crown.scale.set(w / 2, h * .28, d / 2);
          break;
        }
        case "shelter":
          part("shelter", .92, .85, .9);
          part("dark", .035, .46, .32, .45);
          part("roof", 1, .08, 1, 0, .92);
          break;
        case "pen":
          for (const xx of [-.485, .485]) for (const zz of [-.48, .48]) part("fence", .026, 1, .03, xx, 0, zz);
          for (const yy of [.33, .74]) {
            for (const xx of [-.485, .485]) part("fence", .016, .07, 1, xx, yy);
            for (const zz of [-.48, .48]) part("fence", 1, .07, .022, 0, yy, zz);
          }
          break;
        case "tray":
          for (const xx of [-.39, .39]) part("soil", .04, .66, .65, xx);
          part("tray", 1, .18, 1, 0, .66);
          for (const xx of [-.39, -.19, 0, .19, .39]) {
            const leaf = mesh(new T.IcosahedronGeometry(.14, 0), surfaces.brightLeaf, group);
            leaf.position.set(x + w * xx, .83, z);
          }
          break;
        case "pond":
          part("soil", 1, .88, 1);
          part("pond", .89, .025, .9, 0, .875);
          for (const xx of [-.47, .47]) part("soil", .06, .12, 1, xx, .88);
          for (const zz of [-.47, .47]) part("soil", 1, .12, .06, 0, .88, zz);
          break;
        case "pool":
          part("ceramic", 1, .24, 1);
          part("pool", .94, .42, .88, 0, .24);
          for (const xx of [-.485, .485]) part("ceramic", .03, .76, 1, xx, .24);
          for (const zz of [-.47, .47]) part("ceramic", .94, .76, .06, 0, .24, zz);
          break;
      }
    }

    function trackPicking(targets, { slot, selection } = {}, layer) {
      for (const target of targets) {
        target.userData.slot = slot;
        target.userData.layer = layer;
        target.userData.selection = selection;
        pickTargets.push(target);
      }
    }

    function addDoorFrame(piece) {
      const start = solid.children.length;
      const { x, z, w, d, h, axis } = piece;
      const transverse = axis === "x";
      const span = transverse ? w : d;
      const trim = .035;
      const depth = .16;
      for (const end of [-1, 1]) {
        const offset = end * (span + trim) / 2;
        box(x + (transverse ? offset : 0), h / 2, z + (transverse ? 0 : offset),
          transverse ? trim : depth, h, transverse ? depth : trim, surfaces.fencePost);
      }
      box(x, h + trim / 2, z, transverse ? span + trim * 2 : depth, trim,
        transverse ? depth : span + trim * 2, surfaces.fencePost);
      trackPicking(solid.children.slice(start), model.pickPiece(piece), "wallsHidden");
    }

    function addBay(module) {
      const { slot, type, col, row } = module;
      const { x, z, right, far } = model.bounds(module);
      const side = offset => model.grid && state.modules.find(other => other.col === col + offset && other.row === row && model.structural(other.type));
      const west = side(-1);
      const east = side(1);
      const leftReach = west ? 0 : -overhang;
      const rightReach = east ? width : width + overhang;
      const ground = ["frutal", "cultivo"].includes(type) ? surfaces.soil : !model.covered(type) || model.enclosed(type) ? surfaces.court : surfaces.base;
      quad(x, right, z, far, -.02, -.02, ground);
      const firstPickable = solid.children.length;
      if (state.stage >= (model.grid ? 5 : 3) && model.structural(type)) {
        beam(x + width / 2, ridge, z, x + width / 2, ridge, far, .095, surfaces.frame);
      }
      if (state.stage >= 4 && (model.grid ? model.structural(type) : type === "patio")) {
        for (const edge of west ? [right] : [x, right]) beam(edge, eave, z, edge, eave, far, .13, surfaces.frame);
      }
      if (state.stage >= (model.grid ? 5 : 4) && model.covered(type)) {
        for (const localX of new Set([leftReach, 0, width / 4, width * 3 / 4, width, rightReach])) {
          const y = model.roofHeight(localX) + .015;
          beam(x + localX, y, z, x + localX, y, far, .065, surfaces.purlin);
        }
        for (const [xa, xb] of [[0, width / 2], [width / 2, width]]) {
          beam(x + xa, model.roofHeight(xa) - .06, z, x + xb, model.roofHeight(xb) - .06, far, .038, surfaces.purlin);
        }
      }
      if (state.stage < model.lastStage) return;
      const framing = solid.children.slice(firstPickable);
      for (const part of framing) part.userData.planOccluder = true;
      trackPicking(framing, { slot });
      const firstRoof = solid.children.length;
      if (["chapa", "solar", "granja", "gallinero"].includes(type) || model.enclosed(type)) addRoof(x, z, leftReach, rightReach, surfaces.roof, true);
      if (["transparente", "hidroponia", "acuaponia"].includes(type)) addRoof(x, z, leftReach, rightReach, surfaces.glass, false);
      if (type === "solar") addSolar(x, z);
      trackPicking(solid.children.slice(firstRoof), { slot }, "roofHidden");
    }

    function drawMarks() {
      clear(marks);
      if (drawing) {
        drawWallPlan();
        return;
      }
      if (directSelection) {
        const bounds = new T.Box3();
        for (const target of pickTargets) {
          const selection = target.userData.selection;
          if (selection && selection.kind === directSelection.kind && selection.key === directSelection.key &&
              selection.id === directSelection.id && visibleForPicking(target)) {
            target.updateWorldMatrix(true, false);
            bounds.expandByObject(target);
          }
        }
        if (!bounds.isEmpty()) {
          const highlight = new T.Box3Helper(bounds.expandByScalar(.018), surfaces.highlight.color);
          highlight.material.dispose();
          highlight.material = surfaces.highlight;
          marks.add(highlight);
        }
      }
      if (editingReady() && !walker) markSelectedModule();
      for (const slot of foreignProject || !editingReady() ? [] : model.openSlots(state)) {
        const module = model.placement(slot);
        outline(module, slot === pendingSlot ? surfaces.highlight : surfaces.slot);
        if (slot === pendingSlot || slot === hoverSlot) {
          const { x, z, right, far } = model.bounds(module);
          quad(x, right, z, far, .015, .015, slot === pendingSlot ? surfaces.preview : surfaces.hover, marks);
        }
      }
    }

    function drawWallPlan() {
      const gridPoints = [];
      const modules = drawingModules();
      for (const module of modules) {
        const { x, z, right, far } = model.bounds(module);
        quad(x, right, z, far, .02, .02, surfaces.planFloor, marks);
        outline(module, drawing.mode === "select" && module.slot !== drawing.slot ? surfaces.slot : surfaces.highlight);
        for (let xx = x + 1; xx < right; xx++) gridPoints.push(new T.Vector3(xx, .028, z), new T.Vector3(xx, .028, far));
        for (let zz = z + 1; zz < far; zz++) gridPoints.push(new T.Vector3(x, .028, zz), new T.Vector3(right, .028, zz));
        for (const piece of walkObstacles) {
          if (piece.kind !== "wall" || piece.base !== 0) continue;
          const left = Math.max(x, piece.x - piece.w / 2);
          const end = Math.min(right, piece.x + piece.w / 2);
          const near = Math.max(z, piece.z - piece.d / 2);
          const back = Math.min(far, piece.z + piece.d / 2);
          const selected = drawing.selection?.kind === "partition" && drawing.selection.id === piece.partition;
          const trace = piece.material === "mesh" ? surfaces.planFence : surfaces.planExisting;
          if (end > left && back > near) quad(left, end, near, back, .04, .04, selected ? surfaces.planOpeningSelected : trace, marks);
        }
      }
      marks.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(gridPoints), surfaces.planGrid));

      const mark = (x, z, material, radius = .09) => {
        const dot = mesh(new T.CircleGeometry(radius, 18), material, marks);
        dot.rotateX(-Math.PI / 2);
        dot.position.set(x, .066, z);
      };
      const object = drawing.selection?.kind === "object" ? selectionDetails(drawing.selection) : null;
      if (object) objectMark(object.x, object.z, object.w, object.d, surfaces.highlight);
      if (drawing.mode === "object" && object && drawing.draft) {
        const { pose, valid } = drawing.draft;
        objectMark(pose.x, pose.z, object.w, object.d, valid ? surfaces.highlight : surfaces.invalid);
      }
      if (drawing.mode === "addObject" && drawing.draft) {
        const objectType = drawing.copy ? selectionDetails(drawing.copy) : model.catalog[$("catalog-object").value];
        const { pose, valid } = drawing.draft;
        if (objectType) objectMark(pose.x, pose.z, objectType.w, objectType.d, valid ? surfaces.highlight : surfaces.invalid);
      }
      if (!partitionMode(drawing.mode)) {
        function stripe(wall, center, span, thickness, material, order) {
          const start = Math.max(wall.start, center - span / 2) + wall.origin;
          const end = Math.min(wall.end, center + span / 2) + wall.origin;
          const side = wall.fixed - thickness / 2;
          const far = wall.fixed + thickness / 2;
          const shape = wall.axis === "x" ? quad(start, end, side, far, .065, .065, material, marks) :
            quad(side, far, start, end, .065, .065, material, marks);
          shape.renderOrder = order;
        }
        for (const wall of drawing.walls) for (const opening of wall.openings) {
          const active = drawing.source ?? drawing.marker;
          const selected = (active?.wall.key === wall.key && active.opening.id === opening.id) ||
            (drawing.selection?.kind === "opening" && drawing.selection.key === wall.key && drawing.selection.id === opening.id);
          stripe(wall, opening.center, opening.width, selected ? .31 : .22,
            selected ? surfaces.planOpeningSelected : opening.kind === "door" ? surfaces.planDoor : surfaces.planWindow, 2);
        }
        if (drawing.draft?.wall) {
          const { wall, center, width, valid } = drawing.draft;
          stripe(wall, center, width, .27, valid ? surfaces.planOpeningValid : surfaces.planOpeningInvalid, 3);
        } else if (!drawing.marker) {
          mark(drawing.keyboard.x, drawing.keyboard.z, surfaces.planPoint, .055);
        }
        const selectedWall = drawing.selection?.kind === "wall" ? selectionDetails(drawing.selection) : null;
        const wallFocus = drawing.eraseTarget ?? selectedWall;
        if (wallFocus) {
          stripe(wallFocus, (wallFocus.start + wallFocus.end) / 2, wallFocus.end - wallFocus.start, .24,
            drawing.eraseTarget ? surfaces.planOpeningInvalid : surfaces.planOpeningSelected, 4);
        }
        return;
      }
      const start = drawing.chainStart;
      if (start) mark(start.x, start.z, surfaces.planPoint, .08);
      const draft = drawing.draft;
      if (!draft) {
        if (drawing.anchor) mark(drawing.anchor.x, drawing.anchor.z, surfaces.planPoint, .12);
        else if (drawing.cursor) mark(drawing.cursor.x, drawing.cursor.z, surfaces.planPoint);
        return;
      }
      const material = surfaces.planValid;
      const half = model.wall / 2;
      for (const [index, segment] of draft.segments.entries()) {
        const cell = model.bounds(cellOf(segment.slot));
        const { axis, length } = segment;
        const x = cell.x + segment.x;
        const z = cell.z + segment.z;
        if (axis === "x") quad(x, x + length, z - half, z + half, .053, .053, material, marks);
        else quad(x - half, x + half, z, z + length, .053, .053, material, marks);
        if (index === 0) mark(x, z, material, .12);
        if (index === draft.segments.length - 1) mark(axis === "x" ? x + length : x, axis === "z" ? z + length : z, material, .12);
      }
    }

    function objectMark(x, z, w, d, material) {
      const points = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]]
        .map(([dx, dz]) => new T.Vector3(x + dx * (w / 2 + .06), .055, z + dz * (d / 2 + .06)));
      const line = new T.Line(new T.BufferGeometry().setFromPoints(points), material);
      marks.add(line);
    }

    let raf = 0;
    let contextAvailable = true;
    let view = state.camera;
    let walker = null;
    let planScale = .025;
    let lastFrame = 0;
    const movement = new Map();
    const orbitInputs = new Map();
    const releaseEvents = ["pointerup", "pointercancel", "lostpointercapture"];
    const { joystick, lookBy, lookStep } = window.SotoWalkInput;
    const walkStick = bindStick($("walk-stick"));
    const lookStick = bindStick($("look-stick"));
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const azimuthWrap = azimuth => Math.atan2(Math.sin(azimuth), Math.cos(azimuth));

    function fitted(includeOpen = false) {
      const modules = state.modules.length ? [...state.modules] : [origin];
      if (includeOpen) modules.push(...model.openSlots(state).map(model.placement));
      const { x, z, right, far } = model.boundsOf(modules);
      const aspect = canvas.clientWidth / Math.max(canvas.clientHeight, 1);
      const vertical = Math.tan(camera.fov * Math.PI / 360);
      const radius = Math.hypot((right - x) / 2 + overhang, (far - z) / 2, ridge / 2);
      return {
        azimuth: .76, elevation: .65, distance: clamp(radius / (vertical * Math.min(aspect, 1)) + 3, 4, 300),
        x: (x + right) / 2, y: ridge * .40, z: (z + far) / 2,
      };
    }

    function positionPlanCamera(aspect, canvasHeight) {
      const { x: left, z: front, right, far } = model.boundsOf(drawingModules());
      const x = (left + right) / 2;
      const z = (front + far) / 2;
      const span = Math.max((right - left + 1) / aspect, far - front + 3.8);
      planScale = span / canvasHeight;
      const height = span / (2 * Math.tan(camera.fov * Math.PI / 360));
      if (camera.aspect !== aspect) {
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
      }
      camera.up.set(0, 0, -1);
      camera.position.set(x, height, z);
      camera.lookAt(x, 0, z);
    }

    function draw(timestamp = performance.now()) {
      raf = 0;
      if (!contextAvailable || !canvas.clientWidth || !canvas.clientHeight) return;
      const aspect = canvas.clientWidth / canvas.clientHeight;
      if (camera.aspect !== aspect || renderer.domElement.width !== Math.floor(canvas.clientWidth * renderer.getPixelRatio()) ||
          renderer.domElement.height !== Math.floor(canvas.clientHeight * renderer.getPixelRatio())) {
        renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
      }
      let moving = false;
      const elapsed = lastFrame ? clamp((timestamp - lastFrame) / 1000, 0, .1) : 0;
      if (drawing) {
        positionPlanCamera(aspect, canvas.clientHeight);
      } else if (walker) {
        camera.up.set(0, 1, 0);
        const pressed = new Set(movement.values());
        const across = walkStick.value.across + Number(pressed.has("right")) - Number(pressed.has("left"));
        const forward = walkStick.value.forward + Number(pressed.has("forward")) - Number(pressed.has("back"));
        const turning = Boolean(lookStick.value.across || lookStick.value.forward);
        moving = Boolean(across || forward || turning);
        if (turning) Object.assign(walker, lookStep(walker, lookStick.value, elapsed));
        if (across || forward) {
          Object.assign(walker, model.walkStep(walker, across, forward, walker.yaw, elapsed, walkObstacles));
        }
        const { x, z, yaw, pitch } = walker;
        const y = model.walking.eye;
        camera.position.set(x, y, z);
        camera.lookAt(x + Math.sin(yaw) * Math.cos(pitch), y + Math.sin(pitch), z - Math.cos(yaw) * Math.cos(pitch));
      } else {
        camera.up.set(0, 1, 0);
        if (orbitInputs.size) {
          const pressed = new Set([...orbitInputs.values()].map(button => button.dataset.orbitHold));
          const horizontal = Number(pressed.has("right")) - Number(pressed.has("left"));
          const vertical = Number(pressed.has("up")) - Number(pressed.has("down"));
          moving = Boolean(horizontal || vertical);
          if (moving && elapsed) moveGeneralCamera(horizontal, vertical, elapsed);
        }
        const { azimuth, elevation, distance, x, y, z } = view;
        const horizontal = distance * Math.cos(elevation);
        camera.position.set(x + horizontal * Math.sin(azimuth), y + distance * Math.sin(elevation), z + horizontal * Math.cos(azimuth));
        camera.lookAt(x, y, z);
      }
      grid.visible = !walker;
      terrain.visible = Boolean(walker);
      const distance = walker ? 18 : view.distance;
      world.fog.near = Math.max(45, distance * 1.35);
      world.fog.far = Math.max(185, distance * 2.15);
      renderer.render(world, camera);
      lastFrame = moving ? timestamp : 0;
      if (moving) request();
    }

    function request() {
      if (!raf && contextAvailable) raf = requestAnimationFrame(draw);
    }

    let cameraSave;
    function changed() {
      state = { ...state, camera: { ...view } };
      clearTimeout(cameraSave);
      cameraSave = setTimeout(save, 220);
      request();
    }

    function fit(includeOpen = false, remember = true) {
      const framed = fitted(includeOpen);
      // Keep the user's angle when the scene is reframed.
      view = { ...framed, azimuth: view.azimuth, elevation: view.elevation };
      if (remember) changed();
      else request();
    }

    function reset() {
      view = fitted();
      request();
    }

    function restoreCamera() {
      clearTimeout(cameraSave);
      cameraSave = undefined;
      view = state.camera ?? fitted();
      request();
    }

    function centerSelected() {
      if (walker) return;
      const { x, z } = selectedBounds();
      view = { ...view, x: x + width / 2, z: z + bay / 2, y: ridge * .4 };
      changed();
    }

    function orbit(x, y) {
      view.azimuth = azimuthWrap(view.azimuth - x);
      view.elevation = clamp(view.elevation + y, .12, 1.52);
      changed();
    }

    function zoom(factor) {
      view.distance = clamp(view.distance * factor, 4, 300);
      changed();
    }

    function pan(x, y) {
      const scale = view.distance / Math.max(canvas.clientHeight, 1);
      view.x = clamp(view.x + scale * (-x * Math.cos(view.azimuth) + y * Math.sin(view.azimuth)), -200, 200);
      view.z = clamp(view.z + scale * (x * Math.sin(view.azimuth) + y * Math.cos(view.azimuth)), -200, 200);
      changed();
    }

    function moveGeneralCamera(across, forward, elapsed) {
      const length = Math.max(1, Math.hypot(across, forward));
      const travel = canvas.clientHeight * .45 * elapsed / length;
      pan(-across * travel, -forward * travel);
    }

    function walkingUi() {
      const active = Boolean(walker);
      camera.fov = active ? 80 : 43;
      camera.updateProjectionMatrix();
      canvas.parentElement.classList.toggle("is-walking", active);
      $("walk-toggle").textContent = active ? compactMedia.matches ? "Salir" : "Vista general" : "Caminar";
      $("walk-toggle").setAttribute("aria-pressed", String(active));
      $("orbit-controls").hidden = active;
      $("walk-controls").hidden = !active;
      $("camera-help").textContent = active ? "WASD o flechas para caminar · arrastrá para mirar" : "Arrastrá para girar · rueda o pellizco para acercar";
      canvas.setAttribute("aria-label", active ?
        "Recorrido a pie. Usá WASD o las flechas para caminar, Q y E para mirar y Escape para volver a la vista general." :
        "Modelo tridimensional. Usá las flechas para girar y más o menos para acercar o alejar.");
      request();
    }

    function startWalk() {
      if (!contextAvailable || !editingReady()) return;
      const { x: left, z: start, right } = selectedBounds();
      const bounds = model.boundsOf(state.modules);
      const towardEnd = start + bay / 2 <= (bounds.z + bounds.far) / 2;
      const preferred = { x: left + model.corridor.center, z: start + (towardEnd ? .65 : bay - .65) };
      const candidates = [preferred];
      for (const z of [preferred.z, start + .55, start + bay * .33, start + bay / 2, start + bay * .67, start + bay - .55]) {
        for (const offset of [model.corridor.center, width - .55, width * .75, width * .62, width / 2, width * .38, width * .25, .55]) {
          candidates.push({ x: left + offset, z });
        }
      }
      const position = candidates.find(point => !model.blocked(point.x, point.z, walkObstacles)) ?? { x: right + 1.2, z: preferred.z };
      walker = {
        ...position,
        yaw: towardEnd ? Math.PI : 0,
        pitch: 0,
      };
      hoverSlot = null;
      canvas.style.cursor = "";
      stopMoving();
      drawMarks();
      walkingUi();
    }

    function endWalk() {
      if (!walker) return false;
      walker = null;
      stopMoving();
      walkingUi();
      return true;
    }

    function stopMoving() {
      movement.clear();
      lastFrame = 0;
      walkStick.resetControl();
      lookStick.resetControl();
      const captured = [...orbitInputs];
      orbitInputs.clear();
      for (const [pointer, button] of captured) {
        if (button.hasPointerCapture(pointer)) button.releasePointerCapture(pointer);
      }
    }

    function stopInput(key) {
      movement.delete(key);
      resetClockIfIdle();
    }

    function resetClockIfIdle() {
      if (!movement.size && !orbitInputs.size && ![walkStick, lookStick].some(({ value }) => value.across || value.forward)) lastFrame = 0;
    }

    function bindStick(control) {
      const stick = joystick();
      const knob = control.firstElementChild;
      function paint() {
        knob.style.setProperty("--stick-x", `${stick.value.x}px`);
        knob.style.setProperty("--stick-y", `${stick.value.y}px`);
      }
      function move(event) {
        const bounds = control.getBoundingClientRect();
        const radius = (bounds.width - knob.offsetWidth) / 2 - 2;
        if (!stick.move(event.pointerId, event.clientX - bounds.left - bounds.width / 2,
          event.clientY - bounds.top - bounds.height / 2, radius)) return;
        paint();
        if (stick.value.across || stick.value.forward) request();
        else resetClockIfIdle();
      }
      control.addEventListener("pointerdown", event => {
        if (!walker || !compactMedia.matches || event.button !== 0) return;
        event.preventDefault();
        if (!stick.begin(event.pointerId)) return;
        control.setPointerCapture(event.pointerId);
        move(event);
      });
      control.addEventListener("touchstart", event => {
        if (walker && compactMedia.matches && event.cancelable) event.preventDefault();
      }, { passive: false });
      control.addEventListener("pointermove", move);
      for (const eventName of releaseEvents) control.addEventListener(eventName, event => {
        if (!stick.release(event.pointerId)) return;
        paint();
        resetClockIfIdle();
      });
      return {
        control,
        get value() { return stick.value; },
        resetControl() {
          const pointer = stick.reset();
          paint();
          if (pointer !== null && control.hasPointerCapture(pointer)) control.releasePointerCapture(pointer);
        },
      };
    }

    function look(dx, dy) {
      Object.assign(walker, lookBy(walker, dx, dy));
      request();
    }

    const actions = {
      left: () => orbit(-.23, 0), right: () => orbit(.23, 0), up: () => orbit(0, .17), down: () => orbit(0, -.17),
      near: () => zoom(.82), far: () => zoom(1.22), fit: () => fit(pendingSlot !== null),
    };
    const keys = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", "+": "near", "=": "near", "-": "far", Home: "fit" };
    const walkKeys = {
      ArrowLeft: "left", ArrowRight: "right", ArrowUp: "forward", ArrowDown: "back",
      KeyW: "forward", KeyA: "left", KeyS: "back", KeyD: "right",
    };
    for (const button of cameraButtons) button.addEventListener("click", () => actions[button.dataset.camera]());
    for (const button of orbitHoldButtons) {
      const direction = { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] }[button.dataset.orbitHold];
      const tap = () => moveGeneralCamera(...direction, .12);
      button.addEventListener("pointerdown", event => {
        if (!contextAvailable || !compactMedia.matches || walker || drawing || event.button !== 0) return;
        event.preventDefault();
        orbitInputs.set(event.pointerId, button);
        button.setPointerCapture(event.pointerId);
        tap();
      });
      for (const eventName of releaseEvents) button.addEventListener(eventName, event => {
        orbitInputs.delete(event.pointerId);
        resetClockIfIdle();
      });
      button.addEventListener("click", event => {
        if (!event.detail && !walker && !drawing) tap();
      });
    }
    function handleCameraKey(event) {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (drawing) {
        const steps = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          if (!event.repeat) markPlanPoint(drawing.keyboard, true);
        } else if (Object.hasOwn(steps, event.key)) {
          event.preventDefault();
          const [dx, dz] = steps[event.key];
          const step = event.shiftKey ? .5 : .1;
          const { x, z } = drawing.keyboard;
          const cell = model.boundsOf(drawingModules());
          markPlanPoint({
            x: clamp(x + dx * step, cell.x, cell.right),
            z: clamp(z + dz * step, cell.z, cell.far),
          }, false);
        }
        return;
      }
      if (walker) {
        const key = Object.hasOwn(walkKeys, event.code) ? event.code : event.key;
        if (Object.hasOwn(walkKeys, key)) {
          event.preventDefault();
          movement.set(key, walkKeys[key]);
          request();
        } else if (event.code === "KeyQ" || event.code === "KeyE") {
          event.preventDefault();
          look(event.code === "KeyQ" ? -.12 : .12, 0);
        }
        return;
      }
      if (!Object.hasOwn(keys, event.key)) return;
      event.preventDefault();
      actions[keys[event.key]]();
    }
    for (const target of [canvas, walkStick.control, lookStick.control]) {
      target.addEventListener("keydown", handleCameraKey);
      target.addEventListener("keyup", event => stopInput(Object.hasOwn(walkKeys, event.code) ? event.code : event.key));
      target.addEventListener("blur", stopMoving);
    }
    window.addEventListener("blur", stopMoving);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stopMoving();
      else request();
    });
    for (const button of movementButtons) {
      if (button.dataset.look) {
        button.addEventListener("click", () => {
          if (walker) look(Number(button.dataset.look) * .38, 0);
        });
        continue;
      }
      button.addEventListener("pointerdown", event => {
        if (!walker || event.button !== 0) return;
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        movement.set(event.pointerId, button.dataset.walk);
        request();
      });
      for (const eventName of ["pointerup", "pointercancel", "lostpointercapture"]) {
        button.addEventListener(eventName, event => stopInput(event.pointerId));
      }
      button.addEventListener("click", event => {
        if (!walker || event.detail) return;
        const direction = button.dataset.walk;
        const across = Number(direction === "right") - Number(direction === "left");
        const forward = Number(direction === "forward") - Number(direction === "back");
        Object.assign(walker, model.walkStep(walker, across, forward, walker.yaw, .1, walkObstacles));
        request();
      });
    }

    function prepareRay(event) {
      if (!contextAvailable || walker || !editingReady()) return false;
      const bounds = canvas.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return false;
      if (drawing) {
        // The contextual toolbar can resize the canvas before ResizeObserver runs.
        positionPlanCamera(bounds.width / bounds.height, bounds.height);
        camera.updateMatrixWorld();
      } else if (raf) {
        cancelAnimationFrame(raf);
        draw();
      }
      ray.setFromCamera(new T.Vector2((event.clientX - bounds.left) / bounds.width * 2 - 1, 1 - (event.clientY - bounds.top) / bounds.height * 2), camera);
      return true;
    }

    function rayGround(event) {
      return prepareRay(event) ? ray.ray.intersectPlane(floor, nextPoint) : null;
    }

    function visibleForPicking(target) {
      for (let part = target; part; part = part.parent) if (!part.visible) return false;
      return true;
    }

    function pick(event) {
      if (!prepareRay(event)) return {};
      const point = ray.ray.intersectPlane(floor, nextPoint);
      const hit = ray.intersectObjects(pickTargets.filter(visibleForPicking), false)[0];
      if (hit && (!point || hit.distance < ray.ray.origin.distanceTo(point))) {
        const { slot, selection } = hit.object.userData;
        const module = slot ?? model.planModuleAt(state, hit.point)?.slot;
        return { module, selection };
      }
      if (!point) return {};
      const module = model.planModuleAt(state, point);
      if (module) return { module: module.slot };
      const groundSlot = model.grid ? model.pointCell(point.x, point.z) :
        point.x >= 0 && point.x <= width ? Math.floor(point.z / bay) : null;
      if (!foreignProject && model.openSlots(state).includes(groundSlot)) return { slot: groundSlot };
      return {};
    }

    function layers() {
      for (const target of solid.children) if (target.userData.planOccluder) target.visible = !drawing;
      for (const target of pickTargets) {
        const layer = target.userData.layer;
        target.visible = !(drawing && target.userData.planOccluder) && (!layer || !(drawing || (editingReady() && state.view[layer])));
      }
      request();
    }

    function planPointFromPointer(event, commit) {
      const point = rayGround(event);
      const radius = clamp(planScale * (event.pointerType === "touch" ? 15 : 11), .18, .42);
      markPlanPoint(point, commit, radius);
    }

    function refreshMarks() {
      drawMarks();
      request();
    }

    const pointers = new Map();
    let moved = false;
    let pinchDistance = 0;
    canvas.addEventListener("pointerdown", event => {
      if (event.button !== 0 && event.button !== 2) return;
      if (walker) event.preventDefault();
      if (!pointers.size) moved = false;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY });
      canvas.setPointerCapture(event.pointerId);
      if (pointers.size === 2) {
        const [first, second] = pointers.values();
        pinchDistance = Math.hypot(first.x - second.x, first.y - second.y);
        moved = true;
      }
    });
    canvas.addEventListener("pointermove", event => {
      const pointer = pointers.get(event.pointerId);
      if (!pointer) {
        if (walker) return;
        if (drawing) {
          planPointFromPointer(event, false);
          return;
        }
        const { slot = null } = pick(event);
        if (slot !== hoverSlot) {
          hoverSlot = slot;
          canvas.style.cursor = slot === null ? "" : "pointer";
          drawMarks();
          request();
        }
        return;
      }
      const x = event.clientX - pointer.x;
      const y = event.clientY - pointer.y;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      moved ||= Math.hypot(pointer.x - pointer.startX, pointer.y - pointer.startY) > (drawing && event.pointerType === "touch" ? 9 : 4);
      if (drawing) return;
      if (walker) {
        if (moved && pointers.size === 1) look(x * .005, -y * .005);
        return;
      }
      if (pointers.size === 2) {
        const [first, second] = pointers.values();
        const distance = Math.hypot(first.x - second.x, first.y - second.y);
        if (distance > 5 && pinchDistance > 5) zoom(pinchDistance / distance);
        pinchDistance = distance;
      } else if (moved && pointers.size === 1) {
        if (event.buttons === 2 || event.shiftKey) pan(x, y);
        else orbit(x * .008, y * .008);
      }
    });
    canvas.addEventListener("pointerup", event => {
      if (!pointers.delete(event.pointerId) || walker || moved || event.button !== 0 || !editingReady()) return;
      if (drawing) {
        planPointFromPointer(event, true);
        return;
      }
      const { slot, module, selection } = pick(event);
      if (slot !== undefined) {
        preview(slot, true);
        return;
      }
      if (directPlacement) cancelPlacement();
      if (pendingSlot === null && module !== undefined && selection && !foreignProject) {
        status("draw-status");
        directSelection = selection;
        selectViewedModule(module, true);
      } else {
        clearDirectSelection();
        if (module !== undefined && pendingSlot === null) selectViewedModule(module);
      }
    });
    for (const name of ["pointercancel", "lostpointercapture"]) {
      canvas.addEventListener(name, event => pointers.delete(event.pointerId));
    }
    canvas.addEventListener("pointerleave", () => {
      if (hoverSlot === null) return;
      hoverSlot = null;
      canvas.style.cursor = "";
      drawMarks();
      request();
    });
    canvas.addEventListener("contextmenu", event => event.preventDefault());
    canvas.addEventListener("wheel", event => {
      event.preventDefault();
      if (walker || drawing) return;
      zoom(Math.exp(clamp(event.deltaY * (event.deltaMode === 0 ? .0014 : .035), -.4, .4)));
    }, { passive: false });
    const sizeObserver = new ResizeObserver(request);
    sizeObserver.observe(canvas);
    window.addEventListener("pagehide", () => {
      if (cameraSave) save();
    });
    canvas.addEventListener("webglcontextlost", event => {
      event.preventDefault();
      contextAvailable = false;
      cancelWallDrawing();
      endWalk();
      stopMoving();

      $("view-error").hidden = false;
      $("walk-toggle").disabled = true;

      renderLayers(editingReady());
      for (const button of [...cameraButtons, ...orbitHoldButtons]) button.disabled = true;
    });
    canvas.addEventListener("webglcontextrestored", () => {
      contextAvailable = true;
      $("view-error").hidden = true;
      $("walk-toggle").disabled = !editingReady();

      renderLayers(editingReady());
      for (const button of [...cameraButtons, ...orbitHoldButtons]) button.disabled = false;
      request();
    });

    if (!view) reset();
    return {
      fit, restoreCamera, centerSelected, startWalk, endWalk, stopMoving, layers, refreshMarks, available: () => contextAvailable,
      rebuild(pieces) {
        clear(solid);
        pickTargets.length = 0;
        const bays = state.modules.length ? state.modules : [origin];
        const frameSlots = model.frames(bays);
        const supports = model.supports(frameSlots);
        const nearbyFrames = frameSlots.map(model.frameBounds);
        addSupports(supports);
        for (const frame of frameSlots) addFrame(frame, nearbyFrames);
        trackPicking(solid.children);
        for (const module of bays) addBay(module);
        for (const piece of pieces) {
          if (piece.id) {
            const group = new T.Group();
            const { x, z, w, d, turns = 0 } = piece;
            group.position.set(x, 0, z);
            group.rotation.y = turns * Math.PI / 2;
            solid.add(group);
            objectParts({ ...piece, x: 0, z: 0, w: turns % 2 ? d : w, d: turns % 2 ? w : d }, group);
            trackPicking(group.children, model.pickPiece(piece));
          } else {
            const start = solid.children.length;
            objectParts(piece);
            trackPicking(solid.children.slice(start), model.pickPiece(piece), "wallsHidden");
          }
        }
        for (const door of model.doorSpans(state)) addDoorFrame(door);
        walkObstacles = model.obstacles([...supports, ...pieces]);
        if (walker && model.blocked(walker.x, walker.z, walkObstacles)) startWalk();
        drawMarks();
        layers();
      },
    };
  }

  try {
    scene = createScene();
  } catch (error) {
    console.warn("No se pudo iniciar la vista 3D del M01.", error);
    canvas.hidden = true;
    $("view-error").hidden = false;
    $("camera-help").hidden = true;
    for (const button of [...cameraButtons, ...orbitHoldButtons]) button.disabled = true;
  }
  setupMobileUi();
})();
