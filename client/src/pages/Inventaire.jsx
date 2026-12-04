import { useNavigate } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { money, dateFr } from '../lib/format.js';
import { PageHead, Badge } from '../components/ui.jsx';
import CrudPage from '../components/CrudPage.jsx';

export default function Inventaire() {
  const nav = useNavigate();
  return (<>
    <PageHead title="Inventaire du matériel" subtitle="Équipements et mobilier du cabinet.">
      <button className="btn" onClick={() => nav('/print/inventaire')}><Printer size={16} />Imprimer</button>
    </PageHead>
    <CrudPage endpoint="/materiel" module="inventaire" noun="équipement" defaults={{ nbre: 1, cout: 0, statut: 'Actif', etat: 'Bon' }}
      columns={[{ key: 'designation', label: 'Désignation' }, { key: 'categorie', label: 'Catégorie' }, { key: 'service', label: 'Service' }, { key: 'nbre', label: 'Qté', align: 'right' }, { key: 'total', label: 'Valeur', align: 'right', render: (r) => money(r.total) }, { key: 'etat', label: 'État', render: (r) => <Badge tone={/bon|neuf/i.test(r.etat) ? 'green' : 'amber'}>{r.etat}</Badge> }, { key: 'date_acquis', label: 'Acquis le', render: (r) => dateFr(r.date_acquis) }]}
      fields={[{ key: 'designation', label: 'Désignation', required: true, span2: true }, { key: 'categorie', label: 'Catégorie', required: true }, { key: 'service', label: 'Service', required: true }, { key: 'nbre', label: 'Quantité', type: 'number', required: true }, { key: 'cout', label: 'Coût unitaire', type: 'number', required: true }, { key: 'date_acquis', label: 'Date d’acquisition', type: 'date', required: true }, { key: 'etat', label: 'État', required: true, options: ['Neuf', 'Bon', 'Moyen', 'Mauvais', 'Hors service'] }, { key: 'statut', label: 'Statut', required: true, options: ['Actif', 'Réformé'] }]}
      beforeSave={(b) => ({ ...b, total: Number(b.nbre || 0) * Number(b.cout || 0) })} />
  </>);
}
