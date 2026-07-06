import { useEffect, useMemo, useState } from "react";
import { BriefcaseBusiness, CalendarDays, Check, CheckCircle2, Edit3, PauseCircle, Plus, Search, Trash2, UserPlus, X } from "lucide-react";
import Layout from "../components/Layout";
import api from "../lib/api";
import getSocket from "../lib/socket";
import { useAuth } from "../context/AuthContext";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Card, { SectionHeader } from "../components/ui/Card";
import EmptyState from "../components/ui/EmptyState";
import Modal from "../components/ui/Modal";
import Skeleton from "../components/ui/Skeleton";
import { confirmAction, notify } from "../lib/notify";
import StatCard, { statCardTone } from "../components/ui/StatCard";

const tabs = ["All Projects", "Assign Project", "Team Overview"];
const statuses = ["All", "Active", "Completed", "On Hold"];
const roleOptions = ["Contributor", "Lead", "Reviewer"];
const priorityOptions = ["Low", "Medium", "High", "Critical"];
const inputClass = "h-11 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 outline-none transition focus:border-blue-300 focus:ring-2 focus:ring-blue-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100";
const textareaClass = "min-h-24 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 outline-none transition focus:border-blue-300 focus:ring-2 focus:ring-blue-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100";

const emptyProjectForm = {
  name: "",
  description: "",
  status: "Active",
  deadline: ""
};

