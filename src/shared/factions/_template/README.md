# Como adicionar um novo tema de peças

1. Duplique a pasta `_template` dentro de `src/shared/factions/` (por exemplo: `src/shared/factions/dragon-ball/`).
2. Edite `index.ts` com `id`, `name`, `universe`, `alignment`, `description`, cores do emblema e, se quiser, `defaultPalette` e `defaultPiece` compartilhados por todo o conjunto.
3. Ajuste as 6 peças em `pieces.ts` (`king`, `queen`, `rook`, `bishop`, `knight`, `pawn`). Campos omitidos são herdados automaticamente de `defaultPiece`/`defaultPalette` e dos padrões base de cada função em `../base-faction.ts`.
4. Importe e adicione `new SuaFaccao()` no array `FACTION_SETS` em `src/shared/factions/index.ts`.
