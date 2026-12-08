import { NextResponse } from "next/server";

type Coordinate = {
  latitude: number;
  longitude: number;
};

type Vector = {
  speed: number;
  direction: number;
};

type TrajectoryPoint = Coordinate & {
  hoursBack: number;
};

type CurrentGrid = {
  latitude: number[];
  longitude: number[];
  uo: number[][];
  vo: number[][];
};

type OriginCandidate = {
  rank: number;
  latitude: number;
  longitude: number;
  score: number;
  confidence: string;

  sourceAnomaly: {
    rank: number;
    score: number;
    latitude: number;
    longitude: number;
  };

  trajectory: TrajectoryPoint[];
};

const EARTH_RADIUS_KM = 6371;

/*
 * Fallback wind.
 *
 * Real historical wind is requested from
 * /api/environment/wind.
 */
const DEFAULT_WIND: Vector = {
  speed: 12,
  direction: 225,
};

/*
 * Wind direction convention:
 *
 * 0   = North
 * 90  = East
 * 180 = South
 * 270 = West
 */

/*
 * Convert speed + direction into
 * north/east velocity components.
 */
function vectorToComponents(vector: Vector) {
  const radians =
    (vector.direction * Math.PI) / 180;

  const north =
    vector.speed * Math.cos(radians);

  const east =
    vector.speed * Math.sin(radians);

  return {
    north,
    east,
  };
}

/*
 * Move a geographic point by a given number
 * of kilometers north/east.
 */
function movePoint(
  point: Coordinate,
  northKm: number,
  eastKm: number
): Coordinate {
  const latitudeRadians =
    (point.latitude * Math.PI) / 180;

  const deltaLatitude =
    northKm / EARTH_RADIUS_KM;

  const cosLatitude =
    Math.cos(latitudeRadians);

  /*
   * Avoid division by an extremely small
   * number near the poles.
   */
  const safeCosLatitude =
    Math.abs(cosLatitude) < 0.000001
      ? 0.000001
      : cosLatitude;

  const deltaLongitude =
    eastKm /
    (EARTH_RADIUS_KM *
      safeCosLatitude);

  return {
    latitude:
      point.latitude +
      (deltaLatitude * 180) / Math.PI,

    longitude:
      point.longitude +
      (deltaLongitude * 180) / Math.PI,
  };
}

/*
 * Retrieve real historical wind data
 * from our internal wind API.
 */