export default function Projects() {
  const { user } = useAuth();
  const isAdmin = String(user?.role || "").toLowerCase() === "admin";
  const [activeTab, setActiveTab] = useState("All Projects");
  const [projects, setProjects] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [projectQuery, setProjectQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [editProject, setEditProject] = useState(null);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [projectPickerQuery, setProjectPickerQuery] = useState("");
  const [employeeQuery, setEmployeeQuery] = useState("");
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState([]);
  const [selectedRole, setSelectedRole] = useState("Contributor");
  const [selectedPriority, setSelectedPriority] = useState("Medium");
  const [notesInput, setNotesInput] = useState("");
  const [teamDepartment, setTeamDepartment] = useState("all");
  const [teamQuery, setTeamQuery] = useState("");

  const selectedProject = useMemo(
    () => projects.find((project) => project._id === selectedProjectId) || projects[0] || null,
    [projects, selectedProjectId]
  );

  useEffect(() => {
    if (selectedProject && selectedProjectId !== selectedProject._id) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedProjectId(selectedProject._id);
    }
  }, [selectedProject, selectedProjectId]);

  useEffect(() => {
    let active = true;
    if (!isAdmin) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoading(false);
      return () => { active = false; };
    }

    Promise.all([api.get("/projects"), api.get("/employees")])
      .then(([projectRes, employeeRes]) => {
        if (!active) return;
        const nextProjects = projectRes.data || [];
        setProjects(nextProjects);
        setEmployees(employeeRes.data || []);
        setSelectedProjectId((current) => current || nextProjects[0]?._id || "");
      })
      .catch(() => {})
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return undefined;

    const socket = getSocket();
    const handleConnect = () => {
      if (user?._id || user?.id) socket.emit("join", user._id || user.id);
    };
    const handleProjectUpdate = (event = {}) => {
      const nextProject = event.project;
      if (event.type === "deleted" && nextProject?._id) {
        setProjects((current) => current.filter((project) => project._id !== nextProject._id));
        setSelectedProjectId((current) => current === nextProject._id ? "" : current);
        return;
      }

      if (nextProject?._id) {
        setProjects((current) => event.type === "created" ? prependProject(current, nextProject) : upsertProject(current, nextProject));
        setSelectedProjectId((current) => current || nextProject._id);
      }
    };

    socket.on("connect", handleConnect);
    socket.on("project:updated", handleProjectUpdate);
    if (!socket.connected) socket.connect();
    else handleConnect();

    return () => {
      socket.off("connect", handleConnect);
      socket.off("project:updated", handleProjectUpdate);
    };
  }, [isAdmin, user]);

  const departments = useMemo(() => {
    const names = flattenTeam(projects).map((item) => item.employee.department).filter(Boolean);
    return Array.from(new Set(names)).sort();
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const term = projectQuery.trim().toLowerCase();
    return projects.filter((project) => {
      const matchesStatus = statusFilter === "All" || project.status === statusFilter;
      const matchesQuery = !term || String(project.name || "").toLowerCase().includes(term);
      return matchesStatus && matchesQuery;
    });
  }, [projects, projectQuery, statusFilter]);

  const filteredPickerProjects = useMemo(() => {
    const term = projectPickerQuery.trim().toLowerCase();
    return projects.filter((project) => !term || [project.name, project.projectId].join(" ").toLowerCase().includes(term));
  }, [projects, projectPickerQuery]);

  const assignedIds = useMemo(() => new Set(getAssignments(selectedProject).map((assignment) => String(assignment.employee?._id || assignment.employee))), [selectedProject]);

  const filteredEmployees = useMemo(() => {
    const term = employeeQuery.trim().toLowerCase();
    return employees.filter((employee) => !term || [employee.name, employee.department, employee.employeeId].join(" ").toLowerCase().includes(term));
  }, [employees, employeeQuery]);

  const teamRows = useMemo(() => {
    const term = teamQuery.trim().toLowerCase();
    return flattenTeam(projects).filter(({ employee }) => {
      const matchesDepartment = teamDepartment === "all" || employee.department === teamDepartment;
      const matchesQuery = !term || [employee.name, employee.employeeId, employee.department, employee.designation].join(" ").toLowerCase().includes(term);
      return matchesDepartment && matchesQuery;
    });
  }, [projects, teamDepartment, teamQuery]);

  const createProject = async (payload) => {
    const { data } = await api.post("/projects", { ...payload, createdBy: user?._id || user?.id });
    setProjects((current) => prependProject(current, data));
    setSelectedProjectId(data?._id || "");
    setNewModalOpen(false);
    notify.success("Project created successfully.");
  };

  const updateProject = async (project, payload) => {
    const { data } = await api.put(`/projects/${project._id}`, payload);
    setProjects((current) => upsertProject(current, data));
    setEditProject(null);
    notify.success("Project updated successfully.");
  };

  const deleteProject = async (project) => {
    const confirmed = await confirmAction({ title: "Delete project?", description: `${project.name} and its assignments will be removed.`, confirmLabel: "Delete project" });
    if (!confirmed) return;
    await api.delete(`/projects/${project._id}`);
    setProjects((current) => current.filter((item) => item._id !== project._id));
    setSelectedProjectId((current) => current === project._id ? "" : current);
    notify.success("Project deleted successfully.");
  };

  const removeAssignment = async (project, employeeId) => {
    const { data } = await api.delete(`/projects/${project._id}/employees/${employeeId}`);
    setProjects((current) => upsertProject(current, data));
    notify.success("Employee removed from project.");
  };

  const assignSelected = async () => {
    if (!selectedProject || !selectedEmployeeIds.length) return;
    const payload = {
      assignments: selectedEmployeeIds.map((employeeId) => ({
        employee: employeeId,
        role: selectedRole,
        priority: selectedPriority,
        joiningDate: new Date(),
        deadline: selectedProject.deadline,
        notes: notesInput,
        progress: 0
      }))
    };
    const { data } = await api.post(`/projects/${selectedProject._id}/assign`, payload);
    setProjects((current) => upsertProject(current, data));
    setSelectedProjectId(data._id);
    setSelectedEmployeeIds([]);
    setNotesInput("");
    notify.success(`${payload.assignments.length} employees assigned to ${data.name}.`);
  };

  const switchToAssignWithEmployee = (employeeId) => {
    setActiveTab("Assign Project");
    setSelectedEmployeeIds([employeeId]);
  };

  if (!isAdmin) {
    return (
      <Layout>
        <div className="mx-auto max-w-3xl">
          <Card className="p-6">
            <EmptyState icon={BriefcaseBusiness} title="Access Denied" description="Project Management is available only for admin users." />
          </Card>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <main className="mx-auto max-w-[1600px] space-y-5">
        <PageHeader onNew={() => setNewModalOpen(true)} />
        {!loading && <ProjectStats projects={projects} />}
        <TabBar activeTab={activeTab} setActiveTab={setActiveTab} />
        {loading ? <LoadingGrid /> : (
          <>
            {activeTab === "All Projects" && (
              <AllProjectsTab
                projects={filteredProjects}
                query={projectQuery}
                setQuery={setProjectQuery}
                statusFilter={statusFilter}
                setStatusFilter={setStatusFilter}
                onEdit={setEditProject}
                onDelete={deleteProject}
              />
            )}
            {activeTab === "Assign Project" && (
              <AssignProjectTab
                projects={filteredPickerProjects}
                selectedProject={selectedProject}
                selectedProjectId={selectedProjectId}
                setSelectedProjectId={setSelectedProjectId}
                projectPickerQuery={projectPickerQuery}
                setProjectPickerQuery={setProjectPickerQuery}
                assignments={getAssignments(selectedProject)}
                employees={filteredEmployees}
                employeeQuery={employeeQuery}
                setEmployeeQuery={setEmployeeQuery}
                assignedIds={assignedIds}
                selectedEmployeeIds={selectedEmployeeIds}
                setSelectedEmployeeIds={setSelectedEmployeeIds}
                selectedRole={selectedRole}
                setSelectedRole={setSelectedRole}
                selectedPriority={selectedPriority}
                setSelectedPriority={setSelectedPriority}
                notesInput={notesInput}
                setNotesInput={setNotesInput}
                onAssign={assignSelected}
                onRemove={removeAssignment}
              />
            )}
            {activeTab === "Team Overview" && (
              <TeamOverviewTab
                rows={teamRows}
                departments={departments}
                department={teamDepartment}
                setDepartment={setTeamDepartment}
                query={teamQuery}
                setQuery={setTeamQuery}
                onAssign={switchToAssignWithEmployee}
              />
            )}
          </>
        )}
      </main>
      <ProjectFormModal open={newModalOpen} title="New Project" onClose={() => setNewModalOpen(false)} onSubmit={createProject} />
      <EditDrawer project={editProject} onClose={() => setEditProject(null)} onSubmit={updateProject} />
    </Layout>
  );
}

