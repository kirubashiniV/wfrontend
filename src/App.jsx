import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, NavLink, Outlet, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { io } from "socket.io-client";
import api, { getErrorMessage } from "./api.js";

const socketUrl = import.meta.env.VITE_SOCKET_URL || "http://localhost:5000";

function App() {
  const [user, setUser] = useState(null);
  const [checkingLogin, setCheckingLogin] = useState(true);
  const [socket, setSocket] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const clearUnreadCount = useCallback(() => setUnreadCount(0), []);

  useEffect(() => {
    api.get("/auth/me")
      .then((response) => setUser(response.data.user))
      .catch(() => setUser(null))
      .finally(() => setCheckingLogin(false));
  }, []);

  useEffect(() => {
    if (!user) return undefined;
    api.get("/notifications")
      .then((response) => setUnreadCount(response.data.notifications.filter((item) => !item.read).length))
      .catch((requestError) => console.error("Could not load notifications:", requestError));
    const connection = io(socketUrl, { withCredentials: true });
    connection.on("online-users", setOnlineUsers);
    connection.on("notification", () => setUnreadCount((count) => count + 1));
    setSocket(connection);
    return () => {
      connection.disconnect();
      setSocket(null);
    };
  }, [user]);

  async function logout() {
    try {
      await api.post("/auth/logout");
    } finally {
      setUser(null);
      setSocket(null);
    }
  }

  if (checkingLogin) return <div className="loading-screen text-pulse-ink">Opening PulseWorks...</div>;

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <AuthPage mode="login" onLogin={setUser} />} />
      <Route path="/register" element={user ? <Navigate to="/" replace /> : <AuthPage mode="register" onLogin={setUser} />} />
      <Route element={user ? (
        <Workspace
          user={user}
          socket={socket}
          onlineUsers={onlineUsers}
          unreadCount={unreadCount}
          onNotificationsRead={clearUnreadCount}
          onLogout={logout}
        />
      ) : <Navigate to="/login" replace />}>
        <Route index element={<DashboardPage socket={socket} />} />
        <Route path="/tasks" element={<TasksPage user={user} />} />
        <Route path="/tasks/new" element={<TaskEditor user={user} />} />
        <Route path="/tasks/:taskId" element={<TaskDetails user={user} />} />
        <Route path="/tasks/:taskId/edit" element={<TaskEditor user={user} />} />
        <Route path="/users" element={user?.role === "admin" ? <UsersPage /> : <Navigate to="/" replace />} />
        <Route path="/notifications" element={<NotificationsPage onRead={clearUnreadCount} />} />
        <Route path="/chat" element={<ChatPage user={user} socket={socket} onlineUsers={onlineUsers} />} />
        <Route path="/profile" element={<ProfilePage user={user} />} />
        <Route path="/settings" element={<SettingsPage user={user} />} />
      </Route>
      <Route path="*" element={<Navigate to={user ? "/" : "/login"} replace />} />
    </Routes>
  );
}

function Workspace({ user, unreadCount, onNotificationsRead, onLogout }) {
  return (
    <div className="workspace">
      <aside className="sidebar">
        <Link className="brand" to="/">
          <span className="brand-icon">P</span>
          <span>pulseworks<span className="brand-ai">.ai</span></span>
        </Link>
        <p className="nav-heading">WORKSPACE</p>
        <nav className="main-nav">
          <NavLink end to="/"><span>▦</span> Dashboard</NavLink>
          <NavLink to="/tasks"><span>☷</span> My tasks</NavLink>
          <NavLink to="/chat"><span>◌</span> Team chat</NavLink>
          <NavLink to="/notifications" onClick={onNotificationsRead}>
            <span>♧</span> Notifications
            {unreadCount > 0 && <span className="nav-count">{unreadCount}</span>}
          </NavLink>
          {user.role === "admin" && <NavLink to="/users"><span>♙</span> Team members</NavLink>}
        </nav>
        <div className="sidebar-bottom">
          <NavLink to="/profile"><span className="mini-avatar">{user.name[0].toUpperCase()}</span><span className="profile-link-text">My profile</span></NavLink>
          <NavLink to="/settings"><span>⚙</span> Settings</NavLink>
          <button className="logout-link" onClick={onLogout}><span>↪</span> Log out</button>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-title">Team workspace <span className="online-dot" /></div>
          <div className="topbar-user">
            <div className="user-copy"><strong>{user.name}</strong><span>{user.role}</span></div>
            <span className="user-avatar">{user.name[0].toUpperCase()}</span>
          </div>
        </header>
        <div className="page-content"><Outlet /></div>
      </main>
    </div>
  );
}

