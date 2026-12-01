function decimalParts(weight) {
  const [mantissa, exponent = '0'] = String(weight).split('e');
  const [whole, fraction = ''] = mantissa.split('.');
  return { units: BigInt(whole + fraction), places: fraction.length - Number(exponent) };
}

export function scaleEdgeWeights(edges) {
  const weights = edges.map(({ w }) => decimalParts(w));
  const places = weights.reduce((max, weight) => Math.max(max, weight.places), 0);
  const units = weights.map(weight => weight.units * 10n ** BigInt(places - weight.places));
  return { places, units };
}

export function formatDistance(value, places) {
  if (value === null) return '∞';
  if (places <= 0) return String(value * 10n ** BigInt(-places));
  const negative = value < 0n;
  const digits = String(negative ? -value : value).padStart(places + 1, '0');
  const whole = digits.slice(0, -places);
  const fraction = digits.slice(-places).replace(/0+$/, '');
  return (negative ? '-' : '') + whole + (fraction ? '.' + fraction : '');
}

export function serializeDistance(value, places) {
  const text = formatDistance(value, places);
  const number = Number(text);
  if (!Number.isFinite(number)) return text;
  const roundTrip = decimalParts(number);
  return formatDistance(roundTrip.units, roundTrip.places) === text ? number : text;
}
