
const { useEffect, useMemo, useState } = React;

const CATEGORY_OPTIONS = ["billing", "technical", "account", "shipping", "general"];
const RESPONSE_OPTIONS = [
  "apology_ack",
  "refund_processed",
  "replace_item",
  "shipping_update",
  "password_reset_link",
  "verify_identity",
  "troubleshoot_steps",
  "outage_acknowledged",
  "policy_explanation",
  "unsupported_reply",
];
const ESCALATION_OPTIONS = ["tier2", "tier3"];

function Cube() {
    return (
        <svg className="svg-cube" width="220" height="220" viewBox="0 0 100 100">
            <polygon points="50,5 95,28 50,50 5,28" fill="#6b8fff" />
            <polygon points="5,28 50,50 50,95 5,72" fill="#3a50d9" />
            <polygon points="95,28 50,50 50,95 95,72" fill="#2a3fc0" />
        </svg>
    );
}

function Capsule() {
    return (
        <svg className="svg-capsule" width="130" height="130" viewBox="0 0 60 96">
            <rect x="10" y="10" width="40" height="76" rx="20" ry="20" fill="#1a1a1a" />
        </svg>
    );
}

function Flower() {
    return (
        <svg className="svg-flower" width="120" height="120" viewBox="0 0 80 80">
            <ellipse cx="40" cy="22" rx="12" ry="18" fill="#c0c8d8" opacity="0.8" />
            <ellipse cx="58" cy="40" rx="18" ry="12" fill="#c0c8d8" opacity="0.8" />
            <ellipse cx="40" cy="58" rx="12" ry="18" fill="#c0c8d8" opacity="0.8" />
            <ellipse cx="22" cy="40" rx="18" ry="12" fill="#c0c8d8" opacity="0.8" />
            <circle cx="40" cy="40" r="10" fill="#b0b8cc" />
        </svg>
    );
}

const api = {
  async get(path) {
    const response = await fetch(path);
    if (!response.ok) throw new Error(await response.text());
    return response.json();
  },
  async post(path, payload = {}) {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error(await response.text());
    return response.json();
  },
};