function AuthPage({ mode, onLogin }) {
  const isRegister = mode === "register";
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();

  async function submit(event) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      const response = await api.post(`/auth/${mode}`, form);
      onLogin(response.data.user);
      navigate("/");
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-panel">
        <Link className="brand auth-brand" to="/"><span className="brand-icon">P</span><span>pulseworks<span className="brand-ai">.ai</span></span></Link>
        <div className="auth-intro">
          <span className="eyebrow">YOUR TEAM, IN SYNC</span>
          <h1>{isRegister ? "Create your account" : "Welcome back"}</h1>
          <p>{isRegister ? "Start a workspace and bring your team together." : "Sign in to pick up where your team left off."}</p>
        </div>
        {error && <p className="message error-message" role="alert">{error}</p>}
        <form className="form-stack" onSubmit={submit}>
          {isRegister && <label>Your name<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} minLength="2" maxLength="80" required /></label>}
          <label>Email address<input type="email" autoComplete="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required /></label>
          <label>Password<input type="password" autoComplete={isRegister ? "new-password" : "current-password"} minLength={isRegister ? 8 : undefined} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required /></label>
          <button className="button primary-button full-button" disabled={saving}>{saving ? "Please wait..." : isRegister ? "Create account" : "Sign in"}</button>
        </form>
        <p className="auth-switch">
          {isRegister ? "Already have an account?" : "New to PulseWorks?"}{" "}
          <Link to={isRegister ? "/login" : "/register"}>{isRegister ? "Sign in" : "Create an account"}</Link>
        </p>
        {isRegister && <p className="small-note">The first account created becomes the workspace admin.</p>}
      </section>
    </main>
  );
}

function PageHeading({ eyebrow, title, description, action }) {
  return (
    <div className="page-heading">
      <div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1>{description && <p className="muted">{description}</p>}</div>
      {action}
    </div>
  );
}

function DashboardPage({ socket }) {
  const [dashboard, setDashboard] = useState(null);
  const [activities, setActivities] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api.get("/dashboard"), api.get("/activity")])
      .then(([dashboardResponse, activityResponse]) => {
        setDashboard(dashboardResponse.data);
        setActivities(activityResponse.data.activities);
      })
      .catch((requestError) => setError(getErrorMessage(requestError)));
    if (!socket) return undefined;
    function addLiveActivity(activity) {
      setActivities((current) => [
        activity,
        ...current.filter((item) => (item._id || item.id) !== activity.id)
      ].slice(0, 15));
    }
    socket.on("activity", addLiveActivity);
    return () => socket.off("activity", addLiveActivity);
  }, [socket]);

  if (error) return <p className="message error-message">{error}</p>;
  if (!dashboard) return <p className="muted">Loading your workspace...</p>;

  const cards = [
    ["All tasks", dashboard.counts.total],
    ["Pending", dashboard.counts.pending],
    ["In progress", dashboard.counts.inProgress],
    ["Completed", dashboard.counts.completed]
  ];

  return (
    <>
      <PageHeading eyebrow="OVERVIEW" title="Good work starts here" description="A quick look at what your team is working on." action={<Link className="button primary-button" to="/tasks/new">＋ New task</Link>} />
      <section className="stats-grid">
        {cards.map(([label, count]) => <article className="stat-card" key={label}><div><span>{label}</span><strong>{count}</strong></div></article>)}
      </section>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="section-title"><div><h2>Recently updated</h2><p>Your latest team tasks</p></div><Link to="/tasks">View all <span>→</span></Link></div>
          {dashboard.recentTasks.length === 0 ? <EmptyState text="No tasks yet. Create one to get started." /> : (
            <div className="recent-list">
              {dashboard.recentTasks.map((task) => <TaskRow task={task} key={task._id} />)}
            </div>
          )}
        </section>
        <section className="panel activity-panel">
          <div className="section-title"><div><h2>Workspace activity</h2><p>Latest team updates</p></div><span className="activity-live"><i /> Live</span></div>
          {activities.length === 0 ? <EmptyState text="Team updates will show up here." /> : (
            <div className="activity-list">{activities.map((item) => <div className="activity-item" key={item._id || item.id}><div><p>{item.message}</p><time>{formatDate(item.createdAt)}</time></div></div>)}</div>
          )}
        </section>
      </div>
    </>
  );
}

