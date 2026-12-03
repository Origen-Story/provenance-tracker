// One opaque reference to an asset.
//
// The pure modules (matching, composition, breakdown, the manifest builder,
// auto-linking) name an asset by its `ref` and nothing else: they compare
// refs, use them as map keys and never look inside. Where a ref comes from is
// the caller's business.
//
// In a catalog every asset has one stable id, and that id, as text, is its
// ref (catalog/timelines.ts, core-node's signing). Before the catalogs the
// app kept assets in three tables and a ref was "<table kind>:<row id>"
// ("produced:12"); the helpers for that shape went with the one-off Postgres
// migration (D93).

export type AssetRef = string;
