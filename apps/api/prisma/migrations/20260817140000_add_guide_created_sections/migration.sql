-- Seções do guia CRIADAS pelo sistema, além das corrigidas.
--
-- Mesma tabela de propósito: a página mescla as duas coisas no mesmo passo, e uma
-- segunda tabela obrigaria dois caminhos de leitura para o mesmo tipo de dado.
-- Numa correção de seção do template estas colunas ficam nulas — título, número e
-- grupo continuam vindo do gerado.
--
-- A âncora de uma seção criada usa prefixo `c` (c1, c2…), não `s`: se o template
-- ganhar uma s15 amanhã, ela não colide com nada criado pela tela.

ALTER TABLE "guide_section_overrides"
    ADD COLUMN "createdInSystem" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "title"           TEXT,
    ADD COLUMN "number"          TEXT,
    ADD COLUMN "groupName"       TEXT,
    ADD COLUMN "sortOrder"       INTEGER;

-- As consultas são "traga as seções criadas, na ordem" — indexar só as criadas
-- mantém o índice do tamanho da exceção.
CREATE INDEX "guide_section_overrides_created_idx"
    ON "guide_section_overrides"("sortOrder")
    WHERE "createdInSystem" = true;
