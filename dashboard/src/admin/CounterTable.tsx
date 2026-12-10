import { formatCount } from '../format'

/** A small "name → count" table for one family of counters; unknown names are shown as-is. */
export function CounterTable({ title, counts, labels = {}, empty }: {
  title: string
  counts: Record<string, number>
  labels?: Record<string, string>
  empty: string
}) {
  const rows = Object.entries(counts).sort((a, b) => b[1] - a[1])
  return (
    <section className="card">
      <h2 className="card-title">{title}</h2>
      {rows.length === 0 ? (
        <p className="empty">{empty}</p>
      ) : (
        <table className="data-table">
          <tbody>
            {rows.map(([name, count]) => (
              <tr key={name}>
                <td>{labels[name] ?? name}</td>
                <td>{formatCount(count)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
