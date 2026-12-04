/**
 * Calcul de paie.
 * ⚠ À FAIRE VALIDER par votre comptable : les taux ci-dessous reprennent les libellés du bulletin
 * Jasper (CNSS 5,25 %, FSSP 1 %). Le barème ITS est un barème MENSUEL PAR TRANCHES paramétrable :
 * remplacez ITS_BRACKETS par le barème légal en vigueur dans votre pays.
 */
export const PAYROLL = {
  cnssRate: 0.0525,
  fsspRate: 0.01,
  // [plafond de tranche (FCFA/mois, base imposable après CNSS), taux]
  ITS_BRACKETS: [
    [50000, 0.0],
    [130000, 0.10],
    [280000, 0.15],
    [Infinity, 0.25],
  ],
};

export function computeIts(taxable) {
  let remaining = Math.max(taxable, 0);
  let prev = 0;
  let tax = 0;
  for (const [cap, rate] of PAYROLL.ITS_BRACKETS) {
    const slice = Math.min(remaining, cap - prev);
    if (slice > 0) tax += slice * rate;
    remaining -= slice;
    prev = cap;
    if (remaining <= 0) break;
  }
  return Math.round(tax);
}

export function computePayroll({ base, prime = 0, indemnites = 0, indemnite_np = 0, avance = 0, anciennete = 0 }) {
  const salaire_impo = base + prime + indemnites + anciennete;           // total imposable
  const cnss = Math.round(salaire_impo * PAYROLL.cnssRate);
  const fssp = Math.round(salaire_impo * PAYROLL.fsspRate);
  const its = computeIts(salaire_impo - cnss);
  const salaire_net = salaire_impo - cnss - its - fssp + indemnite_np - avance;
  return { montant_brut: base, prime, indemnites, indemnite_np, anciennete, avance, salaire_impo, cnss, fssp, its, salaire_net };
}
