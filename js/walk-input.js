"use strict";

(function () {
  const neutral = Object.freeze({ across: 0, forward: 0, x: 0, y: 0 });

  function stickVector(dx, dy, radius, deadZone = .12) {
    const distance = Math.hypot(dx, dy);
    if (!distance || radius <= 0) return neutral;
    const travel = Math.min(distance, radius);
    const directionX = dx / distance;
    const directionY = dy / distance;
    const strength = Math.max(0, (travel / radius - deadZone) / (1 - deadZone));
    return { across: directionX * strength, forward: -directionY * strength, x: directionX * travel, y: directionY * travel };
  }

  function joystick() {
    let pointer = null;
    let value = neutral;
    function reset() {
      const released = pointer;
      pointer = null;
      value = neutral;
      return released;
    }
    return {
      get value() { return value; },
      begin(id) {
        if (pointer !== null) return false;
        pointer = id;
        return true;
      },
      move(id, dx, dy, radius) {
        if (id !== pointer) return false;
        value = stickVector(dx, dy, radius);
        return true;
      },
      release(id) {
        if (id !== pointer) return false;
        reset();
        return true;
      },
      reset,
    };
  }

  const api = { stickVector, joystick };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else window.SotoWalkInput = api;
})();
