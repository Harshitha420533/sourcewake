import land from "world-atlas/land-110m.json";
import { feature } from "topojson-client";

type LandGeometry = {
  type: "FeatureCollection";
  features: any[];
};

const landGeoJson = feature(
  land as any,
  (land as any).objects.land
) as unknown as LandGeometry;

/**
 * Returns true when the coordinate is on land.
 * Returns false when the coordinate is in water.
 */
export function isLand(
  latitude: number,
  longitude: number
): boolean {
  if (
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return false;
  }

  const point = [
    longitude,
    latitude,
  ];

  for (
    const featureItem of landGeoJson.features
  ) {
    const geometry =
      featureItem.geometry;

    if (
      geometry &&
      pointInGeometry(
        point,
        geometry
      )
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Handles GeoJSON Polygon and MultiPolygon.
 */
function pointInGeometry(
  point: number[],
  geometry: any
): boolean {
  if (!geometry) {
    return false;
  }

  if (
    geometry.type === "Polygon"
  ) {
    return pointInPolygon(
      point,
      geometry.coordinates
    );
  }

  if (
    geometry.type === "MultiPolygon"
  ) {
    return geometry.coordinates.some(
      (polygon: any) =>
        pointInPolygon(
          point,
          polygon
        )
    );
  }

  return false;
}

/**
 * GeoJSON Polygon:
 *
 * coordinates = [
 *   outerRing,
 *   holeRing,
 *   ...
 * ]
 *
 * A point is inside the polygon when:
 * - it is inside the outer ring
 * - and it is NOT inside any hole.
 */
function pointInPolygon(
  point: number[],
  rings: number[][][]
): boolean {
  if (
    !rings ||
    rings.length === 0
  ) {
    return false;
  }

  const outerRing =
    rings[0];

  if (
    !pointInRing(
      point,
      outerRing
    )
  ) {
    return false;
  }

  // Check holes.
  for (
    let i = 1;
    i < rings.length;
    i++
  ) {
    if (
      pointInRing(
        point,
        rings[i]
      )
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Ray-casting point-in-ring algorithm.
 */
function pointInRing(
  point: number[],
  ring: number[][]
): boolean {
  if (
    !ring ||
    ring.length < 3
  ) {
    return false;
  }

  const x = point[0];
  const y = point[1];

  let inside = false;

  for (
    let i = 0,
      j = ring.length - 1;
    i < ring.length;
    j = i++
  ) {
    const xi =
      ring[i][0];

    const yi =
      ring[i][1];

    const xj =
      ring[j][0];

    const yj =
      ring[j][1];

    const intersects =
      yi > y !==
        yj > y &&
      x <
        ((xj - xi) *
          (y - yi)) /
          (yj - yi) +
          xi;

    if (intersects) {
      inside = !inside;
    }
  }

  return inside;
}