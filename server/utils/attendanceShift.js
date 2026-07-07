import { businessDateTimeToUtc, getBusinessDateParts, getBusinessMinutes, startOfBusinessDay } from "./timezone.js";

const DEFAULT_SHIFT = {
  key: "day",
  label: "Day Shift",
  startMinutes: 10 * 60,
  endMinutes: 18 * 60
};

const SHIFTS = {
  day: DEFAULT_SHIFT,
  uk: {
    key: "uk",
    label: "UK Shift",
    startMinutes: 13 * 60,
    endMinutes: 22 * 60
  },
  us: {
    key: "us",
    label: "US Shift",
    startMinutes: 20 * 60,
    endMinutes: 5 * 60
  }
};

export const getAttendanceShift = (shiftDetails = "") => {
  const normalized = String(shiftDetails || "").trim().toLowerCase();
  if (normalized.includes("us shift") || normalized === "us") return SHIFTS.us;
  if (normalized.includes("uk shift") || normalized === "uk") return SHIFTS.uk;
  return SHIFTS.day;
};

export const getShiftTiming = (shiftDetails = "") => {
  const shift = getAttendanceShift(shiftDetails);
  const format = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  return `${shift.label} - ${format(shift.startMinutes)} to ${format(shift.endMinutes)}`;
};

export const isWithinShiftWindow = (value = new Date(), shiftDetails = "") => {
  const shift = getAttendanceShift(shiftDetails);
  const currentMinutes = getBusinessMinutes(value);

  if (shift.endMinutes < shift.startMinutes) {
    return currentMinutes >= shift.startMinutes || currentMinutes <= shift.endMinutes;
  }

  return currentMinutes >= shift.startMinutes && currentMinutes <= shift.endMinutes;
};

export const getLateMinutes = (value = new Date(), shiftDetails = "") => {
  const shift = getAttendanceShift(shiftDetails);
  const currentMinutes = getBusinessMinutes(value);
  const overnight = shift.endMinutes < shift.startMinutes;

  if (overnight && currentMinutes <= shift.endMinutes) {
    return currentMinutes + 24 * 60 - shift.startMinutes;
  }

  return Math.max(0, currentMinutes - shift.startMinutes);
};

export const getShiftDayRange = (value = new Date(), shiftDetails = "") => {
  const shift = getAttendanceShift(shiftDetails);
  const currentMinutes = getBusinessMinutes(value);
  let start = startOfBusinessDay(value);

  if (shift.endMinutes < shift.startMinutes && currentMinutes <= shift.endMinutes) {
    start = new Date(start.getTime() - 24 * 60 * 60 * 1000);
  }

  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
};

export const getShiftBoundsForDay = (shiftDay = new Date(), shiftDetails = "") => {
  const shift = getAttendanceShift(shiftDetails);
  const { year, month, day } = getBusinessDateParts(shiftDay);
  const start = businessDateTimeToUtc(year, month, day, Math.floor(shift.startMinutes / 60), shift.startMinutes % 60);
  let end = businessDateTimeToUtc(year, month, day, Math.floor(shift.endMinutes / 60), shift.endMinutes % 60);
  if (shift.endMinutes <= shift.startMinutes) end = new Date(end.getTime() + 24 * 60 * 60 * 1000);

  return { start, end };
};