function EmptyState({ text }) {
  return <div className="empty-state"><p>{text}</p></div>;
}

function TaskRow({ task, showAssignee = true }) {
  return (
    <Link className="task-row" to={`/tasks/${task._id}`}>
      <span className={`task-check status-${statusClass(task.status)}`}>{task.status === "Completed" ? "✓" : ""}</span>
      <span className="task-row-main"><strong>{task.title}</strong><small>{showAssignee && task.assignedTo ? `Assigned to ${task.assignedTo.name} · ` : ""}{task.dueDate ? `Due ${formatDate(task.dueDate)}` : "No due date"}</small></span>
      <span className={`priority priority-${task.priority.toLowerCase()}`}>{task.priority}</span>
      <span className={`status-pill status-${statusClass(task.status)}`}>{task.status}</span>
    </Link>
  );
}

function TasksPage({ user }) {
  const [tasks, setTasks] = useState([]);
  const [filters, setFilters] = useState({ search: "", status: "", sort: "" });
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, value); });
    api.get(`/tasks?${params.toString()}`)
      .then((response) => setTasks(response.data.tasks))
      .catch((requestError) => setError(getErrorMessage(requestError)));
  }, [filters]);

  async function deleteTask(task) {
    if (!window.confirm(`Delete “${task.title}”? This cannot be undone.`)) return;
    try {
      await api.delete(`/tasks/${task._id}`);
      setTasks((current) => current.filter((item) => item._id !== task._id));
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    }
  }

  return (
    <>
      <PageHeading eyebrow="YOUR WORKSPACE" title="Tasks" description="Find tasks, check progress, and keep work moving." action={<Link className="button primary-button" to="/tasks/new">＋ New task</Link>} />
      <section className="panel task-list-panel">
        <div className="filter-bar">
          <label className="search-box"><span>⌕</span><input aria-label="Search tasks" placeholder="Search tasks..." value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })} /></label>
          <select aria-label="Filter by status" value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}><option value="">All statuses</option><option>Pending</option><option>In Progress</option><option>Completed</option></select>
          <select aria-label="Sort tasks" value={filters.sort} onChange={(event) => setFilters({ ...filters, sort: event.target.value })}><option value="">Recently updated</option><option value="priority">Priority</option><option value="dueDate">Due date</option></select>
        </div>
        {error && <p className="message error-message">{error}</p>}
        {tasks.length === 0 ? <EmptyState text="No tasks match yet. Try changing your search or create a task." /> : (
          <div className="task-table">
            <div className="task-table-head"><span>Task</span><span>Priority</span><span>Status</span><span>Actions</span></div>
            {tasks.map((task) => <div className="task-table-row" key={task._id}><TaskRow task={task} /><div className="task-actions"><Link to={`/tasks/${task._id}/edit`}>Edit</Link>{user.role === "admin" && <button onClick={() => deleteTask(task)}>Delete</button>}</div></div>)}
          </div>
        )}
      </section>
    </>
  );
}

