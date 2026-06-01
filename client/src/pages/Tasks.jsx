import { useEffect, useState } from "react";
import { motion as Motion } from "framer-motion";
import { BriefcaseBusiness, CalendarDays, CheckCircle2, RefreshCw, UserRound } from "lucide-react";
import Layout from "../components/Layout";
import api from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { formatDate } from "../utils/format";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Card, { SectionHeader } from "../components/ui/Card";
import EmptyState from "../components/ui/EmptyState";
import Skeleton from "../components/ui/Skeleton";
import { statusTone } from "../utils/statusTone";

export default function Tasks() {
  const { user } = useAuth();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [completingId, setCompletingId] = useState("");
  const [message, setMessage] = useState("");

  const loadProjects = async () => {
    setLoading(true);
    setMessage("");
    try {
      const { data } = await api.get("/projects");
      setProjects(data || []);
    } catch (error) {
      setMessage(error.response?.data?.message || "Unable to load assigned projects.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    api.get("/projects").then(({ data }) => {
      if (!active) return;
      setProjects(data || []);
      setLoading(false);
    }).catch((error) => {
      if (!active) return;
      setMessage(error.response?.data?.message || "Unable to load assigned projects.");
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const completeProject = async (projectId) => {
    setCompletingId(projectId);
    setMessage("");
    try {
      const { data } = await api.patch(`/projects/${projectId}/complete`);
      setProjects((current) => current.map((project) => project._id === data._id ? data : project));
      setMessage("Project marked as completed. Admin has been notified.");
    } catch (error) {
      setMessage(error.response?.data?.message || "Unable to mark project as completed.");
    } finally {
      setCompletingId("");
    }
  };

  return (
    <Layout>
      <main className="mx-auto w-full max-w-[1600px] space-y-6">
        <section className="rounded-2xl bg-gradient-to-r from-slate-950 via-blue-700 to-emerald-600 p-6 text-white shadow-soft sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Badge tone="blue" className="bg-white/15 text-white ring-white/20">Employee Projects</Badge>
              <h1 className="mt-4 text-3xl font-bold tracking-tight">My Assigned Projects</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-blue-100">
                Projects assigned to you by admin appear here with your role, deadline, notes, and progress.
              </p>
            </div>
            <Button disabled={loading} onClick={loadProjects} variant="outline" icon={RefreshCw} className="border-white/30 bg-white/10 text-white hover:bg-white/20">
              {loading ? "Refreshing..." : "Refresh"}
            </Button>
          </div>
        </section>

        {message && <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">{message}</div>}

        <Card className="border-white/70 bg-white/80 p-5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/80 sm:p-6">
          <SectionHeader eyebrow="Projects" title="Assigned By Admin" description="Only your assigned projects are listed below." actions={<Badge tone="blue">{projects.length} assigned</Badge>} />
          <div className="mt-5 grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
            {loading
              ? Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-72" />)
              : projects.map((project) => <AssignedProjectCard key={project._id} project={project} userId={user?._id || user?.id} completing={completingId === project._id} onComplete={completeProject} />)}
          </div>
          {!loading && !projects.length && <div className="mt-5"><EmptyState icon={BriefcaseBusiness} title="No projects assigned" description="Admin-assigned projects will appear here." /></div>}
        </Card>
      </main>
    </Layout>
  );
}

function AssignedProjectCard({ project, userId, completing, onComplete }) {
  const assignment = (project.assignments || []).find((item) => String(item.employee?._id || item.employee) === String(userId)) || {};
  const progress = Number(assignment.progress ?? project.progress ?? 0);
  const completed = assignment.status === "Completed";

  return (
    <Motion.article whileHover={{ y: -2 }} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-lg font-bold text-slate-950 dark:text-white">{project.name || "Project"}</p>
          <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">{project.projectId || "Project ID pending"}</p>
        </div>
        <Badge tone={statusTone(project.status)}>{project.status || "Pending"}</Badge>
      </div>

      <p className="mt-3 line-clamp-3 text-sm text-slate-500 dark:text-slate-400">{project.description || "No project description added."}</p>

      <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
        <ProjectInfo icon={UserRound} label="Role" value={assignment.role || "Contributor"} />
        <ProjectInfo icon={CalendarDays} label="Deadline" value={formatDate(assignment.deadline || project.deadline)} />
      </div>
      <div className="mt-3 flex items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Priority</span>
        <Badge tone={priorityTone(assignment.priority)}>{assignment.priority || "Medium"}</Badge>
        <Badge tone={completed ? "emerald" : "amber"}>{completed ? "Completed" : "Pending"}</Badge>
      </div>

      <div className="mt-4">
        <div className="flex justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
          <span>Progress</span>
          <span>{progress}%</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div className="h-full rounded-full bg-gradient-to-r from-blue-600 to-emerald-500" style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
        </div>
      </div>

      {assignment.notes && <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:bg-slate-900 dark:text-slate-300">{assignment.notes}</p>}
      <Button className="mt-4 w-full" variant={completed ? "outline" : "success"} icon={CheckCircle2} disabled={completed || completing} onClick={() => onComplete(project._id)}>
        {completed ? "Completed" : completing ? "Updating..." : "Mark Completed"}
      </Button>
    </Motion.article>
  );
}

function ProjectInfo({ icon, label, value }) {
  const Icon = icon;
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-900">
      <span className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-slate-400"><Icon size={13} />{label}</span>
      <p className="mt-1 font-semibold text-slate-950 dark:text-white">{value || "--"}</p>
    </div>
  );
}

function priorityTone(priority = "") {
  const normalized = String(priority).toLowerCase();
  if (normalized === "critical") return "rose";
  if (normalized === "high") return "amber";
  if (normalized === "low") return "emerald";
  return "blue";
}
