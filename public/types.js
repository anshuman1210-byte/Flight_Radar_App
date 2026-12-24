// Everyday names for the codes of common aircraft types.
export const TYPES = {
  A19N: 'Airbus A319neo', A20N: 'Airbus A320neo', A21N: 'Airbus A321neo', A318: 'Airbus A318', A319: 'Airbus A319',
  A320: 'Airbus A320', A321: 'Airbus A321', A332: 'Airbus A330-200', A333: 'Airbus A330-300', A339: 'Airbus A330-900',
  A359: 'Airbus A350-900', A35K: 'Airbus A350-1000', A388: 'Airbus A380', BCS1: 'Airbus A220-100', BCS3: 'Airbus A220-300',
  AT72: 'ATR 72', AT75: 'ATR 72-500', AT76: 'ATR 72-600', B38M: 'Boeing 737 MAX 8', B39M: 'Boeing 737 MAX 9',
  B737: 'Boeing 737-700', B738: 'Boeing 737-800', B739: 'Boeing 737-900', B744: 'Boeing 747-400', B748: 'Boeing 747-8',
  B752: 'Boeing 757-200', B763: 'Boeing 767-300', B772: 'Boeing 777-200', B77L: 'Boeing 777-200LR', B77W: 'Boeing 777-300ER',
  B788: 'Boeing 787-8', B789: 'Boeing 787-9', B78X: 'Boeing 787-10', C172: 'Cessna 172', C208: 'Cessna Caravan',
  CRJ7: 'CRJ-700', CRJ9: 'CRJ-900', DH8D: 'Dash 8-400', E170: 'Embraer E170', E75L: 'Embraer E175', E75S: 'Embraer E175',
  E190: 'Embraer E190', E195: 'Embraer E195', E290: 'Embraer E190-E2', E295: 'Embraer E195-E2', P28A: 'Piper Cherokee',
  PC12: 'Pilatus PC-12', SR22: 'Cirrus SR22',
};

/** Codes of the types with a word in their name that starts like this, such as "747" or "Airbus A380". */
export const typeCodes = (name) =>
  Object.keys(TYPES).filter((code) => ` ${TYPES[code].toUpperCase()}`.includes(` ${name.toUpperCase()}`));
