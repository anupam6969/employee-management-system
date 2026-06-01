import mongoose from "mongoose";

const participantSchema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  role: { type: String, enum: ["organizer", "attendee"], default: "attendee" },
  rsvp: { type: String, enum: ["pending", "accepted", "declined", "maybe"], default: "pending" },
  attendance: { type: String, enum: ["pending", "present", "absent"], default: "pending" },
  invitedAt: { type: Date, default: Date.now }
}, { _id: false });

const schema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "", trim: true },
    agenda: { type: String, default: "" },
    scheduledFor: { type: Date, required: true },
    durationMinutes: { type: Number, default: 30, min: 5 },
    attendees: [{ type: String }],
    participants: [participantSchema],
    organizer: { type: String, default: "", trim: true },
    organizerBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    department: { type: String, default: "", trim: true },
    type: {
      type: String,
      enum: ["team-sync", "one-on-one", "client-call", "planning", "review"],
      default: "team-sync"
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high", "urgent"],
      default: "medium"
    },
    meetingLink: { type: String, default: "" },
    location: { type: String, default: "", trim: true },
    meetingMode: {
      type: String,
      enum: ["in-person", "virtual", "hybrid"],
      default: "virtual"
    },
    platform: {
      type: String,
      enum: ["zoom", "google-meet", "teams", "other"],
      default: "google-meet"
    },
    notes: { type: String, default: "" },
    status: {
      type: String,
      enum: ["scheduled", "ongoing", "completed", "cancelled"],
      default: "scheduled"
    }
  },
  { timestamps: true }
);

schema.index({ scheduledFor: 1, status: 1 });

export default mongoose.model("Meeting", schema);