function TaskEditor({ user }) {
  const { taskId } = useParams();
  const navigate = useNavigate();
  const editing = Boolean(taskId);
  const [form, setForm] = useState({ title: "", description: "", priority: "Medium", status: "Pending", dueDate: "", assignedTo: "" });
  const [users, setUsers] = useState([]);
  const [file, setFile] = useState(null);
  const [existingAttachment, setExistingAttachment] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user.role === "admin") api.get("/users").then((response) => setUsers(response.data.users)).catch((requestError) => setError(getErrorMessage(requestError)));
    if (!editing) return;
    api.get(`/tasks/${taskId}`).then(({ data }) => {
      const task = data.task;
      setForm({
        title: task.title,
        description: task.description || "",
        priority: task.priority,
        status: task.status,
        dueDate: task.dueDate ? task.dueDate.slice(0, 10) : "",
        assignedTo: task.assignedTo?._id || ""
      });
      setExistingAttachment(task.attachmentUrl || "");
    }).catch((requestError) => setError(getErrorMessage(requestError)));
  }, [editing, taskId, user.role]);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setSaving(true);
    const body = new FormData();
    Object.entries(form).forEach(([key, value]) => body.append(key, value));
    if (file) body.append("attachment", file);
    try {
      const response = editing
        ? await api.put(`/tasks/${taskId}`, body)
        : await api.post("/tasks", body);
      navigate(`/tasks/${response.data.task._id}`);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeading eyebrow="TASKS" title={editing ? "Update task" : "Create a task"} description="Add the details your team needs to get started." />
      <section className="panel editor-panel">
        {error && <p className="message error-message">{error}</p>}
        <form className="form-stack task-form" onSubmit={submit}>
          <label>Task title<input maxLength="120" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required /></label>
          <label>Description<textarea rows="5" maxLength="3000" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="What needs to be done?" /></label>
          <div className="form-two-columns">
            <label>Priority<select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })}><option>Low</option><option>Medium</option><option>High</option></select></label>
            <label>Status<select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}><option>Pending</option><option>In Progress</option><option>Completed</option></select></label>
          </div>
          <div className="form-two-columns">
            <label>Due date<input type="date" value={form.dueDate} onChange={(event) => setForm({ ...form, dueDate: event.target.value })} /></label>
            {user.role === "admin" && <label>Assign to<select value={form.assignedTo} onChange={(event) => setForm({ ...form, assignedTo: event.target.value })}><option value="">Unassigned</option>{users.filter((member) => member.active).map((member) => <option value={member._id} key={member._id}>{member.name} ({member.role})</option>)}</select></label>}
          </div>
          <label>Attachment <span className="label-hint">JPG, PNG, or PDF · up to 5 MB</span><input type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" onChange={(event) => setFile(event.target.files?.[0] || null)} /></label>
          {existingAttachment && <a className="attachment-link" href={existingAttachment} target="_blank" rel="noreferrer">View current attachment ↗</a>}
          <div className="form-actions"><Link className="button secondary-button" to="/tasks">Cancel</Link><button className="button primary-button" disabled={saving}>{saving ? "Saving..." : editing ? "Save changes" : "Create task"}</button></div>
        </form>
      </section>
    </>
  );
}

function TaskDetails({ user }) {
  const { taskId } = useParams();
  const navigate = useNavigate();
  const [task, setTask] = useState(null);
  const [error, setError] = useState("");
  const [summaryBusy, setSummaryBusy] = useState(false);

  useEffect(() => {
    api.get(`/tasks/${taskId}`)
      .then((response) => setTask(response.data.task))
      .catch((requestError) => setError(getErrorMessage(requestError)));
  }, [taskId]);

  async function createSummary() {
    setError("");
    setSummaryBusy(true);
    try {
      const response = await api.post(`/tasks/${taskId}/summary`);
      setTask((current) => ({ ...current, summary: response.data.summary }));
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSummaryBusy(false);
    }
  }

  async function deleteTask() {
    if (!window.confirm(`Delete “${task.title}”? This cannot be undone.`)) return;
    try {
      await api.delete(`/tasks/${task._id}`);
      navigate("/tasks");
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    }
  }

  if (error && !task) return <p className="message error-message">{error}</p>;
  if (!task) return <p className="muted">Loading task...</p>;

  return (
    <>
      <PageHeading eyebrow="TASK DETAILS" title={task.title} description={`Created by ${task.createdBy?.name || "a team member"} · Updated ${formatDate(task.updatedAt)}`} action={<div className="heading-actions"><Link className="button secondary-button" to="/tasks">Back to tasks</Link><Link className="button primary-button" to={`/tasks/${task._id}/edit`}>Edit task</Link>{user.role === "admin" && <button className="button danger-button" onClick={deleteTask}>Delete</button>}</div>} />
      {error && <p className="message error-message">{error}</p>}
      <section className="panel details-panel">
        <div className="details-badges"><span className={`status-pill status-${statusClass(task.status)}`}>{task.status}</span><span className={`priority priority-${task.priority.toLowerCase()}`}>{task.priority} priority</span></div>
        <h2>About this task</h2>
        <p className="task-description">{task.description || "No description was added."}</p>
        <div className="details-meta"><div><span>Assigned to</span><strong>{task.assignedTo?.name || "Not assigned"}</strong></div><div><span>Due date</span><strong>{task.dueDate ? formatDate(task.dueDate) : "No due date"}</strong></div><div><span>Created by</span><strong>{task.createdBy?.name || "—"}</strong></div></div>
        {task.attachmentUrl && <a className="attachment-link" href={task.attachmentUrl} target="_blank" rel="noreferrer">↗ Open task attachment</a>}
      </section>
      <section className="panel summary-panel">
        <div><h2>AI task summary</h2><p>{task.summary || "Get a short, plain-language summary of this task."}</p></div>
        <button className="button secondary-button" onClick={createSummary} disabled={summaryBusy}>{summaryBusy ? "Writing..." : task.summary ? "Refresh summary" : "Generate summary"}</button>
      </section>
    </>
  );
}

