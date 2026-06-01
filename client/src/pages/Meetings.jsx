import { useCallback, useEffect, useMemo, useState } from "react";
import { motion as Motion } from "framer-motion";
import {
  AlertCircle,
  Calendar as CalendarIcon,
  CalendarClock,
  CalendarPlus,
  Clock3,
  ExternalLink,
  ListFilter,
  Loader2,
  Search,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
  Video,
} from "lucide-react";
import Layout from "../components/Layout";
import api from "../lib/api";
import { useAuth } from "../context/AuthContext";
import Avatar from "../components/ui/Avatar";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Card, { SectionHeader } from "../components/ui/Card";
import EmptyState from "../components/ui/EmptyState";
import Modal from "../components/ui/Modal";
import Skeleton from "../components/ui/Skeleton";
import { Input, Select, Textarea } from "../components/ui/Form";
import { formatDate, formatTime } from "../utils/format";

const meetingTypes = [
  { value: "team-sync", label: "Team Sync" },
  { value: "one-on-one", label: "1:1" },
  { value: "client-call", label: "Client Call" },
  { value: "planning", label: "Planning" },
  { value: "review", label: "Review" }
];

const priorities = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" }
];

const emptyMeeting = {
  title: "",
  description: "",
  agenda: "",
  scheduledFor: "",
  durationMinutes: 30,
  attendees: [],
  participantIds: [],
  department: "",
  type: "team-sync",
  priority: "medium",
  meetingLink: "",
  location: "",
  meetingMode: "virtual",
  platform: "google-meet",
  notes: ""
};

const statusStyles = {
  ongoing: "bg-emerald-50 text-emerald-700 ring-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/20",
  today: "bg-blue-50 text-blue-700 ring-blue-100 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-500/20",
  upcoming: "bg-indigo-50 text-indigo-700 ring-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-300 dark:ring-indigo-500/20",
  completed: "bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
  cancelled: "bg-rose-50 text-rose-700 ring-rose-100 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/20",
  past: "bg-amber-50 text-amber-700 ring-amber-100 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/20"
};

const priorityTones = {
  low: "slate",
  medium: "blue",
  high: "amber",
  urgent: "rose"
};

export default function Meetings() {
  const { user } = useAuth();
  const isAdmin = String(user?.role || "").toLowerCase() === "admin";
  const [meetings, setMeetings] = useState([]);
  const [team, setTeam] = useState([]);
  const [form, setForm] = useState(() => ({ ...emptyMeeting, scheduledFor: nextMeetingSlot() }));
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [scope, setScope] = useState(isAdmin ? "all" : "my");

  const loadMeetings = useCallback(async () => {
    const { data } = await api.get("/meetings");
    setMeetings(data);
  }, []);

  useEffect(() => {
    let active = true;

    const loadWorkspace = async () => {
      setLoading(true);
      setError("");
      try {
        const [meetingResponse, employeeResponse] = await Promise.all([
          api.get("/meetings"),
          api.get("/employees")
        ]);

        if (!active) return;
        setMeetings(meetingResponse.data);
        setTeam(employeeResponse.data);
      } catch (requestError) {
        if (active) setError(requestError.response?.data?.message || "Unable to load meetings.");
      } finally {
        if (active) setLoading(false);
      }
    };

    loadWorkspace();

    return () => {
      active = false;
    };
  }, []);

  const visibleMeetings = useMemo(() => filterMeetingScope(meetings, scope, user), [meetings, scope, user]);
  const meetingGroups = useMemo(() => buildMeetingGroups(visibleMeetings), [visibleMeetings]);
  const filteredMeetings = useMemo(() => {
    const value = query.trim().toLowerCase();
    if (!value) return visibleMeetings;
    return visibleMeetings.filter((meeting) => [meeting.title, meeting.description, meeting.agenda, meeting.department, meeting.type, meeting.priority, ...(meeting.attendees || [])]
      .filter(Boolean)
      .some((item) => String(item).toLowerCase().includes(value)));
  }, [query, visibleMeetings]);

  const departments = useMemo(() => {
    const values = team.map((member) => member.department).filter(Boolean);
    return Array.from(new Set(values)).sort();
  }, [team]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const payload = {
        ...form,
        organizer: user?.name || "Workspace Admin",
        durationMinutes: Number(form.durationMinutes || 30),
        attendees: form.attendees.filter(Boolean),
        participantIds: form.participantIds.filter(Boolean)
      };
      await api.post("/meetings", payload);
      setMessage("Meeting scheduled successfully.");
      setScheduleOpen(false);
      setForm({ ...emptyMeeting, scheduledFor: nextMeetingSlot() });
      await loadMeetings();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to schedule meeting.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Layout>
      <main className="mx-auto max-w-[1600px]">
        <div className="space-y-6">
          {message && (
            <Motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
              {message}
            </Motion.div>
          )}

          {error && (
            <Motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
              <AlertCircle size={17} />
              {error}
            </Motion.div>
          )}

          <div>
            <main className="space-y-6">
              <MeetingCommandBar query={query} setQuery={setQuery} onSchedule={() => setScheduleOpen(true)} scope={scope} setScope={setScope} isAdmin={isAdmin} />

              {loading ? (
                <div className="grid gap-4 lg:grid-cols-2">
                  <Skeleton className="h-64" />
                  <Skeleton className="h-64" />
                </div>
              ) : (
                <>
                  <MeetingSection
                    title="Ongoing Meetings"
                    description="Live collaboration rooms and calls happening right now."
                    meetings={meetingGroups.ongoing}
                    emptyTitle="No live meetings"
                    emptyDescription="Ongoing meetings will appear here with join controls."
                  />

                  <MeetingBoard
                    groups={meetingGroups}
                    filteredMeetings={filteredMeetings}
                    query={query}
                  />

                </>
              )}
            </main>
          </div>
        </div>

        <ScheduleMeetingModal
          open={scheduleOpen}
          form={form}
          setForm={setForm}
          team={team}
          departments={departments}
          saving={saving}
          onClose={() => setScheduleOpen(false)}
          onSubmit={handleSubmit}
        />
      </main>
    </Layout>
  );
}

