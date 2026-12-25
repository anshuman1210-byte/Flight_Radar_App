// A picture of a flight to send to others: the map as it is on the screen, with the flight's facts and the credits below.
const SCALE = 1.5; // pixels per unit, so that it stays sharp on phones

// Everything in units: size of the picture, height of the map in it, edges, and the text sizes.
const WIDE = { width: 1200, height: 680, map: 420, edge: 44, title: 52, text: 21, code: 40, small: 17, value: 26, credit: 12.5 };
const TALL = { width: 1080, height: 1350, map: 650, edge: 52, title: 84, text: 34, code: 64, small: 27, value: 40, credit: 18 };

/** The shape that suits a map of this size. A tall picture without a route has more room for the map. */
export const shapeFor = ({ width, height }, onRoute = true) => (width > height ? WIDE : onRoute ? TALL : { ...TALL, map: 820 });

/**
 * The part of the map to show, as { x, y, width, height }: as large as fits, from the top because the panel covers
 * the rest, and lower only where the plane would be close to the edge.
 */
export function cropFor(map, shape, plane) {
  const width = Math.min(map.width, (map.height * shape.width) / shape.map);
  const height = (width * shape.map) / shape.width;
  const within = (value, most) => Math.min(Math.max(value, 0), most);
  return { x: within(plane.x - width / 2, map.width - width), y: within(plane.y - height * .8, map.height - height), width, height };
}

/** Text in lines that are no wider than `width`. `measure` tells the width of a text. */
export function linesOf(text, width, measure) {
  const lines = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && measure(longer) <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

/** The text, or its start when it is wider than `width`. */
export function shortened(text, width, measure) {
  if (measure(text) <= width) return text;
  let end = text.length;
  while (end > 1 && measure(`${text.slice(0, end).trimEnd()}…`) > width) end--;
  return `${text.slice(0, end).trimEnd()}…`;
}

/** Links are lost in a picture, so it has to say where the map's terms are. */
export const creditText = (text) => text.replace(/\s+/g, ' ').replace(/OpenStreetMap(?!.*OpenStreetMap)/, 'OpenStreetMap (openstreetmap.org/copyright)').trim();

/**
 * Draws the picture on a canvas. `flight` has the texts: { title, lines, alert, from, to, done, progress, lands, facts, time, credits },
 * where `from` and `to` are { code, city } or null, and `done` is the part of the route flown.
 */
export function drawPicture(canvas, { photo, crop, shape, flight, colors }) {
  const { width, height, edge } = shape;
  Object.assign(canvas, { width: width * SCALE, height: height * SCALE });
  const c = canvas.getContext('2d');
  c.scale(SCALE, SCALE);
  c.fillStyle = colors.paper;
  c.fillRect(0, 0, width, height);
  c.imageSmoothingQuality = 'high';
  c.drawImage(photo, crop.x, crop.y, crop.width, crop.height, 0, 0, width, shape.map);
  c.fillStyle = colors.magenta;
  c.fillRect(0, shape.map, 14, height - shape.map);

  const font = (size, bold) => (c.font = `${bold ? 700 : 400} ${size}px B612, 'Trebuchet MS', sans-serif`);
  const measure = (text) => c.measureText(text).width;
  const write = (text, x, y, size, { bold = false, color = colors.ink, align = 'left', most = width } = {}) => {
    font(size, bold);
    Object.assign(c, { fillStyle: color, textAlign: align });
    c.fillText(shortened(text, most, measure), x, y);
  };
  const soft = { color: colors.soft };
  const right = width - edge;

  // Who it is: on the left of a wide picture, above the rest in a tall one.
  const wide = width > height;
  const column = wide ? { x: 480, width: right - 480 } : { x: edge, width: right - edge };
  const own = wide ? column.x - edge - 36 : column.width;
  let y = shape.map + (wide ? 22 : 30) + shape.title * .8;
  write(flight.title, edge, y, shape.title, { bold: true, most: own });
  for (const line of flight.lines) write(line, edge, y += shape.text * (line === flight.lines[0] ? 1.7 : 1.4), shape.text, { ...soft, most: own });
  font(shape.small, true);
  for (const line of linesOf(flight.alert, own, measure)) write(line, edge, y += shape.small * 1.45, shape.small, { bold: true, color: colors.magenta });
  if (!wide) write(flight.time, edge, y += shape.text * 1.4, shape.text, { ...soft, most: own });

  // The route, with the plane on its way.
  let top = wide ? shape.map + 22 : y + shape.text * 1.1;
  if (flight.from && flight.to) {
    const codeAt = top + shape.code * .8;
    const cityAt = codeAt + shape.small * 1.45;
    for (const [{ code, city }, x, align] of [[flight.from, column.x, 'left'], [flight.to, column.x + column.width, 'right']]) {
      write(code, x, codeAt, shape.code, { bold: true, align });
      write(city, x, cityAt, shape.small, { ...soft, align, most: column.width * .45 });
    }
    font(shape.code, true);
    const [start, end] = [column.x + measure(flight.from.code) + 26, column.x + column.width - measure(flight.to.code) - 26];
    const lineAt = codeAt - shape.code * .36;
    const plane = start + (end - start) * flight.done;
    for (const [from, to, color] of [[plane, end, colors.line], [start, plane, colors.magenta]]) {
      c.fillStyle = color;
      c.fillRect(from, lineAt - 2, to - from, 4);
    }
    c.beginPath();
    c.arc(plane, lineAt, shape.small * .5, 0, 7);
    c.fill();
    top = cityAt + shape.small * 1.6;
    write(flight.lands, column.x + column.width, top, shape.small, { align: 'right' });
    write(flight.progress, column.x, top, shape.small, { most: column.width - measure(flight.lands) - 16 });
    top += shape.small * .9;
  }

  // How high and how fast.
  c.fillStyle = colors.line;
  c.fillRect(column.x, top, column.width, 1);
  let x = column.x;
  for (const [name, value, share] of flight.facts) {
    const most = column.width * share - 12;
    write(name, x, top + shape.small * 1.7, shape.small, { ...soft, most });
    write(value, x, top + shape.small * 1.7 + shape.value * 1.2, shape.value, { bold: true, most });
    x += column.width * share;
  }

  font(shape.credit);
  const credits = linesOf(flight.credits, right - edge, measure);
  const creditsAt = height - 12 - (credits.length - 1) * shape.credit * 1.4;
  if (wide) write(flight.time, edge, creditsAt - shape.credit * 2.2, shape.small, { ...soft, most: own });
  credits.forEach((line, i) => write(line, edge, creditsAt + i * shape.credit * 1.4, shape.credit, soft));
}