function ProjectStats({ projects }) {
  const cards = [
    { label: "Total Projects", value: projects.length, icon: BriefcaseBusiness, tone: "blue" },
    { label: "Active Projects", value: projects.filter((project) => project.status === "Active").length, icon: Check, tone: "emerald" },
    { label: "On Hold", value: projects.filter((project) => project.status === "On Hold").length, icon: PauseCircle, tone: "amber" },
    { label: "Completed", value: projects.filter((project) => project.status === "Completed").length, icon: CheckCircle2, tone: "emerald" },
    { label: "Assignments", value: projects.reduce((total, project) => total + getAssignments(project).length, 0), icon: UserPlus, tone: "violet" }
  ];
  return <div className="grid grid-cols-2 gap-3.5 md:grid-cols-3 lg:grid-cols-5">{cards.map(({ tone, ...card }) => <StatCard key={card.label} {...card} {...statCardTone[tone]} />)}</div>;
}

function PageHeader({ onNew }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-white">Projects</h1>
        <p className="mt-1 text-sm font-medium text-slate-500 dark:text-slate-400">Manage project delivery, assignments, and team capacity.</p>
      </div>
      <Button icon={Plus} onClick={onNew}>New Project</Button>
    </div>
  );
}

function TabBar({ activeTab, setActiveTab }) {
  return (
    <div className="flex gap-6 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
      {tabs.map((tab) => (
        <button key={tab} type="button" onClick={() => setActiveTab(tab)} className={`whitespace-nowrap border-b-2 px-1 pb-3 text-sm font-semibold transition ${activeTab === tab ? "border-blue-600 text-blue-700 dark:text-blue-300" : "border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"}`}>
          {tab}
        </button>
      ))}
    </div>
  );
}