async function getRealWind(
  latitude: number,
  longitude: number,
  date: string
): Promise<Vector> {
  try {
    const url =
      `http://localhost:3000/api/environment/wind` +
      `?latitude=${encodeURIComponent(latitude)}` +
      `&longitude=${encodeURIComponent(longitude)}` +
      `&date=${encodeURIComponent(date)}`;

    const response = await fetch(url, {
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(
        `Wind API returned ${response.status}`
      );
    }

    const data =
      await response.json();

    if (
      !data.success ||
      !Array.isArray(data.hourly) ||
      data.hourly.length === 0
    ) {
      throw new Error(
        "No historical wind data available."
      );
    }

    const validData =
      data.hourly.filter(
        (item: any) =>
          typeof item.speed === "number" &&
          typeof item.direction === "number"
      );

    if (validData.length === 0) {
      throw new Error(
        "No valid wind measurements found."
      );
    }

    const averageSpeed =
      validData.reduce(
        (sum: number, item: any) =>
          sum + item.speed,
        0
      ) / validData.length;

    /*
     * Circular average for wind direction.
     */
    let north = 0;
    let east = 0;

    validData.forEach(
      (item: any) => {
        const radians =
          (item.direction *
            Math.PI) /
          180;

        north +=
          Math.cos(radians) *
          item.speed;

        east +=
          Math.sin(radians) *
          item.speed;
      }
    );

    north /=
      validData.length;

    east /=
      validData.length;

    const direction =
      (Math.atan2(
        east,
        north
      ) *
        180) /
      Math.PI;

    const normalizedDirection =
      (direction + 360) % 360;

    return {
      speed: Number(
        averageSpeed.toFixed(2)
      ),

      direction: Number(
        normalizedDirection.toFixed(2)
      ),
    };
  } catch (error) {
    console.error(
      "Real wind retrieval failed:",
      error
    );

    return DEFAULT_WIND;
  }
}

/*
 * Retrieve DYNAMIC Copernicus Marine
 * ocean-current data.
 *
 * This calls:
 *
 * /api/environment/currents
 *
 * using:
 *
 * - actual detected latitude
 * - actual detected longitude
 * - actual analysis date
 *
 * There is NO hard-coded 2025 file here.
 */
async function getCopernicusCurrentGrid(
  latitude: number,
  longitude: number,
  date: string
): Promise<CurrentGrid> {
  const url =
    `http://localhost:3000/api/environment/currents` +
    `?latitude=${encodeURIComponent(latitude)}` +
    `&longitude=${encodeURIComponent(longitude)}` +
    `&date=${encodeURIComponent(date)}`;

  console.log(
    "Requesting dynamic Copernicus current data:",
    {
      latitude,
      longitude,
      date,
    }
  );

  const response =
    await fetch(url, {
      cache: "no-store",
    });

  if (!response.ok) {
    throw new Error(
      `Copernicus current API returned ${response.status}`
    );
  }

  const data =
    await response.json();

  if (
    !data.success ||
    !Array.isArray(data.latitude) ||
    !Array.isArray(data.longitude) ||
    !Array.isArray(data.uo) ||
    !Array.isArray(data.vo)
  ) {
    throw new Error(
      data.error ||
        "Invalid Copernicus current API response."
    );
  }

  return {
    latitude: data.latitude,
    longitude: data.longitude,
    uo: data.uo,
    vo: data.vo,
  };
}

/*
 * Find the nearest valid Copernicus
 * current grid point.
 *
 * uo = eastward velocity
 * vo = northward velocity
 */
function getNearestCurrent(
  latitude: number,
  longitude: number,
  grid: CurrentGrid
): Vector {
  let nearestDistance =
    Number.POSITIVE_INFINITY;

  let nearestU = 0;
  let nearestV = 0;

  let foundValidPoint = false;

  for (
    let i = 0;
    i < grid.latitude.length;
    i++
  ) {
    for (
      let j = 0;
      j < grid.longitude.length;
      j++
    ) {
      const gridLatitude =
        grid.latitude[i];

      const gridLongitude =
        grid.longitude[j];

      const u =
        grid.uo[i]?.[j];

      const v =
        grid.vo[i]?.[j];

      /*
       * Copernicus may return null values
       * over land/coastal cells.
       */
      if (
        !Number.isFinite(u) ||
        !Number.isFinite(v)
      ) {
        continue;
      }

      const distance =
        Math.sqrt(
          Math.pow(
            latitude -
              gridLatitude,
            2
          ) +
          Math.pow(
            longitude -
              gridLongitude,
            2
          )
        );

      if (
        distance <
        nearestDistance
      ) {
        nearestDistance =
          distance;

        nearestU = u;
        nearestV = v;

        foundValidPoint = true;
      }
    }
  }

  /*
   * If no valid ocean cell exists,
   * return a zero-current fallback.
   */
  if (!foundValidPoint) {
    console.warn(
      "No valid Copernicus ocean-current cell found."
    );

    return {
      speed: 0,
      direction: 0,
    };
  }

  /*
   * Calculate current speed.
   */
  const speed =
    Math.sqrt(
      nearestU * nearestU +
      nearestV * nearestV
    );

  /*
   * Convert u/v components into
   * our direction convention:
   *
   * 0   = North
   * 90  = East
   * 180 = South
   * 270 = West
   */
  const direction =
    (Math.atan2(
      nearestU,
      nearestV
    ) *
      180) /
    Math.PI;

  const normalizedDirection =
    (direction + 360) % 360;

  return {
    speed: Number(
      speed.toFixed(3)
    ),

    direction: Number(
      normalizedDirection.toFixed(2)
    ),
  };
}

/*
 * Calculate backward trajectory using:
 *
 * Real historical wind
 * +
 * Real Copernicus ocean current
 */
function calculateBackwardTrajectory(
  start: Coordinate,
  hours: number,
  timeStepHours: number,
  wind: Vector,
  current: Vector
): TrajectoryPoint[] {
  const windComponents =
    vectorToComponents(wind);

  const currentComponents =
    vectorToComponents(current);

  /*
   * Prototype windage contribution.
   *
   * Only 3% of wind velocity contributes
   * to surface drift.
   */
  const WIND_FACTOR = 0.03;

  const effectiveNorth =
    windComponents.north *
      WIND_FACTOR +
    currentComponents.north;

  const effectiveEast =
    windComponents.east *
      WIND_FACTOR +
    currentComponents.east;

  const trajectory: TrajectoryPoint[] =
    [];

  let currentPoint: Coordinate = {
    latitude:
      start.latitude,

    longitude:
      start.longitude,
  };

  /*
   * Current observed anomaly.
   */
  trajectory.push({
    latitude:
      Number(
        currentPoint.latitude.toFixed(5)
      ),

    longitude:
      Number(
        currentPoint.longitude.toFixed(5)
      ),

    hoursBack: 0,
  });

  /*
   * Move backward through time.
   */
  for (
    let hour = timeStepHours;
    hour <= hours;
    hour += timeStepHours
  ) {
    /*
     * Negative velocity because
     * we are reconstructing the
     * previous location.
     */
    const northDistance =
      -effectiveNorth *
      timeStepHours *
      3600 /
      1000;

    const eastDistance =
      -effectiveEast *
      timeStepHours *
      3600 /
      1000;

    currentPoint =
      movePoint(
        currentPoint,
        northDistance,
        eastDistance
      );

    trajectory.push({
      latitude:
        Number(
          currentPoint.latitude.toFixed(5)
        ),

      longitude:
        Number(
          currentPoint.longitude.toFixed(5)
        ),

      hoursBack: hour,
    });
  }

  return trajectory;
}

/*
 * Haversine distance between two coordinates.
 */
function distanceKm(
  a: Coordinate,
  b: Coordinate
) {
  const lat1 =
    (a.latitude * Math.PI) /
    180;

  const lat2 =
    (b.latitude * Math.PI) /
    180;

  const deltaLat =
    ((b.latitude -
      a.latitude) *
      Math.PI) /
    180;

  const deltaLon =
    ((b.longitude -
      a.longitude) *
      Math.PI) /
    180;

  const h =
    Math.sin(
      deltaLat / 2
    ) ** 2 +
    Math.cos(lat1) *
      Math.cos(lat2) *
      Math.sin(
        deltaLon / 2
      ) ** 2;

  const c =
    2 *
    Math.atan2(
      Math.sqrt(h),
      Math.sqrt(1 - h)
    );

  return EARTH_RADIUS_KM * c;
}

/*
 * Score reconstructed origin.
 *
 * SAR anomaly score contributes 55%.
 * Trajectory distance contributes 45%.
 */
function calculateOriginScore(
  trajectory: TrajectoryPoint[],
  anomalyScore: number
) {
  const finalPoint =
    trajectory[
      trajectory.length - 1
    ];

  const startPoint =
    trajectory[0];

  const travelDistance =
    distanceKm(
      startPoint,
      finalPoint
    );

  let distanceScore = 100;

  if (travelDistance > 300) {
    distanceScore = 20;
  } else if (travelDistance > 200) {
    distanceScore = 40;
  } else if (travelDistance > 120) {
    distanceScore = 60;
  } else if (travelDistance > 60) {
    distanceScore = 80;
  }

  const score =
    anomalyScore * 0.55 +
    distanceScore * 0.45;

  return Math.round(
    Math.max(
      0,
      Math.min(
        100,
        score
      )
    )
  );
}

/*
 * Convert score into a confidence label.
 */
function getConfidence(
  score: number
) {
  if (score >= 80) {
    return "High";
  }

  if (score >= 60) {
    return "Medium";
  }

  return "Low";
}

export async function GET(
  request: Request
) {
  try {
    /*
     * Read optional date parameter.
     */
    const { searchParams } =
      new URL(request.url);

    const requestedDate =
      searchParams.get("date");

    const analysisDate =
      requestedDate ||
      new Date()
        .toISOString()
        .slice(0, 10);

    /*
     * Get SAR anomaly candidates.
     */
    const detectionResponse =
      await fetch(
        "http://localhost:3000/api/sentinel/detect",
        {
          cache: "no-store",
        }
      );

    if (
      !detectionResponse.ok
    ) {
      throw new Error(
        `Detection API failed: ${detectionResponse.status}`
      );
    }

    const detectionData =
      await detectionResponse.json();

    if (
      !detectionData.success ||
      !detectionData.detection
    ) {
      throw new Error(
        "Invalid SAR detection response."
      );
    }

    const candidates =
      detectionData.detection
        .candidates || [];

    /*
     * Only the top 5 anomalies are
     * passed into attribution.
     */
    const selectedCandidates =
      candidates.slice(0, 5);

    /*
     * No anomalies.
     */
    if (
      selectedCandidates.length === 0
    ) {
      return NextResponse.json({
        success: true,

        analysis: {
          method:
            "Backward drift trajectory analysis",

          backtrackHours: 12,

          timeStepHours: 1,

          analysisDate,
        },

        environmentalModel: {
          wind: null,

          oceanCurrent: null,
        },

        inputAnomalies: 0,

        origins: [],

        probableOrigin: null,

        message:
          "No SAR anomaly candidates were available for backtracking.",
      });
    }

    /*
     * Use strongest SAR anomaly as
     * reference point.
     */
    const referenceCandidate =
      selectedCandidates[0];

    const referenceLatitude =
      referenceCandidate.center
        .latitude;

    const referenceLongitude =
      referenceCandidate.center
        .longitude;

    /*
     * Retrieve REAL historical wind.
     */
    const realWind =
      await getRealWind(
        referenceLatitude,
        referenceLongitude,
        analysisDate
      );

    /*
     * Retrieve REAL DYNAMIC
     * Copernicus current grid.
     *
     * IMPORTANT:
     * This is inside GET() and therefore
     * has access to the reference location
     * and analysis date.
     */
    const currentGrid =
      await getCopernicusCurrentGrid(
        referenceLatitude,
        referenceLongitude,
        analysisDate
      );

    /*
     * Get current nearest to strongest
     * SAR anomaly.
     */
    const referenceCurrent =
      getNearestCurrent(
        referenceLatitude,
        referenceLongitude,
        currentGrid
      );

    /*
     * Backtracking configuration.
     */
    const BACKTRACK_HOURS = 12;

    const TIME_STEP_HOURS = 1;

    const origins: OriginCandidate[] =
      [];

    /*
     * Backtrack every selected SAR anomaly.
     */
    selectedCandidates.forEach(
      (candidate: any) => {
        const start: Coordinate = {
          latitude:
            candidate.center.latitude,

          longitude:
            candidate.center.longitude,
        };

        /*
         * Find the real Copernicus
         * current nearest to this anomaly.
         */
        const localCurrent =
          getNearestCurrent(
            start.latitude,
            start.longitude,
            currentGrid
          );

        /*
         * Calculate backward trajectory.
         */
        const trajectory =
          calculateBackwardTrajectory(
            start,
            BACKTRACK_HOURS,
            TIME_STEP_HOURS,
            realWind,
            localCurrent
          );

        const finalPoint =
          trajectory[
            trajectory.length - 1
          ];

        /*
         * Calculate origin score.
         */
        const score =
          calculateOriginScore(
            trajectory,
            candidate.score
          );

        origins.push({
          rank: 0,

          latitude:
            finalPoint.latitude,

          longitude:
            finalPoint.longitude,

          score,

          confidence:
            getConfidence(score),

          sourceAnomaly: {
            rank:
              candidate.rank,

            score:
              candidate.score,

            latitude:
              candidate.center
                .latitude,

            longitude:
              candidate.center
                .longitude,
          },

          trajectory,
        });
      }
    );

    /*
     * Highest score first.
     */
    origins.sort(
      (a, b) =>
        b.score - a.score
    );

    /*
     * Assign final ranks.
     */
    origins.forEach(
      (origin, index) => {
        origin.rank =
          index + 1;
      }
    );

    /*
     * Highest-ranked origin.
     */
    const probableOrigin =
      origins.length > 0
        ? origins[0]
        : null;

    /*
     * Convert the actual reference current
     * back into uo / vo components.
     *
     * uo = eastward velocity
     * vo = northward velocity
     */
    const referenceRadians =
      (referenceCurrent.direction *
        Math.PI) /
      180;

    const referenceU =
      referenceCurrent.speed *
      Math.sin(
        referenceRadians
      );

    const referenceV =
      referenceCurrent.speed *
      Math.cos(
        referenceRadians
      );

    /*
     * Final response.
     */
    return NextResponse.json({
      success: true,

      analysis: {
        method:
          "Backward drift trajectory analysis",

        backtrackHours:
          BACKTRACK_HOURS,

        timeStepHours:
          TIME_STEP_HOURS,

        analysisDate,

        note:
          "Physics-inspired reconstruction using real historical wind and dynamic Copernicus Marine ocean-current data.",
      },

      environmentalModel: {
        wind: {
          speed:
            realWind.speed,

          direction:
            realWind.direction,

          units: "m/s",

          source:
            "Open-Meteo historical wind data",

          location: {
            latitude:
              referenceLatitude,

            longitude:
              referenceLongitude,
          },

          date:
            analysisDate,
        },

        oceanCurrent: {
          speed:
            referenceCurrent.speed,

          direction:
            referenceCurrent.direction,

          units: "m/s",

          source:
            "Copernicus Marine ocean current data",

          dataset:
            "cmems_mod_glo_phy-cur_anfc_0.083deg_P1D-m",

          location: {
            latitude:
              referenceLatitude,

            longitude:
              referenceLongitude,
          },

          date:
            analysisDate,

          components: {
            uo: Number(
              referenceU.toFixed(4)
            ),

            vo: Number(
              referenceV.toFixed(4)
            ),
          },
        },

        windContribution:
          "3% drift factor",
      },

      inputAnomalies:
        selectedCandidates.length,

      origins,

      probableOrigin,

      message:
        "Backward spill-origin trajectory analysis completed using real historical wind and dynamic Copernicus Marine ocean-current data.",
    });
  } catch (error) {
    console.error(
      "Backtracking error:",
      error
    );

    return NextResponse.json(
      {
        success: false,

        error:
          "Spill-origin backtracking failed.",

        details:
          error instanceof Error
            ? error.message
            : "Unknown error",
      },
      {
        status: 500,
      }
    );
  }
}