function MeetingCommandBar({ query, setQuery, onSchedule, scope, setScope, isAdmin }) {
  return (
    <Card className="border-white/70 bg-white/85 p-4 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/85">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search meetings, description, department, attendees"
            className="h-11 w-full rounded-2xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            aria-label="Search meetings"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {(isAdmin ? ["all", "my", "upcoming", "past"] : ["my", "upcoming", "past"]).map((item) => <button key={item} type="button" onClick={() => setScope(item)} className={`h-11 rounded-2xl px-3 text-sm font-semibold capitalize ${scope === item ? "bg-blue-600 text-white" : "border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"}`}>{item} meetings</button>)}
          <button className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-600 transition hover:border-blue-200 hover:text-blue-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300" type="button">
            <ListFilter size={16} />
            Smart Filters
          </button>
          {isAdmin && <Button onClick={onSchedule} icon={CalendarPlus} variant="secondary">Schedule</Button>}
        </div>
      </div>
    </Card>
  );
}

function MeetingSection({ title, description, meetings, emptyTitle, emptyDescription }) {
  return (
    <Card className="border-white/70 bg-white/85 p-5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/85 sm:p-6">
      <SectionHeader eyebrow="Live" title={title} description={description} />
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        {meetings.map((meeting) => (
          <MeetingCard
            key={meeting._id}
            meeting={meeting}
            compact={false}
          />
        ))}
        {!meetings.length && (
          <div className="lg:col-span-2">
            <EmptyState icon={Video} title={emptyTitle} description={emptyDescription} />
          </div>
        )}
      </div>
    </Card>
  );
}

