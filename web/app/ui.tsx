'use client';

import { useState, type ReactNode } from 'react';
import { Check, Copy, ChevronDown, X } from 'lucide-react';

export type RunEvent = {
  seq: number;
  agent: string;
  kind: string;
  timestamp: string;
  duration_ms: number;
  payload: Record<string, unknown>;
};
export type Run = {
  id: string;
  summary: string;
  status: string;
  steps: number;
  mode: string;
  reserved_usd: number;
  created_at: string;
};
export type Citation = { path: string; start_line: number; end_line: number; text: string };

export const stages: { role: string; step: string; name: string; text: string }[] = [
  { role: 'watcher', step: 'Detect', name: 'Watcher', text: 'Takes in the error log or failed CI check' },
  { role: 'diagnostician', step: 'Diagnose', name: 'Diagnostician', text: 'Finds the likely cause in your code' },
  { role: 'surgeon', step: 'Repair', name: 'Surgeon', text: 'Writes a small, scoped patch' },
  { role: 'verifier', step: 'Verify', name: 'Verifier', text: 'Tests the patch in an isolated sandbox' },
  { role: 'reporter', step: 'Report', name: 'Reporter', text: 'Prepares a summary for your review' },
];

export const agentInfo = (role: string) =>
  stages.find(s => s.role === role) || { role, step: 'Supervise', name: 'Supervisor', text: '' };

export const shortId = (id: string) => 'DX-' + id.slice(0, 6).toUpperCase();

export type Group = 'ready' | 'attention' | 'active' | 'published';
export function groupOf(status: string): Group {
  if (status === 'report' || status === 'approved') return 'ready';
  if (status === 'escalated') return 'attention';
  if (status === 'pull_request') return 'published';
  return 'active';
}

const statuses: Record<string, [string, string]> = {
  queued: ['Queued', 'neutral'],
  running: ['Running', 'info'],
  incident: ['Detected', 'info'],
  diagnosis: ['Diagnosed', 'info'],
  proposal: ['Patch proposed', 'info'],
  verification: ['Verifying', 'info'],
  retrying: ['Retrying', 'info'],
  reservation: ['In progress', 'info'],
  report: ['Ready for review', 'good'],
  approved: ['Approved', 'good'],
  pull_request: ['Draft PR opened', 'neutral'],
  escalated: ['Needs attention', 'bad'],
};
export const statusLabel = (s: string) => statuses[s]?.[0] || s.replaceAll('_', ' ');

export function Badge({ value }: { value: string }) {
  return <span className={'badge ' + (statuses[value]?.[1] || 'neutral')}><i aria-hidden="true" />{statusLabel(value)}</span>;
}

const modes: Record<string, string> = { simulation: 'Simulation', demo: 'Sample', hosted: 'AI model' };
export const modeLabel = (m: string) => modes[m] || m;

export function when(iso: string) {
  if (!iso) return 'Waiting';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return mins + ' min ago';
  if (mins < 1440) return Math.round(mins / 60) + ' h ago';
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export const duration = (ms: number) => (ms >= 1000 ? (ms / 1000).toFixed(1) + ' s' : ms + ' ms');

/* The execution pointer a debugger draws in the gutter beside the current line. */
export function Pointer() {
  return (
    <svg className="pointer" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
      <path d="M1 3.5h5.5V1L11 6l-4.5 5V8.5H1z" fill="currentColor" />
    </svg>
  );
}

export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path d="M2 8.5h5V4l7 8-7 8v-4.5H2z" fill="currentColor" />
      <path d="M16 5h6v3.5h-6zM18 10.25h4v3.5h-4zM16 15.5h6V19h-6z" className="logo-lines" />
    </svg>
  );
}

export function Card({ title, aside, children, className = '' }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={'card ' + className}>
      {title && <div className="card-head"><h2>{title}</h2>{aside}</div>}
      {children}
    </section>
  );
}

export function Empty({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      <p>{text}</p>
      {children && <div className="actions">{children}</div>}
    </div>
  );
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="ghost small" aria-label={done ? 'Copied' : label} onClick={async () => {
      try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); } catch { /* clipboard unavailable */ }
    }}>
      {done ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
      {done ? 'Copied' : 'Copy'}
    </button>
  );
}

const tokens = /(""".*?"""|'''.*?'''|"[^"]*"|'[^']*'|#.*$|\b(?:def|return|if|elif|else|not|and|or|for|in|while|import|from|class|raise|try|except|with|as|None|True|False|assert|lambda|yield)\b|\b\d+(?:\.\d+)?\b)/;

