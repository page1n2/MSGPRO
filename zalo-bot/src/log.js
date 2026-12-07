"use strict";

const SECRET = /cookie|token|password|authorization|secret|state|session/i;

function redact(value) {
  if (value == null) return value;
  if (typeof value === "string") {
    if (value.length > 500) return `${value.slice(0, 80)}…`;
    return value;
  }
  if (Array.isArray(value)) return value.map(redact);
  if (typeof value === "object") {
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      out[key] = SECRET.test(key) ? "[redacted]" : redact(item);
    }
    return out;
  }
  return value;
}

function write(level, message, extra) {
  const row = {
    time: new Date().toISOString(),
    level,
    message: String(message || "").slice(0, 300),
  };
  if (extra) row.extra = redact(extra);
  console.log(JSON.stringify(row));
}

module.exports = {
  info(message, extra) { write("info", message, extra); },
  warn(message, extra) { write("warn", message, extra); },
  error(message, extra) { write("error", message, extra); },
};
