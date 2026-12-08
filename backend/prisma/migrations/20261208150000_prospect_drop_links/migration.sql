-- Novos Ativos deixa de se ligar ao Cadastro e à esteira de Trading (8/12/2026): sai a ligação
-- do ativo em análise com o instrumento e com a operação.
ALTER TABLE "asset_prospects" DROP CONSTRAINT "asset_prospects_instrument_id_fkey";
ALTER TABLE "asset_prospects" DROP CONSTRAINT "asset_prospects_trade_operation_id_fkey";
ALTER TABLE "asset_prospects" DROP COLUMN "instrument_id";
ALTER TABLE "asset_prospects" DROP COLUMN "trade_operation_id";