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

const minutesFromMidnight = (date) => date.getHours() * 60 + date.getMinutes();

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
  const date = new Date(value);
  const shift = getAttendanceShift(shiftDetails);
  const currentMinutes = minutesFromMidnight(date);

  if (shift.endMinutes < shift.startMinutes) {
    return currentMinutes >= shift.startMinutes || currentMinutes <= shift.endMinutes;
  }

  return currentMinutes >= shift.startMinutes && currentMinutes <= shift.endMinutes;
};

export const getLateMinutes = (value = new Date(), shiftDetails = "") => {
  const checkIn = new Date(value);
  const shift = getAttendanceShift(shiftDetails);
  const currentMinutes = minutesFromMidnight(checkIn);
  const overnight = shift.endMinutes < shift.startMinutes;

  if (overnight && currentMinutes <= shift.endMinutes) {
    return currentMinutes + 24 * 60 - shift.startMinutes;
  }

  return Math.max(0, currentMinutes - shift.startMinutes);
};

export const getShiftDayRange = (value = new Date(), shiftDetails = "") => {
  const date = new Date(value);
  const shift = getAttendanceShift(shiftDetails);
  const currentMinutes = minutesFromMidnight(date);

  if (shift.endMinutes < shift.startMinutes && currentMinutes <= shift.endMinutes) {
    date.setDate(date.getDate() - 1);
  }

  date.setHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setDate(end.getDate() + 1);
  return { start: date, end };
};

export const getShiftBoundsForDay = (shiftDay = new Date(), shiftDetails = "") => {
  const shift = getAttendanceShift(shiftDetails);
  const start = new Date(shiftDay);
  start.setHours(Math.floor(shift.startMinutes / 60), shift.startMinutes % 60, 0, 0);

  const end = new Date(shiftDay);
  end.setHours(Math.floor(shift.endMinutes / 60), shift.endMinutes % 60, 0, 0);
  if (shift.endMinutes <= shift.startMinutes) end.setDate(end.getDate() + 1);

  return { start, end };
};
