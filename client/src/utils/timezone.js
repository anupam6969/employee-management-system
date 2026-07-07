// The browser may run anywhere; workforce dates and clocks are always displayed/calculated in IST.
export const BUSINESS_TIME_ZONE = "Asia/Kolkata";

export function getBusinessDateParts(value = new Date()) {
  const date = new Date(value);
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TIME_ZONE,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    hourCycle: "h23", weekday: "short"
  }).formatToParts(date).map(({ type, value: part }) => [type, part]));
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day), hour: Number(parts.hour), minute: Number(parts.minute), second: Number(parts.second), weekday: parts.weekday };
}

export function getBusinessDateKey(value = new Date()) {
  const { year, month, day } = getBusinessDateParts(value);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function getBusinessMonthKey(value = new Date()) {
  const { year, month } = getBusinessDateParts(value);
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function getBusinessMinutes(value = new Date()) {
  const { hour, minute } = getBusinessDateParts(value);
  return hour * 60 + minute;
}

export function formatBusinessDate(value, options = {}) {
  return new Intl.DateTimeFormat(undefined, { timeZone: BUSINESS_TIME_ZONE, ...options }).format(new Date(value));
}

export function formatBusinessTime(value, options = {}) {
  return formatBusinessDate(value, { hour: "2-digit", minute: "2-digit", ...options });
}

export function formatBusinessDateTime(value, options = {}) {
  return formatBusinessDate(value, { dateStyle: "short", timeStyle: "short", ...options });
}
