// All workforce calendar rules are defined in Indian Standard Time, regardless of the host timezone.
export const BUSINESS_TIME_ZONE = "Asia/Kolkata";
const IST_OFFSET_MINUTES = 330;
const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const asValidDate = (value = new Date()) => {
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  if (Number.isNaN(date.getTime())) throw new RangeError(`Invalid date value: ${value}`);
  return date;
};

const partsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: BUSINESS_TIME_ZONE,
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
  hourCycle: "h23", weekday: "short"
});

export const getBusinessDateParts = (value = new Date()) => {
  const parts = Object.fromEntries(partsFormatter.formatToParts(asValidDate(value)).map(({ type, value: part }) => [type, part]));
  return {
    year: Number(parts.year), month: Number(parts.month), day: Number(parts.day),
    hour: Number(parts.hour), minute: Number(parts.minute), second: Number(parts.second),
    weekday: parts.weekday
  };
};

// Converts an IST wall-clock value to the equivalent UTC instant stored by MongoDB.
export const businessDateTimeToUtc = (year, month, day, hour = 0, minute = 0, second = 0, millisecond = 0) =>
  new Date(Date.UTC(year, month - 1, day, hour, minute - IST_OFFSET_MINUTES, second, millisecond));

export const parseBusinessDate = (value = new Date()) => {
  if (typeof value === "string") {
    const match = value.trim().match(DATE_ONLY_PATTERN);
    if (match) return businessDateTimeToUtc(Number(match[1]), Number(match[2]), Number(match[3]));
  }
  return asValidDate(value);
};

export const getBusinessDateKey = (value = new Date()) => {
  const { year, month, day } = getBusinessDateParts(value);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
};

export const startOfBusinessDay = (value = new Date()) => {
  const parsed = parseBusinessDate(value);
  const { year, month, day } = getBusinessDateParts(parsed);
  return businessDateTimeToUtc(year, month, day);
};

export const getBusinessDayRange = (value = new Date()) => {
  const start = startOfBusinessDay(value);
  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
};

export const getBusinessMonthRange = (year, month) => ({
  start: businessDateTimeToUtc(year, month, 1),
  end: month === 12 ? businessDateTimeToUtc(year + 1, 1, 1) : businessDateTimeToUtc(year, month + 1, 1)
});

export const getCurrentBusinessMonth = (value = new Date()) => {
  const { year, month } = getBusinessDateParts(value);
  return { year, month };
};

export const getBusinessMinutes = (value = new Date()) => {
  const { hour, minute } = getBusinessDateParts(value);
  return hour * 60 + minute;
};

export const getBusinessWeekday = (value = new Date()) => {
  const { year, month, day } = getBusinessDateParts(value);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
};

export const formatBusinessTime = (value, options = {}) => new Intl.DateTimeFormat("en-IN", {
  timeZone: BUSINESS_TIME_ZONE,
  hour: "2-digit", minute: "2-digit",
  ...options
}).format(asValidDate(value));
