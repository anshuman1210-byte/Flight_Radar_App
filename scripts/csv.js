// Reads the lists of OurAirports, which are in the public domain.

/** Splits one CSV line, where fields may be quoted and hold commas. */
const fields = (line) =>
  [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map(([, v]) => (v.startsWith('"') ? v.slice(1, -1).replaceAll('""', '"') : v));

export async function table(file) {
  const res = await fetch(`https://davidmegginson.github.io/ourairports-data/${file}.csv`);
  if (!res.ok) throw new Error(`OurAirports returned an error (${res.status}).`);
  const [head, ...lines] = (await res.text()).trim().split(/\r?\n/);
  const names = fields(head).filter(Boolean);
  return lines.map((line) => {
    const values = fields(line);
    return Object.fromEntries(names.map((name, i) => [name, values[i]]));
  });
}
