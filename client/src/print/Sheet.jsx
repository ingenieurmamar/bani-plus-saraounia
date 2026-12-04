import { useAuth } from '../context/AuthContext.jsx';

/** Feuille imprimable avec en-tête du cabinet (équivalent de ENTETE.jrxml). */
export default function Sheet({ format = 'a5', title, children, noFooter }) {
  const { entete: e = {}, user } = useAuth();
  const printed = new Date().toLocaleString('fr-FR');
  return (
    <div className={`sheet ${format}`}>
      {e.logo && <div className="watermark"><img src={e.logo} alt="" /></div>}
      <div className="head">
        <div>{e.logo && <img src={e.logo} alt="Logo" />}</div>
        <div>
          {e.ministere_pays && <small>{e.ministere_pays}</small>}
          <div className="org">{e.nom_ecole || 'BANI+'}</div>
          {e.devise_ecole && <small>{e.devise_ecole}</small>}
          <small>{[e.adresse_ecole, e.ville, e.tel_ecole, e.email_ecole].filter(Boolean).join(' · ')}</small>
        </div>
        <div />
      </div>
      {title && <h2 className="title">{title}</h2>}
      {children}
      {!noFooter && <div className="foot"><span>Imprimé le {printed} par {user?.nom}</span><span>BANI+ · Gestion de cabinet de soins</span></div>}
    </div>
  );
}

export const Sign = ({ left = 'LE MÉDECIN', right, cachet }) => {
  const { entete: e = {} } = useAuth();
  return (
    <div className="sign">
      <div>{left}</div>
      {right && <div>{right}</div>}
      {cachet && e.cachet && <img src={e.cachet} alt="" style={{ maxHeight: 60, alignSelf: 'center' }} />}
    </div>
  );
};

export const Info = ({ rows }) => (
  <div className="info">{rows.filter(Boolean).map(([k, v]) => <div key={k}><b>{k} :</b> {v}</div>)}</div>
);
