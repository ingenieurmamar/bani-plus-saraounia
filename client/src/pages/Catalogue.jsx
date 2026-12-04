import { useState } from 'react';
import { money } from '../lib/format.js';
import { PageHead, Tabs, Badge } from '../components/ui.jsx';
import CrudPage from '../components/CrudPage.jsx';

export default function Catalogue() {
  const [tab, setTab] = useState('prestations');
  return (<>
    <PageHead title="Catalogue" subtitle="Tarifs des prestations et posologies types des médicaments." />
    <Tabs id="cat" value={tab} onChange={setTab} tabs={[{ key: 'prestations', label: 'Prestations & tarifs' }, { key: 'medicaments', label: 'Médicaments & posologies' }]} />
    {tab === 'prestations' ? (
      <CrudPage endpoint="/prestations" module="catalogue" noun="prestation"
        columns={[{ key: 'designation', label: 'Désignation' }, { key: 'categorie', label: 'Catégorie', render: (r) => <Badge>{r.categorie}</Badge> }, { key: 'tarif', label: 'Tarif', align: 'right', render: (r) => money(r.tarif) }]}
        fields={[{ key: 'designation', label: 'Désignation', required: true, span2: true }, { key: 'categorie', label: 'Catégorie', required: true }, { key: 'tarif', label: 'Tarif (FCFA)', type: 'number', required: true }]} />
    ) : (
      <CrudPage endpoint="/medicaments" module="catalogue" pk="nom" noun="médicament"
        columns={[{ key: 'nom', label: 'Médicament' }, { key: 'posologie', label: 'Posologie' }, { key: 'observation', label: 'Observation' }]}
        fields={[{ key: 'nom', label: 'Médicament', required: true, readOnlyOnEdit: true, span2: true }, { key: 'posologie', label: 'Posologie', required: true }, { key: 'observation', label: 'Observation' }]} />
    )}
  </>);
}
