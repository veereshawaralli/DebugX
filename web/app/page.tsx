'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  LayoutDashboard, Bug, History, GitPullRequest, BookOpen, SlidersHorizontal, Search,
  Play, Pause, ChevronDown, Check, AlertTriangle, LogOut, ArrowLeft, X,
  Eye, EyeOff, Plus, Sun, Moon, FolderGit2, Info, SkipBack, SkipForward, ExternalLink,
  type LucideIcon,
} from 'lucide-react';
import {
  Badge, Card, CopyButton, Diff, Empty, Logo, Pointer, SampleRepair, Source, Stepper, Timeline, Trace,
  duration, eventTitle, groupOf, modeLabel, shortId, stages, statusLabel, when,
  type Citation, type Group, type Run, type RunEvent,
} from './ui';

const shortNav: Record<string, string> = { 'PR review': 'Review' };
const nav: { name: string; icon: LucideIcon; title: string; text: string }[] = [
  { name: 'Overview', icon: LayoutDashboard, title: 'Overview', text: 'Failures, verified fixes and repairs waiting on you' },
  { name: 'Incidents', icon: Bug, title: 'Incidents', text: 'Every failure submitted to this workspace' },
  { name: 'Replay', icon: History, title: 'Replay', text: 'Walk through a repair one step at a time' },
  { name: 'PR review', icon: GitPullRequest, title: 'PR review', text: 'Review verified fixes before they become draft pull requests' },
  { name: 'Knowledge', icon: BookOpen, title: 'Knowledge', text: 'Search the code DebugX uses as evidence' },
  { name: 'Settings', icon: SlidersHorizontal, title: 'Settings', text: 'Set limits for new repairs and check your setup' },
];

const filters: { key: Group | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'ready', label: 'Ready for review' },
  { key: 'attention', label: 'Needs attention' },
  { key: 'active', label: 'In progress' },
  { key: 'published', label: 'Published' },
];

const limits: Record<string, { label: string; text: string; min: number; max: number; step?: number; unit: string }> = {
  dollar_budget: { label: 'Budget per repair', text: 'The most DebugX may reserve for AI calls on one incident', min: 0.01, max: 100, step: 0.01, unit: 'USD' },
  max_attempts: { label: 'Repair attempts', text: 'How many times to try a fix before handing it back to you', min: 1, max: 3, unit: 'tries' },
  max_files: { label: 'Files per patch', text: 'The most files a single fix may change', min: 1, max: 5, unit: 'files' },
  timeout_seconds: { label: 'Sandbox timeout', text: 'How long each verification run may take', min: 5, max: 120, unit: 'sec' },
  max_model_calls: { label: 'AI calls', text: 'The most model requests allowed in one repair', min: 1, max: 6, unit: 'calls' },
  max_output_tokens: { label: 'AI response length', text: 'Upper limit on each model response', min: 128, max: 4000, unit: 'tokens' },
  max_steps: { label: 'Workflow steps', text: 'The most recorded steps in one repair', min: 1, max: 30, unit: 'steps' },
  max_input_chars: { label: 'Input size', text: 'Combined size of the log and code sent for diagnosis', min: 1000, max: 100000, unit: 'chars' },
};

async function api(path: string, method = 'GET', body?: unknown) {
  const response = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Debugx-Intent': 'dashboard' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({ detail: response.statusText }));
    throw Error(typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail));
  }
  return response.json();
}

const ROW = 64;

