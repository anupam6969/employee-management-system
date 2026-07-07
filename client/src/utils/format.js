import { formatBusinessDate, formatBusinessDateTime, formatBusinessTime } from "./timezone";

export function formatDate(value) {
  if (!value) return "--";
  return formatBusinessDate(value);
}

export function formatDateTime(value) {
  if (!value) return "--";
  return formatBusinessDateTime(value);
}

export function formatTime(value) {
  if (!value) return "--";
  return formatBusinessTime(value, {
    hour: "2-digit",
    minute: "2-digit"
  });
}

export function humanizeTaskStatus(status) {
  if (status === "inprogress") return "In Progress";
  if (status === "completed") return "Completed";
  return "To Do";
}