function UsersPage() {
  const [users, setUsers] = useState([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [userTasks, setUserTasks] = useState({});

  useEffect(() => {
    api.get("/users").then((response) => setUsers(response.data.users))
      .catch((requestError) => setError(getErrorMessage(requestError)));
  }, []);

  async function updateUser(member, updates) {
    setError("");
    setNotice("");
    try {
      const response = await api.patch(`/users/${member._id}`, updates);
      setUsers((current) => current.map((item) => item._id === member._id ? response.data.user : item));
      setNotice(`${member.name}'s account was updated.`);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    }
  }

  async function showTasks(member) {
    try {
      const response = await api.get(`/tasks?search=`);
      setUserTasks((current) => ({ ...current, [member._id]: response.data.tasks.filter((task) => task.assignedTo?._id === member._id) }));
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    }
  }

  return (
    <>
      <PageHeading eyebrow="ADMIN TOOLS" title="Team members" description="Manage workspace access and task assignments." />
      {error && <p className="message error-message">{error}</p>}{notice && <p className="message success-message">{notice}</p>}
      <section className="panel member-panel">
        <div className="section-title"><div><h2>People in your workspace</h2><p>New registrations join as members.</p></div><span className="member-count">{users.length} people</span></div>
        {users.map((member) => (
          <article className="member-row" key={member._id}>
            <span className="user-avatar">{member.name[0].toUpperCase()}</span>
            <div className="member-info"><strong>{member.name}</strong><span>{member.email}</span></div>
            <span className={member.active ? "account-active" : "account-inactive"}>{member.active ? "Active" : "Inactive"}</span>
            <select aria-label={`Role for ${member.name}`} value={member.role} onChange={(event) => updateUser(member, { role: event.target.value })}><option value="admin">Admin</option><option value="member">Member</option></select>
            <button className="text-action" onClick={() => updateUser(member, { active: !member.active })}>{member.active ? "Deactivate" : "Activate"}</button>
            <button className="text-action" onClick={() => showTasks(member)}>Assigned tasks</button>
            {userTasks[member._id] && <div className="member-task-list">{userTasks[member._id].length ? userTasks[member._id].map((task) => <Link key={task._id} to={`/tasks/${task._id}`}>{task.title}</Link>) : <span>No assigned tasks.</span>}</div>}
          </article>
        ))}
      </section>
    </>
  );
}

function NotificationsPage({ onRead }) {
  const [notifications, setNotifications] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/notifications")
      .then((response) => {
        setNotifications(response.data.notifications);
        return api.patch("/notifications/read");
      })
      .then(() => {
        setNotifications((current) => current.map((item) => ({ ...item, read: true })));
        onRead();
      })
      .catch((requestError) => setError(getErrorMessage(requestError)));
  }, [onRead]);

  return (
    <>
      <PageHeading eyebrow="UPDATES" title="Notifications" description="Important changes and task assignments for you." />
      {error && <p className="message error-message">{error}</p>}
      <section className="panel notification-panel">
        {notifications.length === 0 ? <EmptyState text="You are all caught up. New updates will appear here." /> : notifications.map((item) => (
          <article className="notification-row" key={item._id}><div><p>{item.message}</p>{item.taskId && <Link to={`/tasks/${item.taskId._id}`}>View task: {item.taskId.title}</Link>}<time>{formatDate(item.createdAt)}</time></div><span className={item.read ? "read-dot read" : "read-dot"} /></article>
        ))}
      </section>
    </>
  );
}

