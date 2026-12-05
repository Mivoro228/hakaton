export function makeProjection(p) {
  const R = p.R, E = p.ecc;
  const rad = d => d * Math.PI / 180;
  const deg = r => r * 180 / Math.PI;
  const myAbs = lat => {
    const s = E * Math.sin(rad(lat));
    return R * Math.log(Math.tan(Math.PI / 4 + rad(lat) / 2) * Math.pow((1 - s) / (1 + s), E / 2));
  };
  const OX = R * rad(p.lon0), OY = myAbs(p.lat1);
  const K = Math.cos(rad(p.latm));
  function llToMerc(lat, lon) { return { x: R * rad(lon) - OX, y: OY - myAbs(lat) }; }
  function mercToLL(x, y) {
    const mx = x + OX, my = OY - y;
    const lon = deg(mx / R);
    let lat = 2 * Math.atan(Math.exp(my / R)) - Math.PI / 2;
    for (let i = 0; i < 6; i++) {
      const s = E * Math.sin(lat);
      lat = 2 * Math.atan(Math.exp(my / R) * Math.pow((1 + s) / (1 - s), E / 2)) - Math.PI / 2;
    }
    return { lat: deg(lat), lon };
  }
  return { llToMerc, mercToLL, K, C: 2 * Math.PI * R, OX, OY };
}