function Code({ text }: { text: string }) {
  return (
    <>
      {text.split(tokens).map((part, i) => {
        if (i % 2 === 0) return part;
        const kind = part[0] === '#' ? 'com' : part[0] === '"' || part[0] === "'" ? 'str' : /\d/.test(part[0]) ? 'num' : 'kw';
        return <b key={i} className={kind}>{part}</b>;
      })}
    </>
  );
}

export function Source({ text, start = 1 }: { text: string; start?: number }) {
  return (
    <div className="diff source">
      {text.replace(/\n$/, '').split('\n').map((line, i) => (
        <div key={i}><span aria-hidden="true">{start + i}</span><code><Code text={line || ' '} /></code></div>
      ))}
    </div>
  );
}

export function Diff({ diff }: { diff: string }) {
  const lines = diff.replace(/\n$/, '').split('\n');
  let before = 0, after = 0, inHunk = false;
  return (
    <div className="diff" role="region" aria-label="Proposed code changes" tabIndex={0}>
      {lines.map((line, i) => {
        const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(line);
        if (hunk) { before = +hunk[1]; after = +hunk[2]; inHunk = true; }
        if (line.startsWith('diff ') || (line.startsWith('--- ') && lines[i + 1]?.startsWith('+++ '))) inHunk = false;
        const kind = hunk || line.startsWith('@@') ? 'hunk'
          : !inHunk && /^(---|\+\+\+|diff |index )/.test(line) ? 'file'
          : line.startsWith('+') ? 'added' : line.startsWith('-') ? 'removed' : '';
        let n: number | '' = '';
        if (inHunk && kind !== 'hunk') {
          if (kind === 'removed') n = before++;
          else { n = after++; if (!kind) before++; }
        }
        const marked = kind === 'added' || kind === 'removed';
        return (
          <div key={i} className={kind}>
            <span aria-hidden="true">{n}</span>
            <code>{kind === 'file' || kind === 'hunk' ? line : marked ? <>{line[0]}<Code text={line.slice(1)} /></> : <Code text={line || ' '} />}</code>
          </div>
        );
      })}
    </div>
  );
}

export function Stepper({ events }: { events: RunEvent[] }) {
  const last = events.at(-1);
  const failed = last?.kind === 'escalated';
  const lastWork = [...events].reverse().find(e => stages.some(s => s.role === e.agent));
  const reached = lastWork ? stages.findIndex(s => s.role === lastWork.agent) : -1;
  const finished = events.some(e => e.kind === 'report');
  const verifyFailed = lastWork?.kind === 'verification' && lastWork.payload.passed === false;
  return (
    <ol className="stepper" aria-label="Repair progress">
      {stages.map((s, i) => {
        let state = i <= reached ? 'done' : 'todo';
        if (!finished && !verifyFailed && i === reached + 1) state = failed ? 'stopped' : 'current';
        if (verifyFailed && i === reached) state = 'stopped';
        if (verifyFailed && !failed && s.role === 'diagnostician') state = 'current';
        const note = { done: 'Done', todo: 'Pending', current: 'In progress', stopped: 'Stopped' }[state];
        return (
          <li key={s.role} className={state} aria-current={state === 'current' ? 'step' : undefined}>
            <strong>
              <span className="step-mark" aria-hidden="true">
                {state === 'done' ? <Check size={16} /> : state === 'stopped' ? <X size={16} /> : state === 'current' ? <Pointer /> : i + 1}
              </span>
              {s.step}
            </strong>
            <small>{note}</small>
          </li>
        );
      })}
    </ol>
  );
}

export function eventTitle(e: RunEvent) {
  const p = e.payload;
  switch (e.kind) {
    case 'incident': return 'Incident received';
    case 'diagnosis': return 'Root cause identified';
    case 'proposal': return 'Patch proposed';
    case 'verification': return p.passed ? 'Checks passed' : 'Checks failed';
    case 'report': return 'Report ready for review';
    case 'escalated': return 'Handed back to you';
    case 'approved': return 'Approved by reviewer';
    case 'pull_request': return 'Draft pull request opened';
    default: return statusLabel(e.kind);
  }
}

