"use strict";

(function (model, projects) {
  const name = "Casa · 3 dormitorios";
  const template = model.validate({"version":5,"stage":5,"modules":[{"slot":0,"type":"quincho","group":0},{"slot":1,"type":"cocina","group":1},{"slot":2,"type":"living","group":1},{"slot":3,"type":"habitacion","group":3},{"slot":4,"type":"habitacion","group":4},{"slot":5,"type":"habitacion","group":5}],"selected":2,"camera":{"azimuth":0.85,"elevation":0.85,"distance":35,"x":4,"y":1.7,"z":12},"openings":{"end:1":[{"id":"a-1","kind":"door","center":6.4,"width":2.4,"height":2.1,"sill":0}],"right:0":[{"id":"a-1","kind":"window","center":2,"width":1.8,"height":1.1,"sill":1.1}],"end:2":[],"left:1":[{"id":"a-1","kind":"window","center":1.1,"width":1.5,"height":1.1,"sill":1.1}],"right:1":[{"id":"a-1","kind":"door","center":2.1,"width":0.9,"height":2.1,"sill":0}],"end:3":[{"id":"a-2","kind":"door","center":2.65,"width":0.9,"height":2.1,"sill":0},{"id":"a-1","kind":"door","center":4,"width":1.1,"height":2.1,"sill":0}],"left:2":[{"id":"a-1","kind":"window","center":1.1,"width":1.6,"height":1.1,"sill":1.1},{"id":"a-2","kind":"window","center":2.9,"width":0.8,"height":0.5,"sill":1.6}],"right:2":[{"id":"a-1","kind":"window","center":2.1,"width":1.6,"height":1.1,"sill":1.1}],"end:4":[{"id":"a-2","kind":"door","center":1.7,"width":2.7,"height":2.3,"sill":0},{"id":"a-1","kind":"door","center":4,"width":1.1,"height":2.1,"sill":0},{"id":"a-3","kind":"door","center":6.3,"width":2.7,"height":2.3,"sill":0}],"left:3":[{"id":"a-1","kind":"window","center":0.7,"width":0.8,"height":0.5,"sill":1.6},{"id":"a-2","kind":"window","center":2.7,"width":1.2,"height":1.1,"sill":1.1}],"right:3":[{"id":"a-1","kind":"window","center":1.3,"width":1.5,"height":1.1,"sill":1.1}],"end:5":[{"id":"a-1","kind":"door","center":4,"width":1.1,"height":2.1,"sill":0},{"id":"a-2","kind":"door","center":6.3,"width":1.1,"height":2.1,"sill":0}],"left:4":[{"id":"a-1","kind":"window","center":1.1,"width":1.4,"height":1.1,"sill":1.1},{"id":"a-2","kind":"window","center":3,"width":0.8,"height":1,"sill":1.1}],"right:4":[{"id":"a-1","kind":"window","center":1.1,"width":0.9,"height":1,"sill":1.1}],"end:6":[{"id":"a-1","kind":"window","center":4.6,"width":1.8,"height":1.1,"sill":1.1}],"left:5":[{"id":"a-1","kind":"window","center":0.8,"width":0.6,"height":0.5,"sill":1.6},{"id":"a-2","kind":"window","center":3.15,"width":0.9,"height":1,"sill":1.1}],"right:5":[{"id":"a-1","kind":"window","center":2.1,"width":1.8,"height":1.1,"sill":1.1}],"internal:t-3":[{"id":"a-1","kind":"door","center":0.7,"width":0.9,"height":2.1,"sill":0}],"internal:t-4":[{"id":"a-1","kind":"door","center":2.8,"width":0.8,"height":2.1,"sill":0}],"internal:t-8":[{"id":"a-1","kind":"door","center":1.55,"width":1,"height":2.1,"sill":0}],"internal:t-6":[{"id":"a-1","kind":"door","center":1.1,"width":0.8,"height":2.1,"sill":0}],"internal:t-10":[{"id":"a-1","kind":"door","center":1.2,"width":0.8,"height":2.1,"sill":0}]},"poses":{"o-1":{"x":1.35,"z":0.65,"turns":0},"o-2":{"x":3.5,"z":2.1,"turns":0},"o-3":{"x":5.8,"z":0.65,"turns":0},"o-4":{"x":4.3,"z":0.65,"turns":0},"o-5":{"x":2.2,"z":4.5,"turns":0},"o-6":{"x":4.6,"z":4.55,"turns":0},"o-7":{"x":3.5,"z":6.4,"turns":0},"o-8":{"x":6,"z":10.4,"turns":3},"o-9":{"x":4.5,"z":10.35,"turns":1},"o-10":{"x":3.65,"z":10.35,"turns":1},"o-11":{"x":1.6,"z":8.65,"turns":0},"o-12":{"x":1.6,"z":9.45,"turns":0},"o-13":{"x":0.45,"z":9.1,"turns":1},"o-14":{"x":0.8,"z":10.7,"turns":0},"o-15":{"x":1.75,"z":10.7,"turns":0},"o-16":{"x":1.25,"z":13.5,"turns":0},"o-17":{"x":1.25,"z":14.85,"turns":1},"o-18":{"x":6.3,"z":13.5,"turns":0},"o-19":{"x":7.4,"z":12.8,"turns":0},"o-20":{"x":1.1,"z":17.1,"turns":0},"o-21":{"x":2.2,"z":17.1,"turns":3},"o-22":{"x":1.5,"z":19.4,"turns":2},"o-23":{"x":6.3,"z":17.7,"turns":2},"o-24":{"x":7.45,"z":16.8,"turns":0},"o-25":{"x":6.3,"z":18.85,"turns":0},"o-26":{"x":4.6,"z":22.1,"turns":2},"o-27":{"x":3.3,"z":22.8,"turns":0},"o-28":{"x":5.9,"z":22.8,"turns":0},"o-29":{"x":1.3,"z":23.4,"turns":0},"o-30":{"x":1.3,"z":22.65,"turns":0},"o-31":{"x":0.85,"z":20.75,"turns":0},"o-32":{"x":2.05,"z":20.7,"turns":0},"o-33":{"x":1.9,"z":21.85,"turns":0}},"partitions":[{"id":"t-1","slot":2,"axis":"x","x":0.15,"z":2.075,"length":3.25},{"id":"t-2","slot":2,"axis":"z","x":3.325,"z":2.15,"length":1.7},{"id":"t-3","slot":3,"axis":"z","x":3.325,"z":0.15,"length":3.7},{"id":"t-4","slot":3,"axis":"z","x":4.675,"z":0.15,"length":3.7},{"id":"t-5","slot":3,"axis":"x","x":0.15,"z":1.925,"length":3.1},{"id":"t-6","slot":4,"axis":"z","x":3.325,"z":0.15,"length":3.7},{"id":"t-7","slot":4,"axis":"z","x":4.675,"z":0.15,"length":3.7},{"id":"t-8","slot":4,"axis":"x","x":0.15,"z":2.225,"length":3.1},{"id":"t-9","slot":4,"axis":"x","x":4.75,"z":2.225,"length":3.1},{"id":"t-10","slot":5,"axis":"z","x":2.625,"z":0.15,"length":2},{"id":"t-11","slot":5,"axis":"x","x":0.15,"z":2.225,"length":2.55}],"removedWalls":["end:0","left:0"],"removedObjects":["0:grill:1","0:dining:1","1:counter:1","1:fridge:1","1:dining:1","2:sofa:1","2:coffee:1","2:media:1","3:bed:1","3:wardrobe:1","4:bed:1","4:wardrobe:1","5:bed:1","5:wardrobe:1"],"addedObjects":[{"id":"o-1","slot":0,"kind":"grill"},{"id":"o-2","slot":0,"kind":"dining","size":{"w":2.2,"d":1.1,"h":0.76,"base":0}},{"id":"o-3","slot":0,"kind":"counter_compact"},{"id":"o-4","slot":0,"kind":"fridge"},{"id":"o-5","slot":1,"kind":"counter"},{"id":"o-6","slot":1,"kind":"fridge"},{"id":"o-7","slot":1,"kind":"dining","size":{"w":2.2,"d":1.1,"h":0.76,"base":0}},{"id":"o-8","slot":2,"kind":"sofa"},{"id":"o-9","slot":2,"kind":"coffee","size":{"w":1,"d":0.4,"h":0.45,"base":0}},{"id":"o-10","slot":2,"kind":"media"},{"id":"o-11","slot":2,"kind":"table"},{"id":"o-12","slot":2,"kind":"chair"},{"id":"o-13","slot":2,"kind":"shelf","size":{"w":1.4,"d":0.4,"h":1.24,"base":0}},{"id":"o-14","slot":2,"kind":"shower","size":{"w":1,"d":0.9,"h":2.1,"base":0}},{"id":"o-15","slot":2,"kind":"toilet"},{"id":"o-16","slot":3,"kind":"vanity","size":{"w":1.8,"d":0.55,"h":0.89,"base":0}},{"id":"o-17","slot":3,"kind":"bed","size":{"w":1.4,"d":2,"h":0.57,"base":0}},{"id":"o-18","slot":3,"kind":"bed","size":{"w":1.4,"d":2,"h":0.57,"base":0}},{"id":"o-19","slot":3,"kind":"shelf","size":{"w":0.4,"d":0.4,"h":0.55,"base":0}},{"id":"o-20","slot":4,"kind":"table","size":{"w":1.2,"d":0.6,"h":0.76,"base":0}},{"id":"o-21","slot":4,"kind":"chair"},{"id":"o-22","slot":4,"kind":"wardrobe","size":{"w":1.8,"d":0.6,"h":2.05,"base":0}},{"id":"o-23","slot":4,"kind":"wardrobe"},{"id":"o-24","slot":4,"kind":"shelf","size":{"w":0.5,"d":0.45,"h":0.8,"base":0}},{"id":"o-25","slot":4,"kind":"wardrobe"},{"id":"o-26","slot":5,"kind":"bed","size":{"w":1.8,"d":2,"h":0.57,"base":0}},{"id":"o-27","slot":5,"kind":"shelf","size":{"w":0.45,"d":0.4,"h":0.55,"base":0}},{"id":"o-28","slot":5,"kind":"shelf","size":{"w":0.45,"d":0.4,"h":0.55,"base":0}},{"id":"o-29","slot":5,"kind":"table","size":{"w":1.2,"d":0.6,"h":0.76,"base":0}},{"id":"o-30","slot":5,"kind":"chair"},{"id":"o-31","slot":5,"kind":"shower","size":{"w":1,"d":1,"h":2.1,"base":0}},{"id":"o-32","slot":5,"kind":"toilet"},{"id":"o-33","slot":5,"kind":"vanity_compact","size":{"w":0.6,"d":0.45,"h":0.89,"base":0}}],"nextObject":34,"view":{"wallsHidden":false,"roofHidden":false}});

  function memoryCopy(readOnly) {
    return { draft: model.validate(template), readOnly,
      issue: "La casa está abierta en esta pestaña. Podés descargar un respaldo." };
  }

  function firstVisit(storage, restore, projectRestore, options) {
    if (restore.invalid || projectRestore.data.items.length || projectRestore.data.deletedProject) return null;
    let draft;
    let previousLibrary;
    try { draft = storage.getItem(model.key); } catch { /* Unreadable storage is never written. */ }
    try { previousLibrary = storage.getItem(projects.key); } catch { /* Unreadable storage is never written. */ }

    if (draft !== undefined && draft !== null) return null;
    if (draft === undefined && !restore.issue) return null;
    if (previousLibrary !== undefined && (projectRestore.issue || previousLibrary !== projectRestore.raw)) return null;
    if (projectRestore.issue === "La biblioteca local es inválida. Se conservó su archivo original.") return null;
    if (draft === undefined || previousLibrary === undefined) return memoryCopy(true);
    if (restore.issue || projectRestore.issue) return null;

    const data = model.validate(template);
    const library = projects.saveProject(projectRestore.data, data, name, options);
    try {
      const raw = projects.persist(storage, library, data, previousLibrary);
      return { draft: data, library, raw };
    } catch {
      // A concurrent visitor tab can create a draft between the read and the write.
      try {
        if (storage.getItem(model.key) !== null || storage.getItem(projects.key) !== previousLibrary) return null;
      } catch {
        return memoryCopy(true);
      }
      return memoryCopy(false);
    }
  }

  const house = Object.freeze({ name, get data() { return model.validate(template); }, firstVisit });
  if (typeof module !== "undefined" && module.exports) module.exports = house;
  else window.SotoPublishedHouse = house;
})(
  typeof module !== "undefined" && module.exports ? require("./simulator-model.js") : window.SotoSimulatorModel,
  typeof module !== "undefined" && module.exports ? require("./simulator-projects.js") : window.SotoSimulatorProjects,
);
