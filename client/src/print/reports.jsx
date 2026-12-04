import Sheet, { Info, Sign } from './Sheet.jsx';
import { money, num, dateFr, dateTimeFr, MONTHS } from '../lib/format.js';

const sum = (a, k) => a.reduce((s, x) => s + (Number(x[k]) || 0), 0);
const Dots = ({ n = 30 }) => <span className="dots" style={{ minWidth: `${n}ch` }}>&nbsp;</span>;

/* En-tête patient commun à plusieurs documents */
function Patient({ d, extra = [] }) {
  const c = d.client || {};
  const taux = d.lignes?.[0]?.taux_cli;
  return <Info rows={[['Nom complet', c.nom], ['Âge', c.age != null ? `${c.age} an(s)` : ''], ['Assuré par', c.profil], ['Taux client', taux != null ? `${taux}%` : ''], ['Date', dateFr(d.lignes?.[0]?.id_date)], ...extra]} />;
}

const dossierRenderers = {
  recu: ({ data: d, p }) => {
    const brut = sum(d.lignes, 'montant'), cli = sum(d.lignes, 'part_cli'), ass = sum(d.lignes, 'part_assurance'), rem = sum(d.lignes, 'remise');
    const regle = p.regle !== undefined ? Number(p.regle) : sum(d.reglements, 'montant');
    return (
      <Sheet format="a5" title={`REÇU N° ${d.id}`}>
        <Patient d={d} />
        <table><thead><tr><th>N°</th><th>Désignation</th><th>Catégorie</th><th className="r">P.U</th><th className="r">Qté</th><th className="r">Montant</th></tr></thead>
          <tbody>{d.lignes.map((l, i) => <tr key={l.id_prestation}><td>{i + 1}</td><td>{l.id_prestation}</td><td>{l.categorie}</td><td className="r">{num(l.tarif)}</td><td className="r">{l.unite}</td><td className="r">{num(l.montant)}</td></tr>)}</tbody></table>
        <Info rows={[['Montant brut', money(brut)], ['Part assurance', money(ass)], ['Remise client', money(rem)], ['Net à payer client', money(cli)], ['Total payé', money(regle)], ['Reste à payer', money(cli - regle)]]} />
        <Sign left="LE PATIENT" right="LA CAISSIÈRE" cachet />
      </Sheet>
    );
  },

  'fiche-medicale': ({ data: d }) => (
    <Sheet format="a4" title={`FICHE MÉDICALE N° ${d.id}`}>
      <Patient d={d} extra={[['Prescrit par', d.medecin?.nom]]} />
      <Info rows={[['Température', '.....................'], ['Tension artérielle', '.....................'], ['Pouls', '.....................'], ['Taille', '.....................'], ['Poids', '.....................']]} />
      <table><thead><tr><th style={{ width: '34%' }}>MÉDICAMENT</th><th>DATE</th><th>MATIN</th><th>MIDI</th><th>SOIR</th><th>COUCHER</th></tr></thead>
        <tbody>{Array.from({ length: 16 }, (_, i) => <tr key={i} style={{ height: 26 }}><td>{d.prescriptions[i]?.id_produit || ''}</td><td /><td /><td /><td /><td /></tr>)}</tbody></table>
      <Sign left="LE MÉDECIN" />
    </Sheet>
  ),

  examen: ({ data: d }) => (
    <Sheet format="a5l" title={`BULLETIN D’EXAMEN N° ${d.id}`}>
      <Patient d={d} extra={[['Tension artérielle', '..............'], ['Température', '..............']]} />
      <table><thead><tr><th>EXAMEN</th><th>RÉSULTATS</th></tr></thead>
        <tbody>{d.lignes.filter((l) => /labo|exam|bio/i.test(`${l.categorie} ${l.id_prestation}`)).concat(d.lignes.filter((l) => !/labo|exam|bio/i.test(`${l.categorie} ${l.id_prestation}`))).map((l) => <tr key={l.id_prestation} style={{ height: 24 }}><td>{l.id_prestation}</td><td /></tr>)}</tbody></table>
      <Sign left="LE MÉDECIN" />
    </Sheet>
  ),

  certificat: ({ data: d }) => (
    <Sheet format="a5l" title={`CERTIFICAT MÉDICAL N° ${d.id}`}>
      <Patient d={d} extra={[['Tension artérielle', '..............'], ['Température', '..............']]} />
      <p style={{ lineHeight: 2, fontSize: 12, marginTop: 14 }}>
        Je soussigné Dr./Inf. : <Dots n={30} /><br />
        certifie avoir reçu Mr/Mme <b>{d.client?.nom}</b> au compte de <b>{d.client?.profil}</b>, enregistré(e) au n° de dossier <b>{d.id}</b>, ce jour {dateFr(d.lignes[0]?.id_date)},
        et atteste que son état de santé nécessite des soins par voie ................................................................................<br />
        pendant ...... jour(s) à compter de ce jour.
      </p>
      <p style={{ fontSize: 12 }}>En foi de quoi, le présent certificat lui est délivré pour servir et valoir ce que de droit.</p>
      <Sign left="LE MÉDECIN" cachet />
    </Sheet>
  ),

  ordonnance: ({ data: d }) => (
    <Sheet format="a5" title="ORDONNANCE MÉDICALE">
      <Patient d={d} extra={[['N° dossier', d.id], ['Prescrit par', d.medecin?.nom]]} />
      <div style={{ marginTop: 14 }}>{Array.from({ length: 10 }, (_, i) => <div key={i} style={{ borderBottom: '1px dotted #555', height: 26, lineHeight: '26px' }}>{i + 1}.</div>)}</div>
      <Sign left="LE MÉDECIN" cachet />
    </Sheet>
  ),

  'ordonnance-prescrite': ({ data: d }) => (
    <Sheet format="a5" title="ORDONNANCE MÉDICALE">
      <Patient d={d} extra={[['N° ordonnance', d.id], ['Prescrit par', (d.prescriptions[0]?.users || d.medecin?.nom || '').toUpperCase()]]} />
      <table><thead><tr><th>N°</th><th>PRESCRIPTIONS</th><th>POSOLOGIE</th><th>OBSERVATIONS</th><th>UNITÉ</th></tr></thead>
        <tbody>{d.prescriptions.length ? d.prescriptions.map((x, i) => <tr key={x.id}><td>{i + 1}</td><td><b>{x.id_produit.toUpperCase()}</b></td><td>{x.dose}</td><td>{x.remarque !== 'N/A' ? x.remarque : ''}</td><td>{x.unite}</td></tr>) : <tr><td colSpan="5" className="c">Aucune prescription enregistrée</td></tr>}</tbody></table>
      <Sign left="LE MÉDECIN" cachet />
    </Sheet>
  ),

  labo: ({ data: d }) => {
    const a = d.analyses[0] || {};
    return (
      <Sheet format="a5l" title="RÉSULTATS LABORATOIRE">
        <Info rows={[['Nom complet', d.client?.nom], ['Âge', d.client?.age != null ? `${d.client.age} an(s)` : ''], ['Date examen', dateFr(a.date_analyse)], ['Poids', '..............'], ['Médecin', a.medecin], ['N° dossier', d.id]]} />
        <table><thead><tr><th>N°</th><th>Analyses</th><th>Résultats</th><th>Valeurs usuelles</th></tr></thead>
          <tbody>{d.analyses.length ? d.analyses.map((x, i) => <tr key={x.libelle}><td>{i + 1}</td><td>{x.libelle}</td><td><b>{x.resultat}</b></td><td>{x.valeur}</td></tr>) : <tr><td colSpan="4" className="c">Aucun résultat saisi</td></tr>}</tbody></table>
        <div className="sign"><div>LE LABORANTIN<br /><small>{a.laborantin}</small></div><div>LE MÉDECIN<br /><small>{a.medecin}</small></div></div>
      </Sheet>
    );
  },
};