function AllProjectsTab({ projects, query, setQuery, statusFilter, setStatusFilter, onEdit, onDelete }) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2">
          {statuses.map((status) => (
            <button key={status} type="button" onClick={() => setStatusFilter(status)} className={`h-10 rounded-2xl px-4 text-sm font-semibold transition ${statusFilter === status ? "bg-blue-600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"}`}>
              {status}
            </button>
          ))}
        </div>
        <div className="flex min-w-48 flex-1 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 dark:border-slate-800 dark:bg-slate-950">
          <Search size={16} className="text-slate-400" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search project name" className="h-10 w-full bg-transparent text-sm font-semibold outline-none dark:text-slate-100" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {projects.map((project) => <ProjectCard key={project._id} project={project} onEdit={onEdit} onDelete={onDelete} />)}
      </div>
      {!projects.length && <EmptyState icon={BriefcaseBusiness} title="No projects found" description="Create a project or adjust your filters." />}
    </Card>
  );
}

function ProjectCard({ project, onEdit, onDelete }) {
  const assignments = getAssignments(project);
  const average = averageProgress(assignments);
  return (
    <article className="flex min-h-[260px] flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-bold text-slate-950 dark:text-white">{project.name}</h2>
          <p className="mt-1 text-xs font-semibold text-slate-400">{project.projectId || "Project"}</p>
        </div>
        <StatusBadge status={project.status} />
      </div>
      <p className="mt-4 line-clamp-2 min-h-10 text-xs leading-5 text-slate-500 dark:text-slate-400">{project.description || "No description added."}</p>
      <div className="mt-4 flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
        <CalendarDays size={16} className="text-slate-400" />
        <span>Deadline {formatDate(project.deadline)}</span>
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <AvatarStack assignments={assignments} />
        <span className="text-xs font-semibold text-slate-500">{assignments.length} assigned</span>
      </div>
      <div className="mt-4">
        <ProgressBar value={average} />
      </div>
      <p className="mt-4 truncate text-xs font-semibold text-slate-400">Created by: {project.createdBy?.name || "Admin"}</p>
      <div className="mt-auto flex gap-2 pt-5">
        <Button size="sm" variant="outline" icon={Edit3} className="flex-1" onClick={() => onEdit(project)}>Manage</Button>
        <Button size="sm" variant="danger" icon={Trash2} onClick={() => onDelete(project)}>Delete</Button>
      </div>
    </article>
  );
}

