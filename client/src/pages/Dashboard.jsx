import { motion } from 'framer-motion';
import { Users, Stethoscope, Banknote, TrendingUp, AlertCircle, PackageX } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { money, num } from '../lib/format.js';
import { PageHead, StatCard, Skeleton, useFetch, Empty } from '../components/ui.jsx';

const COLORS = ['#14b8a6', '#6366f1', '#38bdf8', '#f59e0b', '#ec4899', '#84cc16'];

export default function Dashboard() {
  const { user } = useAuth();
  const { data, loading } = useFetch(() => api.get('/dashboard'));
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Bonjour' : hour < 18 ? 'Bon après-midi' : 'Bonsoir';

  return (
    <>
      <PageHead title={`${hello}, ${user.nom.split(' ')[0]} 👋`} subtitle="Voici l’activité de votre cabinet aujourd’hui." />
      {loading || !data ? <Skeleton rows={6} /> : (
        <>
          <div className="grid g4" style={{ marginBottom: 16 }}>
            <StatCard icon={Users} label="Patients enregistrés" value={data.patients} delay={0} />
            <StatCard icon={Stethoscope} label="Consultations aujourd’hui" value={data.consultationsJour} delay={0.06} />
            <StatCard icon={Banknote} label="Encaissé aujourd’hui" value={data.recettesJour} format={(n) => money(n)} delay={0.12} />
            <StatCard icon={TrendingUp} label="Encaissé ce mois" value={data.recettesMois} format={(n) => money(n)} delay={0.18} />
          </div>
          <div className="grid" style={{ gridTemplateColumns: 'minmax(0,2fr) minmax(0,1fr)', marginBottom: 16 }}>
            <motion.div className="card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
              <h3>Encaissements des 7 derniers jours</h3>
              <div style={{ height: 260 }}>
                <ResponsiveContainer>
                  <AreaChart data={data.serie} margin={{ left: -10, right: 8, top: 8 }}>
                    <defs><linearGradient id="ar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#14b8a6" stopOpacity={0.5} /><stop offset="1" stopColor="#6366f1" stopOpacity={0} /></linearGradient></defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="jour" tickLine={false} axisLine={false} stroke="var(--muted)" fontSize={12} />
                    <YAxis tickLine={false} axisLine={false} stroke="var(--muted)" fontSize={12} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} />
                    <Tooltip formatter={(v) => money(v)} contentStyle={{ borderRadius: 12, border: '1px solid var(--border)', background: 'var(--surface)' }} />
                    <Area type="monotone" dataKey="total" name="Encaissé" stroke="#0d9488" strokeWidth={3} fill="url(#ar)" animationDuration={1200} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </motion.div>
            <motion.div className="card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.28 }}>
              <h3>Activité par catégorie (30 j)</h3>
              {data.categories.length === 0 ? <Empty text="Pas encore de prestations" /> : (
                <>
                  <div style={{ height: 190 }}>
                    <ResponsiveContainer><PieChart>
                      <Pie data={data.categories} dataKey="value" nameKey="name" innerRadius={52} outerRadius={80} paddingAngle={3} animationDuration={1000}>
                        {data.categories.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                      </Pie>
                      <Tooltip formatter={(v) => money(v)} contentStyle={{ borderRadius: 12, border: '1px solid var(--border)', background: 'var(--surface)' }} />
                    </PieChart></ResponsiveContainer>
                  </div>
                  <div className="grid" style={{ gap: 6 }}>
                    {data.categories.map((c, i) => <div key={c.name} className="row" style={{ gap: 8 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: COLORS[i % COLORS.length] }} /><span style={{ flex: 1 }}>{c.name}</span><b className="mono">{num(c.value)}</b></div>)}
                  </div>
                </>
              )}
            </motion.div>
          </div>
          <div className="grid g2">
            <motion.div className="card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.34 }}>
              <h3><AlertCircle size={16} style={{ verticalAlign: -3, color: 'var(--warn)' }} /> Reste à encaisser (part patients)</h3>
              <div style={{ fontSize: 28, fontFamily: 'var(--font-d)', fontWeight: 800 }}>{money(data.impayes)}</div>
              <p className="muted" style={{ margin: '4px 0 0' }}>Cumul des dossiers non soldés.</p>
            </motion.div>
            <motion.div className="card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}>
              <h3><PackageX size={16} style={{ verticalAlign: -3, color: 'var(--danger)' }} /> Stock bas (≤ 10)</h3>
              {data.stockBas.length === 0 ? <p className="muted" style={{ margin: 0 }}>Aucune alerte de stock 🎉</p> : data.stockBas.map((s) => (
                <div key={s.produit} className="row" style={{ justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid var(--border)' }}>
                  <span>{s.produit}</span><span className={`badge ${s.reste <= 0 ? 'red' : 'amber'}`}>{s.reste} restant(s)</span>
                </div>
              ))}
            </motion.div>
          </div>
        </>
      )}
    </>
  );
}
