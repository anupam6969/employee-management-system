import Meeting from "../models/Meeting.js";
import Notification from "../models/Notification.js";
import User from "../models/User.js";

const populateMeeting = (query) => query
  .populate({ path: "organizerBy", select: "name email role department" })
  .populate({ path: "participants.employee", select: "employeeId name email department designation role" });

const hydrateMeeting = (id) => populateMeeting(Meeting.findById(id));
const isAdmin = (req) => String(req.user?.role || "").toLowerCase() === "admin";

const notifyParticipants = async (req, meeting, title, message) => {
  const recipients = meeting.participants.map((participant) => participant.employee?._id || participant.employee);
  if (!recipients.length) return;
  await Notification.insertMany(recipients.map((recipient) => ({
    recipient,
    sender: req.user.id,
    type: "system",
    title,
    message,
    link: "/meetings"
  })));
};

export const getMeetings = async (req, res) => {
  const filter = {};
  const scope = String(req.query.scope || (isAdmin(req) ? "all" : "my")).toLowerCase();
  const now = new Date();

  if (!isAdmin(req) || scope === "my") {
    filter.$or = [
      { organizerBy: req.user.id },
      { "participants.employee": req.user.id }
    ];
  }
  if (scope === "upcoming") filter.scheduledFor = { $gte: now };
  if (scope === "past") filter.scheduledFor = { $lt: now };
  if (req.query.status) filter.status = req.query.status;

  const meetings = await populateMeeting(Meeting.find(filter).sort({ scheduledFor: 1 }));
  res.json(meetings);
};

export const createMeeting = async (req, res) => {
  const participantIds = Array.from(new Set((req.body.participantIds || []).map(String).filter(Boolean)));
  const employees = await User.find({ _id: { $in: participantIds } }).select("_id name");
  const meeting = await Meeting.create({
    ...req.body,
    attendees: employees.map((employee) => employee.name),
    participants: employees.map((employee) => ({ employee: employee._id, role: "attendee" })),
    organizer: req.user.name || "Admin",
    organizerBy: req.user.id
  });
  const hydrated = await hydrateMeeting(meeting._id);
  await notifyParticipants(req, hydrated, "Meeting invitation", `You have been invited to ${hydrated.title}.`);
  res.status(201).json(hydrated);
};

export const updateMeeting = async (req, res) => {
  const payload = { ...req.body };
  delete payload.participants;
  delete payload.organizerBy;
  const meeting = await Meeting.findByIdAndUpdate(req.params.id, payload, {
    returnDocument: "after",
    runValidators: true
  });

  if (!meeting) return res.status(404).json({ message: "Meeting not found" });
  const hydrated = await hydrateMeeting(meeting._id);
  res.json(hydrated);
};

export const updateRsvp = async (req, res) => {
  const rsvp = String(req.body.rsvp || "").toLowerCase();
  if (!["accepted", "declined", "maybe"].includes(rsvp)) {
    return res.status(400).json({ message: "RSVP must be accepted, declined, or maybe" });
  }
  const meeting = await Meeting.findOne({ _id: req.params.id, "participants.employee": req.user.id });
  if (!meeting) return res.status(404).json({ message: "Meeting invitation not found" });
  const participant = meeting.participants.find((item) => String(item.employee) === String(req.user.id));
  participant.rsvp = rsvp;
  await meeting.save();
  res.json(await hydrateMeeting(meeting._id));
};

export const updateParticipantAttendance = async (req, res) => {
  const attendance = String(req.body.attendance || "").toLowerCase();
  if (!["present", "absent"].includes(attendance)) {
    return res.status(400).json({ message: "Attendance must be present or absent" });
  }
  const meeting = await Meeting.findById(req.params.id);
  if (!meeting) return res.status(404).json({ message: "Meeting not found" });
  const participant = meeting.participants.find((item) => String(item.employee) === String(req.params.employeeId));
  if (!participant) return res.status(404).json({ message: "Participant not found" });
  participant.attendance = attendance;
  await meeting.save();
  res.json(await hydrateMeeting(meeting._id));
};

export const deleteMeeting = async (req, res) => {
  const meeting = await Meeting.findByIdAndDelete(req.params.id);
  if (!meeting) return res.status(404).json({ message: "Meeting not found" });
  res.json({ message: "Meeting deleted successfully" });
};
