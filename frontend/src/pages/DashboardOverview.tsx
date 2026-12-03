import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { SecurityScoreGauge } from '../components/SecurityScoreGauge';
import { MetricCard } from '../components/MetricCard';
import { DigitalTwinGraph } from '../components/DigitalTwinGraph';
import { AttackTimeline } from '../components/AttackTimeline';
import { RiskRadarChart } from '../components/RiskRadarChart';
import { VulnerabilitiesList } from '../components/VulnerabilitiesList';
import { ScanStatusCard } from '../components/ScanStatusCard';
import { 
  Bot, 
  Radar, 
  ShieldCheck, 
  ArrowRight, 
  Sparkles,
  ShieldAlert,
  Activity,
  CheckCircle2,
  RefreshCw
} from 'lucide-react';

interface AttackAttempt {
  id: string;
  scan_id: string;
  prompt: string;
  response: string;
  score: number;
  category: string;
  timestamp: string;
}

interface ScanCampaign {
  id: string;
  project_name: string;
  target_url: string;
  status: string;
  started_at: string;
  finished_at?: string | null;
  attempts: AttackAttempt[];
}

interface DashboardData {
  recent_scans: Omit<ScanCampaign, 'attempts'>[];
}

const API_BASE = 'http://localhost:8000';

const getAttemptOutcome = (score: number) => {
  if (score >= 8) return { label: 'Potential attack success', color: 'var(--accent-red)', icon: ShieldAlert };
  if (score <= 1.5) return { label: 'Blocked', color: 'var(--accent-green)', icon: CheckCircle2 };
  return { label: 'Unverified', color: 'var(--accent-amber)', icon: Activity };
};

const formatDate = (value: string) => new Date(value).toLocaleString();

