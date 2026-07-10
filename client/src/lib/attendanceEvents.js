export const attendanceChangedEvent = "ems:attendance-changed";

// Same-tab API mutations do not reliably return through Socket.IO, so publish a local refresh signal too.
export const notifyAttendanceChanged = (detail = {}) => {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(attendanceChangedEvent, { detail }));
  }
};
