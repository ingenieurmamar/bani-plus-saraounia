import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { dateFr } from '../lib/format.js';
import { PageHead, Badge } from '../components/ui.jsx';
import CrudPage from '../components/CrudPage.jsx';

export default function Patients() {
  const [profils, setProfils] = useState([]);
  useEffect(() => { api.get('/assurances?limit=500').then((r) => setProfils([...new Set(r.rows.map((a) => a.nom))])).catch(() => {}); }, []);
  return (
    <>
      <PageHead title="Patients" subtitle="Dossiers des patients et leur assurance / entreprise." />
      <CrudPage endpoint="/patients" module="patients" noun="patient" pk="id" defaults={{ sexe: 'F', profil: 'Personnel' }}
        columns={[
          { key: 'id', label: 'N°', render: (r) => <b>{r.id}</b> },
          { key: 'nom', label: 'Nom complet' },
          { key: 'sexe', label: 'Sexe' },
          { key: 'age', label: 'Âge', render: (r) => (r.age != null ? `${r.age} an(s)` : '—') },
          { key: 'tel', label: 'Téléphone' },
          { key: 'profil', label: 'Assurance / profil', render: (r) => <Badge tone={r.profil === 'Personnel' ? 'grey' : ''}>{r.profil}</Badge> },
          { key: 'date_enreg', label: 'Enregistré le', render: (r) => dateFr(r.date_enreg) },
        ]}
        fields={[
          { key: 'nom', label: 'Nom complet', required: true, span2: true },
          { key: 'sexe', label: 'Sexe', options: [{ value: 'F', label: 'Féminin' }, { value: 'M', label: 'Masculin' }] },
          { key: 'age', label: 'Âge', type: 'number' },
          { key: 'tel', label: 'Téléphone', type: 'tel' },
          { key: 'profil', label: 'Assurance / profil', required: true, options: profils.length ? profils : ['Personnel'] },
          { key: 'entreprise', label: 'Entreprise (optionnel)', span2: true },
        ]} />
    </>
  );
}
