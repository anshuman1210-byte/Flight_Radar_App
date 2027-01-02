/** The files in a tar archive, as [name, text]. Each has a header of 512 bytes and is filled up to a multiple of that. */
export function* filesIn(tar) {
  const text = (from, length) => tar.toString('utf8', from, from + length).replace(/\0.*/s, '');
  for (let at = 0; tar[at]; ) {
    const size = parseInt(text(at + 124, 12), 8);
    yield [text(at, 100), tar.toString('utf8', at + 512, at + 512 + size)];
    at += 512 + Math.ceil(size / 512) * 512;
  }
}