/** Tableau générique avec ligne de total. */
function Table({ cols, rows, totals }) {
  return (
    <table>
      <thead><tr><th>N°</th>{cols.map((c) => <th key={c.k} className={c.r ? 'r' : ''}>{c.h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}><td>{i + 1}</td>{cols.map((c) => <td key={c.k} className={c.r ? 'r' : ''}>{c.f ? c.f(r[c.k], r) : r[c.k]}</td>)}</tr>)}
        {!rows.length && <tr><td colSpan={cols.length + 1} className="c">Aucune donnée sur la période</td></tr>}</tbody>
      {totals && <tfoot><tr><td />{cols.map((c) => <td key={c.k} className={c.r ? 'r' : ''}>{totals[c.k] !== undefined ? c.f ? c.f(totals[c.k]) : totals[c.k] : ''}</td>)}</tr></tfoot>}
    </table>
  );
}
const m = (v) => num(v);
const period = (d) => `Du ${dateFr(d.debut)} au ${dateFr(d.fin)}`;

const otherRenderers = {
  facture: ({ data: { facture: f, lignes } }) => {
    const brut = sum(lignes, 'montant'), cli = sum(lignes, 'part_cli'), ass = sum(lignes, 'part_assurance');
    return (
      <Sheet format="a4" title={`FACTURE N° 00${f.id}`}>
        <Info rows={[['Assuré par', f.profil], ['Période', `${dateFr(f.debut)} → ${dateFr(f.fin)}`]]} />
        <Table cols={[{ k: 'id_dossier', h: 'Id Doc' }, { k: 'nom', h: 'Nom client' }, { k: 'entreprise', h: 'Entreprise' }, { k: 'id_prestation', h: 'Prestation' }, { k: 'id_date', h: 'Date', f: (v) => dateFr(v) }, { k: 'unite', h: 'Qté', r: 1 }, { k: 'tarif', h: 'Tarif', r: 1, f: m }, { k: 'montant', h: 'Brut', r: 1, f: m }, { k: 'part_cli', h: 'Part client', r: 1, f: m }, { k: 'part_assurance', h: 'Part assur.', r: 1, f: m }]}
          rows={lignes} totals={{ montant: brut, part_cli: cli, part_assurance: ass }} />
        <Info rows={[['Total général brut', money(brut)], ['Total part client', money(cli)], ['Total part assurance', money(ass)]]} />
        <p>Fait à {''}{'……………'} le {dateFr(f.date_facture)}</p><Sign left="LE DIRECTEUR" />
      </Sheet>
    );
  },

  bordereau: ({ data: d }) => {
    const L = d.lignes;
    return (
      <Sheet format="a5" title="BORDEREAU JOURNALIER">
        <Info rows={[['Date du', dateFr(d.date)], ['Utilisateur', d.user]]} />
        <Table cols={[{ k: 'id', h: 'Doc' }, { k: 'nom', h: 'Client' }, { k: 'taux', h: 'Taux', r: 1, f: (v) => `${v}%` }, { k: 'brut', h: 'Brut', r: 1, f: m }, { k: 'remise', h: 'Rem.', r: 1, f: m }, { k: 'regle', h: 'Total R.', r: 1, f: m }]} rows={L} totals={{ brut: sum(L, 'brut'), remise: sum(L, 'remise'), regle: sum(L, 'regle') }} />
        <Info rows={[['Total brut', money(sum(L, 'brut'))], ['Total remise', money(sum(L, 'remise'))], ['Total recouvré', money(sum(L, 'regle'))], ['Total assurance', money(sum(L, 'assure'))]]} />
      </Sheet>
    );
  },

  'audit-recettes': ({ data: d }) => (
    <Sheet format="a5" title="AUDIT DES RECETTES"><p>{period(d)}</p>
      <Table cols={[{ k: 'id_date', h: 'Date', f: (v) => dateFr(v) }, { k: 'id_prestation', h: 'Prestation' }, { k: 'quantite', h: 'Qté', r: 1 }, { k: 'total', h: 'Brut', r: 1, f: m }, { k: 'part_assurance', h: 'Assur.', r: 1, f: m }, { k: 'part_cli', h: 'Client', r: 1, f: m }]} rows={d.lignes} totals={{ total: sum(d.lignes, 'total'), part_assurance: sum(d.lignes, 'part_assurance'), part_cli: sum(d.lignes, 'part_cli') }} />
    </Sheet>),

  'audit-assurances': ({ data: d }) => (
    <Sheet format="a4" title="AUDIT DES ASSURANCES"><p>{period(d)}</p>
      <Table cols={[{ k: 'assurance', h: 'Assureur' }, { k: 'entreprise', h: 'Entreprise' }, { k: 'id_date', h: 'Date', f: (v) => dateFr(v) }, { k: 'id_dossier', h: 'Doc' }, { k: 'nom_cli', h: 'Client' }, { k: 'id_prestation', h: 'Prestation' }, { k: 'quantite', h: 'Qté', r: 1 }, { k: 'part_assurance', h: 'Part assur.', r: 1, f: m }]} rows={d.lignes} totals={{ part_assurance: sum(d.lignes, 'part_assurance') }} />
    </Sheet>),

  'audit-vacataires': ({ data: d }) => (
    <Sheet format="a4" title="AUDIT DES VACATIONS"><p>{period(d)}</p>
      <Table cols={[{ k: 'nom_employe', h: 'Vacataire' }, { k: 'id_date', h: 'Date', f: (v) => dateFr(v) }, { k: 'id_dossier', h: 'Doc' }, { k: 'id_prestation', h: 'Prestation' }, { k: 'quantite', h: 'Qté', r: 1 }, { k: 'brut', h: 'Montant', r: 1, f: m }, { k: 'part_bic', h: 'BIC (5%)', r: 1, f: m }, { k: 'part_vacataire', h: 'À payer', r: 1, f: m }]} rows={d.lignes} totals={{ brut: sum(d.lignes, 'brut'), part_bic: sum(d.lignes, 'part_bic'), part_vacataire: sum(d.lignes, 'part_vacataire') }} />
    </Sheet>),

  impayes: ({ data: d }) => (
    <Sheet format="a5" title="SITUATION DES IMPAYÉS"><p>{period(d)}</p>
      <Table cols={[{ k: 'id_cli', h: 'ID' }, { k: 'nom', h: 'Noms' }, { k: 'id_date', h: 'Date', f: (v) => dateFr(v) }, { k: 'total_cli', h: 'Total', r: 1, f: m }, { k: 'total_regle', h: 'Réglé', r: 1, f: m }, { k: 'reste', h: 'Reste', r: 1, f: m }]} rows={d.lignes} totals={{ total_cli: sum(d.lignes, 'total_cli'), total_regle: sum(d.lignes, 'total_regle'), reste: sum(d.lignes, 'reste') }} />
    </Sheet>),

  bulletin: ({ data: s }) => {
    const imposable = s.salaire_impo;
    const rows = [['Salaire de base', s.montant_brut], ['Prime', s.prime], ['Indemnités', s.indemnites], ['Prime d’ancienneté', s.anciennete], ['Total imposable', imposable], ['CNSS', -s.cnss], ['ITS', -s.its], ['Prélèvement FSSP (1%)', -s.fssp], ['Indemnités non imposables', s.indemnite_np], ['Avance sur salaire', -s.avance]];
    return (
      <Sheet format="a5" title="BULLETIN DE SALAIRE">
        <Info rows={[['Matricule', s.matricule], ['Nom', s.nom], ['Fonction', s.fonction], ['Période', `${MONTHS[s.mois - 1]} ${s.annee}`], ['Traité le', dateFr(s.date_salaire)]]} />
        <table><tbody>{rows.map(([l, v]) => <tr key={l} className={l === 'Total imposable' ? 'total' : ''}><td>{l}</td><td className="r">{money(v)}</td></tr>)}</tbody>
          <tfoot><tr><td>SALAIRE NET À PAYER</td><td className="r">{money(s.salaire_net)}</td></tr></tfoot></table>
        <Sign left="L’EMPLOYÉ(E)" right="LA COMPTABILITÉ" />
      </Sheet>
    );
  },

  'etat-salaires': ({ data: d }) => (
    <Sheet format="a4l" title={`ÉTAT DE SALAIRE — ${MONTHS[d.mois - 1]} ${d.annee}`}>
      <Table cols={[{ k: 'nom', h: 'Noms' }, { k: 'montant_brut', h: 'Salaire B.', r: 1, f: m }, { k: 'prime', h: 'Prime', r: 1, f: m }, { k: 'indemnites', h: 'Indem.', r: 1, f: m }, { k: 'cnss', h: 'CNSS', r: 1, f: m }, { k: 'its', h: 'ITS', r: 1, f: m }, { k: 'fssp', h: 'FSSP', r: 1, f: m }, { k: 'avance', h: 'Avance', r: 1, f: m }, { k: 'salaire_net', h: 'Salaire net', r: 1, f: m }, { k: 'sig', h: 'Signature', f: () => '' }]}
        rows={d.lignes} totals={Object.fromEntries(['montant_brut', 'prime', 'indemnites', 'cnss', 'its', 'fssp', 'avance', 'salaire_net'].map((k) => [k, sum(d.lignes, k)]))} />
    </Sheet>),

  avance: ({ data: a }) => (
    <Sheet format="a5" title="DÉCHARGE D’AVANCE SUR SALAIRE">
      <Info rows={[['Date du', dateFr(a.date_avance)], ['Matricule', a.matricule], ['Nom', a.nom], ['Fonction', a.fonction], ['Avance sur salaire du mois de', MONTHS[a.mois - 1]], ['Année', a.annee], ['Montant pris', money(a.montant)]]} />
      <Sign left="L’INTÉRESSÉ(E)" right="LA COMPTABILITÉ" />
    </Sheet>),

  piece: ({ data: p }) => {
    const rec = p.type_piece === 'Recette';
    return (
      <Sheet format="a5l" title={`PIÈCE DE CAISSE — ${rec ? 'RECETTE' : 'DÉPENSE'}`}>
        <Info rows={[[rec ? 'PCR N°' : 'PCD N°', p.id_piece], ['Date du', dateFr(p.date_piece)], [rec ? 'Déposant' : 'Bénéficiaire', p.beneficiaire_piece], ['Référence', p.reference_piece], ['Motif', p.intitule_piece], ['Montant', money(p.montant_piece)]]} />
        <div className="sign"><div>CAISSE</div><div>CONTRÔLE</div><div>{rec ? 'DÉPOSANT' : 'BÉNÉFICIAIRE'}</div></div>
      </Sheet>
    );
  },

  bilan: ({ data: b }) => (
    <Sheet format="a4" title={`BILAN MENSUEL — ${MONTHS[b.mois - 1]} ${b.annee}`}>
      <Info rows={[['Solde initial', money(b.initial)]]} />
      <table><thead><tr><th>Date</th><th>N° PC</th><th>Libellé des opérations</th><th className="r">Entrée</th><th className="r">Sortie</th></tr></thead>
        <tbody>{b.pieces.map((p) => <tr key={p.id_piece + p.type_piece}><td>{dateFr(p.date_piece)}</td><td>{p.id_piece}</td><td>{p.intitule_piece}<small> — {p.beneficiaire_piece}</small></td><td className="r">{p.type_piece === 'Recette' ? num(p.montant_piece) : ''}</td><td className="r">{p.type_piece !== 'Recette' ? num(p.montant_piece) : ''}</td></tr>)}</tbody>
        <tfoot><tr><td colSpan="3">Total</td><td className="r">{num(b.recettes)}</td><td className="r">{num(b.depenses)}</td></tr></tfoot></table>
      <Info rows={[['Solde final', money(b.final)]]} />
    </Sheet>),

  employes: ({ data: d }) => (
    <Sheet format="a4" title={`LISTE DU PERSONNEL${d.categorie ? ` — ${d.categorie}` : ''}`}>
      <Table cols={[{ k: 'nom', h: 'Nom' }, { k: 'fonction', h: 'Fonction' }, { k: 'categorie', h: 'Catégorie' }, { k: 'specialite', h: 'Spécialité' }, { k: 'tel', h: 'Téléphone' }]} rows={d.lignes} /></Sheet>),

  inventaire: ({ data: d }) => (
    <Sheet format="a4" title="INVENTAIRE DU MATÉRIEL">
      <Table cols={[{ k: 'designation', h: 'Désignation' }, { k: 'categorie', h: 'Catégorie' }, { k: 'service', h: 'Service' }, { k: 'nbre', h: 'Qté', r: 1 }, { k: 'cout', h: 'Coût', r: 1, f: m }, { k: 'total', h: 'Total', r: 1, f: m }, { k: 'etat', h: 'État' }]} rows={d.lignes} totals={{ total: sum(d.lignes, 'total') }} /></Sheet>),

  stock: ({ data: d }) => (
    <Sheet format="a4" title="ÉTAT DU STOCK">
      <Table cols={[{ k: 'produit', h: 'Produit' }, { k: 'date_stock', h: 'Maj', f: (v) => dateFr(v) }, { k: 'initial', h: 'Initial', r: 1 }, { k: 'ajout', h: 'Entrées', r: 1 }, { k: 'sortie', h: 'Sorties', r: 1 }, { k: 'expire', h: 'Périmés', r: 1 }, { k: 'vente', h: 'Ventes', r: 1 }, { k: 'reste', h: 'Reste', r: 1 }]} rows={d.lignes} /></Sheet>),

  produits: ({ data: d }) => (
    <Sheet format="a4" title="LISTE DES PRODUITS"><Table cols={[{ k: 'nom', h: 'Produit' }, { k: 'prix', h: 'Prix', r: 1, f: m }]} rows={d.lignes} /></Sheet>),

  ajouts: ({ data: d }) => (
    <Sheet format="a5" title={`ENTRÉES EN STOCK — ${dateFr(d.date)}`}><Table cols={[{ k: 'produit', h: 'Produit' }, { k: 'quantite', h: 'Quantité', r: 1 }, { k: 'users', h: 'Par' }]} rows={d.lignes} /></Sheet>),

  sorties: ({ data: d }) => (
    <Sheet format="a5" title={`SORTIES DE STOCK — ${dateFr(d.date)}`}><Table cols={[{ k: 'produit', h: 'Produit' }, { k: 'quantite', h: 'Quantité', r: 1 }, { k: 'lieu', h: 'Destination' }, { k: 'users', h: 'Par' }]} rows={d.lignes} /></Sheet>),

  logs: ({ data: d }) => (
    <Sheet format="a4" title="JOURNAL D’ACTIVITÉ"><p>{period(d)}</p>
      <Table cols={[{ k: 'date_heure', h: 'Date', f: (v) => dateTimeFr(v) }, { k: 'users', h: 'Utilisateur' }, { k: 'domaine', h: 'Domaine' }, { k: 'action', h: 'Action' }, { k: 'statut', h: 'Statut' }]} rows={d.lignes} /></Sheet>),
};

export const RENDERERS = { ...dossierRenderers, ...otherRenderers };
export const DOSSIER_TYPES = Object.keys(dossierRenderers);
export const PAGE_FORMATS = { a4: 'A4 portrait', a5: 'A5 portrait', a5l: 'A5 landscape', a4l: 'A4 landscape' };
// format de page par type (pour @page)
export const TYPE_FORMAT = { recu: 'A5 portrait', 'ordonnance': 'A5 portrait', 'ordonnance-prescrite': 'A5 portrait', 'fiche-medicale': 'A4 portrait', examen: 'A5 landscape', certificat: 'A5 landscape', labo: 'A5 landscape', piece: 'A5 landscape', 'etat-salaires': 'A4 landscape', bordereau: 'A5 portrait', 'audit-recettes': 'A5 portrait', impayes: 'A5 portrait', bulletin: 'A5 portrait', avance: 'A5 portrait', ajouts: 'A5 portrait', sorties: 'A5 portrait' };
