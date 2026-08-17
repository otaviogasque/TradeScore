-- Edição do guia de uso (/docs) pelo próprio sistema, uma linha por SEÇÃO editada.
--
-- O guia continua nascendo do template em docs/_build e sendo gerado para dentro
-- do app; esta tabela guarda só as seções corrigidas pela tela. A página usa a
-- versão salva quando existe e a gerada quando não existe, seção por seção.
--
-- Tabela própria, e não uma linha em `settings`: a resposta de GET /settings é
-- carregada inteira pelo app e o guia tem ~150 KB de conteúdo.

CREATE TABLE "guide_section_overrides" (
    "id"          TEXT NOT NULL,
    "sectionId"   TEXT NOT NULL,
    "blocks"      JSONB NOT NULL,
    -- Versão do guia gerado sobre a qual a edição foi feita. Serve para a tela
    -- avisar quando o template avançou e a edição ficou sobre base antiga.
    "baseVersion" TEXT NOT NULL,
    "updatedById" TEXT,
    "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"   TIMESTAMP(3) NOT NULL,

    CONSTRAINT "guide_section_overrides_pkey" PRIMARY KEY ("id")
);

-- Uma edição por seção: salvar de novo substitui a anterior (upsert por sectionId).
CREATE UNIQUE INDEX "guide_section_overrides_sectionId_key"
    ON "guide_section_overrides"("sectionId");

-- SET NULL: desativar o usuário que editou não pode apagar a correção do guia.
ALTER TABLE "guide_section_overrides"
    ADD CONSTRAINT "guide_section_overrides_updatedById_fkey"
    FOREIGN KEY ("updatedById") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
