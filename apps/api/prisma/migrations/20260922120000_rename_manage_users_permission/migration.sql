-- Renomeia a chave `manage_users` para `view_users` dentro do JSON
-- users."customPermissions".
--
-- A permissão só liberava o GET da lista de usuários; criar, editar, excluir e
-- trocar permissão sempre foi exclusivo de ADMIN/DEV por regra fixa no
-- UpdateUserUseCase. O nome antigo fazia quem concedia acreditar que estava
-- concedendo gestão de usuários.
--
-- Mexe apenas nas linhas que têm a chave antiga, e preserva o valor (inclusive
-- `false`, que é significativo: chave presente vence o padrão do papel).
-- Se a linha já tiver `view_users`, o valor existente prevalece e a chave antiga
-- é só descartada — evita que a migração reverta uma exceção já recadastrada.
UPDATE users
   SET "customPermissions" =
         (("customPermissions" - 'manage_users')
          || jsonb_build_object(
               'view_users',
               COALESCE("customPermissions" -> 'view_users', "customPermissions" -> 'manage_users')
             ))
 WHERE "customPermissions" ? 'manage_users';