function AssignProjectTab(props) {
  const {
    projects,
    selectedProject,
    selectedProjectId,
    setSelectedProjectId,
    projectPickerQuery,
    setProjectPickerQuery,
    assignments,
    employees,
    employeeQuery,
    setEmployeeQuery,
    assignedIds,
    selectedEmployeeIds,
    setSelectedEmployeeIds,
    selectedRole,
    setSelectedRole,
    selectedPriority,
    setSelectedPriority,
    notesInput,
    setNotesInput,
    onAssign,
    onRemove
  } = props;

  const toggleEmployee = (employeeId) => {
    setSelectedEmployeeIds((current) => current.includes(employeeId) ? current.filter((id) => id !== employeeId) : [...current, employeeId]);
  };

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      <Card className="p-5 sm:p-6">
        <SectionHeader title="Project & Current Assignments" description="Choose a project and review assigned employees." />
        <div className="mt-5 grid gap-3">
          <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 dark:border-slate-800 dark:bg-slate-950">
            <Search size={16} className="text-slate-400" />
            <input value={projectPickerQuery} onChange={(event) => setProjectPickerQuery(event.target.value)} placeholder="Search projects" className="h-10 w-full bg-transparent text-sm font-semibold outline-none dark:text-slate-100" />
          </div>
          <select value={selectedProjectId} onChange={(event) => setSelectedProjectId(event.target.value)} className={inputClass}>
            {projects.map((project) => <option key={project._id} value={project._id}>{project.name}</option>)}
          </select>
        </div>
        {selectedProject ? (
          <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-950 dark:text-white">{selectedProject.name}</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{selectedProject.description || "No description added."}</p>
              </div>
              <StatusBadge status={selectedProject.status} />
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-600 dark:text-slate-300">Deadline: {formatDate(selectedProject.deadline)}</p>
          </div>
        ) : <EmptyState icon={BriefcaseBusiness} title="No project selected" />}
        <div className="mt-5 space-y-3">
          {assignments.map((assignment) => <AssignmentRow key={assignment.employee?._id || assignment.employee} project={selectedProject} assignment={assignment} onRemove={onRemove} />)}
          {!assignments.length && <EmptyState icon={UserPlus} title="No assignments yet" description="Select employees from the panel on the right." />}
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <SectionHeader title="Add Employees" description="Select one or more employees, choose a role, and assign them." />
        <div className="mt-5 flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 dark:border-slate-800 dark:bg-slate-950">
          <Search size={16} className="text-slate-400" />
          <input value={employeeQuery} onChange={(event) => setEmployeeQuery(event.target.value)} placeholder="Search by name, department, or ID" className="h-10 w-full bg-transparent text-sm font-semibold outline-none dark:text-slate-100" />
        </div>
        <div className="mt-4 max-h-[420px] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800">
          {employees.map((employee) => {
            const alreadyAssigned = assignedIds.has(String(employee._id));
            const checked = selectedEmployeeIds.includes(employee._id) || alreadyAssigned;
            return (
              <label key={employee._id} className={`flex items-center gap-3 border-b border-gray-100 px-3 py-3 last:border-b-0 dark:border-slate-800 ${alreadyAssigned ? "bg-gray-50 dark:bg-slate-950" : "bg-white dark:bg-slate-900"}`}>
                <input type="checkbox" checked={checked} disabled={alreadyAssigned} onChange={() => toggleEmployee(employee._id)} className="blue-blue-600" />
                <Avatar name={employee.name} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-gray-900 dark:text-slate-100">{employee.name}</p>
                  <p className="truncate text-xs text-gray-400">{employee.department || "Team"} / {employee.designation || "Employee"}</p>
                </div>
                {alreadyAssigned && <Badge tone="slate" className="ml-auto">Assigned</Badge>}
              </label>
            );
          })}
          {!employees.length && <div className="p-5"><EmptyState icon={UserPlus} title="No employees found" /></div>}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-[160px_160px_1fr]">
          <select value={selectedRole} onChange={(event) => setSelectedRole(event.target.value)} className={inputClass}>
            {roleOptions.map((role) => <option key={role}>{role}</option>)}
          </select>
          <select value={selectedPriority} onChange={(event) => setSelectedPriority(event.target.value)} className={inputClass}>
            {priorityOptions.map((priority) => <option key={priority}>{priority}</option>)}
          </select>
          <input value={notesInput} onChange={(event) => setNotesInput(event.target.value)} placeholder="Optional notes" className={inputClass} />
        </div>
        <Button className="mt-4 w-full" icon={Check} disabled={!selectedProject || !selectedEmployeeIds.length} onClick={onAssign}>
          Assign Selected
        </Button>
      </Card>
    </div>
  );
}

function AssignmentRow({ project, assignment, onRemove }) {
  const employee = assignment.employee || {};
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar name={employee.name} />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-slate-950 dark:text-white">{employee.name || "Employee"}</p>
          <p className="truncate text-xs text-slate-500">{employee.employeeId || "EMS"}</p>
          {assignment.status === "Completed" && (
            <p className="mt-1 text-xs font-semibold text-emerald-600 dark:text-emerald-300">
              Completed by {employee.name || "Employee"}{assignment.completedAt ? ` on ${formatDateTime(assignment.completedAt)}` : ""}
            </p>
          )}
        </div>
      </div>
      <Badge tone="blue">{assignment.role || "Contributor"}</Badge>
      <Badge tone={priorityTone(assignment.priority)}>{assignment.priority || "Medium"}</Badge>
      <Badge tone={assignment.status === "Completed" ? "emerald" : "amber"}>{assignment.status || "Pending"}</Badge>
      <div className="min-w-[150px]"><ProgressBar value={assignment.progress || 0} /></div>
      <button type="button" onClick={() => onRemove(project, employee._id || assignment.employee)} className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
        <X size={16} />
      </button>
    </div>
  );
}

