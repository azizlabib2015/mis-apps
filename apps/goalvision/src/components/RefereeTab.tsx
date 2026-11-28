import { DataTable } from './DataTable';
import { Database, Gavel, RefreshCw } from 'lucide-react';
import type { MatchDetail } from '../api';
import type { BackfillProgress, RefStats } from '../lib/extra';
import { Card, Empty, Skeleton, fmtDate } from './ui';
import { CardIcon } from './Icons';

const f1 = (v: number | null | undefined, d = 2) => (v == null ? '—' : v.toFixed(d));
function Kpi({ label, v, lg, d = 2, hint }: { label: string; v: number | null; lg?: number | null; d?: number; hint?: string }) {
  const diff = v != null && lg ? (v - lg) / lg : null;
  return (
    <div className="ref-kpi" title={hint}>
      <b>{f1(v, d)}</b><small>{label}</small>
      {lg != null && <em className={diff == null ? '' : diff > 0.08 ? 'up' : diff < -0.08 ? 'down' : ''}>liga {f1(lg, d)}{diff != null && Math.abs(diff) > 0.08 ? ` · ${diff > 0 ? '+' : ''}${Math.round(diff * 100)}%` : ''}</em>}
    </div>
  );
}

export function RefereeTab({ m, rs, loading, progress, onMore }: { m: MatchDetail; rs: RefStats | null; loading: boolean; progress: BackfillProgress | null; onMore?: () => void }) {
  const f = m.fixture; const ref = f.refereeInfo || (f.referee ? { name: f.referee, id: null } : null);
  if (!ref) return <Empty>El árbitro todavía no está designado. Suele publicarse uno o dos días antes del partido.</Empty>;
  if (loading && !rs) return <Skeleton h={300} />;
  const n = rs?.n || 0;
  return (
    <div className="col">
      <Card title={<>{ref.name}{ref.country && <small className="muted"> · {ref.country}</small>}</>} icon={<Gavel size={16} />}
        right={<span className="muted"><Database size={13} /> {n} partidos analizados</span>}>
        {n === 0 ? (
          <Empty>Aún no hay partidos de este árbitro en la base de datos.{progress ? ' Analizando la liga…' : ''}</Empty>
        ) : (
          <>
            {n < 5 && <p className="muted">Solo {n} partido{n === 1 ? '' : 's'}: los datos son orientativos.</p>}
            <div className="ref-kpis">
              <Kpi label="Amarillas / partido" v={rs!.yellow} lg={rs!.league?.yellow} />
              <Kpi label="Rojas / partido" v={rs!.red} lg={rs!.league?.red} />
              <Kpi label="Faltas / partido" v={rs!.fouls} lg={rs!.league?.fouls} d={1} />
              <Kpi label="Penaltis / partido" v={rs!.pens} lg={rs!.league?.pens} />
              <Kpi label="Córners / partido" v={rs!.corners} lg={rs!.league?.corners} d={1} />
              <Kpi label="Amarillas al local" v={rs!.yellowHome} />
              <Kpi label="Amarillas al visitante" v={rs!.yellowAway} />
              <div className="ref-kpi"><b>{Math.round((rs!.redMatches / n) * 100)}%</b><small>Partidos con roja</small></div>
            </div>
            <h4 className="ref-h">Partidos con más de… amarillas</h4>
            <div className="ref-lines">
              {rs!.over.map((o) => o.p != null && (
                <div key={o.line} className="ref-line">
                  <span>+{o.line}</span>
                  <div className="ref-bar"><i style={{ width: `${o.p * 100}%`, background: o.p > 0.6 ? 'var(--amber)' : o.p > 0.4 ? 'var(--cyan)' : 'var(--lime)' }} /></div>
                  <b>{Math.round(o.p * 100)}%</b>
                </div>
              ))}
            </div>
            <h4 className="ref-h">Resultados con este árbitro</h4>
            <div className="ref-res">
              <span>Gana local <b>{Math.round((rs!.homeWins / n) * 100)}%</b></span>
              <span>Empate <b>{Math.round((rs!.draws / n) * 100)}%</b></span>
              <span>Gana visitante <b>{Math.round((rs!.awayWins / n) * 100)}%</b></span>
            </div>
          </>
        )}
        <div className="ref-sync">
          {progress ? <span><RefreshCw size={13} className="spin" /> Analizando partidos de la liga… {progress.done}/{progress.todo}</span>
            : onMore && <button className="link" onClick={onMore}><RefreshCw size={13} /> Analizar más partidos de esta liga</button>}
        </div>
      </Card>
      {n > 0 && (
        <Card title="Sus últimos partidos">
          <DataTable cols={[
            { key: 'date', label: 'Fecha', role: 'sub' }, { key: 'match', label: 'Partido', role: 'main' }, { key: 'res', label: 'Res.', role: 'aside' },
            { key: 'y', label: <CardIcon />, short: 'Amarillas', title: 'Amarillas local-visitante' }, { key: 'r', label: <CardIcon red />, short: 'Rojas', title: 'Rojas' },
            { key: 'f', label: 'Faltas' }, { key: 'c', label: 'Córners' }, { key: 'p', label: 'Pen.', short: 'Penaltis' },
          ]} rows={rs!.rows.map((r) => { const red = (r.rh ?? 0) + (r.ra ?? 0); return { key: r.id, empty: { r: !red, p: !r.pens }, cells: {
            date: fmtDate(r.date), match: <span className="ref-m">{r.home} - {r.away}</span>, res: <b className="tm-score">{r.hg}-{r.ag}</b>,
            y: <><b>{(r.yh ?? 0) + (r.ya ?? 0)}</b> <small className="muted">({r.yh ?? '?'}-{r.ya ?? '?'})</small></>, r: red || '',
            f: r.fh != null && r.fa != null ? r.fh + r.fa : '—', c: r.ch != null && r.ca != null ? r.ch + r.ca : '—', p: r.pens || '',
          } }; })} />
        </Card>
      )}
    </div>
  );
}
