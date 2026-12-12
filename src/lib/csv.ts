/** Client-side CSV export + import (Export / Import pages). No server round-trip. */

function escapeCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value)
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`
  return text
}

export function toCsv(rows: Array<Record<string, unknown>>, columns?: string[]): string {
  if (rows.length === 0) return ''
  const keys = columns ?? Object.keys(rows[0])
  const header = keys.map(escapeCell).join(',')
  const body = rows.map((row) => keys.map((key) => escapeCell(row[key])).join(',')).join('\r\n')
  return `${header}\r\n${body}`
}

export function downloadCsv(filename: string, rows: Array<Record<string, unknown>>, columns?: string[]): void {
  const csv = toCsv(rows, columns)
  if (!csv) return
  // BOM keeps ₹ and Tamil text readable in Excel.
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/**
 * RFC 4180 CSV parser: quoted cells, escaped quotes, CRLF/LF, and a UTF-8 BOM
 * (Excel writes one on every file). Blank lines are dropped.
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false
  const source = text.replace(/^\uFEFF/, '')

  const pushRow = () => {
    row.push(cell)
    cell = ''
    if (row.some((value) => value.trim() !== '')) rows.push(row)
    row = []
  }

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]
    if (inQuotes) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"'
          index += 1
        } else {
          inQuotes = false
        }
      } else {
        cell += char
      }
    } else if (char === '"') {
      inQuotes = true
    } else if (char === ',') {
      row.push(cell)
      cell = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[index + 1] === '\n') index += 1
      pushRow()
    } else {
      cell += char
    }
  }
  pushRow()
  return rows
}

/** Rows → objects keyed by header, for the importer. */
export function csvToRecords(text: string): Array<Record<string, string>> {
  const [header, ...body] = parseCsv(text)
  if (!header) return []
  const keys = header.map((key) => key.trim().toLowerCase())
  return body.map((row) => {
    const record: Record<string, string> = {}
    keys.forEach((key, index) => {
      record[key] = (row[index] ?? '').trim()
    })
    return record
  })
}
