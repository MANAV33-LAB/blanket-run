import { useEffect, useState } from 'react';
import { generateClient } from 'aws-amplify/data';
import type { Schema } from '../amplify/data/resource';

const client = generateClient<Schema>({ authMode: 'apiKey' });

type Tab = 'organizer' | 'volunteer' | 'shelter';
type Point = Schema['CollectionPoint']['type'];
type Shelter = Schema['Shelter']['type'];
type Bundle = Schema['Bundle']['type'];

const rank: Record<string, number> = { CRITICAL: 0, HIGH: 1, NORMAL: 2 };

const card = { border: '1px solid #ddd', borderRadius: 8, padding: 16 } as const;
const row = { padding: 10, background: '#f8fafc', borderRadius: 6, marginBottom: 8, color: '#111' } as const;
const btn = (bg: string) =>
  ({ padding: '8px 12px', background: bg, color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer' }) as const;

export default function App() {
  const [tab, setTab] = useState<Tab>('organizer');
  const [points, setPoints] = useState<Point[]>([]);
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [bundles, setBundles] = useState<Bundle[]>([]);
  const [volunteerName, setVolunteerName] = useState('Aarav');
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const addLog = (msg: string) =>
    setLog((prev) => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...prev].slice(0, 12));

  async function refreshAll() {
    try {
      const [p, s, b] = await Promise.all([
        client.models.CollectionPoint.list(),
        client.models.Shelter.list(),
        client.models.Bundle.list(),
      ]);
      setPoints(p.data);
      setShelters(s.data);
      setBundles(b.data);
    } catch (e) {
      addLog(`Refresh failed: ${e instanceof Error ? e.message : 'unknown error'}`);
    }
  }

  useEffect(() => {
    refreshAll();
    const timer = setInterval(refreshAll, 4000); // simple "live" updates
    return () => clearInterval(timer);
  }, []);

  const alreadySeeded = points.length > 0 || shelters.length > 0 || bundles.length > 0;

  async function seedData() {
    if (alreadySeeded) return;
    setBusy(true);
    try {
      const pointDefs = [
        { name: 'IIT Main Gate Drop-off', location: 'Bihta Road', blanketsAvailable: 40, jacketsAvailable: 20 },
        { name: 'City Community Hall', location: 'Station Road', blanketsAvailable: 25, jacketsAvailable: 15 },
        { name: 'Market Square Booth', location: 'Old Bazaar', blanketsAvailable: 30, jacketsAvailable: 12 },
      ];
      const shelterDefs = [
        { name: 'Gandhi Maidan Night Shelter', location: 'Central Zone', blanketsNeeded: 30, jacketsNeeded: 10, urgency: 'CRITICAL' as const, note: 'Temperature dropped to 6°C tonight' },
        { name: 'Junction Railway Shelter', location: 'Platform 1 East', blanketsNeeded: 20, jacketsNeeded: 12, urgency: 'HIGH' as const, note: 'Families arriving on late fog-delayed trains' },
        { name: 'Riverside Community Shelter', location: 'Ganga Ghat', blanketsNeeded: 15, jacketsNeeded: 8, urgency: 'NORMAL' as const, note: 'Steady occupancy' },
      ];
      const bundleDefs = [
        { title: 'Bundle #1 — 15 Blankets + 5 Jackets', p: 0, s: 0, b: 15, j: 5 },
        { title: 'Bundle #2 — 10 Blankets + 8 Jackets', p: 1, s: 1, b: 10, j: 8 },
        { title: 'Bundle #3 — 12 Blankets + 6 Jackets', p: 2, s: 0, b: 12, j: 6 },
        { title: 'Bundle #4 — 8 Blankets + 4 Jackets', p: 0, s: 1, b: 8, j: 4 },
        { title: 'Bundle #5 — 10 Blankets + 5 Jackets', p: 1, s: 2, b: 10, j: 5 },
      ];

      const pts: Point[] = [];
      for (const d of pointDefs) {
        const r = await client.models.CollectionPoint.create(d);
        if (r.data) pts.push(r.data);
      }
      const shs: Shelter[] = [];
      for (const d of shelterDefs) {
        const r = await client.models.Shelter.create(d);
        if (r.data) shs.push(r.data);
      }
      for (const [i, d] of bundleDefs.entries()) {
        const p = pts[d.p];
        const s = shs[d.s];
        if (!p || !s) continue;
        await client.models.Bundle.create({
          id: `bundle-${i + 1}`,
          title: d.title,
          collectionPointId: p.id, collectionPointName: p.name,
          shelterId: s.id, shelterName: s.name,
          blanketsCount: d.b, jacketsCount: d.j, status: 'AVAILABLE', version: 1,
        });
      }
      addLog('Seeded 3 collection points, 3 shelters and 5 bundles in DynamoDB.');
      await refreshAll();
    } catch (e) {
      addLog(`Seed failed: ${e instanceof Error ? e.message : 'unknown error'}`);
    } finally {
      setBusy(false);
    }
  }

  // The real claim: runs in Lambda with a DynamoDB ConditionExpression
  async function atomicClaim(bundleId: string, who: string) {
    try {
      const res = await client.mutations.claimBundle({ bundleId, who });
      if (res.errors?.length || !res.data) {
        return { ok: false, message: `${who} ERROR: ${res.errors?.[0]?.message ?? 'No response'}` };
      }
      return { ok: !!res.data.ok, message: res.data.message ?? '' };
    } catch (e) {
      return { ok: false, message: `${who} ERROR: ${e instanceof Error ? e.message : 'unknown error'}` };
    }
  }

  async function handleClaim(bundleId: string) {
    setBusy(true);
    try {
      const result = await atomicClaim(bundleId, volunteerName.trim() || 'Volunteer');
      addLog(result.message);
      await refreshAll();
    } finally {
      setBusy(false);
    }
  }

  async function simulateRaceCondition(bundleId: string) {
    setBusy(true);
    try {
      addLog('Two volunteers (Riya and Kabir) click Claim at the same instant...');
      const [r1, r2] = await Promise.all([
        atomicClaim(bundleId, 'Riya'),
        atomicClaim(bundleId, 'Kabir'),
      ]);
      addLog(r1.message);
      addLog(r2.message);
      await refreshAll();
    } finally {
      setBusy(false);
    }
  }

  async function resetDemo() {
    setBusy(true);
    try {
      const [p, s, b] = await Promise.all([
        client.models.CollectionPoint.list(),
        client.models.Shelter.list(),
        client.models.Bundle.list(),
      ]);
      await Promise.all([
        ...p.data.map((x) => client.models.CollectionPoint.delete({ id: x.id })),
        ...s.data.map((x) => client.models.Shelter.delete({ id: x.id })),
        ...b.data.map((x) => client.models.Bundle.delete({ id: x.id })),
      ]);
      addLog('Demo reset: all data cleared. Click Seed to start fresh.');
      await refreshAll();
    } catch (e) {
      addLog(`Reset failed: ${e instanceof Error ? e.message : 'unknown error'}`);
    } finally {
      setBusy(false);
    }
  }

  async function markShelterFullAndReroute(shelterId: string) {
    setBusy(true);
    try {
      await client.models.Shelter.update({
        id: shelterId, urgency: 'FULL', blanketsNeeded: 0, jacketsNeeded: 0,
        note: 'Marked FULL mid-route',
      });
      // Fetch fresh data so we never decide from stale screen state
      const [sRes, bRes] = await Promise.all([
        client.models.Shelter.list(),
        client.models.Bundle.list(),
      ]);
      const backup = sRes.data
        .filter((s) => s.id !== shelterId && s.urgency && s.urgency !== 'FULL')
        .sort((a, b) => (rank[a.urgency ?? 'NORMAL'] ?? 9) - (rank[b.urgency ?? 'NORMAL'] ?? 9))[0];
      const affected = bRes.data.filter(
        (b) => b.shelterId === shelterId && b.status !== 'DELIVERED'
      );
      if (!affected.length) {
        addLog('Shelter marked FULL. No active bundles needed rerouting.');
      } else if (!backup) {
        for (const b of affected) {
          await client.models.Bundle.update({ id: b.id, shelterId: null, shelterName: null });
        }
        addLog('Shelter marked FULL and no other shelter is open. Bundles now have no destination.');
      } else {
        for (const b of affected) {
          await client.models.Bundle.update({
            id: b.id, shelterId: backup.id, shelterName: backup.name,
          });
          addLog(`Reroute: "${b.title}" → ${backup.name} (${backup.urgency})`);
        }
      }
      await refreshAll();
    } catch (e) {
      addLog(`Reroute failed: ${e instanceof Error ? e.message : 'unknown error'}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 960, margin: '0 auto', padding: 24, textAlign: 'left' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0 }}>Blanket Run</h1>
          <p style={{ margin: '4px 0 0', color: '#777' }}>
            Winter donation &amp; shelter routing on AWS Amplify + DynamoDB
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={seedData}
            disabled={busy || alreadySeeded}
            style={{ ...btn('#111'), opacity: busy || alreadySeeded ? 0.5 : 1 }}
          >
            {alreadySeeded ? 'Data already seeded' : busy ? 'Working...' : 'Seed Sample Winter Data'}
          </button>
          <button onClick={resetDemo} disabled={busy} style={{ ...btn('#64748b'), opacity: busy ? 0.5 : 1 }}>
            Reset Demo
          </button>
        </div>
      </header>

      <nav style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
        {(['organizer', 'volunteer', 'shelter'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            style={{
              padding: '8px 16px', borderRadius: 6, border: '1px solid #ccc',
              background: tab === t ? '#2563eb' : '#fff', color: tab === t ? '#fff' : '#111',
              cursor: 'pointer', textTransform: 'capitalize', fontWeight: 600,
            }}
          >
            {t} View
          </button>
        ))}
        <button
          onClick={refreshAll}
          style={{ marginLeft: 'auto', padding: '8px 12px', borderRadius: 6, border: '1px solid #ccc', background: '#fff', color: '#111', cursor: 'pointer' }}
        >
          Refresh
        </button>
      </nav>

      {tab === 'organizer' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <section style={card}>
            <h2 style={{ marginTop: 0 }}>Collection Points ({points.length})</h2>
            {points.map((p) => (
              <div key={p.id} style={row}>
                <strong>{p.name}</strong> — {p.location}
                <div style={{ fontSize: 13, color: '#475569' }}>
                  {p.blanketsAvailable} blankets · {p.jacketsAvailable} jackets
                </div>
              </div>
            ))}
          </section>
          <section style={card}>
            <h2 style={{ marginTop: 0 }}>Shelter Demand ({shelters.length})</h2>
            {shelters.map((s) => (
              <div key={s.id} style={row}>
                <strong>{s.name}</strong>{' '}
                <span style={{ fontSize: 12, padding: '2px 6px', borderRadius: 4, background: s.urgency === 'FULL' ? '#dcfce7' : '#fee2e2' }}>
                  {s.urgency}
                </span>
                <div style={{ fontSize: 13, color: '#475569' }}>
                  Needs {s.blanketsNeeded} blankets · {s.jacketsNeeded} jackets
                </div>
              </div>
            ))}
          </section>
        </div>
      )}

      {tab === 'volunteer' && (
        <section style={card}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          <label><strong>Your Name (for Claim Bundle):</strong></label>
            <input
              value={volunteerName}
              onChange={(e) => setVolunteerName(e.target.value)}
              style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid #ccc' }}
            />
          </div>
          {bundles.map((b) => (
            <div
              key={b.id}
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 14, border: '1px solid #e2e8f0', borderRadius: 8, marginBottom: 10 }}
            >
              <div>
                <strong>{b.title}</strong>
                <div style={{ fontSize: 13, color: '#475569' }}>
                  From: {b.collectionPointName} → To: {b.shelterName ?? 'No shelter available'}
                </div>
                <div style={{ fontSize: 13, marginTop: 4 }}>
                  Status: <strong>{b.status}</strong> {b.claimedBy ? `(Claimed by ${b.claimedBy})` : ''}
                </div>
              </div>
              {b.status === 'AVAILABLE' && (
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={() => handleClaim(b.id)} disabled={busy} style={btn('#16a34a')}>
                    Claim Bundle
                  </button>
                  <button onClick={() => simulateRaceCondition(b.id)} disabled={busy} style={btn('#dc2626')}>
                    Simulate Race: Riya vs Kabir
                  </button>
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      {tab === 'shelter' && (
        <section style={card}>
          <h2 style={{ marginTop: 0 }}>Update Shelter Status Mid-Route</h2>
          {shelters.map((s) => (
            <div
              key={s.id}
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 14, border: '1px solid #e2e8f0', borderRadius: 8, marginBottom: 10 }}
            >
              <div>
                <strong>{s.name}</strong> ({s.urgency})
                <div style={{ fontSize: 13, color: '#475569' }}>{s.note}</div>
              </div>
              {s.urgency !== 'FULL' && (
                <button onClick={() => markShelterFullAndReroute(s.id)} disabled={busy} style={btn('#ea580c')}>
                  Mark Full &amp; Reroute Bundles
                </button>
              )}
            </div>
          ))}
        </section>
      )}

      <section style={{ marginTop: 20, background: '#0f172a', color: '#e2e8f0', padding: 14, borderRadius: 8, fontFamily: 'monospace', fontSize: 13 }}>
        <div style={{ marginBottom: 6, color: '#94a3b8' }}>Live Event Log</div>
        {log.length === 0 ? <div>Click "Seed Sample Winter Data" to start.</div> : log.map((line, i) => <div key={i}>{line}</div>)}
      </section>
    </div>
  );
}