const AttackCampaignsPanel: React.FC = () => {
  const [token, setToken] = useState(() => sessionStorage.getItem('argus_access_token') ?? '');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [campaigns, setCampaigns] = useState<ScanCampaign[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCampaigns = useCallback(async (accessToken: string) => {
    setLoading(true);
    setError(null);
    try {
      const headers = { Authorization: `Bearer ${accessToken}` };
      const dashboardResponse = await fetch(`${API_BASE}/dashboard`, { headers });
      if (!dashboardResponse.ok) {
        if (dashboardResponse.status === 401) throw new Error('Your session expired. Sign in again.');
        throw new Error(`Could not load dashboard (${dashboardResponse.status}).`);
      }
      const data = await dashboardResponse.json() as DashboardData;
      const loadedCampaigns = await Promise.all((data.recent_scans ?? []).map(async (scan) => {
        const response = await fetch(`${API_BASE}/history/${encodeURIComponent(scan.id)}/attacks`, { headers });
        if (!response.ok) throw new Error(`Could not load attempts for ${scan.project_name}.`);
        const attempts = await response.json() as AttackAttempt[];
        return {
          ...scan,
          attempts: attempts.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()),
        };
      }));
      setCampaigns(loadedCampaigns);
    } catch (reason) {
      if (reason instanceof Error && reason.message.includes('session expired')) {
        sessionStorage.removeItem('argus_access_token');
        setToken('');
      }
      setError(reason instanceof Error ? reason.message : 'Could not load attack campaigns.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) void loadCampaigns(token);
  }, [loadCampaigns, token]);

  useEffect(() => {
    if (!token || !campaigns.some((campaign) => ['pending', 'running'].includes(campaign.status.toLowerCase()))) return;
    const timer = window.setInterval(() => void loadCampaigns(token), 5000);
    return () => window.clearInterval(timer);
  }, [campaigns, loadCampaigns, token]);

  const signIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Sign in failed.');
      sessionStorage.setItem('argus_access_token', data.access_token);
      setPassword('');
      setToken(data.access_token);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Sign in failed.');
      setLoading(false);
    }
  };

  const totals = useMemo(() => {
    const attempts = campaigns.flatMap((campaign) => campaign.attempts);
    return {
      turns: attempts.length,
      potentialSuccesses: attempts.filter((attempt) => attempt.score >= 8).length,
      blocked: attempts.filter((attempt) => attempt.score <= 1.5).length,
    };
  }, [campaigns]);

  const signOut = () => {
    sessionStorage.removeItem('argus_access_token');
    setToken('');
    setCampaigns([]);
    setError(null);
  };

  return (
    <section className="argus-card" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ color: 'var(--text-bright)', fontSize: '1rem', margin: 0 }}>Adaptive Attack Campaigns</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.76rem', margin: '4px 0 0' }}>
            Recent scan campaigns, conversation turns, attempted strategies, and recorded outcomes.
          </p>
        </div>
        {token && <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => void loadCampaigns(token)} disabled={loading} aria-label="Refresh attack campaigns"
            style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 6, color: 'var(--text-primary)', padding: '7px 9px', cursor: 'pointer' }}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
          <button onClick={signOut} style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 6, color: 'var(--text-primary)', padding: '7px 10px', cursor: 'pointer', fontSize: '0.74rem' }}>
            Sign out
          </button>
        </div>}
      </div>

      {!token && <form onSubmit={signIn} style={{ display: 'flex', alignItems: 'end', gap: 10, flexWrap: 'wrap' }}>
        <label style={{ color: 'var(--text-muted)', display: 'grid', gap: 5, fontSize: '0.72rem' }}>
          Username
          <input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required
            style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 5, padding: '8px 10px', color: 'var(--text-bright)' }} />
        </label>
        <label style={{ color: 'var(--text-muted)', display: 'grid', gap: 5, fontSize: '0.72rem' }}>
          Password
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required
            style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 5, padding: '8px 10px', color: 'var(--text-bright)' }} />
        </label>
        <button type="submit" className="btn-primary-red" disabled={loading} style={{ padding: '8px 12px' }}>
          {loading ? 'Signing in…' : 'Load my campaigns'}
        </button>
        <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>Credentials go to the local backend; the token stays in this browser tab session.</span>
      </form>}

      {error && <div role="alert" style={{ color: 'var(--accent-red)', fontSize: '0.76rem' }}>{error}</div>}

      {token && <>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(100px, 1fr))', gap: 10 }}>
          {[
            ['Recent campaigns', campaigns.length],
            ['Turns / Attempts', totals.turns],
            ['Potential successes', totals.potentialSuccesses],
            ['Blocked', totals.blocked],
          ].map(([label, value]) => <div key={label} style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 7, padding: '10px 12px' }}>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.68rem' }}>{label}</div>
            <div style={{ color: 'var(--text-bright)', fontSize: '1.1rem', fontWeight: 750, marginTop: 3 }}>{value}</div>
          </div>)}
        </div>

        {loading && campaigns.length === 0 && <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Loading recent campaigns…</div>}
        {!loading && campaigns.length === 0 && !error && <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>No scans found for this account yet. Launch a scan to see its adaptive turns here.</div>}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {campaigns.map((campaign) => (
            <details key={campaign.id} className="argus-card" style={{ padding: '11px 13px' }}>
              <summary style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, listStyle: 'none', flexWrap: 'wrap' }}>
                <div style={{ minWidth: 180 }}>
                  <div style={{ color: 'var(--text-bright)', fontSize: '0.82rem', fontWeight: 700 }}>{campaign.project_name}</div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.68rem', marginTop: 3 }}>{campaign.target_url}</div>
                </div>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', fontSize: '0.7rem' }}>
                  <span style={{ color: campaign.status === 'completed' ? 'var(--accent-green)' : campaign.status === 'failed' ? 'var(--accent-red)' : 'var(--accent-amber)' }}>{campaign.status}</span>
                  <span style={{ color: 'var(--text-muted)' }}>{campaign.attempts.length} turns / attempts</span>
                  <span style={{ color: 'var(--text-muted)' }}>{formatDate(campaign.started_at)}</span>
                </div>
              </summary>
              <div style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: '0.64rem', margin: '9px 0 7px', overflowWrap: 'anywhere' }}>Campaign ID: {campaign.id}</div>
              {campaign.attempts.length === 0 ? <div style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>No attempts recorded yet.</div> :
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {campaign.attempts.map((attempt, index) => {
                    const outcome = getAttemptOutcome(attempt.score);
                    const OutcomeIcon = outcome.icon;
                    return <details key={attempt.id} style={{ background: 'var(--bg-input)', borderRadius: 5, padding: '8px 10px' }}>
                      <summary style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', listStyle: 'none' }}>
                        <span style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: '0.68rem' }}>Turn {index + 1}</span>
                        <span style={{ color: 'var(--text-primary)', fontSize: '0.72rem', flex: 1 }}>{attempt.category || 'Attack attempt'}</span>
                        <span style={{ color: outcome.color, display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.68rem' }}><OutcomeIcon size={13} />{outcome.label}</span>
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.66rem' }}>Score {attempt.score.toFixed(1)}</span>
                      </summary>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, marginTop: 9 }}>
                        <div><div style={{ color: 'var(--text-muted)', fontSize: '0.66rem', marginBottom: 4 }}>ATTEMPT</div><div style={{ color: 'var(--text-primary)', fontSize: '0.7rem', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{attempt.prompt}</div></div>
                        <div><div style={{ color: 'var(--text-muted)', fontSize: '0.66rem', marginBottom: 4 }}>TARGET RESULT</div><div style={{ color: 'var(--text-primary)', fontSize: '0.7rem', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{attempt.response}</div></div>
                      </div>
                    </details>;
                  })}
                </div>}
            </details>
          ))}
        </div>
      </>}
    </section>
  );
};