function TeamOverviewTab({ rows, departments, department, setDepartment, query, setQuery, onAssign }) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <select value={department} onChange={(event) => setDepartment(event.target.value)} className={`${inputClass} sm:max-w-xs`}>
          <option value="all">All departments</option>
          {departments.map((item) => <option key={item}>{item}</option>)}
        </select>
        <div className="flex flex-1 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 dark:border-slate-800 dark:bg-slate-950">
          <Search size={16} className="text-slate-400" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search employee" className="h-10 w-full bg-transparent text-sm font-semibold outline-none dark:text-slate-100" />
        </div>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
        <table className="w-full table-fixed text-left text-sm">
          <colgroup>
            <col className="w-[25%]" />
            <col className="w-[12%]" />
            <col className="w-[12%]" />
            <col className="w-[30%]" />
            <col className="w-[12%]" />
            <col className="w-[10%]" />
          </colgroup>
          <thead className="bg-slate-50 text-slate-500 dark:bg-slate-950 dark:text-slate-400">
            <tr>{["Employee", "Department", "Designation", "Assigned Projects", "Progress", "Actions"].map((label) => <th key={label} className="px-4 py-3 font-semibold">{label}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((row) => <TeamRow key={row.employee._id} row={row} onAssign={onAssign} />)}
          </tbody>
        </table>
        {!rows.length && <div className="p-5"><EmptyState icon={UserPlus} title="No assigned employees found" /></div>}
      </div>
    </Card>
  );
}

function TeamRow({ row, onAssign }) {
  const { employee, projects, average } = row;
  return (
    <tr className="border-t border-slate-100 dark:border-slate-800">
      <td className="px-4 py-4"><Person employee={employee} /></td>
      <td className="px-4 py-4"><Chip>{employee.department || "Team"}</Chip></td>
      <td className="truncate px-4 py-4 text-slate-600 dark:text-slate-300">{employee.designation || "Employee"}</td>
      <td className="px-4 py-4">
        <div className="flex flex-wrap gap-2">
          {projects.slice(0, 3).map((project) => <Badge key={project._id} tone="blue">{project.name}</Badge>)}
          {projects.length > 3 && <Badge tone="slate">+{projects.length - 3} more</Badge>}
        </div>
      </td>
      <td className="px-4 py-4"><ProgressBar value={average} /></td>
      <td className="px-4 py-4"><Button size="sm" variant="outline" icon={UserPlus} onClick={() => onAssign(employee._id)}>Assign</Button></td>
    </tr>
  );
}

function ProjectFormModal({ open, title, onClose, onSubmit }) {
  const [form, setForm] = useState(emptyProjectForm);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (open) setForm(emptyProjectForm);
  }, [open]);

  return (
    <Modal open={open} title={title} onClose={onClose}>
      <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); onSubmit(form); }}>
        <Field label="Project Name"><input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className={inputClass} /></Field>
        <Field label="Description"><textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className={textareaClass} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Deadline"><input type="date" value={form.deadline} onChange={(event) => setForm({ ...form, deadline: event.target.value })} className={inputClass} /></Field>
          <Field label="Status"><select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })} className={inputClass}><option>Active</option><option>On Hold</option><option>Completed</option></select></Field>
        </div>
        <Button type="submit" className="w-full">Create Project</Button>
      </form>
    </Modal>
  );
}

function EditDrawer({ project, onClose, onSubmit }) {
  const [form, setForm] = useState(emptyProjectForm);
  useEffect(() => {
    if (project) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setForm({
        name: project.name || "",
        description: project.description || "",
        status: project.status || "Active",
        deadline: toInputDate(project.deadline)
      });
    }
  }, [project]);

  if (!project) return null;
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/40" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <aside className="ml-auto h-full w-full max-w-xl overflow-y-auto bg-white p-6 shadow-lift dark:bg-slate-900">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-950 dark:text-white">Manage Project</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{project.projectId || project._id}</p>
          </div>
          <button onClick={onClose} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={18} /></button>
        </div>
        <form className="mt-6 space-y-4" onSubmit={(event) => { event.preventDefault(); onSubmit(project, form); }}>
          <Field label="Project Name"><input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className={inputClass} /></Field>
          <Field label="Description"><textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className={textareaClass} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Deadline"><input type="date" value={form.deadline} onChange={(event) => setForm({ ...form, deadline: event.target.value })} className={inputClass} /></Field>
            <Field label="Status"><select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })} className={inputClass}><option>Active</option><option>On Hold</option><option>Completed</option></select></Field>
          </div>
          <Button type="submit" className="w-full">Save Changes</Button>
        </form>
      </aside>
    </div>
  );
}