function ChatPage({ user, socket, onlineUsers }) {
  const [team, setTeam] = useState([]);
  const [partnerId, setPartnerId] = useState("");
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/team").then((response) => {
      const otherMembers = response.data.users.filter((member) => member._id !== user.id);
      setTeam(otherMembers);
      if (otherMembers.length) setPartnerId((current) => current || otherMembers[0]._id);
    }).catch((requestError) => setError(getErrorMessage(requestError)));
  }, [user.id]);

  useEffect(() => {
    if (!partnerId) return;
    api.get(`/messages/${partnerId}`)
      .then((response) => setMessages(response.data.messages))
      .catch((requestError) => setError(getErrorMessage(requestError)));
  }, [partnerId]);

  useEffect(() => {
    if (!socket) return undefined;
    function receiveMessage(message) {
      if (message.from === partnerId || message.to === partnerId) {
        setMessages((current) => current.some((item) => item._id === message.id) ? current : [...current, { ...message, _id: message.id }]);
      }
    }
    socket.on("private-message", receiveMessage);
    return () => socket.off("private-message", receiveMessage);
  }, [socket, partnerId]);

  function sendMessage(event) {
    event.preventDefault();
    if (!text.trim() || !partnerId || !socket) return;
    setError("");
    socket.emit("private-message", { toUserId: partnerId, text }, (result) => {
      if (result?.error) setError(result.error);
    });
    setText("");
  }

  const partner = team.find((member) => member._id === partnerId);
  return (
    <>
      <PageHeading eyebrow="WORK TOGETHER" title="Team chat" description="Send a private message to a workspace member." />
      {error && <p className="message error-message">{error}</p>}
      <section className="panel chat-panel">
        <aside className="chat-people"><h2>People</h2>{team.length === 0 ? <p className="muted">Invite teammates by sharing the registration link.</p> : team.map((member) => <button className={member._id === partnerId ? "chat-person selected" : "chat-person"} key={member._id} onClick={() => { setPartnerId(member._id); setMessages([]); }}><span className="mini-avatar">{member.name[0].toUpperCase()}</span><span>{member.name}<small>{onlineUsers.includes(member._id) ? "Online" : "Offline"}</small></span><i className={onlineUsers.includes(member._id) ? "person-online" : ""} /></button>)}</aside>
        <div className="chat-conversation">
          {partner ? <>
            <div className="chat-header"><span className="user-avatar">{partner.name[0].toUpperCase()}</span><div><strong>{partner.name}</strong><span>{onlineUsers.includes(partnerId) ? "Online now" : "Offline"}</span></div></div>
            <div className="chat-messages">{messages.map((message) => <div className={String(message.from) === user.id ? "chat-bubble own-message" : "chat-bubble"} key={message._id || message.id}><p>{message.text}</p><time>{new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time></div>)}</div>
            <form className="chat-compose" onSubmit={sendMessage}><input aria-label="Write a message" value={text} onChange={(event) => setText(event.target.value)} placeholder="Write a message..." maxLength="2000" /><button className="button primary-button" disabled={!socket || !text.trim()}>Send <span>→</span></button></form>
          </> : <div className="chat-empty"><span>◌</span><h2>Chat with your team</h2><p>Once another member joins the workspace, you can message them here.</p></div>}
        </div>
      </section>
    </>
  );
}

function ProfilePage({ user }) {
  return (
    <>
      <PageHeading eyebrow="YOUR ACCOUNT" title="My profile" description="Your PulseWorks account details." />
      <section className="panel profile-panel"><span className="profile-avatar">{user.name[0].toUpperCase()}</span><div><h2>{user.name}</h2><p>{user.email}</p><span className="role-tag">{user.role}</span><p className="muted">Your account is {user.active ? "active" : "inactive"}.</p></div></section>
    </>
  );
}

function SettingsPage({ user }) {
  return (
    <>
      <PageHeading eyebrow="PREFERENCES" title="Settings" description="A few useful details about your workspace." />
      <section className="panel settings-panel"><h2>Workspace settings</h2><p>PulseWorks keeps task updates and team messages in one place.</p><div className="setting-row"><div><strong>Your account role</strong><span>Roles decide which team actions you can use.</span></div><span className="role-tag">{user.role}</span></div><div className="setting-row"><div><strong>Account status</strong><span>Contact an admin if you need help with account access.</span></div><span className="account-active">Active</span></div><p className="small-note">More settings can be added as your team grows.</p></section>
    </>
  );
}

function formatDate(value) {
  if (!value) return "No date";
  return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function statusClass(status) {
  return status.toLowerCase().replace(" ", "-");
}

export default App;
