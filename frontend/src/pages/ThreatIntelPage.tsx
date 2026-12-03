import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, RefreshCw, Search, ShieldAlert } from 'lucide-react';

interface AtlasTechnique {
  id: string;
  name: string;
  description: string;
  modified?: string | null;
  platforms?: string[];
  url: string;
}

interface AtlasCatalog {
  source: string;
  source_url?: string;
  version?: string | null;
  synced_at?: string | null;
  techniques: AtlasTechnique[];
}

interface ThreatIntelProps {
  onNavigateTab?: (tab: string) => void;
  onSimulateThreat?: (payload: string, threatName?: string) => void;
}

const API_URL = 'http://localhost:7002/threat-intel';

export const ThreatIntelPage: React.FC<ThreatIntelProps> = () => {
  const [catalog, setCatalog] = useState<AtlasCatalog | null>(null);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCatalog = useCallback(async () => {
    const response = await fetch(API_URL);
    if (!response.ok) throw new Error(`Attack Engine returned ${response.status}`);
    const data = await response.json() as AtlasCatalog;
    setCatalog(data);
    setSelectedId((current) => current && data.techniques.some((item) => item.id === current)
      ? current
      : data.techniques[0]?.id ?? null);
  }, []);

  useEffect(() => {
    loadCatalog().catch((reason: Error) => setError(reason.message));
  }, [loadCatalog]);

  const syncCatalog = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${API_URL}/sync`, { method: 'POST' });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || `Sync failed (${response.status})`);
      setCatalog(body as AtlasCatalog);
      setSelectedId((body as AtlasCatalog).techniques[0]?.id ?? null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not sync MITRE ATLAS.');
    } finally {
      setLoading(false);
    }
  };

  const filtered = useMemo(() => (catalog?.techniques ?? []).filter((item) =>
    `${item.id} ${item.name} ${item.description} ${(item.platforms ?? []).join(' ')}`
      .toLowerCase().includes(query.toLowerCase())), [catalog, query]);
  const selected = filtered.find((item) => item.id === selectedId) ?? filtered[0];

  return (
    <div className="page-container" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div style={{ color: 'var(--accent-blue-glow)', fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.08em' }}>
            THREAT INTELLIGENCE · {catalog?.source ?? 'MITRE ATLAS'}
          </div>
          <h2 style={{ color: 'var(--text-bright)', margin: '4px 0' }}>AI Attack Technique Library</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', margin: 0 }}>
            Versioned AI threat techniques from MITRE ATLAS. Sync to update the local catalog.
          </p>
        </div>
        <button className="btn-primary-red" onClick={syncCatalog} disabled={loading}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '9px 12px', opacity: loading ? 0.7 : 1 }}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          {loading ? 'Syncing…' : 'Sync MITRE ATLAS'}
        </button>
      </div>

      {error && <div role="alert" style={{ color: 'var(--accent-red)', padding: 10, border: '1px solid var(--accent-red)', borderRadius: 6 }}>{error}</div>}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>
          {catalog?.techniques.length ?? 0} techniques
          {catalog?.version ? ` · ATLAS ${catalog.version}` : ' · No local catalog yet'}
          {catalog?.synced_at ? ` · Synced ${new Date(catalog.synced_at).toLocaleString()}` : ''}
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 6, padding: '7px 10px' }}>
          <Search size={14} color="var(--text-muted)" />
          <input aria-label="Search ATLAS techniques" value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder="Search techniques" style={{ background: 'none', border: 0, color: 'var(--text-bright)', outline: 'none' }} />
        </label>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(280px, 380px)', gap: 16, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: '68vh', overflowY: 'auto' }}>
          {filtered.map((item) => (
            <button key={item.id} onClick={() => setSelectedId(item.id)} className="argus-card"
              style={{ textAlign: 'left', padding: 14, cursor: 'pointer', borderLeft: selected?.id === item.id ? '3px solid var(--accent-blue-glow)' : '3px solid transparent' }}>
              <div style={{ color: 'var(--accent-blue-glow)', fontFamily: 'var(--font-mono)', fontSize: '0.7rem' }}>{item.id}</div>
              <div style={{ color: 'var(--text-bright)', fontWeight: 750, margin: '5px 0' }}>{item.name}</div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.74rem', lineHeight: 1.45 }}>
                {item.description || 'No description provided by the source.'}
              </div>
            </button>
          ))}
          {!loading && filtered.length === 0 && (
            <div className="argus-card" style={{ padding: 18, color: 'var(--text-muted)' }}>
              {catalog?.techniques.length ? 'No techniques match this search.' : 'Sync MITRE ATLAS to load the technique library.'}
            </div>
          )}
        </div>

        <section className="argus-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {selected ? <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent-blue-glow)' }}>
              <ShieldAlert size={18} /><span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem' }}>{selected.id}</span>
            </div>
            <h3 style={{ color: 'var(--text-bright)', margin: 0 }}>{selected.name}</h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', lineHeight: 1.55, margin: 0 }}>
              {selected.description || 'No description provided by the source.'}
            </p>
            {!!selected.platforms?.length && <div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem', marginBottom: 6 }}>PLATFORMS</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {selected.platforms.map((platform) => <span key={platform} style={{ color: 'var(--text-muted)', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 4, padding: '3px 7px', fontSize: '0.68rem' }}>{platform}</span>)}
              </div>
            </div>}
            {selected.modified && <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>Source modified: {selected.modified}</div>}
            <a href={selected.url} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--accent-blue-glow)', fontSize: '0.78rem' }}>
              View in MITRE ATLAS <ExternalLink size={13} />
            </a>
          </> : <div style={{ color: 'var(--text-muted)' }}>Select a technique to view its source details.</div>}
        </section>
      </div>
    </div>
  );
};
