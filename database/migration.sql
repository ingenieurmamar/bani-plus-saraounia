-- ============================================================
--  BANI+ v2 — Migration de la base `bani_plus` (MariaDB/MySQL)
--  À exécuter APRÈS l'import de bani_plus.sql (idempotent).
--  Ces changements comblent aussi les colonnes/tables utilisées par
--  les états Jasper (REPORT) mais absentes du dump d'origine.
-- ============================================================
SET NAMES utf8mb4;

-- 1) Sécurité des comptes ------------------------------------
ALTER TABLE users MODIFY password VARCHAR(255) NOT NULL;
-- La table users n'avait pas de clé primaire dans le dump
SET @has_pk := (SELECT COUNT(*) FROM information_schema.table_constraints
                WHERE table_schema = DATABASE() AND table_name = 'users' AND constraint_type = 'PRIMARY KEY');
SET @sql := IF(@has_pk = 0, 'ALTER TABLE users ADD PRIMARY KEY (username)', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS failed_attempts     INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS locked_until        DATETIME NULL,
  ADD COLUMN IF NOT EXISTS last_login          DATETIME NULL,
  ADD COLUMN IF NOT EXISTS token_version       INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS must_change_password TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Tous les comptes existants (mots de passe en clair) doivent en choisir un nouveau.
-- Les mots de passe sont re-hachés (bcrypt) à la 1re connexion ou via `npm run db:init`.
UPDATE users SET must_change_password = 1 WHERE password NOT LIKE '$2%';

-- 2) Colonnes manquantes utilisées par les états --------------
ALTER TABLE reglements ADD COLUMN IF NOT EXISTS id_cli VARCHAR(11) NULL;
UPDATE reglements r
   JOIN (SELECT DISTINCT id_dossier, id_cli FROM traitements) t ON t.id_dossier = r.id_dossier
   SET r.id_cli = t.id_cli
 WHERE r.id_cli IS NULL;

ALTER TABLE salaire ADD COLUMN IF NOT EXISTS fssp FLOAT NOT NULL DEFAULT 0;

-- clients.id est un code texte (ex. 13/24) : traitements.id_cli doit l'être aussi
ALTER TABLE traitements MODIFY id_cli VARCHAR(11) NOT NULL;

-- 3) Table des factures d'assurance (référencée par FACTURE.jrxml) ----
CREATE TABLE IF NOT EXISTS facture (
  id            INT NOT NULL AUTO_INCREMENT,
  profil        VARCHAR(100) NOT NULL,       -- nom de l'assurance
  debut         DATE NOT NULL,
  fin           DATE NOT NULL,
  date_facture  DATE NOT NULL,
  users         VARCHAR(50) DEFAULT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 4) Index de performance -------------------------------------
CREATE INDEX IF NOT EXISTS idx_traitements_dossier ON traitements (id_dossier);
CREATE INDEX IF NOT EXISTS idx_traitements_date    ON traitements (id_date);
CREATE INDEX IF NOT EXISTS idx_reglements_dossier  ON reglements (id_dossier);
CREATE INDEX IF NOT EXISTS idx_reglements_date     ON reglements (date_reglement);
CREATE INDEX IF NOT EXISTS idx_logs_date           ON logs (date_heure);
CREATE INDEX IF NOT EXISTS idx_decharge_c_date     ON decharge_c (annee, mois, date_piece);

-- 5) Rôles : normalisation de users.type ----------------------
UPDATE users SET type = 'Administrateur' WHERE LOWER(type) LIKE 'admin%';
