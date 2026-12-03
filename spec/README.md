# spec/

The formats that other people's software relies on. Each has a version number, each version has its own schema file, and an older version's file stays here after a newer one arrives, so anything written in that version can still be read and checked.

| Format                                                                                                                   | Version | Schema                                                                 | Written by                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------ | ------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Creator statement: the data of the C2PA assertion `org.provenancetracker.creator_statement`, signed into a finished film | 3       | [`creator-statement.v3.schema.json`](creator-statement.v3.schema.json) | `buildCreatorStatement` in [`packages/core/src/manifest/build.js`](../packages/core/src/manifest/build.js)             |
| Public export: `<name>.provenance.json`, what the public viewer reads                                                    | 3       | [`public-export.v3.schema.json`](public-export.v3.schema.json)         | `buildPublicExport` in [`packages/core/src/manifest/public-export.js`](../packages/core/src/manifest/public-export.js) |
| Public export, format 2 (until D72): no fingerprint of the signing certificate. The viewer still reads it                | 2       | [`public-export.v2.schema.json`](public-export.v2.schema.json)         | read by `public-viewer/src/model.js`; no longer written                                                                |
| Public export, format 1 (until D57): one `signature` block, no identity, no addresses. The viewer still reads it         | 1       | [`public-export.v1.schema.json`](public-export.v1.schema.json)         | `buildPublicExportV1`, kept for the Postgres migration's byte-for-byte check                                           |

The catalog, one SQLite file per project, is also a format with a version, with its opening and upgrade rules in docs/decisions.md D26. Each format's SQL is written from its source by `npm run catalog:write`:

- [`catalog/catalog.v1.sql`](catalog/catalog.v1.sql), format 1, from [`schema-v1.ts`](../packages/core/src/catalog/schema-v1.ts): the first real catalogs were written in it (D35).
- [`catalog/catalog.v2.sql`](catalog/catalog.v2.sql), format 2, from [`schema-v2.ts`](../packages/core/src/catalog/schema-v2.ts): format 1 plus `publications`, where a signed copy is published (D56).
- [`catalog/catalog.v3.sql`](catalog/catalog.v3.sql), format 3, from [`schema-v3.ts`](../packages/core/src/catalog/schema-v3.ts): format 2 plus who saved a statement, an identifier for a credited person, each file's path folded for search, and the identity link held to https (D75). The current format.

All three are released, so none changes: a change is format 4, with an upgrade step. Opening an older catalog upgrades it to format 3, one format at a time.

The origin classes used in the statement and the export are IPTC Digital Source Type codes or `unknown`; their definitions and colours are in [`docs/vocabulary.md`](../docs/vocabulary.md).

## An example

[`public-viewer/example/example.provenance.json`](../public-viewer/example/example.provenance.json) is a public export of a made-up film, in the current format. It is written by a script beside it that runs the real builders, and a test holds it to what that script writes and to the schema.

## How the schemas are kept true

Tests build each format from fixtures and validate it against its schema, which forbids fields it does not describe (`additionalProperties: false`), so a builder and its schema cannot drift apart without a failing test. The statements signed into the project's own films were also checked against the creator statement schema when it was written (docs/decisions.md D25).

## Changing a format

A change that a reader of the current version could misread (a field removed, renamed or given a new meaning) is a new version: bump the version constant in the builder, add a new schema file, and leave the old one. So is adding a field, even an optional one: every object in these schemas forbids fields it does not describe, so a reader holding the current schema would refuse a file that carried one more. A new version keeps the old schema beside the new one, and a reader says which versions it reads.

## Addresses

The label `org.provenancetracker.creator_statement` is the reverse of `provenancetracker.org`, a domain the project holds (D5, D18). Each schema's `$id` is its GitHub address until that domain serves the schemas at stable addresses.

## License

The text of these specifications (this README and the titles and descriptions in the schemas) is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): anyone may implement, quote or adapt it with credit. The schema and SQL files, as files software reads, are under the Apache License 2.0 like the code. [LICENSE](LICENSE) in this folder says exactly what each covers.
