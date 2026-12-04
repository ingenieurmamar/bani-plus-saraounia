import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import Layout from './components/Layout.jsx';
import ChangePassword from './components/ChangePassword.jsx';
import Logo from './components/Logo.jsx';
import Login from './pages/Login.jsx';

const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Patients = lazy(() => import('./pages/Patients.jsx'));
const Consultations = lazy(() => import('./pages/Consultations.jsx'));
const Laboratoire = lazy(() => import('./pages/Laboratoire.jsx'));
const Pharmacie = lazy(() => import('./pages/Pharmacie.jsx'));
const Finance = lazy(() => import('./pages/Finance.jsx'));
const RH = lazy(() => import('./pages/RH.jsx'));
const Assurances = lazy(() => import('./pages/Assurances.jsx'));
const Catalogue = lazy(() => import('./pages/Catalogue.jsx'));
const Inventaire = lazy(() => import('./pages/Inventaire.jsx'));
const Impressions = lazy(() => import('./pages/Impressions.jsx'));
const Utilisateurs = lazy(() => import('./pages/Utilisateurs.jsx'));
const Journal = lazy(() => import('./pages/Journal.jsx'));
const Parametres = lazy(() => import('./pages/Parametres.jsx'));
const PrintView = lazy(() => import('./print/PrintView.jsx'));

const Splash = () => <div style={{ height: '100vh', display: 'grid', placeItems: 'center' }}><Logo size={64} animated /></div>;

function Guard({ module, children }) {
  const { can } = useAuth();
  return can(module) ? children : <Navigate to="/" replace />;
}

export default function App() {
  const { user, loading } = useAuth();
  if (loading) return <Splash />;
  if (!user) return <Login />;
  if (user.mustChangePassword) return <><Splash /><ChangePassword open forced /></>;

  const g = (module, el) => <Guard module={module}>{el}</Guard>;
  return (
    <Suspense fallback={<Splash />}>
      <Routes>
        <Route path="/print/:type" element={g('impressions', <PrintView />)} />
        <Route element={<Layout />}>
          <Route index element={g('dashboard', <Dashboard />)} />
          <Route path="patients" element={g('patients', <Patients />)} />
          <Route path="consultations" element={g('consultations', <Consultations />)} />
          <Route path="laboratoire" element={g('labo', <Laboratoire />)} />
          <Route path="pharmacie" element={g('pharmacie', <Pharmacie />)} />
          <Route path="finance" element={g('finance', <Finance />)} />
          <Route path="rh" element={g('rh', <RH />)} />
          <Route path="assurances" element={g('assurances', <Assurances />)} />
          <Route path="catalogue" element={g('catalogue', <Catalogue />)} />
          <Route path="inventaire" element={g('inventaire', <Inventaire />)} />
          <Route path="impressions" element={g('impressions', <Impressions />)} />
          <Route path="utilisateurs" element={g('utilisateurs', <Utilisateurs />)} />
          <Route path="journal" element={g('journal', <Journal />)} />
          <Route path="parametres" element={g('parametres', <Parametres />)} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