function MeetingBoard({ groups, filteredMeetings, query }) {
  if (query.trim()) {
    return (
      <Card className="border-white/70 bg-white/85 p-5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/85 sm:p-6">
        <SectionHeader eyebrow="Search" title="Search Results" description={`Showing meetings that match "${query.trim()}".`} />
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          {filteredMeetings.map((meeting) => (
            <MeetingCard
              key={meeting._id}
              meeting={meeting}
              compact={false}
            />
          ))}
          {!filteredMeetings.length && (
            <div className="lg:col-span-2">
              <EmptyState icon={Search} title="No matching meetings" description="Try searching by title, description, department, priority, or attendee." />
            </div>
          )}
        </div>
      </Card>
    );
  }

  const columns = [
    { title: "Today", meetings: groups.today, description: "What needs attention now" },
    { title: "Upcoming", meetings: groups.upcoming, description: "Future meetings and reminders" },
    { title: "History", meetings: groups.history, description: "Completed, past, and cancelled" }
  ];

  return (
    <div className="grid gap-5 xl:grid-cols-3">
      {columns.map((column) => (
        <Card key={column.title} className="min-h-[360px] border-white/70 bg-white/85 p-4 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/85">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-950 dark:text-white">{column.title}</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{column.description}</p>
            </div>
            <Badge tone="slate">{column.meetings.length}</Badge>
          </div>
          <div className="mt-4 space-y-3">
            {column.meetings.map((meeting) => (
              <MeetingCard
                key={meeting._id}
                meeting={meeting}
                compact
              />
            ))}
            {!column.meetings.length && <EmptyState title={`No ${column.title.toLowerCase()} meetings`} description="This lane is clear." />}
          </div>
        </Card>
      ))}
    </div>
  );
}

function MeetingCard({ meeting, compact }) {
  const meta = getMeetingMeta(meeting);
  const typeLabel = getMeetingTypeLabel(meeting.type);

  return (
    <Motion.div
      whileHover={{ y: -2 }}
      className="group relative w-full overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-blue-200 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-blue-500/40"
    >
      <span className={`absolute left-0 top-0 h-full w-1 ${meta.status === "ongoing" ? "bg-emerald-500" : meta.status === "cancelled" ? "bg-rose-500" : "bg-blue-500"}`} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={meta.status} />
            <Badge tone={priorityTones[meeting.priority] || "slate"}>{meeting.priority || "medium"}</Badge>
          </div>
          <h3 className={`${compact ? "mt-3 text-base" : "mt-4 text-lg"} line-clamp-2 font-semibold text-slate-950 dark:text-white`}>{meeting.title}</h3>
          <p className="mt-1 line-clamp-2 text-sm text-slate-500 dark:text-slate-400">{meeting.description || "No description provided"}</p>
        </div>
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 transition group-hover:bg-blue-600 group-hover:text-white dark:bg-blue-500/10 dark:text-blue-300">
          <Video size={18} />
        </span>
      </div>

      <div className="mt-4 grid gap-2 text-sm text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-2"><CalendarClock size={15} /> {formatDate(meeting.scheduledFor)} / {formatTime(meeting.scheduledFor)}</span>
        <span className="flex items-center gap-2"><Clock3 size={15} /> {meeting.durationMinutes || 30} min / {typeLabel}</span>
        {!compact && <span className="flex items-center gap-2"><ShieldCheck size={15} /> Organized by {meeting.organizer || "EMS Workspace"}</span>}
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <ParticipantStack attendees={meeting.attendees} />
        {meeting.meetingLink ? (
          <a
            href={meeting.meetingLink}
            target="_blank"
            rel="noreferrer"
            onClick={(event) => event.stopPropagation()}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-xl bg-slate-950 px-3 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-950"
          >
            Join
            <ExternalLink size={13} />
          </a>
        ) : (
          <span className="text-xs font-semibold text-slate-400">No link</span>
        )}
      </div>
    </Motion.div>
  );
}