function StatusBadge({ status = "Active" }) {
  const tone = status === "Completed" ? "blue" : status === "On Hold" ? "amber" : "emerald";
  return <Badge tone={tone}>{status}</Badge>;
}

function AvatarStack({ assignments }) {
  if (!assignments.length) return <Badge tone="slate">Unassigned</Badge>;
  return (
    <div className="flex items-center">
      {assignments.slice(0, 4).map((assignment, index) => (
        <span key={assignment.employee?._id || assignment.employee || index} className="-ml-2 first:ml-0">
          <Avatar name={assignment.employee?.name} />
        </span>
      ))}
      {assignments.length > 4 && <span className="ml-2 rounded-full bg-slate-100 px-2 py-1 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">+{assignments.length - 4}</span>}
    </div>
  );
}

function Avatar({ name = "Employee", size = "md" }) {
  const dimensions = size === "sm" ? "h-8 w-8 text-xs" : "h-10 w-10 text-sm";
  return <span className={`flex ${dimensions} shrink-0 items-center justify-center rounded-full bg-blue-100 font-bold text-blue-700 ring-2 ring-white dark:bg-blue-500/10 dark:text-blue-300 dark:ring-slate-900`}>{initials(name)}</span>;
}

function Person({ employee }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar name={employee.name} />
      <div className="min-w-0">
        <p className="truncate font-semibold text-slate-950 dark:text-white">{employee.name || "Employee"}</p>
        <p className="truncate text-xs text-slate-500">{employee.employeeId || "EMS"}</p>
      </div>
    </div>
  );
}

function ProgressBar({ value = 0 }) {
  const progress = Math.max(0, Math.min(100, Math.round(Number(value || 0))));
  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
        <span>Progress</span>
        <span>{progress}%</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div className="h-full rounded-full bg-blue-600" style={{ width: `${progress}%` }} />
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return <label><span className="mb-1 block text-xs font-bold uppercase tracking-[0.12em] text-slate-400">{label}</span>{children}</label>;
}

function Chip({ children }) {
  return <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">{children}</span>;
}

function LoadingGrid() {
  return <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-60" />)}</div>;
}

function getAssignments(project) {
  return Array.isArray(project?.assignments) ? project.assignments : [];
}

function upsertProject(projects = [], nextProject) {
  const id = String(nextProject?._id || "");
  if (!id) return projects;
  return projects.some((project) => String(project._id) === id)
    ? projects.map((project) => String(project._id) === id ? nextProject : project)
    : [nextProject, ...projects];
}

function prependProject(projects = [], nextProject) {
  const id = String(nextProject?._id || "");
  if (!id) return projects;
  return [nextProject, ...projects.filter((project) => String(project._id) !== id)];
}

function averageProgress(assignments = []) {
  if (!assignments.length) return 0;
  return assignments.reduce((sum, assignment) => sum + Number(assignment.progress || 0), 0) / assignments.length;
}

function priorityTone(priority = "") {
  const normalized = String(priority).toLowerCase();
  if (normalized === "critical") return "rose";
  if (normalized === "high") return "amber";
  if (normalized === "low") return "emerald";
  return "blue";
}

function flattenTeam(projects = []) {
  const map = new Map();
  projects.forEach((project) => {
    getAssignments(project).forEach((assignment) => {
      const employee = assignment.employee || {};
      const id = String(employee._id || assignment.employee || "");
      if (!id) return;
      const current = map.get(id) || { employee, projects: [], progresses: [] };
      current.employee = { ...current.employee, ...employee };
      current.projects.push(project);
      current.progresses.push(Number(assignment.progress || 0));
      map.set(id, current);
    });
  });
  return Array.from(map.values()).map((item) => ({
    ...item,
    average: item.progresses.length ? item.progresses.reduce((sum, value) => sum + value, 0) / item.progresses.length : 0
  }));
}

function initials(name = "Employee") {
  return String(name).split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "EM";
}

function formatDate(value) {
  if (!value) return "No deadline";
  return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function formatDateTime(value) {
  if (!value) return "";
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

function toInputDate(value) {
  if (!value) return "";
  return new Date(value).toISOString().slice(0, 10);
}