function IncidentList({ rows, open }: { rows: Run[]; open: (id: string) => void }) {
  const parent = useRef<HTMLDivElement>(null);
  const virtual = useVirtualizer({ count: rows.length, getScrollElement: () => parent.current, estimateSize: () => ROW, overscan: 8 });
  return (
    <div className="list-scroll" ref={parent} style={{ maxHeight: ROW * 8 }}>
      <div style={{ height: virtual.getTotalSize(), position: 'relative' }}>
        {virtual.getVirtualItems().map(item => {
          const r = rows[item.index];
          return (
            <button key={r.id} className="incident-row" style={{ height: ROW, transform: `translateY(${item.start}px)` }} onClick={() => open(r.id)}>
              <span className="row-id mono">{shortId(r.id)}</span>
              <span className="row-text">
                <strong>{r.summary}</strong>
                <small>{modeLabel(r.mode)} · {when(r.created_at)}</small>
              </span>
              <Badge value={r.status} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [playing, setPlaying] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [token, setToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [tab, setTab] = useState('Overview');
  const [runs, setRuns] = useState<Run[]>([]);
  const [selected, setSelected] = useState('');
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [mode, setMode] = useState('demo');
  const [health, setHealth] = useState<Record<string, unknown>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('');
  const [group, setGroup] = useState<Group | 'all'>('all');
  const [query, setQuery] = useState('average');
  const [citations, setCitations] = useState<Citation[]>([]);
  const [searched, setSearched] = useState(false);
  const [loadedRun, setLoadedRun] = useState('');
  const [settings, setSettings] = useState<Record<string, number>>({});
  const [replay, setReplay] = useState(999);
  const [palette, setPalette] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [compose, setCompose] = useState(false);
  const [log, setLog] = useState('ZeroDivisionError: division by zero in average');
  const [confirmed, setConfirmed] = useState(false);
  const [dark, setDark] = useState(true);
  const [more, setMore] = useState(true);
  const [recent, setRecent] = useState<{ id: string; events: RunEvent[] }>({ id: '', events: [] });

  useEffect(() => { setDark(document.documentElement.dataset.theme === 'dark'); }, []);
  const toggleTheme = () => {
    const next = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('debugx-theme', next); } catch { /* storage unavailable */ }
    setDark(!dark);
  };

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  const total = events.at(-1)?.seq || 0;
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setReplay(n => Math.min(n + 1, total)), 1100);
    return () => clearInterval(timer);
  }, [playing, total]);
  useEffect(() => { if (playing && replay >= total) setPlaying(false); }, [playing, replay, total]);

  useEffect(() => {
    if (!palette && !compose) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector('[role="dialog"]');
    const focusable = () =>
      Array.from(dialog?.querySelectorAll<HTMLElement>('button:not(:disabled),input,textarea,[tabindex="0"]') || []);
    (dialog?.querySelector<HTMLElement>('textarea,input') || focusable()[0])?.focus();
    const trap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const nodes = focusable();
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', trap);
    return () => { document.removeEventListener('keydown', trap); previous?.focus(); };
  }, [palette, compose]);

  const notify = (e: unknown) => setError(e instanceof Error ? e.message : String(e));

  const refresh = useCallback(async () => {
    try {
      const [r, h] = await Promise.all([api('/runs'), api('/health')]);
      setRuns(old => [...r, ...old.filter(item => !r.some((n: Run) => n.id === item.id))]);
      setHealth(h);
      setAuthorized(true);
    } catch (e) {
      if ((e as Error).message === 'Sign in required') setAuthorized(false);
      else notify(e);
    }
  }, []);

  useEffect(() => { refresh(); const id = setInterval(refresh, 3000); return () => clearInterval(id); }, [refresh]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); setCompose(false); setPaletteQuery(''); setPalette(p => !p); }
      if (e.key === 'Escape') { setPalette(false); setCompose(false); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  useEffect(() => {
    if (!selected || !authorized) return;
    let stopped = false;
    let socket: WebSocket;
    let timer: ReturnType<typeof setTimeout>;
    let cursor = 0;
    setEvents([]);
    setLoadedRun('');
    setReplay(999);
    setPlaying(false);
    setConfirmed(false);
    const connect = () => {
      socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/runs/${selected}/stream?after=${cursor}`);
      socket.onmessage = e => {
        const data = JSON.parse(e.data);
        if (data.heartbeat) return;
        cursor = Math.max(cursor, data.seq);
        setEvents(old => old.some(v => v.seq === data.seq) ? old : [...old, data].sort((a, b) => a.seq - b.seq));
      };
      socket.onclose = () => { if (!stopped) timer = setTimeout(connect, 1500); };
    };
    api('/runs/' + selected).then(d => {
      if (stopped) return;
      setMode(d.mode);
      const loaded: RunEvent[] = d.events || [];
      setEvents(old => [...loaded, ...old.filter(e => !loaded.some(l => l.seq === e.seq))].sort((a, b) => a.seq - b.seq));
    }).catch(notify).finally(() => { if (!stopped) setLoadedRun(selected); });
    connect();
    return () => { stopped = true; clearTimeout(timer); socket?.close(); };
  }, [selected, authorized]);

  const recentId = runs[0]?.id || '';
  const recentSteps = runs[0]?.steps || 0;
  useEffect(() => {
    if (tab !== 'Overview' || !recentId) return;
    let stopped = false;
    api('/runs/' + recentId).then(d => { if (!stopped) setRecent({ id: recentId, events: d.events || [] }); }).catch(() => {});
    return () => { stopped = true; };
  }, [tab, recentId, recentSteps]);

  useEffect(() => {
    if (tab === 'Settings') api('/settings').then(setSettings).catch(notify);
    if (tab === 'Knowledge') api('/knowledge?q=' + encodeURIComponent(query)).then(d => setCitations(d.results)).catch(notify).finally(() => setSearched(true));
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  async function action(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    try { await fn(); } catch (e) { notify(e); } finally { setBusy(false); }
  }

  const open = (id: string, destination = 'Incident') => { setSelected(id); setTab(destination); document.documentElement.scrollTop = 0; };
  const go = (name: string) => {
    setTab(name);
    setPlaying(false);
    if (name === 'Replay' && !selected && runs[0]) setSelected(runs[0].id);
  };
  const showGroup = (g: Group | 'all') => { setGroup(g); setFilter(''); setTab('Incidents'); };
  const demo = () => action(async () => { const r = await api('/demo', 'POST'); await refresh(); open(r.id); });
  const signOut = () => action(async () => { await api('/logout', 'POST'); setAuthorized(false); setSelected(''); setRuns([]); setTab('Overview'); });
  const openPalette = () => { setPaletteQuery(''); setPalette(true); };

  const themeButton = (
    <button type="button" className="icon-btn" onClick={toggleTheme} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}>
      {dark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
    </button>
  );

  /* ───────── Sign in ───────── */
  if (!authorized) {
    return (
      <main className="login">
        <header className="login-top">
          <div className="brand"><Logo />DebugX</div>
          {themeButton}
        </header>
        <div className="login-body">
        <div className="login-card">
            <h1>Turn a failing Python test into a verified patch</h1>
            <p className="login-sub">DebugX finds the cause, writes a fix and proves it in a sandbox. You decide what ships.</p>
            <form onSubmit={e => {
              e.preventDefault();
              action(async () => { await api('/login', 'POST', { token: token.trim() }); setToken(''); await refresh(); });
            }}>
              <label htmlFor="access">Installation access token</label>
              <div className="field-icon">
                <input id="access" type={showToken ? 'text' : 'password'} autoComplete="current-password" aria-describedby="access-help"
                  value={token} onChange={e => setToken(e.target.value)} placeholder="Paste token" required />
                <button type="button" className="icon-btn" aria-label={showToken ? 'Hide token' : 'Show token'} onClick={() => setShowToken(v => !v)}>
                  {showToken ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                </button>
              </div>
              <p id="access-help" className="help">Use the <code>DEBUGX_ADMIN_TOKEN</code> set for this installation. On a local setup it is saved in <code>.debugx/admin-token</code>.</p>
              {error && <p role="alert" className="error"><AlertTriangle size={16} aria-hidden="true" />{error}</p>}
              <button className="primary large" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
            </form>
        </div>
        <div className="login-visual">
          <SampleRepair />
          <ol className="login-steps">{stages.map((s, i) => <li key={s.role}><span>{i + 1}</span>{s.step}</li>)}</ol>
        </div>
        </div>
      </main>
    );
  }

  /* ───────── Derived ───────── */
  const visible = tab === 'Replay' ? events.filter(e => e.seq <= replay) : events;
  const last = visible.at(-1);
  const latest = (kind: string) => [...visible].reverse().find(e => e.kind === kind);
  const proposal = latest('proposal');
  const diagnosis = latest('diagnosis');
  const checked = latest('verification');
  const verification = checked && (!proposal || checked.seq > proposal.seq || latest('escalated')) ? checked : undefined;
  const report = latest('report');
  const escalation = latest('escalated');
  const pr = latest('pull_request');
  const current = runs.find(r => r.id === selected);
  const tally = (g: Group) => runs.filter(r => groupOf(r.status) === g).length;
  const ready = tally('ready'), attention = tally('attention'), active = tally('active'), published = tally('published');
  const cost = runs.reduce((n, r) => n + r.reserved_usd, 0);
  const repo = String(health.repository || 'repository');
  const workerUp = Number(health.workers) > 0;
  const setup = [
    { ok: workerUp, name: 'Background worker', on: 'Running and ready for jobs', off: 'Start it with python -m debugx.worker' },
    { ok: !!health.docker, name: 'Docker sandbox', on: 'Sandbox image is available', off: 'Needed to verify real fixes' },
    { ok: !!health.model_configured, name: 'AI model', on: 'Credentials are configured', off: 'Add an API key to fix your own code' },
  ];
  const setupDone = setup.filter(s => s.ok).length;
  const page = nav.find(n => n.name === tab);
  const filtered = runs.filter(r => (group === 'all' || groupOf(r.status) === group) &&
    (r.summary + ' ' + r.id + ' ' + shortId(r.id) + ' ' + statusLabel(r.status)).toLowerCase().includes(filter.toLowerCase()));
  const isDetail = tab === 'Incident' || tab === 'Replay' || tab === 'PR review';
  const shownMode = loadedRun === selected ? mode : current?.mode || mode;
  const canApprove = loadedRun === selected && mode !== 'simulation' && !!report && !pr;
  const checks = Object.entries((verification?.payload.checks || {}) as Record<string, boolean>);
  const evidence = ([...visible].reverse().find(e => e.kind === 'diagnosis' && ((e.payload.evidence || []) as Citation[]).length)?.payload.evidence || []) as Citation[];
  const edits = (proposal?.payload.edits || []) as { path: string; rationale: string }[];
  const confidence = diagnosis ? Math.round(Number(diagnosis.payload.confidence) * 100) : 0;
  const position = Math.min(replay, total);
  const seek = (n: number) => { setPlaying(false); setReplay(Math.max(0, Math.min(total, n))); };

  const paletteItems = [
    ...nav.map(n => ({ key: n.name, label: n.name, hint: 'Page', icon: n.icon, run: () => go(n.name) })),
    { key: 'new', label: 'Create incident', hint: 'Action', icon: Plus, run: () => setCompose(true) },
    { key: 'demo', label: 'Run the demo', hint: 'Action', icon: Play, run: () => { demo(); } },
    ...runs.slice(0, 50).map(r => ({ key: r.id, label: r.summary, hint: shortId(r.id), icon: Bug, run: () => open(r.id) })),
  ].filter((i, idx) => paletteQuery ? (i.label + ' ' + i.hint).toLowerCase().includes(paletteQuery.toLowerCase()) : idx < 11).slice(0, 12);

  const setupList = (
    <ul className="setup">
      {setup.map(s => (
        <li key={s.name} className={s.ok ? 'ok' : ''}>
          <span className="setup-mark" role="img" aria-label={s.ok ? 'Ready' : 'Not set up'}>{s.ok ? <Check size={16} /> : <i />}</span>
          <span><strong>{s.name}</strong><small>{s.ok ? s.on : s.off}</small></span>
        </li>
      ))}
    </ul>
  );

  const pipelineCard = (
    <Card title="How a repair works" aside={<span className="tag">The supervisor enforces your limits</span>}>
      <ol className="pipeline">
        {stages.map((s, i) => (
          <li key={s.role}>
            <span className="gutter" aria-hidden="true">{i + 1}</span>
            <div>
              <strong>{s.step}</strong>
              <small>{s.name}</small>
              <p>{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );

  const diagnosisCard = (
    <Card title="Diagnosis" aside={diagnosis && <span className="tag mono">{confidence}% confidence</span>}>
      <div className="card-body">
        <p className={diagnosis ? 'lead' : 'muted'}>{String(diagnosis?.payload.hypothesis || 'The likely cause appears here after diagnosis')}</p>
        {evidence.map((e, i) => (
          <details key={i} className="evidence">
            <summary><ChevronDown size={16} className="chev" aria-hidden="true" /><span className="mono">{e.path}:{e.start_line}–{e.end_line}</span></summary>
            <Source text={e.text} start={e.start_line} />
          </details>
        ))}
      </div>
    </Card>
  );

  const patchCard = (
    <Card title="Proposed patch" aside={proposal?.payload.diff ? <CopyButton text={String(proposal.payload.diff)} label="Copy patch" /> : undefined}>
      {proposal ? (
        <>
          <p className="card-body lead">{String(proposal.payload.summary || '')}</p>
          <Diff diff={String(proposal.payload.diff || '')} />
          {edits.length > 0 && (
            <ul className="card-body rationale">
              {edits.map((edit, i) => <li key={i}><span className="mono">{edit.path}</span>{edit.rationale}</li>)}
            </ul>
          )}
        </>
      ) : <p className="card-body muted">No patch proposed yet</p>}
    </Card>
  );

  const checksCard = verification && (
    <Card title="Verification" aside={<span className={'badge ' + (verification.payload.passed ? 'good' : 'bad')}><i aria-hidden="true" />{verification.payload.passed ? 'Passed' : 'Failed'}</span>}>
      <div className="card-body">
        {checks.length > 0 && (
          <ul className="checks">
            {checks.map(([name, ok]) => (
              <li key={name} className={ok ? 'good' : 'bad'}>
                <i aria-hidden="true" />
                <span>{name}</span><small>{ok ? 'Passed' : 'Failed'}</small>
              </li>
            ))}
          </ul>
        )}
        {verification.payload.output ? (
          <details className="evidence"><summary><ChevronDown size={16} className="chev" aria-hidden="true" />View sandbox output</summary><pre>{String(verification.payload.output)}</pre></details>
        ) : null}
      </div>
    </Card>
  );

  const reviewCard = (
    <Card title="Review & draft PR" className="review">
      <div className="card-body">
        {report?.payload.title ? <p className="pr-title mono">{String(report.payload.title)}</p> : null}
        {pr ? (
          <a className="btn primary" href={String(pr.payload.url)} target="_blank" rel="noreferrer">Open draft pull request<ExternalLink size={16} aria-hidden="true" /></a>
        ) : (
          <>
            <p className="muted">
              {mode === 'simulation' ? 'This is a simulation, so publishing is turned off. A real repair can be approved here.'
                : !report ? 'You can approve this incident once a fix has passed verification'
                : 'Check the patch and test results. Approving opens a draft pull request on GitHub. Nothing is merged automatically.'}
            </p>
            <label className="checkbox">
              <input type="checkbox" checked={confirmed} disabled={!canApprove} onChange={e => setConfirmed(e.target.checked)} />
              I reviewed this patch and its checks
            </label>
            <button className="primary" disabled={!confirmed || !canApprove || busy}
              onClick={() => action(async () => {
                await api('/runs/' + selected + '/approve', 'POST', { confirmed: true });
                await api('/runs/' + selected + '/publish', 'POST');
                setNotice('Draft pull request created');
                await refresh();
              })}>
              Approve & create draft PR
            </button>
          </>
        )}
      </div>
    </Card>
  );

  const reviewQueue = runs.filter(r => groupOf(r.status) === 'ready');

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><Logo /><span>DebugX</span></div>
        <div className="workspace">
          <FolderGit2 size={16} aria-hidden="true" />
          <span title="Connected repository">{repo}</span>
        </div>
        <nav aria-label="Main">
          {nav.map(({ name, icon: Icon }) => {
            const on = tab === name || (name === 'Incidents' && tab === 'Incident');
            const n = name === 'Incidents' ? runs.length : name === 'PR review' ? ready : 0;
            return (
              <button key={name} className={on ? 'selected' : ''} aria-current={on ? 'page' : undefined} aria-label={name} title={name} onClick={() => go(name)}>
                {on && <Pointer />}<Icon size={16} aria-hidden="true" /><span className="nav-text">{name}</span>
                <span className="nav-short" aria-hidden="true">{shortNav[name] || name}</span>
                {n > 0 && <span className="nav-count" aria-hidden="true">{n}</span>}
              </button>
            );
          })}
        </nav>
        <div className="sidebar-foot">
          <div className="status-line"><i className={'dot ' + (workerUp ? 'on' : '')} aria-hidden="true" />{workerUp ? 'Worker online' : 'Worker offline'}<span>v{String(health.version || '')}</span></div>
          <button onClick={signOut} aria-label="Sign out" title="Sign out"><LogOut size={16} aria-hidden="true" /><span className="nav-text">Sign out</span></button>
        </div>
      </aside>

      <div className="content">
        <header className="topbar">
          <div className="brand mobile-brand"><Logo /><span>DebugX</span></div>
          <button className="search-trigger" onClick={openPalette} aria-label="Quick navigation">
            <Search size={16} aria-hidden="true" /><span>Search</span><kbd>Ctrl K</kbd>
          </button>
          <div className="topbar-right">
            <button className={'setup-pill ' + (setupDone === 3 ? 'ok' : '')} onClick={() => go('Settings')}>
              <i aria-hidden="true" />{setupDone === 3 ? 'Ready for repairs' : `Setup ${setupDone}/3`}
            </button>
            {themeButton}
            <button className={(tab === 'Overview' && !runs.length ? '' : 'primary ') + 'new-btn'} aria-label="New incident" onClick={() => setCompose(true)}><Plus size={16} aria-hidden="true" /><span>New incident</span></button>
          </div>
        </header>

        <main>
          {page && (
            <div className="page-head">
              <div><h1>{page.title}</h1><p className="muted">{page.text}</p></div>
              {tab === 'Overview' && runs.length > 0 && <button onClick={demo} disabled={busy}>Run demo</button>}
            </div>
          )}

          {error && !compose && (
            <div className="alert bad" role="alert">
              <AlertTriangle size={16} aria-hidden="true" /><span>{error}</span>
              <button className="icon-btn" aria-label="Dismiss error" onClick={() => setError('')}><X size={16} aria-hidden="true" /></button>
            </div>
          )}
          {notice && <div className="toast" role="status"><Check size={16} aria-hidden="true" />{notice}</div>}

          {/* Overview */}
          {tab === 'Overview' && (
            <div className="stack">
              {runs.length === 0 ? (
                <section className="hero">
                  <div>
                    <h2>Hand DebugX your first failing test</h2>
                    <p>Paste an error log to get a diagnosis, a patch and sandbox results. The demo simulates the full flow without running code.</p>
                    <div className="actions">
                      <button className="primary large" onClick={demo} disabled={busy}>Run demo</button>
                      <button className="large" onClick={() => setCompose(true)}>Submit an error</button>
                    </div>
                  </div>
                  <SampleRepair compact />
                </section>
              ) : (
                <div className="metrics">
                  {([
                    ['all', 'Total incidents', runs.length, active ? active + ' in progress' : 'None in progress'],
                    ['ready', 'Ready for review', ready, 'of ' + runs.length + ' total'],
                    ['attention', 'Needs attention', attention, 'of ' + runs.length + ' total'],
                  ] as const).map(([g, label, value, note]) => (
                    <button key={g} className={'metric ' + g + (value ? ' some' : '')} onClick={() => showGroup(g)}>
                      <span className="metric-top">{label}</span>
                      <strong>{value}</strong>
                      <small>{note}</small>
                    </button>
                  ))}
                  <div className="metric">
                    <span className="metric-top">AI spend reserved</span>
                    <strong>${cost.toFixed(2)}</strong>
                    <small>Across all incidents</small>
                  </div>
                </div>
              )}

              {!runs.length && pipelineCard}

              <div className="grid-main">
                <div className="stack">
                {recent.id === recentId && recent.events.some(e => e.duration_ms > 0) && (
                  <Card title="Latest repair" aside={<button className="ghost small" onClick={() => open(recentId)}>Open {shortId(recentId)}</button>}>
                    <Trace events={recent.events} />
                  </Card>
                )}
                <Card title="Recent incidents" aside={runs.length > 0 && <button className="ghost small" onClick={() => showGroup('all')}>View all</button>}>
                  {runs.length ? (
                    <>
                      <div className="breakdown">
                        <div className="bar" aria-hidden="true">
                          {([['ready', ready], ['published', published], ['active', active], ['attention', attention]] as const).map(([g, n]) => n > 0 && <i key={g} className={g} style={{ flex: n }} />)}
                        </div>
                        <ul>
                          {([['ready', 'Ready', ready], ['published', 'Published', published], ['active', 'In progress', active], ['attention', 'Needs attention', attention]] as const).map(([g, l, n]) => (
                            <li key={g}><i className={g} aria-hidden="true" />{l} <b>{n}</b></li>
                          ))}
                        </ul>
                      </div>
                      <IncidentList rows={runs.slice(0, 5)} open={open} />
                    </>
                  ) : <Empty title="No incidents yet" text="Submitted errors and demo runs will show up here" />}
                </Card>
                </div>
                <Card title="Setup" aside={<span className="tag">{setupDone} of 3 ready</span>}>
                  {setupList}
                </Card>
              </div>
              {runs.length > 0 && pipelineCard}
            </div>
          )}

          {/* Incidents */}
          {tab === 'Incidents' && (
            <Card>
              <div className="toolbar">
                <div className="chips" role="group" aria-label="Filter by status">
                  {filters.map(f => (
                    <button key={f.key} className={group === f.key ? 'on' : ''} aria-pressed={group === f.key} onClick={() => setGroup(f.key)}>
                      {f.label}<span>{f.key === 'all' ? runs.length : tally(f.key)}</span>
                    </button>
                  ))}
                </div>
                <div className="search">
                  <Search size={16} aria-hidden="true" />
                  <input aria-label="Filter incidents" placeholder="Search incidents" value={filter} onChange={e => setFilter(e.target.value)} />
                </div>
              </div>
              {!runs.length ? (
                <Empty title="No incidents yet" text="Submit an error log or try the demo">
                  <button onClick={demo} disabled={busy}>Run demo</button>
                </Empty>
              ) : !filtered.length ? (
                <Empty title="No matching incidents" text="Try a different search or status">
                  <button onClick={() => showGroup('all')}>Clear filters</button>
                </Empty>
              ) : <IncidentList rows={filtered} open={open} />}
              {more && runs.length >= 200 && (
                <div className="card-foot">
                  <button disabled={busy} onClick={() => action(async () => {
                    const older: Run[] = await api('/runs?limit=200&offset=' + runs.length);
                    setRuns(old => [...old, ...older.filter(row => !old.some(item => item.id === row.id))]);
                    if (older.length < 200) setMore(false);
                  })}>Load older incidents</button>
                </div>
              )}
            </Card>
          )}

          {/* Detail */}
          {isDetail && (!selected ? (
            <Card title={tab === 'PR review' && reviewQueue.length ? 'Waiting for review' : undefined}>
              {tab === 'PR review' && reviewQueue.length ? <IncidentList rows={reviewQueue} open={id => open(id, 'PR review')} /> : (
                <Empty
                  title={tab === 'Replay' ? 'Nothing to replay yet' : 'Nothing waiting for review'}
                  text={tab === 'Replay' ? 'Run the demo or submit an incident to record a repair' : 'Fixes appear here after they pass verification'}>
                  {runs.length ? <button onClick={() => showGroup('all')}>Browse incidents</button>
                    : <button onClick={demo} disabled={busy}>Run demo</button>}
                </Empty>
              )}
            </Card>
          ) : (
            <div className="stack">
              <div className="detail-head">
                <button className="ghost small back" onClick={() => tab === 'PR review' ? setSelected('') : go('Incidents')}>
                  <ArrowLeft size={16} aria-hidden="true" />{tab === 'PR review' ? 'Review queue' : 'All incidents'}
                </button>
                {tab === 'Incident' ? <h1>{current?.summary || 'Incident'}</h1> : <h2 className="detail-title">{current?.summary || 'Incident'}</h2>}
                <div className="meta">
                  <Badge value={(last?.kind === 'verification' && last.payload.passed === false ? 'retrying' : last?.kind) || (tab !== 'Replay' && current?.status) || 'queued'} />
                  <span>{modeLabel(shownMode)}</span>
                  <span className="mono">{shortId(selected)}</span>
                  {current?.created_at && <span>{when(current.created_at)}</span>}
                  {events.length > 0 && <span>{duration(visible.reduce((n, e) => n + e.duration_ms, 0))} total</span>}
                  {tab === 'Incident' && events.length > 0 && <button className="ghost small push" onClick={() => go('Replay')}><History size={16} aria-hidden="true" />Replay this run</button>}
                </div>
              </div>

              {tab === 'Replay' && (
                <Card className="player">
                  <div className="player-row">
                    <select aria-label="Choose incident" value={selected} onChange={e => setSelected(e.target.value)}>
                      {runs.map(r => <option key={r.id} value={r.id}>{shortId(r.id)} · {r.summary}</option>)}
                    </select>
                    <span className="muted" aria-live="polite">Step {position} of {total}{last ? ' · ' + eventTitle(last) : ''}</span>
                  </div>
                  <div className="player-row">
                    <button className="icon-btn" aria-label="Previous step" onClick={() => seek(position - 1)}><SkipBack size={16} aria-hidden="true" /></button>
                    <button className="primary" disabled={!total} onClick={() => {
                      if (playing) setPlaying(false);
                      else { if (position >= total) setReplay(0); setPlaying(true); }
                    }}>{playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}{playing ? 'Pause' : 'Play'}</button>
                    <button className="icon-btn" aria-label="Next step" onClick={() => seek(position + 1)}><SkipForward size={16} aria-hidden="true" /></button>
                    <input aria-label="Replay event position" type="range" min="0" max={total} value={position} onChange={e => seek(+e.target.value)} />
                  </div>
                </Card>
              )}

              <Stepper events={visible} />

              {escalation && (
                <div className="alert bad">
                  <AlertTriangle size={16} aria-hidden="true" />
                  <span><strong>DebugX stopped and needs your help.</strong> {String(escalation.payload.reason || '')}
                    {/docker/i.test(String(escalation.payload.reason || '')) && <small>Install Docker Desktop, build the debugx-sandbox:local image, and restart DebugX</small>}
                  </span>
                </div>
              )}

              {tab === 'PR review' ? (
                <div className="grid-main">
                  <div className="stack">{patchCard}{diagnosisCard}</div>
                  <div className="stack sticky">{checksCard}{reviewCard}</div>
                </div>
              ) : (
                <div className="grid-detail">
                  <Card title="Activity" aside={<span className="tag">{visible.length} steps</span>}>
                    {visible.length ? <Timeline events={visible} />
                      : loadedRun !== selected && !total ? <Empty title="Loading activity" text="Fetching the recorded steps" />
                      : <Empty title={tab === 'Replay' && total ? 'Press play to begin' : 'Waiting for the worker'} text={tab === 'Replay' && total ? 'Each step will appear here' : workerUp ? 'Steps appear here as soon as the repair starts' : 'The worker is offline. Start it with python -m debugx.worker to begin.'} />}
                  </Card>
                  <div className="stack">
                    {diagnosisCard}{patchCard}{checksCard}
                    {tab === 'Incident' && !escalation && reviewCard}
                  </div>
                </div>
              )}
            </div>
          ))}

          {/* Knowledge */}
          {tab === 'Knowledge' && (
            <div className="stack">
              <form className="big-search" onSubmit={e => {
                e.preventDefault();
                action(async () => { const d = await api('/knowledge?q=' + encodeURIComponent(query)); setCitations(d.results); });
              }}>
                <Search size={16} aria-hidden="true" />
                <input aria-label="Search repository knowledge" value={query} onChange={e => setQuery(e.target.value)} placeholder="Function or class name" />
                <button className="primary" disabled={busy}>Search</button>
              </form>
              <p className="muted" aria-live="polite">{searched ? citations.length + (citations.length === 1 ? ' result' : ' results') : 'Searching'} in <span className="mono">{repo}</span></p>
              {citations.length ? (
                <div className="grid-two">
                  {citations.map((c, i) => (
                    <Card key={c.path + c.start_line + i} title={<span className="mono">{c.path}:{c.start_line}–{c.end_line}</span>} aside={<CopyButton text={c.text} label={'Copy code from ' + c.path} />}>
                      <Source text={c.text} start={c.start_line} />
                    </Card>
                  ))}
                </div>
              ) : searched && <Card><Empty title="No matching code" text="Try the name of a function or class in your repository" /></Card>}
            </div>
          )}

          {/* Settings */}
          {tab === 'Settings' && (
            <div className="grid-main">
              <Card title="Execution guardrails">
                <form onSubmit={e => {
                  e.preventDefault();
                  action(async () => { setSettings(await api('/settings', 'PUT', settings)); setNotice('Limits saved for new incidents'); });
                }}>
                  {[...Object.keys(limits).filter(k => k in settings), ...Object.keys(settings).filter(k => !(k in limits))].map(key => {
                    const l = limits[key] || { label: key.replaceAll('_', ' '), text: '', min: 0, max: 100000, unit: '' };
                    return (
                      <div className="setting" key={key}>
                        <div>
                          <label htmlFor={'set-' + key}>{l.label}</label>
                          <p id={'help-' + key} className="help">{l.text}<span className="range">{l.min.toLocaleString('en-US')}–{l.max.toLocaleString('en-US')}</span></p>
                        </div>
                        <div className="unit-field">
                          <input id={'set-' + key} aria-describedby={'help-' + key} type="number" required min={l.min} max={l.max} step={l.step || 1}
                            value={settings[key]} onChange={e => setSettings({ ...settings, [key]: Number(e.target.value) })} />
                          <span>{l.unit}</span>
                        </div>
                      </div>
                    );
                  })}
                  <div className="card-foot end"><button className="primary" disabled={busy}>Save changes</button></div>
                </form>
              </Card>
              <Card title="Installation" className="sticky">
                <div className="card-body repo-line"><span className="muted">Repository</span><strong className="mono">{repo}</strong></div>
                {setupList}
                <p className="card-body help">The repository, AI credentials, and GitHub access are set with environment variables on the server. See docs/hosting.md in the project.</p>
                <div className="card-foot mobile-only"><button onClick={signOut}><LogOut size={16} aria-hidden="true" />Sign out</button></div>
              </Card>
            </div>
          )}
        </main>
      </div>

      {palette && (
        <div className="overlay" onClick={() => setPalette(false)}>
          <div className="dialog palette" role="dialog" aria-modal="true" aria-label="Quick navigation" onClick={e => e.stopPropagation()}>
            <div className="palette-search">
              <Search size={16} aria-hidden="true" />
              <input aria-label="Search pages and incidents" placeholder="Search" value={paletteQuery}
                onChange={e => setPaletteQuery(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && paletteItems[0]) { e.preventDefault(); setPalette(false); paletteItems[0].run(); }
                  if (e.key === 'ArrowDown') { e.preventDefault(); document.querySelector<HTMLElement>('.palette-list button')?.focus(); }
                }} />
              <kbd>Esc</kbd>
            </div>
            <div className="palette-list" onKeyDown={e => {
              const el = document.activeElement as HTMLElement | null;
              if (e.key === 'ArrowDown') { e.preventDefault(); (el?.nextElementSibling as HTMLElement | null)?.focus(); }
              if (e.key === 'ArrowUp') { e.preventDefault(); ((el?.previousElementSibling as HTMLElement | null) || document.querySelector<HTMLElement>('.palette-search input'))?.focus(); }
            }}>
              {paletteItems.map(({ key, label, hint, icon: Icon, run }) => (
                <button key={key} onClick={() => { setPalette(false); run(); }}>
                  <Icon size={16} aria-hidden="true" /><span>{label}</span><small>{hint}</small>
                </button>
              ))}
              {!paletteItems.length && <p className="card-body muted">No results for “{paletteQuery}”</p>}
            </div>
          </div>
        </div>
      )}

      {compose && (
        <div className="overlay">
          <div className="dialog compose" role="dialog" aria-modal="true" aria-labelledby="new-title">
            <form onSubmit={e => {
              e.preventDefault();
              action(async () => {
                const r = await api('/runs', 'POST', { log, mode: health.model_configured ? 'hosted' : 'demo' });
                setCompose(false);
                await refresh();
                open(r.id);
              });
            }}>
              <div className="card-head">
                <h2 id="new-title">Submit an incident</h2>
                <button type="button" className="icon-btn" aria-label="Close" onClick={() => { setCompose(false); setError(''); }}><X size={16} aria-hidden="true" /></button>
              </div>
              <div className="card-body stack tight">
                {setupDone < 3 && (
                  <div className="alert warn">
                    <Info size={16} aria-hidden="true" />
                    <span>
                      {!workerUp ? 'The worker is offline, so this incident will wait in the queue. ' : ''}
                      {!health.docker ? 'The Docker sandbox is not available, so this run will stop at verification. ' : ''}
                      {!health.model_configured ? 'Without an AI key, only the sample error below is supported.' : ''}
                    </span>
                  </div>
                )}
                {error && <p role="alert" className="error"><AlertTriangle size={16} aria-hidden="true" />{error}</p>}
                <div>
                  <label htmlFor="failure">Failure log / stack trace</label>
                  <textarea id="failure" value={log} onChange={e => setLog(e.target.value)} maxLength={24000} required spellCheck={false} />
                  <p className="help split"><span>Remove passwords and secrets first</span><span>{log.length.toLocaleString()} / 24,000</span></p>
                </div>
              </div>
              <div className="card-foot end">
                <button type="button" onClick={() => { setCompose(false); setError(''); }}>Cancel</button>
                <button className="primary" disabled={busy}>Queue diagnosis</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