function ScheduleMeetingModal({ open, form, setForm, team, departments, saving, onClose, onSubmit }) {
  const [participantDepartment, setParticipantDepartment] = useState("");
  const visibleTeam = team.filter((member) => !participantDepartment || member.department === participantDepartment);
  const toggleAttendee = (member) => {
    setForm((current) => ({
      ...current,
      attendees: current.attendees.includes(member.name)
        ? current.attendees.filter((item) => item !== member.name)
        : [...current.attendees, member.name],
      participantIds: current.participantIds.includes(member._id)
        ? current.participantIds.filter((item) => item !== member._id)
        : [...current.participantIds, member._id]
    }));
  };

  return (
    <Modal
      open={open}
      title="Schedule Meeting"
      description="Create a focused collaboration session with attendees, priority, and join details."
      onClose={onClose}
      panelClassName="!max-w-6xl p-0"
    >
      <form onSubmit={onSubmit}>
        <div className="grid gap-6 p-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Input label="Title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Weekly product sync" />
              </div>
              <div className="sm:col-span-2">
                <Textarea label="Description" rows={2} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Purpose and expected outcome." />
              </div>
              <Input label="Date & Time" type="datetime-local" value={form.scheduledFor} onChange={(event) => setForm({ ...form, scheduledFor: event.target.value })} />
              <Input label="Duration" type="number" min="5" step="5" value={form.durationMinutes} onChange={(event) => setForm({ ...form, durationMinutes: event.target.value })} />
              <Select label="Meeting Type" value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}>
                {meetingTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
              </Select>
              <Select label="Priority" value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })}>
                {priorities.map((priority) => <option key={priority.value} value={priority.value}>{priority.label}</option>)}
              </Select>
              <Select label="Meeting Mode" value={form.meetingMode} onChange={(event) => setForm({ ...form, meetingMode: event.target.value })}>
                <option value="in-person">In-person</option><option value="virtual">Virtual</option><option value="hybrid">Hybrid</option>
              </Select>
              <Select label="Platform" value={form.platform} onChange={(event) => setForm({ ...form, platform: event.target.value })}>
                <option value="google-meet">Google Meet</option><option value="zoom">Zoom</option><option value="teams">Microsoft Teams</option><option value="other">Other</option>
              </Select>
              <Select label="Department" required={false} value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })}>
                <option value="">All departments</option>
                {departments.map((department) => <option key={department} value={department}>{department}</option>)}
              </Select>
              <Input label="Meeting Link" required={false} value={form.meetingLink} onChange={(event) => setForm({ ...form, meetingLink: event.target.value })} placeholder="https://meet.google.com/..." />
            </div>
          </div>

          <aside className="space-y-4">
            <div className="rounded-2xl border border-blue-100 bg-blue-50 p-4 dark:border-blue-500/20 dark:bg-blue-500/10">
              <p className="flex items-center gap-2 text-sm font-semibold text-blue-700 dark:text-blue-300"><Sparkles size={16} /> Smart setup</p>
              <p className="mt-2 text-sm leading-6 text-blue-700/80 dark:text-blue-200/80">
                Add participants now so the meeting invitation reaches the right employees before the call starts.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
              <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 font-semibold text-slate-950 dark:text-white"><UserPlus size={17} /> Participants</p>
                <Badge tone="blue">{form.attendees.length}</Badge>
              </div>
              <select value={participantDepartment} onChange={(event) => setParticipantDepartment(event.target.value)} className="mt-3 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold dark:border-slate-800 dark:bg-slate-900">
                <option value="">All departments</option>
                {departments.map((department) => <option key={department}>{department}</option>)}
              </select>
              <div className="mt-4 max-h-72 space-y-2 overflow-y-auto pr-1">
                {visibleTeam.map((member) => (
                  <label key={member._id} className="flex cursor-pointer items-center gap-3 rounded-2xl bg-white p-3 transition hover:bg-blue-50 dark:bg-slate-900 dark:hover:bg-blue-500/10">
                    <input
                      type="checkbox"
                      checked={form.participantIds.includes(member._id)}
                      onChange={() => toggleAttendee(member)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <Avatar name={member.name} size="sm" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-slate-950 dark:text-white">{member.name}</span>
                      <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{member.department || member.role}</span>
                    </span>
                  </label>
                ))}
                {!team.length && <p className="rounded-2xl bg-white p-4 text-sm text-slate-500 dark:bg-slate-900 dark:text-slate-400">No employees available.</p>}
              </div>
            </div>
          </aside>
        </div>

        <div className="sticky bottom-0 flex flex-col gap-3 border-t border-slate-200 bg-white/95 p-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-500 dark:text-slate-400">Meeting metadata is saved through the existing meetings API.</p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving} icon={saving ? Loader2 : CalendarPlus}>{saving ? "Scheduling..." : "Schedule Meeting"}</Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function StatusBadge({ status, light = false }) {
  const content = humanizeStatus(status);

  if (light) {
    return <span className="inline-flex rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold capitalize text-white ring-1 ring-white/20">{content}</span>;
  }

  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize ring-1 ring-inset ${statusStyles[status] || statusStyles.upcoming}`}>
      {content}
    </span>
  );
}

function ParticipantStack({ attendees = [] }) {
  const visible = attendees.slice(0, 4);
  const overflow = Math.max(attendees.length - visible.length, 0);

  return (
    <div className="flex items-center">
      {visible.map((attendee) => (
        <Avatar key={attendee} name={attendee} size="sm" className="-ml-2 first:ml-0 ring-2 ring-white dark:ring-slate-950" />
      ))}
      {overflow > 0 && (
        <span className="-ml-2 flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600 ring-2 ring-white dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-950">
          +{overflow}
        </span>
      )}
      {!attendees.length && (
        <span className="text-xs font-semibold text-slate-400">No attendees</span>
      )}
    </div>
  );
}

function buildMeetingGroups(meetings) {
  const now = new Date();
  const enriched = meetings.map((meeting) => ({ meeting, meta: getMeetingMeta(meeting, now) }));
  const notCancelled = enriched.filter(({ meta }) => meta.status !== "cancelled");

  return {
    ongoing: enriched.filter(({ meta }) => meta.status === "ongoing").map(({ meeting }) => meeting),
    today: notCancelled.filter(({ meta }) => meta.status === "today").map(({ meeting }) => meeting),
    upcoming: notCancelled.filter(({ meta }) => meta.status === "upcoming").map(({ meeting }) => meeting),
    history: enriched.filter(({ meta }) => ["past", "completed", "cancelled"].includes(meta.status)).map(({ meeting }) => meeting).slice(-8).reverse(),
    nextMeeting: notCancelled.find(({ meeting, meta }) => ["ongoing", "today", "upcoming"].includes(meta.status) && new Date(meeting.scheduledFor) >= now)?.meeting
  };
}

function filterMeetingScope(meetings, scope, user) {
  const now = new Date();
  const userId = String(user?._id || user?.id || "");
  return meetings.filter((meeting) => {
    if (scope === "upcoming") return new Date(meeting.scheduledFor) >= now && meeting.status !== "cancelled";
    if (scope === "past") return new Date(meeting.scheduledFor) < now || ["completed", "cancelled"].includes(meeting.status);
    if (scope === "my") {
      return String(meeting.organizerBy?._id || meeting.organizerBy || "") === userId
        || (meeting.participants || []).some((participant) => String(participant.employee?._id || participant.employee) === userId);
    }
    return true;
  });
}

function getMeetingMeta(meeting, currentDate = new Date()) {
  if (!meeting) return { status: "upcoming" };
  if (meeting.status === "cancelled") return { status: "cancelled" };
  if (meeting.status === "completed") return { status: "completed" };
  if (meeting.status === "ongoing") return { status: "ongoing" };

  const start = new Date(meeting.scheduledFor);
  const duration = Number(meeting.durationMinutes || 30);
  const end = new Date(start.getTime() + duration * 60000);

  if (start <= currentDate && currentDate <= end) return { status: "ongoing" };
  if (sameDay(start, currentDate) && start > currentDate) return { status: "today" };
  if (start < currentDate) return { status: "past" };
  return { status: "upcoming" };
}

function humanizeStatus(status) {
  if (status === "today") return "Today";
  if (status === "ongoing") return "Live now";
  if (status === "past") return "Past";
  if (status === "completed") return "Completed";
  if (status === "cancelled") return "Cancelled";
  return "Upcoming";
}

function getMeetingTypeLabel(value) {
  return meetingTypes.find((type) => type.value === value)?.label || "Team Sync";
}

function sameDay(value, date) {
  if (!value || !date) return false;
  const first = new Date(value);
  const second = new Date(date);
  return first.getFullYear() === second.getFullYear() && first.getMonth() === second.getMonth() && first.getDate() === second.getDate();
}

function nextMeetingSlot() {
  const date = new Date();
  date.setMinutes(date.getMinutes() + (30 - (date.getMinutes() % 30)));
  date.setSeconds(0, 0);
  return toDateTimeInput(date);
}

function toDateTimeInput(date) {
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}
