// Names for the three-letter codes that start airline callsigns, so people can filter by name.
export const AIRLINES = {
  AAL: 'American Airlines', AAR: 'Asiana Airlines', ABY: 'Air Arabia', ACA: 'Air Canada', AFR: 'Air France',
  AIC: 'Air India', AKJ: 'Akasa Air', ALK: 'SriLankan Airlines', AMX: 'Aeromexico', ANA: 'All Nippon Airways',
  ANZ: 'Air New Zealand', ASA: 'Alaska Airlines', AUA: 'Austrian Airlines', AVA: 'Avianca', AXB: 'Air India Express',
  AXM: 'AirAsia', AZU: 'Azul', BAW: 'British Airways', BEL: 'Brussels Airlines', BTI: 'airBaltic', CAL: 'China Airlines',
  CCA: 'Air China', CES: 'China Eastern', CLX: 'Cargolux', CMP: 'Copa Airlines', CPA: 'Cathay Pacific',
  CSN: 'China Southern', DAL: 'Delta Air Lines', DLH: 'Lufthansa', EIN: 'Aer Lingus', ETD: 'Etihad Airways',
  ETH: 'Ethiopian Airlines', EVA: 'EVA Air', EWG: 'Eurowings', EXS: 'Jet2', EZY: 'easyJet', FDB: 'flydubai',
  FDX: 'FedEx', FFT: 'Frontier Airlines', FIN: 'Finnair', GFA: 'Gulf Air', GIA: 'Garuda Indonesia', GLO: 'Gol',
  GTI: 'Atlas Air', HAL: 'Hawaiian Airlines', HVN: 'Vietnam Airlines', IBE: 'Iberia', ICE: 'Icelandair', IGO: 'IndiGo',
  ITY: 'ITA Airways', JAL: 'Japan Airlines', JBU: 'JetBlue', JST: 'Jetstar', KAC: 'Kuwait Airways', KAL: 'Korean Air',
  KLM: 'KLM', KQA: 'Kenya Airways', LAN: 'LATAM', LNI: 'Lion Air', LOT: 'LOT Polish Airlines', MAS: 'Malaysia Airlines',
  MSR: 'EgyptAir', NOZ: 'Norwegian', OMA: 'Oman Air', PAL: 'Philippine Airlines', PGT: 'Pegasus',
  PIA: 'Pakistan International', QFA: 'Qantas', QTR: 'Qatar Airways', RAM: 'Royal Air Maroc', RJA: 'Royal Jordanian',
  RYR: 'Ryanair', SAA: 'South African Airways', SAS: 'SAS', SEJ: 'SpiceJet', SIA: 'Singapore Airlines',
  SKW: 'SkyWest', SVA: 'Saudia', SWA: 'Southwest Airlines', SWR: 'Swiss', TAP: 'TAP Air Portugal', TGW: 'Scoot',
  THA: 'Thai Airways', THY: 'Turkish Airlines', TRA: 'Transavia', TVF: 'Transavia France', UAE: 'Emirates',
  UAL: 'United Airlines', UPS: 'UPS', VIR: 'Virgin Atlantic', VLG: 'Vueling', VOZ: 'Virgin Australia', WJA: 'WestJet',
  WZZ: 'Wizz Air',
};

/** Codes of the airlines whose name starts with these letters. */
export const airlineCodes = (name) =>
  Object.keys(AIRLINES).filter((code) => AIRLINES[code].toUpperCase().startsWith(name.toUpperCase()));
