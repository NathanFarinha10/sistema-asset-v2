-- AlterTable
ALTER TABLE "opportunities" ADD COLUMN     "client_name" TEXT,
ADD COLUMN     "owner_area_slug" TEXT;

-- As etapas do funil de fundos (Investment Solutions e Fundos Discricionários) mudaram em
-- 7/12/2026. Análise preliminar, Desenho do produto e Viabilidade viram Análise e Viabilidade;
-- Proposta vira Termos e Proposta; Aprovada vira Conclusão; Descartada vira Reprovada. A
-- Originação continua. O funil de investidores não muda.
UPDATE "opportunities"
SET "stage" = CASE "stage"
  WHEN 'analise' THEN 'analise_viabilidade'
  WHEN 'desenho' THEN 'analise_viabilidade'
  WHEN 'viabilidade' THEN 'analise_viabilidade'
  WHEN 'proposta' THEN 'termos_proposta'
  WHEN 'aprovada' THEN 'conclusao'
  WHEN 'descartada' THEN 'reprovada'
  ELSE "stage"
END
WHERE "area" IN ('investment_solutions', 'discricionarios');

UPDATE "opportunity_stage_events" AS e
SET "from_stage" = CASE e."from_stage"
      WHEN 'analise' THEN 'analise_viabilidade'
      WHEN 'desenho' THEN 'analise_viabilidade'
      WHEN 'viabilidade' THEN 'analise_viabilidade'
      WHEN 'proposta' THEN 'termos_proposta'
      WHEN 'aprovada' THEN 'conclusao'
      WHEN 'descartada' THEN 'reprovada'
      ELSE e."from_stage"
    END,
    "to_stage" = CASE e."to_stage"
      WHEN 'analise' THEN 'analise_viabilidade'
      WHEN 'desenho' THEN 'analise_viabilidade'
      WHEN 'viabilidade' THEN 'analise_viabilidade'
      WHEN 'proposta' THEN 'termos_proposta'
      WHEN 'aprovada' THEN 'conclusao'
      WHEN 'descartada' THEN 'reprovada'
      ELSE e."to_stage"
    END
FROM "opportunities" AS o
WHERE e."opportunity_id" = o."id"
  AND o."area" IN ('investment_solutions', 'discricionarios');