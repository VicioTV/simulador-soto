"use strict";

(function () {
  const key = "soto-simulator-reset-epoch";
  const epoch = "grilla-6x3-2026-11-29";
  const targets = Object.freeze([
    "soto-simulator-v1",
    "soto-simulator-projects-v1",
    "soto-cloud-binding-v1",
    "soto-cloud-deleted-v1",
  ]);

  function resetOnce(storage) {
    try {
      if (storage.getItem(key) === epoch) return { applied: false, issue: "" };
      // Record the epoch before deleting so any later construction survives a retry on reload.
      storage.setItem(key, epoch);
      if (storage.getItem(key) !== epoch) throw new Error("El reinicio no pudo registrarse.");
    } catch {
      return { applied: false, issue: "No se pudo registrar el reinicio local." };
    }

    let issue = "";
    for (const target of targets) {
      try { storage.removeItem(target); } catch { issue = "No se pudo terminar el reinicio local."; }
    }
    return { applied: true, issue };
  }

  const api = { key, epoch, targets, resetOnce };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else window.SotoResetEpoch = api;
})();