const toneOf = (e: RunEvent) => e.kind === 'escalated' || (e.kind === 'verification' && !e.payload.passed) ? 'bad'
  : ['report', 'approved', 'pull_request', 'verification'].includes(e.kind) ? 'good' : 'info';

/* Waterfall of recorded step durations, in the order they ran. */
export function Trace({ events }: { events: RunEvent[] }) {
  const timed = events.filter(e => e.duration_ms > 0);
  const total = timed.reduce((n, e) => n + e.duration_ms, 0);
  if (!total) return null;
  let offset = 0;
  return (
    <div className="trace">
      <ol>
        {timed.map(e => {
          const left = (offset / total) * 100;
          const width = (e.duration_ms / total) * 100;
          offset += e.duration_ms;
          return (
            <li key={e.seq} className={toneOf(e)}>
              <span className="trace-name">{eventTitle(e)}</span>
              <span className="trace-lane" aria-hidden="true"><i style={{ left: left + '%', width: width + '%' }} /></span>
              <span className="trace-time">{duration(e.duration_ms)}</span>
            </li>
          );
        })}
      </ol>
      <div className="trace-axis" aria-hidden="true">
        <span />
        <span><em>0</em><em>{duration(Math.round(total / 2))}</em><em>{duration(total)}</em></span>
        <span />
      </div>
    </div>
  );
}

export function Timeline({ events }: { events: RunEvent[] }) {
  return (
    <ol className="timeline">
      {events.map((e, i) => {
        const a = agentInfo(e.agent);
        const p = e.payload;
        const detail = String(p.reason || p.hypothesis || p.summary || p.title || '');
        return (
          <li key={e.seq} className={toneOf(e) + (i === events.length - 1 ? ' latest' : '')}>
            <span className="gutter" aria-hidden="true">{i === events.length - 1 ? <Pointer /> : e.seq}</span>
            <details>
              <summary>
                <span className="tl-main">
                  <strong>{eventTitle(e)}<i aria-hidden="true" /></strong>
                  <small>{a.name}{p.attempt ? ' · Attempt ' + String(p.attempt) : ''}{e.duration_ms ? ' · ' + duration(e.duration_ms) : ''}</small>
                  {detail && <span className="tl-detail">{detail}</span>}
                </span>
                <ChevronDown size={16} className="chev" aria-hidden="true" />
              </summary>
              <pre>{JSON.stringify(p, null, 2)}</pre>
            </details>
          </li>
        );
      })}
    </ol>
  );
}

const sample: [string, string, string][] = [
  ['1', ' ', 'def average(values: list[float]) -> float:'],
  ['2', ' ', '    """Return the mean; empty input must return 0.0."""'],
  ['3', '+', '    if not values:'],
  ['4', '+', '        return 0.0'],
  ['5', ' ', '    return sum(values) / len(values)'],
];

/* A fixed example of one repair, taken from the bundled sample repository. */
export function SampleRepair({ compact = false }: { compact?: boolean }) {
  const rows = compact ? sample.filter(r => r[0] !== '2').map((r, i) => [String(i + 1), r[1], r[2].replace(': list[float]) -> float', ')')]) : sample;
  return (
    <div className={'sample' + (compact ? ' compact' : '')} aria-hidden="true">
      <div className="sample-bar"><span className="mono">stats.py</span><span>Example repair</span></div>
      {!compact && (
        <div className="sample-trace">
          <div className="dim">Traceback (most recent call last):</div>
          <div className="dim">{'  File "test_stats.py", line 5, in test_empty'}</div>
          <div className="dim">{'  File "stats.py", line 3, in average'}</div>
          <div className="fault"><Pointer />{'    return sum(values) / len(values)'}</div>
          <div className="fault-text">ZeroDivisionError: division by zero</div>
        </div>
      )}
      {compact && <div className="sample-trace"><div className="fault-text">ZeroDivisionError: division by zero</div></div>}
      <div className="sample-code">
        {rows.map(([n, sign, code]) => (
          <div key={n} className={sign === '+' ? 'added' : ''}><span>{n}</span><code>{sign}<Code text={code} /></code></div>
        ))}
      </div>
      {!compact && (
        <div className="sample-checks">
          {['Tests', 'Lint', 'Types', 'Security'].map(c => <span key={c}><Check size={16} />{c}</span>)}
        </div>
      )}
      <div className="sample-foot">
        <span className="badge good"><i />Ready for review</span>
        <span className="mono">fix: handle empty input in average</span>
      </div>
    </div>
  );
}
