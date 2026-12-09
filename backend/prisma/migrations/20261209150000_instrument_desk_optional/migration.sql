-- A mesa saiu do sistema (9/12/2026, adendo do ADR 0012): nada mais lê nem grava a mesa do
-- instrumento. A coluna fica, só deixa de ser obrigatória, e as versões antigas guardam o
-- valor que tinham. Nada é apagado.

-- AlterTable
ALTER TABLE "instrument_versions" ALTER COLUMN "desk" DROP NOT NULL;