function App() {
  const [email, setEmail] = useState("example@gmail.com");
  const [password, setPassword] = useState("1234");
  const [auth, setAuth] = useState(null);
  const [authError, setAuthError] = useState("");

  const [tasks, setTasks] = useState([]);
  const [selectedTask, setSelectedTask] = useState("easy");
  const [kbArticles, setKbArticles] = useState([]);

  const [observation, setObservation] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [activeTicketId, setActiveTicketId] = useState(null);
  const [ticketDetail, setTicketDetail] = useState(null);

  const [category, setCategory] = useState("billing");
  const [kbArticle, setKbArticle] = useState("KB-BILL-REFUND");
  const [responseCode, setResponseCode] = useState("apology_ack");
  const [responseText, setResponseText] = useState("Manual agent reply from operations center");
  const [escalationTarget, setEscalationTarget] = useState("tier2");

  const [events, setEvents] = useState([]);
  const [grader, setGrader] = useState(null);
  const [baseline, setBaseline] = useState(null);
  const [busy, setBusy] = useState(false);

  const isDone = useMemo(() => Boolean(grader), [grader]);

  function addEvent(message) {
    const timestamp = new Date().toLocaleTimeString();
    setEvents((prev) => [`${timestamp} - ${message}`, ...prev].slice(0, 30));
  }

  async function refreshTicketData(preferredTicketId = null) {
    const ticketPayload = await api.get("/tickets");
    const rows = ticketPayload.tickets || [];
    const active = preferredTicketId || ticketPayload.active_ticket_id || rows[0]?.ticket_id || null;
    setTickets(rows);
    setActiveTicketId(active);

    if (active) {
      const details = await api.get(`/ticket/${active}`);
      setTicketDetail(details);
    } else {
      setTicketDetail(null);
    }
  }

  async function resetEpisode(taskId = selectedTask) {
    setBusy(true);
    try {
      const payload = await api.post("/reset", { task_id: taskId, seed: 42 });
      setObservation(payload.observation);
      setGrader(null);
      addEvent(`Episode reset for ${taskId.toUpperCase()} task.`);
      await refreshTicketData(payload.observation.current_ticket?.ticket_id);
    } catch (error) {
      addEvent(`Reset failed: ${error.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function sendAction(action) {
    setBusy(true);
    try {
      const payload = await api.post("/step", action);
      setObservation(payload.observation);
      addEvent(`${action.action_type} => reward ${payload.reward.toFixed(3)} | ${payload.observation.last_feedback}`);
      await refreshTicketData(payload.observation.current_ticket?.ticket_id || action.ticket_id);

      if (payload.done) {
        const finalGrade = payload.info?.grader || (await api.post("/grader", { task_id: payload.observation.task_id }));
        setGrader(finalGrade);
        addEvent(`Episode completed with grader score ${finalGrade.score.toFixed(4)}.`);
      }
    } catch (error) {
      addEvent(`Action failed: ${error.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function runBaseline() {
    setBusy(true);
    try {
      const payload = await api.post("/baseline", {});
      setBaseline(payload);
      addEvent(`Baseline finished. Average score ${payload.average_score.toFixed(4)}.`);
    } catch (error) {
      addEvent(`Baseline failed: ${error.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function bootstrapAfterLogin() {
    const [taskPayload, kbPayload] = await Promise.all([api.get("/tasks"), api.get("/knowledge-base")]);
    setTasks(taskPayload.tasks || []);
    setKbArticles(kbPayload.articles || []);

    const initialTask = taskPayload.tasks?.[0]?.task_id || "easy";
    setSelectedTask(initialTask);
    await resetEpisode(initialTask);
  }

  async function handleLogin(event) {
    event.preventDefault();
    setAuthError("");
    setBusy(true);
    try {
      const payload = await api.post("/auth/login", { email, password });
      setAuth(payload);
      addEvent(`Logged in as ${payload.user.role}.`);
      await bootstrapAfterLogin();
    } catch (error) {
      setAuthError("Login failed. Use any non-empty email/password.");
      addEvent(`Login failed: ${error.message}`);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!auth) return;
    if (!kbArticles.length) return;
    setKbArticle(kbArticles[0].article_id);
  }, [auth, kbArticles]);

  if (!auth) {
    return (
        <div className="wrapper">

            {/* Floating Shapes */}
            <div className="shape-cube"><Cube /></div>
            <div className="shape-capsule"><Capsule /></div>
            <div className="shape-flower"><Flower /></div>

            {/* Glass Card */}
            <div className="card">
                <div className="card-grid">

                    {/* Left part */}
                    <div>
                        <h1 className="title">Log In</h1>
                        <p className="subtitle">Welcome back! Please enter your details.</p>
                        <form className="fields" onSubmit={handleLogin}>
                            <input className="input-field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email Address" required />
                            <input className="input-field" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" required />
                            <a href="#" className="forgot">Forgot password?</a>
                            {authError && <p style={{ color: 'red', fontSize: '13px', margin: '0' }}>{authError}</p>}
                            <button className="btn-primary" type="submit" disabled={busy} style={{marginTop: '-6px'}}>
                                {busy ? "Submitting..." : "Submit"}
                            </button>
                        </form>
                    </div>

                    {/* Right part */}
                    <div className="right-col">
                        <p className="login-text">
                            Don't have an account? <a href="#">Sign Up</a>
                        </p>
                        <p className="or-text">Or</p>
                        <button className="btn-social" type="button">
                            <svg width="20" height="20" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.611,20.083H42V20H24v8h11.303c-1.649,4.657-6.08,8-11.303,8c-6.627,0-12-5.373-12-12c0-6.627,5.373-12,12-12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C12.955,4,4,12.955,4,24c0,11.045,8.955,20,20,20c11.045,0,20-8.955,20-20C44,22.659,43.862,21.35,43.611,20.083z"/><path fill="#FF3D00" d="M6.306,14.691l6.571,4.819C14.655,15.108,18.961,12,24,12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C16.318,4,9.656,8.337,6.306,14.691z"/><path fill="#4CAF50" d="M24,44c5.166,0,9.86-1.977,13.409-5.192l-6.19-5.238C29.211,35.091,26.715,36,24,36c-5.202,0-9.619-3.317-11.283-7.946l-6.522,5.025C9.505,39.556,16.227,44,24,44z"/><path fill="#1976D2" d="M43.611,20.083H42V20H24v8h11.303c-0.792,2.237-2.231,4.166-4.087,5.571c0.001-0.001,0.002-0.001,0.003-0.002l6.19,5.238C36.971,39.205,44,34,44,24C44,22.659,43.862,21.35,43.611,20.083z"/></svg>
                            Continue with Google
                        </button>
                        <button className="btn-social" type="button">
                            <svg width="20" height="20" fill="#1877F2" viewBox="0 0 24 24"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.469h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.469h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
                            Continue with Facebook
                        </button>
                    </div>

                </div>
            </div>

        </div>
    );
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">OpenEnv Customer Support Simulation</p>
          <h1>QuickKart Operations Center</h1>
          <p className="subtitle">
            Login to dashboard to ticket handling to grader result. Train agents on real support KPIs: response time,
            resolution speed, FCR, and CSAT.
          </p>
        </div>

        <div className="topbar-actions">
          <span className="welcome">{auth.user.name} ({auth.user.role})</span>
          <label>
            Task
            <select value={selectedTask} onChange={(e) => setSelectedTask(e.target.value)}>
              {tasks.map((task) => (
                <option key={task.task_id} value={task.task_id}>
                  {task.task_id.toUpperCase()} - {task.title}
                </option>
              ))}
            </select>
          </label>
          <button className="btn" onClick={() => resetEpisode(selectedTask)} disabled={busy}>
            Reset Episode
          </button>
          <button className="btn ghost" onClick={runBaseline} disabled={busy}>
            Run Baseline
          </button>
        </div>
      </header>

      <section className="kpi-grid">
        <article className="kpi-card">
          <h3>Average Resolution Time</h3>
          <p>{observation?.kpis?.average_resolution_time ?? "-"}</p>
        </article>
        <article className="kpi-card">
          <h3>First Response Time</h3>
          <p>{observation?.kpis?.first_response_time ?? "-"}</p>
        </article>
        <article className="kpi-card">
          <h3>FCR Rate</h3>
          <p>{observation?.kpis ? `${(observation.kpis.first_contact_resolution_rate * 100).toFixed(1)}%` : "-"}</p>
        </article>
        <article className="kpi-card">
          <h3>CSAT</h3>
          <p>{observation?.kpis?.csat ?? "-"}</p>
        </article>
        <article className="kpi-card">
          <h3>Cumulative Reward</h3>
          <p>{observation?.cumulative_reward?.toFixed(3) ?? "0.000"}</p>
        </article>
        <article className="kpi-card">
          <h3>Priority Fairness</h3>
          <p>{observation?.kpis ? `${(observation.kpis.priority_fairness * 100).toFixed(1)}%` : "-"}</p>
        </article>
        <article className="kpi-card">
          <h3>Unnecessary Escalation</h3>
          <p>{observation?.kpis ? `${(observation.kpis.unnecessary_escalation_rate * 100).toFixed(1)}%` : "-"}</p>
        </article>
        <article className="kpi-card">
          <h3>Reopen Rate</h3>
          <p>{observation?.kpis ? `${(observation.kpis.reopen_rate * 100).toFixed(1)}%` : "-"}</p>
        </article>
        <article className="kpi-card">
          <h3>Tier Queue Pressure</h3>
          <p>{observation?.kpis?.tier_queue_pressure?.toFixed(2) ?? "0.00"}</p>
        </article>
      </section>

      <section className="workspace-grid">
        <article className="panel tickets-panel">
          <h2>Ticket Dashboard</h2>
          <div className="ticket-list">
            {tickets.map((ticket) => (
              <button
                key={ticket.ticket_id}
                className={`ticket-row ${ticket.ticket_id === activeTicketId ? "active" : ""}`}
                onClick={() => sendAction({ action_type: "select_ticket", ticket_id: ticket.ticket_id })}
                disabled={busy || ticket.status === "closed"}
              >
                <div>
                  <strong>{ticket.ticket_id}</strong>
                  <p>{ticket.subject}</p>
                </div>
                <div className="ticket-meta">
                  <span className={`badge ${ticket.priority}`}>{ticket.priority}</span>
                  <span className={`badge status-${ticket.status}`}>{ticket.status}</span>
                  {ticket.reopen_count > 0 && <span className="badge reopened">reopen x{ticket.reopen_count}</span>}
                </div>
              </button>
            ))}
          </div>
        </article>

        <article className="panel conversation-panel">
          <h2>Ticket Conversation</h2>
          {!ticketDetail && <p className="muted">Select a ticket from the dashboard.</p>}
          {ticketDetail && (
            <>
              <div className="ticket-header">
                <h3>{ticketDetail.ticket_id} - {ticketDetail.subject}</h3>
                <p>
                  Customer: <strong>{ticketDetail.customer_name}</strong> | Tier: <strong>{ticketDetail.current_tier}</strong>
                </p>
                <p>
                  Category: <strong>{ticketDetail.predicted_category || "unclassified"}</strong> | KB consulted: {ticketDetail.kb_consulted.join(", ") || "none"}
                </p>
                <p>
                  Reopen Count: <strong>{ticketDetail.reopen_count || 0}</strong>
                </p>
              </div>
              <div className="conversation-feed">
                {ticketDetail.conversation.map((turn, index) => (
                  <div key={`${turn.step_index}-${index}`} className={`chat-turn ${turn.speaker}`}>
                    <span>{turn.speaker}</span>
                    <p>{turn.message}</p>
                  </div>
                ))}
              </div>
            </>
          )}
        </article>

        <article className="panel actions-panel">
          <h2>Agent Actions</h2>
          <label>
            Category
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORY_OPTIONS.map((row) => (
                <option key={row} value={row}>{row}</option>
              ))}
            </select>
          </label>
          <button
            className="btn"
            disabled={busy || !activeTicketId}
            onClick={() => sendAction({ action_type: "classify_ticket", ticket_id: activeTicketId, category })}
          >
            Classify Ticket
          </button>

          <label>
            Knowledge Base Article
            <select value={kbArticle} onChange={(e) => setKbArticle(e.target.value)}>
              {kbArticles.map((row) => (
                <option key={row.article_id} value={row.article_id}>{row.article_id} - {row.title}</option>
              ))}
            </select>
          </label>
          <button
            className="btn"
            disabled={busy || !activeTicketId}
            onClick={() => sendAction({ action_type: "consult_kb", ticket_id: activeTicketId, kb_article_id: kbArticle })}
          >
            Consult KB
          </button>

          <label>
            Response Template
            <select value={responseCode} onChange={(e) => setResponseCode(e.target.value)}>
              {RESPONSE_OPTIONS.map((row) => (
                <option key={row} value={row}>{row}</option>
              ))}
            </select>
          </label>
          <label>
            Response Text
            <textarea value={responseText} onChange={(e) => setResponseText(e.target.value)} rows={3} />
          </label>
          <button
            className="btn primary"
            disabled={busy || !activeTicketId}
            onClick={() =>
              sendAction({
                action_type: "respond",
                ticket_id: activeTicketId,
                response_code: responseCode,
                response_text: responseText,
              })
            }
          >
            Send Reply
          </button>

          <label>
            Escalate To
            <select value={escalationTarget} onChange={(e) => setEscalationTarget(e.target.value)}>
              {ESCALATION_OPTIONS.map((row) => (
                <option key={row} value={row}>{row}</option>
              ))}
            </select>
          </label>
          <button
            className="btn danger"
            disabled={busy || !activeTicketId}
            onClick={() => sendAction({ action_type: "escalate", ticket_id: activeTicketId, escalation_target: escalationTarget })}
          >
            Escalate
          </button>

          <button
            className="btn success"
            disabled={busy || !activeTicketId}
            onClick={() => sendAction({ action_type: "close_ticket", ticket_id: activeTicketId })}
          >
            Close Ticket
          </button>
        </article>
      </section>

      <section className="bottom-grid">
        <article className="panel">
          <h2>Episode Result</h2>
          {!grader && <p className="muted">Complete all tickets to get final grader score.</p>}
          {grader && (
            <div className="result-box">
              <p><strong>Task:</strong> {grader.task_id}</p>
              <p><strong>Final Score:</strong> {grader.score.toFixed(4)}</p>
              <p>{grader.summary}</p>
              <pre>{JSON.stringify(grader.metrics, null, 2)}</pre>
            </div>
          )}
          {isDone && <p className="highlight">Final result generated. You can reset and run another task.</p>}
        </article>

        <article className="panel">
          <h2>Baseline Scores</h2>
          {!baseline && <p className="muted">Run baseline to compare OpenAI-enabled policy (with heuristic fallback).</p>}
          {baseline && <pre>{JSON.stringify(baseline, null, 2)}</pre>}
          {baseline && (
            <button className="btn ghost" style={{ marginTop: '1rem' }} onClick={() => setBaseline(null)}>
              Delete Scores
            </button>
          )}
        </article>

        <article className="panel">
          <h2>Event Log</h2>
          <div className="event-log">
            {events.map((line, index) => (
              <p key={index}>{line}</p>
            ))}
          </div>
          {events.length > 0 && (
            <button className="btn ghost" style={{ marginTop: '1rem' }} onClick={() => setEvents([])}>
              Delete Logs
            </button>
          )}
        </article>
      </section>
    </main>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
