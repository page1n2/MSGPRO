"use strict";

const DEFAULT_TZ = "Asia/Ho_Chi_Minh";

function dateParts(value, timezone) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone || DEFAULT_TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    weekday: "long",
  }).formatToParts(value instanceof Date ? value : new Date(value));
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

function renderMessageTemplate(body, at = new Date(), timezone = DEFAULT_TZ) {
  const source = String(body || "");
  const date = at instanceof Date ? at : new Date(at);
  if (Number.isNaN(date.getTime())) return source;
  const value = dateParts(date, timezone);
  const replacements = {
    "{date}": `${value.day}/${value.month}/${value.year}`,
    "{date_iso}": `${value.year}-${value.month}-${value.day}`,
    "{time}": `${value.hour}:${value.minute}`,
    "{weekday}": value.weekday,
  };
  return Object.entries(replacements).reduce(
    (message, [token, replacement]) => message.replaceAll(token, replacement),
    source,
  );
}

module.exports = { DEFAULT_TZ, renderMessageTemplate };
