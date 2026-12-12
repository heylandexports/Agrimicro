import { Button } from '../ui'
import { formatNumber } from '../../lib/format'
import { bundledReference, REFERENCE_COLLECTIONS } from '../../services/reference'
import type { SeedResult } from '../../services/reference'

/**
 * Admin → Content → Reference library.
 *
 * Extracted from the Admin console rather than inlined there: the console is
 * gated behind a session and a loaded tab, neither of which a server-render
 * smoke test can reach, so inline markup would never actually be rendered by
 * `npm run smoke`. As its own component it is rendered on every smoke run.
 */
export function ReferenceLibrary({
  results,
  seeding,
  onSeed,
}: {
  results: SeedResult[] | null
  seeding: boolean
  onSeed: () => void
}) {
  return (
    <>
      <h3 style={{ fontSize: '0.95rem', marginTop: '1.2rem' }}>Reference library</h3>
      <p className="hint" style={{ marginTop: 2 }}>
        Schemes, vouchers and articles are curated content, not farmer data — a fresh Firebase project has none of
        them until this runs. Until it does, the Schemes and Awareness pages fall back to the bundled read-only copy.
      </p>
      <div className="table-wrap">
        <table className="gg">
          <thead>
            <tr>
              <th>Collection</th>
              <th>Bundled rows</th>
              <th>Last seed</th>
            </tr>
          </thead>
          <tbody>
            {REFERENCE_COLLECTIONS.map((collectionName) => {
              const result = results?.find((item) => item.collection === collectionName)
              return (
                <tr key={collectionName}>
                  <td>
                    <code>{collectionName}</code>
                  </td>
                  <td>{formatNumber(bundledReference<{ id: string }>(collectionName).length)}</td>
                  <td>
                    {result
                      ? `${formatNumber(result.added)} added, ${formatNumber(result.skipped)} already present`
                      : '—'}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div style={{ marginTop: '0.75rem' }}>
        <Button loading={seeding} onClick={onSeed}>
          Seed missing reference records
        </Button>
      </div>
      <p className="hint" style={{ marginTop: 8 }}>
        Seeding only adds documents that do not exist yet, so it never overwrites an administrator's edits. Writing
        reference content requires the <code>admin</code> custom claim — the rules refuse it for every other account.
      </p>
    </>
  )
}
