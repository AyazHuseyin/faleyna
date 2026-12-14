export type SkyVector = [number, number, number];

const radians = (degrees: number) => degrees * Math.PI / 180;

// Azimuth is measured clockwise from true north, altitude from the horizon.
export function horizontalVector(azimuth: number, altitude: number, declination: number): SkyVector {
  const az = radians(azimuth - declination);
  const alt = radians(altitude);
  return [Math.sin(az) * Math.cos(alt), Math.cos(az) * Math.cos(alt), Math.sin(alt)];
}

// J2000 stellar coordinates are sufficient for this introductory sky view.
export function starHorizontal(raHours: number, decDegrees: number, latitude: number, longitude: number, date: Date) {
  const days = date.getTime() / 86400000 + 2440587.5 - 2451545;
  const sidereal = ((280.46061837 + 360.98564736629 * days + longitude) % 360 + 360) % 360;
  const hourAngle = radians(sidereal - raHours * 15);
  const dec = radians(decDegrees);
  const lat = radians(latitude);
  const east = -Math.cos(dec) * Math.sin(hourAngle);
  const north = Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.cos(hourAngle) * Math.sin(lat);
  const up = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(hourAngle) * Math.cos(lat);
  return { azimuth: (Math.atan2(east, north) * 180 / Math.PI + 360) % 360,
    altitude: Math.asin(Math.max(-1, Math.min(1, up))) * 180 / Math.PI };
}

// Rotation matrix maps device axes to east, magnetic north, up. The back camera points along -Z.
export function projectSky(vector: SkyVector, matrix: number[], width: number, height: number, horizontalFieldOfView = 70) {
  const [east, north, up] = vector;
  const x = matrix[0] * east + matrix[3] * north + matrix[6] * up;
  const y = matrix[1] * east + matrix[4] * north + matrix[7] * up;
  const forward = -(matrix[2] * east + matrix[5] * north + matrix[8] * up);
  if (forward <= 0.05) return null;
  const focal = width / (2 * Math.tan(radians(horizontalFieldOfView / 2)));
  const px = width / 2 + focal * x / forward;
  const py = height / 2 - focal * y / forward;
  return px >= -30 && px <= width + 30 && py >= -30 && py <= height + 30 ? { x: px, y: py } : null;
}
