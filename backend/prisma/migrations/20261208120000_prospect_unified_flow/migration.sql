-- Novos Ativos (8/12/2026): fluxo único, ficha por classe de ativo, atribuição a uma fila e
-- pareceres por etapa.

-- A esteira por tipo (`track`) vira a classe de ativo. O crédito estruturado e as cotas de FIDC
-- são crédito privado; as cotas de FII, ativos reais; as demais cotas, multiestratégia.
ALTER TABLE "asset_prospects" RENAME COLUMN "track" TO "asset_class";

UPDATE "asset_prospects"
SET "asset_class" = CASE "category"
  WHEN 'cota_fii' THEN 'ativos_reais'
  WHEN 'cota_fundo' THEN 'multiestrategia'
  ELSE 'credito_privado'
END;

ALTER INDEX "asset_prospects_track_stage_idx" RENAME TO "asset_prospects_asset_class_stage_idx";

-- AlterTable
ALTER TABLE "asset_prospects" ADD COLUMN     "details" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "owner_area_slug" TEXT;

-- As etapas das duas esteiras passam para o fluxo único: originacao, analise, due_diligence,
-- analise_final, conclusao e, no fim, aprovado ou reprovado. O histórico de etapas acompanha.
UPDATE "asset_prospects" SET "stage" = CASE "stage"
  WHEN 'analise_preliminar' THEN 'analise'
  WHEN 'regulamento' THEN 'analise'
  WHEN 'gestor' THEN 'due_diligence'
  WHEN 'credito' THEN 'analise_final'
  WHEN 'carteira' THEN 'analise_final'
  WHEN 'termos' THEN 'conclusao'
  WHEN 'recomendado' THEN 'aprovado'
  WHEN 'descartado' THEN 'reprovado'
  ELSE "stage"
END;

UPDATE "asset_prospect_stage_events" SET "from_stage" = CASE "from_stage"
  WHEN 'analise_preliminar' THEN 'analise'
  WHEN 'regulamento' THEN 'analise'
  WHEN 'gestor' THEN 'due_diligence'
  WHEN 'credito' THEN 'analise_final'
  WHEN 'carteira' THEN 'analise_final'
  WHEN 'termos' THEN 'conclusao'
  WHEN 'recomendado' THEN 'aprovado'
  WHEN 'descartado' THEN 'reprovado'
  ELSE "from_stage"
END;

UPDATE "asset_prospect_stage_events" SET "to_stage" = CASE "to_stage"
  WHEN 'analise_preliminar' THEN 'analise'
  WHEN 'regulamento' THEN 'analise'
  WHEN 'gestor' THEN 'due_diligence'
  WHEN 'credito' THEN 'analise_final'
  WHEN 'carteira' THEN 'analise_final'
  WHEN 'termos' THEN 'conclusao'
  WHEN 'recomendado' THEN 'aprovado'
  WHEN 'descartado' THEN 'reprovado'
  ELSE "to_stage"
END;

-- CreateTable
CREATE TABLE "asset_prospect_opinions" (
    "id" TEXT NOT NULL,
    "prospect_id" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "verdict" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "by" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_prospect_opinions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "asset_prospect_opinions_prospect_id_stage_at_idx" ON "asset_prospect_opinions"("prospect_id", "stage", "at");

-- AddForeignKey
ALTER TABLE "asset_prospect_opinions" ADD CONSTRAINT "asset_prospect_opinions_prospect_id_fkey" FOREIGN KEY ("prospect_id") REFERENCES "asset_prospects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
