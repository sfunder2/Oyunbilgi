// Pure input helpers shared by the browser joystick and automated tests.
export function joystickVector(clientX, clientY, rect, deadzone = .12) {
  const radius = Math.max(1, Math.min(rect.width, rect.height) * .39);
  const x = (clientX - rect.left - rect.width / 2) / radius;
  const y = (rect.top + rect.height / 2 - clientY) / radius;
  const length = Math.hypot(x, y);
  if (!Number.isFinite(length) || length <= deadzone) return { x: 0, y: 0 };
  const strength = (Math.min(1, length) - deadzone) / (1 - deadzone);
  return { x: x / length * strength, y: y / length * strength };
}
export function moveMessage(vector) {
  const x = Number.isFinite(vector?.x) ? vector.x : 0;
  const y = Number.isFinite(vector?.y) ? vector.y : 0;
  const length = Math.max(1, Math.hypot(x, y));
  return 'hareket|' + (x / length).toFixed(3) + '|' + (y / length).toFixed(3);
}
export function readHit(data) {
  try {
    const value = JSON.parse(data);
    if (![value.x, value.y, value.amount].every(Number.isFinite) || value.x < 0 || value.x > 1 || value.y < 0 || value.y > 1 || value.amount < 0 || value.amount > 10000) return null;
    return {x:value.x,y:value.y,amount:Math.round(value.amount),heavy:value.heavy === true};
  } catch { return null; }
}
