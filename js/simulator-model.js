"use strict";

(function () {
  const key = "soto-simulator-v1";
  const dimensions = Object.freeze({ width: 8, bay: 4, eave: 3, overhang: 1.2, pitch: 15 * Math.PI / 180 });
  const roofHeight = x => dimensions.eave + (dimensions.width / 2 - Math.abs(x - dimensions.width / 2)) * Math.tan(dimensions.pitch);
  const roofSkinHeight = x => roofHeight(x) + .095;
  const stageTitles = Object.freeze(["Replanteo", "Apoyos", "Columnas", "Marcos y cumbrera", "Correas y diagonales", "Cubierta de chapa"]);
  const lastStage = stageTitles.length - 1;
  const maxModules = 30;
  const wall = .15;
  const tolerance = 1e-7;
  const corridor = Object.freeze({ left: 6.3, right: 7.7, center: 7 });
  const walking = Object.freeze({ radius: .22, eye: 1.65, speed: 1.7, limit: 165 });
  const legacyTypes = ["chapa", "transparente", "solar", "patio", "hidroponia", "frutal", "granja", "acuaponia"];
  const rooms = ["habitacion", "banio", "cocina", "living", "quincho", "recreacion", "garage"];
  const types = Object.freeze({
    chapa: "Chapa", transparente: "Transparente", solar: "Solar", patio: "Abierto vinculado", patio_libre: "Patio libre",
    piscina: "Piscina",
    hidroponia: "Hidroponía", frutal: "Huerta frutal", granja: "Gallinero y granja", acuaponia: "Estanque y acuaponía",
    habitacion: "Habitación", banio: "Baño", cocina: "Cocina", living: "Living",
    quincho: "Quincho", recreacion: "Sala de recreación", garage: "Garaje",
  });

  function initial() {
    return { version: 5, stage: 0, modules: [], selected: 0, camera: null, openings: {}, poses: {}, partitions: [],
      removedWalls: [], removedObjects: [], addedObjects: [], nextObject: 1,
      view: { wallsHidden: false, roofHidden: false } };
  }

  function validateCamera(camera) {
    if (camera === null) return null;
    const { azimuth, elevation, distance, x, y, z } = camera ?? {};
    if (![azimuth, elevation, distance, x, y, z].every(Number.isFinite) ||
        Math.abs(azimuth) > Math.PI || elevation < 0.12 || elevation > 1.52 || distance < 4 || distance > 300 ||
        Math.abs(x) > 200 || Math.abs(y) > 200 || Math.abs(z) > 200) {
      throw new Error("Cámara inválida.");
    }
    return { azimuth, elevation, distance, x, y, z };
  }

  function validate(value) {
    if (![1, 2, 3, 4, 5].includes(value?.version) || !Number.isInteger(value.stage) || value.stage < 0 || value.stage > lastStage ||
        !Array.isArray(value.modules) || value.modules.length > maxModules) throw new Error("Simulación inválida.");
    const modules = value.modules.map(module => {
      if (!Number.isInteger(module?.slot) || Math.abs(module.slot) >= maxModules ||
          !(value.version === 1 ? legacyTypes.includes(module.type) : Object.hasOwn(types, module.type))) {
        throw new Error("Módulo inválido.");
      }
      return { slot: module.slot, type: module.type, group: value.version === 1 ? module.slot : module.group };
    }).sort((a, b) => a.slot - b.slot);
    if (value.stage < lastStage) {
      if (modules.length || value.selected !== 0) throw new Error("Tutorial incompleto.");
    } else if (!modules.some(module => module.slot === 0) || !modules.some(module => module.slot === value.selected) ||
        modules.some((module, index) => index && module.slot !== modules[index - 1].slot + 1)) {
      throw new Error("Tramo de módulos inválido.");
    }
    for (const [index, module] of modules.entries()) {
      const previous = modules[index - 1];
      if (module.group === module.slot) continue;
      if (!previous || module.group !== previous.group) {
        throw new Error("Ambiente inválido.");
      }
    }
    const base = { ...initial(), stage: value.stage, modules, selected: value.selected, camera: validateCamera(value.camera) };
    if (value.version < 3) return base;
    const { view, openings, poses } = value;
    if (typeof view?.wallsHidden !== "boolean" || typeof view?.roofHidden !== "boolean" ||
        !isRecord(openings) || !isRecord(poses)) throw new Error("Edición inválida.");
    base.view = { wallsHidden: view.wallsHidden, roofHidden: view.roofHidden };
    if (value.version >= 4) base.partitions = normalizePartitions(modules, value.partitions);
    if (value.version >= 5) Object.assign(base, normalizeEdits(modules, value));
    const keys = new Set(modules.flatMap(module => wallsFor(module.slot, base.partitions)));
    for (const [key, values] of Object.entries(openings)) {
      if (!keys.has(key) || base.removedWalls.includes(key) || !Array.isArray(values)) throw new Error("Aberturas inválidas.");
      base.openings[key] = normalizeOpenings(key, values, base.partitions);
    }
    const originalObjects = new Set(modules.flatMap(module => objectsFor(base, module)).map(piece => piece.id));
    for (const [id, pose] of Object.entries(poses)) {
      if (!originalObjects.has(id) || !validPose(pose)) throw new Error("Posición inválida.");
      base.poses[id] = { x: pose.x, z: pose.z, turns: pose.turns };
    }
    if (base.addedObjects.some(object => !Object.hasOwn(base.poses, object.id))) throw new Error("Falta la ubicación de un objeto.");
    const issue = poseIssue(base);
    if (issue) throw new Error(issue);
    return base;
  }

  function advance(data) {
    if (data.stage >= lastStage) return data;
    const stage = data.stage + 1;
    return { ...data, stage, modules: stage === lastStage ? [{ slot: 0, type: "chapa", group: 0 }] : [] };
  }

  function previous(data) {
    if (data.stage === 0 || data.stage === lastStage) return data;
    return { ...data, stage: data.stage - 1 };
  }

  function openSlots(data) {
    if (data.stage < lastStage || data.modules.length === maxModules) return [];
    return [data.modules[0].slot - 1, data.modules.at(-1).slot + 1];
  }

  function add(data, slot) {
    if (!openSlots(data).includes(slot)) return data;
    const modules = [...data.modules, { slot, type: "chapa", group: slot }].sort((a, b) => a.slot - b.slot);
    const next = { ...data, selected: slot, modules };
    return poseIssue(next) ? data : next;
  }

  function removeModule(data, slot = data.selected) {
    if (data.stage < lastStage || !data.modules.some(module => module.slot === slot)) {
      throw new Error("Elegí un módulo para eliminar.");
    }
    if (data.modules.length === 1) return initial();

    const surviving = data.modules.filter(module => module.slot !== slot);
    // Keep the original zero in place, or move the closest module to zero when it is removed.
    const shiftEarlier = slot < 0 || (slot === 0 && !surviving.some(module => module.slot > 0));
    const slots = new Map(surviving.map(module => [
      module.slot, module.slot + (shiftEarlier ? Number(module.slot < slot) : -Number(module.slot > slot)),
    ]));
    const groupStarts = new Map();
    const modules = surviving.map(module => {
      const newSlot = slots.get(module.slot);
      if (!groupStarts.has(module.group)) groupStarts.set(module.group, newSlot);
      return { ...module, slot: newSlot, group: groupStarts.get(module.group) };
    });
    const selected = slots.get(data.selected) ?? slots.get(slot + 1) ?? slots.get(slot - 1);

    const partitions = data.partitions.filter(partition => slots.has(partition.slot))
      .map(partition => ({ ...partition, slot: slots.get(partition.slot) }));
    const { openings, removedWalls } = wallsAfterRemoval(data, slots, partitions);
    const addedObjects = data.addedObjects.filter(object => slots.has(object.slot))
      .map(object => ({ ...object, slot: slots.get(object.slot) }));
    const addedOwners = new Map(data.addedObjects.map(object => [object.id, object.slot]));
    const stockSlot = id => Number(id.split(":")[0]);
    const reindexStock = (id, newSlot) => `${newSlot}${id.slice(id.indexOf(":"))}`;
    const removedObjects = data.removedObjects.filter(id => slots.has(stockSlot(id)))
      .map(id => reindexStock(id, slots.get(stockSlot(id))));
    const poses = {};
    for (const [id, pose] of Object.entries(data.poses)) {
      const isAdded = addedOwners.has(id);
      const oldSlot = isAdded ? addedOwners.get(id) : stockSlot(id);
      if (!slots.has(oldSlot)) continue;
      const newSlot = slots.get(oldSlot);
      poses[isAdded ? id : reindexStock(id, newSlot)] = { ...pose, z: pose.z + (newSlot - oldSlot) * dimensions.bay };
    }

    const camera = data.camera && data.selected !== slot ? {
      ...data.camera, z: Math.max(-200, Math.min(200, data.camera.z + (selected - data.selected) * dimensions.bay)),
    } : null;
    try {
      return validate({ ...data, modules, selected, camera, partitions, openings, removedWalls, addedObjects, removedObjects, poses });
    } catch (error) {
      throw new Error(`No se pudo quitar el módulo. ${error.message} Revisá la ubicación de los objetos y las aberturas.`);
    }
  }

  function wallsAfterRemoval(data, slots, partitions) {
    const openings = {};
    const removed = new Set(data.removedWalls);
    const mapped = new Map();
    function copyWall(source, target, movement = 0) {
      const isRemoved = removed.has(source);
      const value = data.openings[source];
      if (!isRemoved && value === undefined) return;
      const previous = mapped.get(target);
      // A customized face takes precedence over a default. Between customized faces, keep the fixed side.
      if (!previous || movement < previous.movement) mapped.set(target, { isRemoved, value, movement });
    }
    for (const [oldSlot, newSlot] of slots) {
      const movement = Math.abs(newSlot - oldSlot);
      for (const side of ["left", "right", "end"]) copyWall(`${side}:${oldSlot}`, `${side}:${newSlot}`, movement);
      copyWall(`end:${oldSlot + 1}`, `end:${newSlot + 1}`, movement);
    }
    for (const partition of partitions) {
      const key = partitionKey(partition.id);
      copyWall(key, key);
    }
    const removedWalls = [];
    for (const [key, { isRemoved, value }] of mapped) {
      if (isRemoved) removedWalls.push(key);
      else openings[key] = value;
    }
    return { openings, removedWalls };
  }

  function select(data, slot) {
    return data.modules.some(module => module.slot === slot) ? { ...data, selected: slot } : data;
  }

  function retype(data, type) {
    if (data.stage < lastStage || !Object.hasOwn(types, type)) return data;
    if (data.modules.find(module => module.slot === data.selected)?.type === type) return data;
    if (!partitionable(type) && data.partitions.some(partition => partition.slot === data.selected)) return data;
    const modules = data.modules.map(module => module.slot === data.selected ? { ...module, type } : module);
    const poses = Object.fromEntries(Object.entries(data.poses).filter(([id]) => !id.startsWith(`${data.selected}:`)));
    const removedObjects = data.removedObjects.filter(id => !id.startsWith(`${data.selected}:`));
    const next = { ...data, modules, poses, removedObjects };
    return poseIssue(next) ? data : next;
  }

  const covered = type => !["patio", "patio_libre", "frutal", "piscina"].includes(type);
  const structural = type => covered(type) || type === "patio";
  const enclosed = type => rooms.includes(type);
  const partitionable = type => enclosed(type) || ["granja", "hidroponia"].includes(type);

  function frames(modules) {
    return [...new Set(modules.filter(module => structural(module.type)).flatMap(({ slot }) => [slot, slot + 1]))].sort((a, b) => a - b);
  }

  function spaces(modules) {
    const result = [];
    for (const module of modules) {
      const group = result.at(-1);
      if (group?.first === module.group) {
        group.last = module.slot;
        group.count++;
      } else {
        result.push({ first: module.slot, last: module.slot, count: 1 });
      }
    }
    return result;
  }

  function selectedSpace(data) {
    return spaces(data.modules).find(space => data.selected >= space.first && data.selected <= space.last);
  }

  function joinOptions(data) {
    const all = spaces(data.modules);
    const active = all.findIndex(space => data.selected >= space.first && data.selected <= space.last);
    if (active < 0) return [];
    const options = [];
    for (let start = 0; start <= active; start++) {
      for (let end = active; end < all.length; end++) {
        if (start === end) continue;
        const first = all[start].first;
        const last = all[end].last;
        options.push({ first, last, count: last - first + 1 });
      }
    }
    return options.sort((a, b) => a.count - b.count || b.first - a.first);
  }

  function join(data, first, last) {
    if (!joinOptions(data).some(option => option.first === first && option.last === last)) return data;
    const modules = data.modules.map(module => module.slot >= first && module.slot <= last ? { ...module, group: first } : module);
    return { ...data, modules };
  }

  function separate(data) {
    const space = selectedSpace(data);
    if (!space || space.count === 1) return data;
    const modules = data.modules.map(module => module.group === space.first ? { ...module, group: module.slot } : module);
    const next = { ...data, modules };
    return poseIssue(next) ? data : next;
  }

  function totals(modules) {
    const count = modules.length;
    const coveredCount = modules.filter(module => covered(module.type)).length;
    const area = dimensions.width * dimensions.bay;
    return {
      count, coveredCount, width: count ? dimensions.width : 0, length: dimensions.bay * count,
      area: area * count, coveredArea: area * coveredCount, openArea: area * (count - coveredCount),
      frames: frames(modules).length,
    };
  }

  function item(kind, x, z, w, d, h, base = 0) {
    return { kind, x, z, w, d, h, base };
  }

  function moduleObjects({ slot, type }) {
    const { bay } = dimensions;
    const start = slot * bay;
    const end = start + bay;
    const center = start + bay / 2;
    const items = [];
    const counts = {};
    const add = (kind, x, z, w, d, h, base) => {
      counts[kind] = (counts[kind] ?? 0) + 1;
      items.push({ ...item(kind, x, z, w, d, h, base), id: `${slot}:${kind}:${counts[kind]}`, slot });
    };
    switch (type) {
      case "habitacion":
        add("bed", 1.46, start + 1.18, 1.6, 2, .57);
        add("wardrobe", 4.12, start + .53, 2, .6, 2.05);
        break;
      case "banio":
        add("shower", .82, start + .83, 1.15, 1.15, 2.1);
        add("toilet", 2.02, start + .68, .42, .7, .79);
        add("vanity", 3.18, start + .54, 1.2, .55, .89);
        break;
      case "cocina":
        add("counter", 2.04, start + .5, 3.6, .6, .91);
        add("fridge", 4.29, start + .54, .75, .67, 1.79);
        add("dining", 3.66, center + .6, 1.45, .79, .76);
        break;
      case "living":
        add("sofa", 2.18, center - 1.24, 2.65, .9, .85);
        add("coffee", 2.2, center + .03, 1.18, .57, .45);
        add("media", 2.2, center + 1.55, 1.8, .38, 1.25);
        break;
      case "quincho":
        add("grill", 1.32, start + .57, 1.85, .75, 1.72);
        add("dining", 3.52, center, 2.2, 1, .76);
        break;
      case "recreacion":
        add("game", 2.25, center, 2.48, 1.42, .83);
        add("shelf", 4.95, start + .44, 1.48, .45, 1.24);
        break;
      case "garage":
        add("car", 2.7, center, 4.4, 1.8, 1.42);
        add("shelf", 5.34, start + .41, 1.35, .45, 1.42);
        break;
      case "frutal":
        for (const x of [1.15, 2.95, 4.75]) add("tree", x, center, 1.3, 1.3, 2);
        break;
      case "piscina":
        add("pool", 3.3, center, 5, 2.4, .42);
        break;
      case "granja":
        add("shelter", 1.22, center, 1.85, 1.86, 1.39);
        add("pen", 3.99, center, 3.3, 2.55, .85);
        break;
      case "hidroponia":
        add("tray", 1.92, center - .86, 2.9, .74, .96);
        add("tray", 1.92, center + .86, 2.9, .74, .96);
        add("tray", 4.73, center, 2, .74, .96);
        break;
      case "acuaponia":
        add("pond", 4.63, center, 2.55, 2.45, .35);
        add("tray", 1.65, center, 2.65, .74, .96);
        break;
    }
    return items;
  }

  const stockCatalog = Object.fromEntries(Object.keys(types).flatMap(type => moduleObjects({ slot: 0, type }))
    .map(({ kind, w, d, h, base }) => [kind, Object.freeze({ kind, w, d, h, base })]));
  const compact = (kind, w) => Object.freeze({ ...stockCatalog[kind], kind: `${kind}_compact`, renderKind: kind, w });
  const catalog = Object.freeze({ ...stockCatalog,
    wardrobe_compact: compact("wardrobe", 1), counter_compact: compact("counter", 1.8), vanity_compact: compact("vanity", .6),
    chair: Object.freeze({ kind: "chair", w: .45, d: .5, h: .85, base: 0 }),
    table: Object.freeze({ kind: "table", w: 1.6, d: .8, h: .76, base: 0 }),
  });

  function objectsFor(data, module) {
    const stock = moduleObjects(module).filter(piece => !data.removedObjects.includes(piece.id));
    const added = data.addedObjects.filter(piece => piece.slot === module.slot)
      .map(({ id, kind, slot, size }) => ({ ...catalog[kind], ...size, id, slot }));
    return [...stock, ...added];
  }

  function normalizeEdits(modules, value) {
    const { removedWalls, removedObjects, addedObjects, nextObject } = value;
    const wallKeys = new Set(modules.flatMap(module => wallsFor(module.slot)));
    const stockIds = new Set(modules.flatMap(moduleObjects).map(piece => piece.id));
    if (!Array.isArray(removedWalls) || removedWalls.length !== new Set(removedWalls).size ||
        removedWalls.some(key => !wallKeys.has(key))) throw new Error("Paredes eliminadas inválidas.");
    if (!Array.isArray(removedObjects) || removedObjects.length !== new Set(removedObjects).size ||
        removedObjects.some(id => !stockIds.has(id))) throw new Error("Objetos eliminados inválidos.");
    if (!Array.isArray(addedObjects) || addedObjects.length > modules.length * 30 ||
        !Number.isSafeInteger(nextObject) || nextObject < 1) throw new Error("Inventario inválido.");
    const ids = new Set();
    const counts = new Map();
    const objects = addedObjects.map(value => {
      const { id, slot, kind } = value ?? {};
      if (typeof id !== "string" || !/^o-[1-9]\d*$/.test(id) || Number(id.slice(2)) >= nextObject ||
          ids.has(id) || !modules.some(module => module.slot === slot) || !Object.hasOwn(catalog, kind)) {
        throw new Error("Objeto añadido inválido.");
      }
      ids.add(id);
      const count = (counts.get(slot) ?? 0) + 1;
      if (count > 30) throw new Error("Cada módulo admite hasta 30 objetos añadidos.");
      counts.set(slot, count);
      const object = { id, slot, kind };
      if (Object.hasOwn(value, "size")) object.size = objectSize(value.size);
      return object;
    });
    return { removedWalls: [...removedWalls], removedObjects: [...removedObjects], addedObjects: objects, nextObject };
  }

  function objectSize(value) {
    const { w, d, h, base } = value ?? {};
    if (![w, d, h, base].every(Number.isFinite) || w <= 0 || d <= 0 || h <= 0 ||
        w > dimensions.width || d > dimensions.width || base < 0 || base + h > roofSkinHeight(dimensions.width / 2)) {
      throw new Error("Medidas del objeto inválidas.");
    }
    return { w, d, h, base };
  }

  const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const partitionKey = id => `internal:${id}`;
  const partitionsFor = (slot, partitions = []) => partitions.filter(partition => partition.slot === slot);
  const wallsFor = (slot, partitions) => [
    `end:${slot}`, `end:${slot + 1}`, `left:${slot}`, `right:${slot}`,
    ...partitionsFor(slot, partitions).map(partition => partitionKey(partition.id)),
  ];
  const wallRange = (key, partitions = []) => {
    if (key.startsWith("end:")) return [wall, dimensions.width - wall];
    if (key.startsWith("internal:")) return [0, partitions.find(partition => partitionKey(partition.id) === key)?.length ?? 0];
    return [0, dimensions.bay];
  };
  const openEdges = modules => new Set(modules.filter(module => module.group !== module.slot).map(module => `end:${module.slot}`));

  function normalizePartitions(modules, values) {
    if (!Array.isArray(values)) throw new Error("Lista de tabiques inválida.");
    if (values.length > modules.length * 12) throw new Error("Cada módulo admite hasta 12 tabiques.");
    const ids = new Set();
    const { width, bay } = dimensions;
    const result = [];
    for (const value of values) {
      const { id, slot, axis, x, z, length, material } = value ?? {};
      if (typeof id !== "string" || !/^t-[1-9]\d{0,6}$/.test(id) || ids.has(id) ||
          !modules.some(module => module.slot === slot && partitionable(module.type)) ||
          !["x", "z"].includes(axis) || ![x, z, length].every(Number.isFinite) || length < .5) {
        throw new Error("Ingresá un tabique válido de al menos 0,50 m.");
      }
      if (partitionsFor(slot, result).length >= 12) throw new Error("El módulo admite hasta 12 tabiques.");
      if (material !== undefined && material !== "mesh") throw new Error("El material del tabique es inválido.");
      const halfX = axis === "z" ? wall / 2 : 0;
      const halfZ = axis === "x" ? wall / 2 : 0;
      const endX = x + (axis === "x" ? length : halfX);
      const endZ = z + (axis === "z" ? length : halfZ);
      if (x - halfX < wall - tolerance || z - halfZ < wall - tolerance ||
          endX > width - wall + tolerance || endZ > bay - wall + tolerance) {
        throw new Error("El tabique debe quedar dentro de las caras interiores del módulo.");
      }
      ids.add(id);
      const partition = { id, slot, axis, x, z, length };
      if (material === "mesh") partition.material = material;
      result.push(partition);
    }
    return result;
  }

  function drawingPoint(slot, point) {
    const { x, z } = point ?? {};
    const localZ = z - slot * dimensions.bay;
    if (!Number.isInteger(slot) || ![x, z].every(Number.isFinite) || x < -tolerance ||
        x > dimensions.width + tolerance || localZ < -tolerance || localZ > dimensions.bay + tolerance) {
      throw new Error("Marcá un punto dentro del piso seleccionado.");
    }
    return { x, z: localZ };
  }

  function partitionBetween(start, end) {
    const axis = Math.abs(end.x - start.x) >= Math.abs(end.z - start.z) ? "x" : "z";
    const cross = axis === "x" ? "z" : "x";
    const limits = { x: dimensions.width, z: dimensions.bay };
    const snap = (value, min, max) => {
      if (value < min + .12) return min;
      if (value > max - .12) return max;
      return Math.max(min, Math.min(max, Math.round(value * 10) / 10));
    };
    const first = snap(start[axis], wall, limits[axis] - wall);
    const last = snap(end[axis], wall, limits[axis] - wall);
    const offset = Number((wall * 1.5).toFixed(3));
    return {
      axis, [axis]: Math.min(first, last), [cross]: snap(start[cross], offset, limits[cross] - offset),
      length: Number(Math.abs(first - last).toFixed(3)),
    };
  }

  function changePartition(data, id, value) {
    const module = data.modules.find(module => module.slot === data.selected);
    if (!module || !partitionable(module.type)) throw new Error("Elegí un módulo que admita tabiques.");
    const original = data.partitions.find(partition => partition.id === id && partition.slot === module.slot);
    if (id && !original) throw new Error("Tabique no encontrado.");
    let wallId = id;
    if (!wallId) {
      if (!value) throw new Error("Elegí el tabique que querés eliminar.");
      let index = 1;
      while (data.partitions.some(partition => partition.id === `t-${index}`)) index++;
      wallId = `t-${index}`;
    }
    const changed = { ...value, id: wallId, slot: module.slot };
    if (value && !Object.hasOwn(value, "material") && original?.material) changed.material = original.material;
    const candidates = !value ? data.partitions.filter(partition => partition.id !== id) :
      id ? data.partitions.map(partition => partition.id === id ? changed : partition) : [...data.partitions, changed];
    const partitions = normalizePartitions(data.modules, candidates);
    const key = partitionKey(wallId);
    const openings = { ...data.openings };
    if (!value) delete openings[key];
    else if (Object.hasOwn(openings, key)) openings[key] = normalizeOpenings(key, openings[key], partitions);
    return { data: { ...data, partitions, openings }, id: wallId };
  }

  function duplicatePartition(data, id, value) {
    const original = data.partitions.find(piece => piece.id === id && piece.slot === data.selected);
    if (!original) throw new Error("Tabique no encontrado.");
    const result = changePartition(data, "", { ...value, material: original.material });
    const originalKey = partitionKey(id);
    if (!Object.hasOwn(data.openings, originalKey)) return result;
    const key = partitionKey(result.id);
    const openings = normalizeOpenings(key, data.openings[originalKey], result.data.partitions);
    return { ...result, data: { ...result.data, openings: { ...result.data.openings, [key]: openings } } };
  }

  function setPartitionMaterial(data, id, material) {
    const original = data.partitions.find(piece => piece.id === id && piece.slot === data.selected);
    if (!original) throw new Error("Tabique no encontrado.");
    return changePartition(data, id, { ...original, material }).data;
  }

  function openingsFor(data, key) {
    if (Object.hasOwn(data.openings, key)) return data.openings[key];
    if (key.startsWith("end:")) return [{ id: "paso", kind: "door", center: corridor.center, width: corridor.right - corridor.left, height: 2.15, sill: 0 }];
    const garage = data.modules.find(module => `left:${module.slot}` === key && module.type === "garage");
    return garage ? [{ id: "porton", kind: "door", center: dimensions.bay / 2, width: 2.8, height: 2.15, sill: 0 }] : [];
  }

  function wallGeometry(data, key, slot) {
    const { width, bay } = dimensions;
    const [start, end] = wallRange(key, data.partitions);
    const partition = data.partitions.find(piece => partitionKey(piece.id) === key);
    if (partition) {
      const { axis, x, z, material } = partition;
      return { key, start, end, axis, material, origin: axis === "x" ? x : slot * bay + z, fixed: axis === "x" ? slot * bay + z : x };
    }
    if (key.startsWith("end:")) {
      const boundary = Number(key.split(":")[1]);
      return { key, start, end, axis: "x", origin: 0, fixed: boundary * bay + (boundary === slot ? wall / 2 : -wall / 2) };
    }
    return { key, start, end, axis: "z", origin: slot * bay, fixed: key.startsWith("left:") ? wall / 2 : width - wall / 2 };
  }

  function activeWalls(data, slot, removed = openEdges(data.modules)) {
    const type = data.modules.find(module => module.slot === slot)?.type;
    if (!partitionable(type)) return [];
    const hasPerimeter = enclosed(type);
    return wallsFor(slot, data.partitions)
      .filter(key => (hasPerimeter || key.startsWith("internal:")) && !removed.has(key) && !data.removedWalls.includes(key))
      .map(key => ({ ...wallGeometry(data, key, slot), flatTop: !covered(type) }));
  }

  function openingPlan(data) {
    return activeWalls(data, data.selected).map(wall => ({ ...wall, openings: openingsFor(data, wall.key) }));
  }

  function openingPreset(kind) {
    return kind === "window" ? { kind, width: 1.2, height: 1, sill: .9 } : { kind: "door", width: .9, height: 2.1, sill: 0 };
  }

  function distanceToWall(segment, point, start, end) {
    const offset = point[segment.axis] - segment.origin;
    const cross = segment.axis === "x" ? "z" : "x";
    return Math.hypot(point[cross] - segment.fixed, Math.max(start - offset, offset - end, 0));
  }

  function openingTarget(plan, point, width, hitRadius = .26) {
    if (![point?.x, point?.z, width].every(Number.isFinite) || width <= 0) return null;
    const nearest = wallAtPoint(plan, point, hitRadius);
    if (!nearest) return null;
    const raw = point[nearest.axis] - nearest.origin;
    const min = nearest.start + .08 + width / 2;
    const max = nearest.end - .08 - width / 2;
    const fits = min <= max + tolerance;
    const center = fits ? Math.max(min, Math.min(max, Math.round(raw * 10) / 10)) : (nearest.start + nearest.end) / 2;
    return { wall: nearest, center, fits };
  }

  function wallAtPoint(plan, point, hitRadius = .26) {
    if (![point?.x, point?.z].every(Number.isFinite)) return null;
    let nearest;
    let best = hitRadius + tolerance;
    for (const wall of plan) {
      const distance = distanceToWall(wall, point, wall.start, wall.end);
      if (distance >= best) continue;
      best = distance;
      nearest = wall;
    }
    return nearest ?? null;
  }

  function openingAtPoint(plan, point, hitRadius = .28) {
    if (![point?.x, point?.z].every(Number.isFinite)) return null;
    let nearest = null;
    let best = hitRadius + tolerance;
    for (const wall of plan) for (const opening of wall.openings) {
      const distance = distanceToWall(wall, point, opening.center - opening.width / 2, opening.center + opening.width / 2);
      if (distance >= best) continue;
      best = distance;
      nearest = { wall, opening };
    }
    return nearest;
  }

  function planSelection(plan, pieces, point, hitRadius = .22) {
    const opening = openingAtPoint(plan, point, hitRadius);
    if (opening) return { kind: "opening", key: opening.wall.key, id: opening.opening.id };
    if (![point?.x, point?.z].every(Number.isFinite)) return null;
    const partitions = new Set(plan.filter(wall => wall.key.startsWith("internal:")).map(wall => wall.key.slice(9)));
    let selection = null;
    let best = hitRadius + tolerance;
    for (const piece of pieces) {
      const isPartition = piece.kind === "wall" && piece.base === 0 && partitions.has(piece.partition);
      if (!piece.id && !isPartition) continue;
      const distance = Math.hypot(Math.max(Math.abs(point.x - piece.x) - piece.w / 2, 0),
        Math.max(Math.abs(point.z - piece.z) - piece.d / 2, 0));
      if (distance >= best) continue;
      best = distance;
      selection = piece.id ? { kind: "object", id: piece.id } : { kind: "partition", id: piece.partition };
    }
    if (selection) return selection;
    const wall = wallAtPoint(plan, point, hitRadius);
    return wall && (wall.key.startsWith("internal:") ?
      { kind: "partition", id: wall.key.slice(9) } : { kind: "wall", key: wall.key });
  }

  function openingRoofLimit(key, from, to, partitions = []) {
    if (key.startsWith("end:")) return Math.min(roofSkinHeight(from), roofSkinHeight(to));
    const partition = partitions.find(piece => partitionKey(piece.id) === key);
    if (partition?.axis === "x") {
      return Math.min(roofSkinHeight(partition.x + from), roofSkinHeight(partition.x + to));
    }
    const x = partition?.x ?? (key.startsWith("left:") ? wall / 2 : dimensions.width - wall / 2);
    return Math.min(roofSkinHeight(x - wall / 2), roofSkinHeight(x + wall / 2));
  }

  function normalizeOpenings(key, values, partitions) {
    if (values.length > 12) throw new Error("La pared admite hasta 12 aberturas.");
    const [start, end] = wallRange(key, partitions);
    const ids = new Set();
    const result = values.map(value => {
      const { id, kind, center, width, height, sill } = value ?? {};
      if (typeof id !== "string" || !/^[a-z0-9-]{1,22}$/.test(id) || ids.has(id)) throw new Error("Abertura inválida.");
      ids.add(id);
      const left = center - width / 2;
      const right = center + width / 2;
      if (!["door", "window"].includes(kind) || ![center, width, height, sill].every(Number.isFinite) ||
          width < (kind === "door" ? .65 : .35) || height < (kind === "door" ? 1.8 : .35) ||
          (kind === "door" ? sill !== 0 : sill < .25) || height + sill > openingRoofLimit(key, left, right, partitions) - .05 + tolerance ||
          left < start + .08 - tolerance || right > end - .08 + tolerance) {
        throw new Error("La abertura debe entrar entre los extremos de la pared y dejar 5 cm bajo la cubierta.");
      }
      return { id, kind, center, width, height, sill };
    }).sort((a, b) => a.center - b.center);
    if (result.some((value, index) => index && value.center - value.width / 2 <
        result[index - 1].center + result[index - 1].width / 2 + .04 - tolerance)) {
      throw new Error("Dejá al menos 4 cm entre aberturas.");
    }
    return result;
  }

  function changeOpening(data, key, id, value, preferredId = "") {
    const module = data.modules.find(module => module.slot === data.selected);
    if (!module || !activeWalls(data, module.slot).some(wall => wall.key === key)) {
      throw new Error("Elegí una pared presente.");
    }
    const current = openingsFor(data, key);
    if (id && !current.some(opening => opening.id === id)) throw new Error("Abertura no encontrada.");
    let newId = id || (!current.some(opening => opening.id === preferredId) ? preferredId : "");
    if (!newId) {
      let index = 1;
      while (current.some(opening => opening.id === `a-${index}`)) index++;
      newId = `a-${index}`;
    }
    const values = current.filter(opening => opening.id !== id);
    if (value) values.push({ ...value, id: newId });
    const next = { ...data, openings: { ...data.openings, [key]: normalizeOpenings(key, values, data.partitions) } };
    if (value?.kind === "door") {
      const removed = openEdges(data.modules);
      const clearance = data.modules.flatMap(module => moduleWalls(next, module, removed, true))
        .filter(piece => piece.wallKey === key && piece.openingId === newId);
      const previousClearance = id ? data.modules.flatMap(module => moduleWalls(data, module, removed, true))
        .filter(piece => piece.wallKey === key && piece.openingId === id) : [];
      const obstructions = [
        ...piecesFor(data).filter(piece => piece.id),
        ...supports(frames(data.modules)),
      ];
      if (obstructions.some(other => clearance.some(piece => intersects(piece, other)) &&
          !previousClearance.some(piece => intersects(piece, other)))) {
        throw new Error("Despejá el espacio frente a la puerta antes de aplicarla.");
      }
    }
    const issue = poseIssue(next);
    if (issue) throw new Error(issue);
    return { data: next, id: newId };
  }

  function moveOpening(data, source, id, destination, center) {
    const origin = openingPlan(data).find(wall => wall.key === source);
    const opening = origin?.openings.find(item => item.id === id);
    if (!opening) throw new Error("Elegí una abertura presente.");
    const value = { ...opening, center };
    if (source === destination) return changeOpening(data, source, id, value);
    const openings = { ...data.openings, [source]: origin.openings.filter(item => item.id !== id) };
    return changeOpening({ ...data, openings }, destination, "", value, id);
  }

  function duplicateOpening(data, source, id, destination, center) {
    const original = openingPlan(data).find(wall => wall.key === source)?.openings.find(item => item.id === id);
    if (!original) throw new Error("Elegí una abertura presente.");
    const ids = new Set(openingsFor(data, destination).map(item => item.id));
    ids.add(id);
    let index = 1;
    while (ids.has(`a-${index}`)) index++;
    return changeOpening(data, destination, "", { ...original, center }, `a-${index}`);
  }

  function deleteWall(data, key) {
    if (!activeWalls(data, data.selected).some(wall => wall.key === key)) throw new Error("Elegí una pared presente.");
    if (key.startsWith("internal:")) return changePartition(data, key.slice(9), null).data;
    const openings = { ...data.openings };
    delete openings[key];
    return { ...data, openings, removedWalls: [...data.removedWalls, key] };
  }

  function wallPieces(data, segment, clearance = false) {
    const { key, fixed, axis, origin, start, end } = segment;
    const boundary = key.startsWith("end:");
    const transverse = axis === "x";
    const values = openingsFor(data, key);
    const mesh = segment.material === "mesh";
    const topOfWall = mesh || segment.flatTop ?
      Math.max(mesh ? 2 : dimensions.eave, ...values.map(opening => opening.sill + opening.height + .05)) : null;
    const pieces = [];
    const add = (kind, from, to, bottom, top, thickness = wall) => {
      if (to - from < tolerance || (top !== null && top - bottom < tolerance)) return;
      const u = origin + (from + to) / 2;
      const piece = transverse ? item(kind, u, fixed, to - from, thickness, 0, bottom) :
        item(kind, fixed, u, thickness, to - from, 0, bottom);
      if (top === null) {
        const firstX = piece.x - piece.w / 2;
        const lastX = piece.x + piece.w / 2;
        const ridgeX = dimensions.width / 2;
        const corners = firstX < ridgeX && lastX > ridgeX ? [firstX, ridgeX, lastX] : [firstX, lastX];
        piece.roofProfile = corners.map(x => [x, roofSkinHeight(x)]);
        piece.h = Math.max(...piece.roofProfile.map(([, y]) => y)) - bottom;
      } else {
        piece.h = top - bottom;
      }
      if (boundary) piece.edge = Number(key.split(":")[1]);
      if (key.startsWith("internal:")) piece.partition = key.slice("internal:".length);
      if (mesh) Object.assign(piece, { material: "mesh", axis });
      pieces.push(piece);
    };
    if (clearance) {
      for (const value of values) if (value.kind === "door") {
        add("door-clearance", value.center - value.width / 2, value.center + value.width / 2, 0, value.height, .72);
        Object.assign(pieces.at(-1), { wallKey: key, openingId: value.id });
      }
      return pieces;
    }
    let previous = start;
    for (const { kind, center, width, height, sill } of values) {
      const left = center - width / 2;
      const right = center + width / 2;
      add("wall", previous, left, 0, topOfWall);
      add("wall", left, right, 0, sill);
      add("lintel", left, right, sill + height, topOfWall);
      if (kind === "window") add("window", left, right, sill, sill + height, .035);
      previous = right;
    }
    add("wall", previous, end, 0, topOfWall);
    return pieces;
  }

  function moduleWalls(data, module, removed, clearance = false) {
    return activeWalls(data, module.slot, removed).flatMap(wall => wallPieces(data, wall, clearance));
  }

  function posed(piece, pose) {
    if (!pose) return piece;
    const { x, z, turns } = pose;
    return { ...piece, x, z, turns, w: turns % 2 ? piece.d : piece.w, d: turns % 2 ? piece.w : piece.d };
  }

  function layout(modules, openings = {}, poses = {}, partitions = [], edits = {}) {
    const removed = openEdges(modules);
    const data = { removedWalls: [], removedObjects: [], addedObjects: [], ...edits, modules, openings, partitions };
    return modules.flatMap(module => [
      ...moduleWalls(data, module, removed), ...objectsFor(data, module).map(piece => posed(piece, poses[piece.id])),
    ]);
  }

  function piecesFor(data) {
    return layout(data.modules, data.openings, data.poses, data.partitions, data);
  }

  function validPose(pose) {
    return Number.isFinite(pose?.x) && Number.isFinite(pose.z) && Number.isInteger(pose.turns) && pose.turns >= 0 && pose.turns < 4;
  }

  function intersects(a, b) {
    return Math.abs(a.x - b.x) < (a.w + b.w) / 2 - tolerance &&
      Math.abs(a.z - b.z) < (a.d + b.d) / 2 - tolerance &&
      a.base < b.base + b.h - tolerance && b.base < a.base + a.h - tolerance;
  }

  function poseIssue(data) {
    const moved = Object.keys(data.poses);
    if (!moved.length) return "";
    const pieces = piecesFor(data);
    const removed = openEdges(data.modules);
    const clearance = data.modules.flatMap(module => moduleWalls(data, module, removed, true));
    // A tabique can be placed over an object. Keep those arrangements valid on reload.
    const obstacles = [...pieces, ...supports(frames(data.modules)), ...clearance].filter(piece => !piece.partition);
    const groups = spaces(data.modules);
    for (const id of moved) {
      const piece = pieces.find(piece => piece.id === id);
      const group = groups.find(group => group.first <= piece.slot && piece.slot <= group.last);
      if (piece.x - piece.w / 2 < -tolerance || piece.x + piece.w / 2 > dimensions.width + tolerance ||
          piece.z - piece.d / 2 < group.first * dimensions.bay - tolerance ||
          piece.z + piece.d / 2 > (group.last + 1) * dimensions.bay + tolerance) {
        return "El objeto tiene que quedar dentro de su módulo o tramo conectado.";
      }
      if (obstacles.some(other => other !== piece && intersects(piece, other))) {
        return "El objeto se cruza con una pared, una abertura, un apoyo u otro objeto.";
      }
    }
    return "";
  }

  function moveObject(data, id, pose) {
    const original = data.modules.flatMap(module => objectsFor(data, module)).find(piece => piece.id === id);
    if (!validPose(pose) || !original) {
      throw new Error("Ingresá una posición válida para el objeto.");
    }
    const poses = { ...data.poses };
    if (!pose.turns && Math.abs(pose.x - original.x) < tolerance && Math.abs(pose.z - original.z) < tolerance) delete poses[id];
    else poses[id] = { x: pose.x, z: pose.z, turns: pose.turns };
    const next = { ...data, poses };
    const issue = poseIssue(next);
    if (issue) throw new Error(issue);
    checkObjectPartitions(data, posed(original, poses[id]), posed(original, data.poses[id]));
    return next;
  }

  function checkObjectPartitions(data, moved, previous) {
    if (data.partitions.length) {
      const removed = openEdges(data.modules);
      const walls = data.modules.flatMap(module => [...moduleWalls(data, module, removed), ...moduleWalls(data, module, removed, true)])
        .filter(piece => piece.partition);
      const existing = new Set(previous ? walls.filter(piece => intersects(previous, piece)).map(piece => piece.partition) : []);
      if (walls.some(piece => !existing.has(piece.partition) && intersects(moved, piece))) {
        throw new Error("El objeto se cruza con un tabique o su abertura.");
      }
    }
  }

  function addObject(data, kind, pose, size) {
    if (!Object.hasOwn(catalog, kind) || !validPose(pose) || !data.modules.some(module => module.slot === data.selected)) {
      throw new Error("Elegí un objeto y un lugar del piso.");
    }
    if (data.addedObjects.filter(piece => piece.slot === data.selected).length >= 30) throw new Error("El módulo admite hasta 30 objetos añadidos.");
    if (data.nextObject >= Number.MAX_SAFE_INTEGER) throw new Error("Se alcanzó el límite de identificadores de objetos.");
    const id = `o-${data.nextObject}`;
    const slot = data.selected;
    const value = { x: pose.x, z: pose.z, turns: pose.turns };
    const record = { id, slot, kind };
    if (size) record.size = objectSize(size);
    const next = { ...data, nextObject: data.nextObject + 1, addedObjects: [...data.addedObjects, record],
      poses: { ...data.poses, [id]: value } };
    const issue = poseIssue(next);
    if (issue) throw new Error(issue);
    checkObjectPartitions(next, posed({ ...catalog[kind], ...record.size, id, slot }, value));
    return { data: next, id };
  }

  function duplicateObject(data, id, point) {
    const original = data.modules.flatMap(module => objectsFor(data, module)).find(piece => piece.id === id);
    if (!original) throw new Error("Objeto no encontrado.");
    const { kind, w, d, h, base } = original;
    const size = { w, d, h, base };
    const differs = Object.keys(size).some(field => size[field] !== catalog[kind][field]);
    return addObject(data, kind, { ...point, turns: data.poses[id]?.turns ?? 0 }, differs ? size : undefined);
  }

  function deleteObject(data, id) {
    const piece = data.modules.flatMap(module => objectsFor(data, module)).find(piece => piece.id === id);
    if (!piece) throw new Error("Objeto no encontrado.");
    const poses = { ...data.poses };
    delete poses[id];
    if (id.startsWith("o-")) return { ...data, poses, addedObjects: data.addedObjects.filter(item => item.id !== id) };
    return { ...data, poses, removedObjects: [...data.removedObjects, id] };
  }

  function setView(data, view) {
    return { ...data, view: { ...data.view, ...view } };
  }

  function supports(slots) {
    return slots.flatMap(slot => [0, dimensions.width].flatMap(x => [
      item("footing", x, slot * dimensions.bay, .58, .58, .13),
      item("column", x, slot * dimensions.bay, .18, .18, dimensions.eave - .12, .12),
    ]));
  }

  function obstacles(items) {
    return items.filter(piece => piece.base < walking.eye + .15);
  }

  function blocked(x, z, pieces) {
    return pieces.some(piece => {
      const dx = Math.max(Math.abs(x - piece.x) - piece.w / 2, 0);
      const dz = Math.max(Math.abs(z - piece.z) - piece.d / 2, 0);
      return dx * dx + dz * dz < walking.radius * walking.radius;
    });
  }

  function walkStep(position, across, forward, yaw, seconds, pieces) {
    const length = Math.hypot(across, forward);
    if (!length) return position;
    const step = walking.speed * Math.min(.1, Math.max(0, seconds)) / Math.max(1, length);
    const dx = step * (across * Math.cos(yaw) + forward * Math.sin(yaw));
    const dz = step * (across * Math.sin(yaw) - forward * Math.cos(yaw));
    const increments = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .055));
    let { x, z } = position;
    for (let index = 0; index < increments; index++) {
      const nx = Math.max(-walking.limit, Math.min(walking.limit, x + dx / increments));
      if (!blocked(nx, z, pieces)) x = nx;
      const nz = Math.max(-walking.limit, Math.min(walking.limit, z + dz / increments));
      if (!blocked(x, nz, pieces)) z = nz;
    }
    return { x, z };
  }

  function label(slot) {
    if (slot === 0) return "M01";
    return `M01 ${slot < 0 ? "−" : "+"}${Math.abs(slot)}`;
  }

  function load(storage) {
    let raw;
    try {
      raw = storage.getItem(key);
    } catch {
      return { data: initial(), issue: "Guardado local no disponible.", invalid: false };
    }
    if (raw === null) return { data: initial(), issue: "", invalid: false };
    try {
      return { data: validate(JSON.parse(raw)), issue: "", invalid: false };
    } catch {
      return { data: initial(), issue: "El archivo local es inválido. Reiniciá para reemplazarlo.", invalid: true };
    }
  }

  function save(storage, data) {
    try {
      storage.setItem(key, JSON.stringify(validate(data)));
      return true;
    } catch {
      return false;
    }
  }

  const model = {
    key, dimensions, wall, corridor, walking, roofHeight, roofSkinHeight, stageTitles, lastStage, maxModules, types, initial, validate,
    advance, previous, openSlots, add, removeModule, select, retype, covered, structural, enclosed, partitionable, frames, spaces, selectedSpace, joinOptions,
    join, separate, totals, layout, wallsFor, wallRange, openEdges, openingsFor, changeOpening, moveObject, setView,
    partitionsFor, partitionKey, changePartition, setPartitionMaterial, drawingPoint, partitionBetween,
    openingPlan, openingPreset, openingTarget, openingAtPoint, planSelection, moveOpening, wallAtPoint, deleteWall,
    piecesFor, catalog, addObject, deleteObject, duplicateObject, duplicateOpening, duplicatePartition,
    supports, obstacles, blocked, walkStep, label, load, save,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = model;
  else window.SotoSimulatorModel = model;
})();