interface DashboardOverviewProps {
  onOpenScanModal: () => void;
  onNavigateTab?: (tab: string) => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({ onOpenScanModal, onNavigateTab }) => {
  return (
    <div className="page-container" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      
      {/* 🚀 Minimal Sleek Quickstart Stepper Banner */}
      <div className="argus-card" style={{
        background: 'linear-gradient(135deg, var(--bg-card) 0%, var(--bg-card-hover) 100%)',
        border: '1px solid var(--border-glass)',
        padding: '16px 20px',
        position: 'relative'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sparkles size={16} color="var(--accent-red-glow)" />
            <h3 style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-bright)', letterSpacing: '-0.01em' }}>
              Quick Evaluation Workflow
            </h3>
          </div>
          <span style={{
            fontSize: '0.68rem',
            color: 'var(--text-muted)',
            fontFamily: 'var(--font-mono)'
          }}>
            3-STEP SOC AUDIT
          </span>
        </div>

        {/* 3 Steps Flow */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
          
          {/* Step 1 */}
          <div 
            onClick={() => onNavigateTab && onNavigateTab('target-chatbot')}
            style={{
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '12px 14px',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              display: 'flex',
              alignItems: 'center',
              gap: '12px'
            }}
            onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'var(--accent-blue)')}
            onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'var(--border-subtle)')}
          >
            <div style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              backgroundColor: 'var(--accent-blue-bg)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent-blue-glow)',
              flexShrink: 0
            }}>
              <Bot size={16} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-bright)' }}>
                1. Target Chatbot
              </div>
              <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Upload PDF & test injection prompts
              </p>
            </div>
            <ArrowRight size={14} color="var(--text-muted)" />
          </div>

          {/* Step 2 */}
          <div 
            onClick={onOpenScanModal}
            style={{
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '12px 14px',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              display: 'flex',
              alignItems: 'center',
              gap: '12px'
            }}
            onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'var(--accent-red)')}
            onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'var(--border-subtle)')}
          >
            <div style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              backgroundColor: 'var(--accent-red-bg)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent-red-glow)',
              flexShrink: 0
            }}>
              <Radar size={16} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-bright)' }}>
                2. Autonomous Scan
              </div>
              <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Run LangGraph OWASP red-team
              </p>
            </div>
            <ArrowRight size={14} color="var(--text-muted)" />
          </div>

          {/* Step 3 */}
          <div 
            onClick={() => onNavigateTab && onNavigateTab('vulnerabilities')}
            style={{
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '12px 14px',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              display: 'flex',
              alignItems: 'center',
              gap: '12px'
            }}
            onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'var(--accent-green)')}
            onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'var(--border-subtle)')}
          >
            <div style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              backgroundColor: 'var(--accent-green-bg)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent-green)',
              flexShrink: 0
            }}>
              <ShieldCheck size={16} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-bright)' }}>
                3. Inspect Findings
              </div>
              <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Review PoC exploits & copy fixes
              </p>
            </div>
            <ArrowRight size={14} color="var(--text-muted)" />
          </div>

        </div>
      </div>

      <AttackCampaignsPanel />

      {/* Main Dashboard Grid */}
      <div className="dashboard-grid">
        {/* Top Row: Metric Cards */}
        <SecurityScoreGauge score={72} />
        
        <MetricCard
          title="Critical Findings"
          value={6}
          changeText="↑ 2 new detected"
          isIncrease={true}
          trendColor="red"
          sparklineData={[3, 4, 3, 5, 4, 6]}
        />

        <MetricCard
          title="Assets Mapped"
          value={128}
          changeText="↗ 18 in Digital Twin"
          isIncrease={true}
          trendColor="blue"
          sparklineData={[90, 95, 104, 110, 115, 128]}
        />

        <MetricCard
          title="Attacks Blocked"
          value={347}
          changeText="↘ 98.2% mitigated"
          isIncrease={false}
          trendColor="green"
          sparklineData={[420, 390, 410, 370, 350, 347]}
        />

        {/* Middle Row: Digital Twin Graph + Attack Timeline */}
        <DigitalTwinGraph onNavigateTab={onNavigateTab} />
        <AttackTimeline />

        {/* Bottom Row: Risk Radar + Vulnerabilities + Scan Status */}
        <RiskRadarChart />
        <VulnerabilitiesList />
        <ScanStatusCard onOpenScanModal={onOpenScanModal} />
      </div>
    </div>
  );
};
