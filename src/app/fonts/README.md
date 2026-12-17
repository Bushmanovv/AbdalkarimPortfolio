# Self-hosted fonts

Loaded with `next/font/local` in `src/app/layout.tsx`. Builds no longer
need to reach Google Fonts.

| File | Family | Version | Axes | Subset | SHA-256 |
|---|---|---|---|---|---|
| `Geist-Latin-wght.woff2` | Geist | 1.800 | wght 100–900 | Google Fonts "latin" | `9b6f5ff45b278c744b5f379a2c4ecbaf858a842b8eaf82ac8d21b699ca16c608` |
| `JetBrainsMono-Latin-wght.woff2` | JetBrains Mono | 2.211 | wght 100–800 | Google Fonts "latin" | `1e06740a02a443fb7f3eeda8fcaa685a0f6c620e3f01e6666e847295469ce3ad` |

## Provenance

Both files are the exact bytes `next/font/google` had already served this site.
They were taken from the local Next.js build cache (`.next/dev/static/media`), so
nothing was downloaded for this migration.

The family name, version, axes and license URL were checked in each file's
`name` and `fvar` tables.

Before the migration the site requested only the `latin` subset (`subsets:
["latin"]`). Google's other subsets of these families (latin-ext, cyrillic,
greek, vietnamese) contain no character used in the site's text: the
remaining non-Latin symbols, such as arrows, box drawing and ⌘, are in none
of the subsets and fall back to system fonts, as they did before.

To refresh these files or add a subset, use a trusted network. Take the files
from the upstream releases:

- <https://github.com/vercel/geist-font>
- <https://github.com/JetBrains/JetBrainsMono>

Update this table afterwards.

## License

Both families are licensed under the SIL Open Font License 1.1. The full text
is in `OFL-Geist.txt` and `OFL-JetBrainsMono.txt`.

Each license file starts with the copyright line embedded in its font. The
license text itself is the standard OFL 1.1, copied from a local OFL.txt.
