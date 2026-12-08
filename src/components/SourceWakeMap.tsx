"use client";

import { useEffect, useState } from "react";

import {
  MapContainer,
  TileLayer,
  Circle,
  Polyline,
  Marker,
  Popup,
  Rectangle,
  ImageOverlay,
  useMap,
} from "react-leaflet";

import L from "leaflet";

import "leaflet/dist/leaflet.css";

// ======================================================
// TYPES
// ======================================================

type SourceWakeMapProps = {
  activeLayer: {
    satellite: boolean;
    currents: boolean;
    wind: boolean;
    ais: boolean;
    origin: boolean;
    simulation: boolean;
  };

  analysisStarted: boolean;
};

type DetectionCandidate = {
  rank: number;
  score: number;
  confidence?: string;

  center: {
    latitude: number;
    longitude: number;
  };

  boundingBox: {
    south: number;
    west: number;
    north: number;
    east: number;
  };

  pixelCount?: number;
  oceanFraction?: number;
  compactness?: number;
  aspectRatio?: number;
};

type AnalysisContext = {
  latitude: number;
  longitude: number;
  date: string;
};

type BacktrackPoint = {
  hour: number;
  latitude: number;
  longitude: number;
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

  trajectory: BacktrackPoint[];
};

type BacktrackResult = {
  success: boolean;

  analysis: {
    method: string;
    backtrackHours: number;
    timeStepHours: number;
    analysisDate: string;
  };

  environmentalModel: {
    wind: {
      speed: number;
      direction: number;
      units: string;
      source: string;

      location: {
        latitude: number;
        longitude: number;
      };

      date: string;
    };

    oceanCurrent: {
      speed: number;
      direction: number;
      units: string;
      source: string;
      dataset: string;

      location: {
        latitude: number;
        longitude: number;
      };

      date: string;

      components: {
        uo: number;
        vo: number;
      };
    };

    windContribution: string;
  };

  inputAnomalies: number;

  origins: OriginCandidate[];

  probableOrigin: OriginCandidate | null;
};

type CurrentData = {
  success?: boolean;

  latitude: number[];

  longitude: number[];

  uo: (number | null)[][];

  vo: (number | null)[][];

  source?: string;

  dataset?: string;

  requestedLocation?: {
    latitude: number;
    longitude: number;
  };

  date?: string;
};

// ======================================================
// DEFAULT / FALLBACK LOCATION
// ======================================================

const fallbackOrigin: [number, number] = [
  12.15,
  80.15,
];

// ======================================================
// DEMO AIS TRACKS
// ======================================================

const vesselTracks: [number, number][][] = [
  [
    [12.55, 79.85],
    [12.43, 79.95],
    [12.30, 80.05],
    [12.15, 80.15],
  ],

  [
    [11.95, 80.30],
    [12.02, 80.24],
    [12.09, 80.19],
    [12.15, 80.15],
  ],

  [
    [12.35, 80.45],
    [12.28, 80.35],
    [12.20, 80.25],
    [12.15, 80.15],
  ],
];

// ======================================================
// DEMO VESSEL DATA
// ======================================================

type Vessel = {
  rank: number;
  name: string;
  score: number;
  origin: boolean;
  drift: boolean;
  time: boolean;
  ais: boolean;
};

const vessels: Vessel[] = [
  {
    rank: 1,
    name: "MT ALTAIR",
    score: 91,
    origin: true,
    drift: true,
    time: true,
    ais: true,
  },

  {
    rank: 2,
    name: "CS SALVOR",
    score: 74,
    origin: true,
    drift: true,
    time: false,
    ais: false,
  },

  {
    rank: 3,
    name: "MV OCEANIC",
    score: 58,
    origin: true,
    drift: false,
    time: false,
    ais: false,
  },
];

// ======================================================
// CURRENT ARROW BUILDER
// ======================================================

function buildCurrentArrows(
  data: CurrentData
): [number, number][][] {
  const arrows: [number, number][][] = [];

  const latitudes =
    data.latitude || [];

  const longitudes =
    data.longitude || [];

  const uo =
    data.uo || [];

  const vo =
    data.vo || [];

  for (
    let i = 0;
    i < latitudes.length;
    i++
  ) {
    for (
      let j = 0;
      j < longitudes.length;
      j++
    ) {
      const u =
        uo[i]?.[j];

      const v =
        vo[i]?.[j];

      if (
        u === null ||
        v === null ||
        !Number.isFinite(u) ||
        !Number.isFinite(v)
      ) {
        continue;
      }

      const latitude =
        latitudes[i];

      const longitude =
        longitudes[j];

      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude)
      ) {
        continue;
      }

      const speed =
        Math.sqrt(
          u * u +
          v * v
        );

      if (
        speed < 0.01
      ) {
        continue;
      }

      const scale =
        Math.min(
          0.08,
          Math.max(
            0.025,
            speed * 0.18
          )
        );

      const endLatitude =
        latitude +
        v * scale;

      const cosLatitude =
        Math.cos(
          (latitude *
            Math.PI) /
            180
        );

      const safeCos =
        Math.max(
          0.15,
          Math.abs(
            cosLatitude
          )
        );

      const endLongitude =
        longitude +
        (u * scale) /
          safeCos;

      arrows.push([
        [
          latitude,
          longitude,
        ],
        [
          endLatitude,
          endLongitude,
        ],
      ]);
    }
  }

  return arrows;
}

// ======================================================
// MAP CONTROLLER
// ======================================================

function MapController({
  center,
  zoom,
}: {
  center: [number, number];
  zoom: number;
}) {
  const map =
    useMap();

  useEffect(() => {
    map.setView(
      center,
      zoom,
      {
        animate: true,
      }
    );
  }, [
    map,
    center[0],
    center[1],
    zoom,
  ]);

  return null;
}

// ======================================================
// VESSEL ICON
// ======================================================

const VesselIcon =
  L.divIcon({
    className:
      "sourcewake-vessel-icon",

    html: `
      <div
        style="
          width:30px;
          height:30px;
          border-radius:50%;
          background:rgba(124,58,237,0.95);
          border:2px solid white;
          box-shadow:0 3px 12px rgba(0,0,0,0.35);
          display:flex;
          align-items:center;
          justify-content:center;
          color:white;
          font-size:15px;
        "
      >
        🚢
      </div>
    `,

    iconSize: [
      30,
      30,
    ],

    iconAnchor: [
      15,
      15,
    ],

    popupAnchor: [
      0,
      -15,
    ],
  });

// ======================================================
// ORIGIN ICON
// ======================================================

const OriginIcon =
  L.divIcon({
    className:
      "sourcewake-origin-icon",

    html: `
      <div
        style="
          width:38px;
          height:38px;
          border-radius:50%;
          background:rgba(239,68,68,0.95);
          border:3px solid white;
          box-shadow:
            0 0 0 5px rgba(239,68,68,0.20),
            0 4px 16px rgba(0,0,0,0.4);
          display:flex;
          align-items:center;
          justify-content:center;
          color:white;
          font-size:18px;
        "
      >
        ✦
      </div>
    `,

    iconSize: [
      38,
      38,
    ],

    iconAnchor: [
      19,
      19,
    ],

    popupAnchor: [
      0,
      -19,
    ],
  });

// ======================================================
// SENTINEL-1 SAR IMAGE OVERLAY
// ======================================================

function SarImageOverlay({
  visible,
}: {
  visible: boolean;
}) {
  const [
    imageUrl,
    setImageUrl,
  ] = useState<string | null>(null);

  const [
    bounds,
    setBounds,
  ] = useState<
    [
      [number, number],
      [number, number]
    ] | null
  >(null);

  const [
    loading,
    setLoading,
  ] = useState(false);

  useEffect(() => {
    if (!visible) {
      setImageUrl(null);
      setBounds(null);
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;

    async function loadImage() {
      try {
        setLoading(true);

        const response =
          await fetch(
            "/api/sentinel/image",
            {
              cache: "no-store",
            }
          );

        if (!response.ok) {
          throw new Error(
            `SAR image request failed: ${response.status}`
          );
        }

        // ============================================
        // GET ACTUAL GEOGRAPHIC BOUNDS
        // ============================================

        const bboxHeader =
          response.headers.get(
            "X-SourceWake-BBox"
          );

        if (!bboxHeader) {
          throw new Error(
            "SAR image did not provide geographic bounds."
          );
        }

        const bbox =
          bboxHeader
            .split(",")
            .map((value) =>
              Number(value.trim())
            );

        if (
          bbox.length !== 4 ||
          bbox.some(
            (value) =>
              !Number.isFinite(value)
          )
        ) {
          throw new Error(
            "Invalid SAR geographic bounds."
          );
        }

        const [
          west,
          south,
          east,
          north,
        ] = bbox;

        // Leaflet expects:
        // [south, west]
        // [north, east]

        const imageBounds: [
          [number, number],
          [number, number]
        ] = [
          [south, west],
          [north, east],
        ];

        // ============================================
        // GET SAR IMAGE
        // ============================================

        const blob =
          await response.blob();

        if (
          !blob.type.startsWith(
            "image/"
          )
        ) {
          throw new Error(
            `Expected SAR image but received ${blob.type}`
          );
        }

        objectUrl =
          URL.createObjectURL(
            blob
          );

        if (!cancelled) {
          setImageUrl(
            objectUrl
          );

          setBounds(
            imageBounds
          );
        }
      } catch (error) {
        console.error(
          "SAR image error:",
          error
        );

        if (!cancelled) {
          setImageUrl(null);
          setBounds(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadImage();

    return () => {
      cancelled = true;

      if (objectUrl) {
        URL.revokeObjectURL(
          objectUrl
        );
      }
    };
  }, [visible]);

  // ============================================
  // DON'T RENDER UNTIL IMAGE + BOUNDS ARE READY
  // ============================================

  if (
    !visible ||
    !imageUrl ||
    !bounds ||
    loading
  ) {
    return null;
  }

  return (
    <ImageOverlay
      url={imageUrl}
      bounds={bounds}
      opacity={0.65}
      zIndex={1}
    />
  );
}

// ======================================================
// SAR DETECTION LAYER
// ======================================================

function SarDetectionLayer({
  visible,
  onContextDetected,
}: {
  visible: boolean;

  onContextDetected: (
    context: AnalysisContext
  ) => void;
}) {
  const [
    candidates,
    setCandidates,
  ] = useState<
    DetectionCandidate[]
  >([]);

  const [
    loading,
    setLoading,
  ] = useState(false);

  useEffect(() => {
    if (!visible) {
      setCandidates([]);
      return;
    }

    let cancelled = false;

    async function loadDetection() {
      try {
        setLoading(true);

        const response =
          await fetch(
            "/api/sentinel/detect",
            {
              cache: "no-store",
            }
          );

        if (!response.ok) {
          throw new Error(
            `Detection request failed: ${response.status}`
          );
        }

        const data =
          await response.json();

        if (cancelled) {
          return;
        }

        if (
          data?.success &&
          data?.detection
        ) {
          const detectedCandidates =
            Array.isArray(
              data.detection.candidates
            )
              ? data.detection.candidates
              : [];

          setCandidates(
            detectedCandidates
          );

          const strongest =
            detectedCandidates[0];

          if (
            strongest?.center &&
            Number.isFinite(
              strongest.center
                .latitude
            ) &&
            Number.isFinite(
              strongest.center
                .longitude
            )
          ) {
            const detectionDate =
              data.detection.date ||
              data.detection.analysisDate ||
              data.date ||
              new Date()
                .toISOString()
                .slice(0, 10);

            onContextDetected({
              latitude:
                Number(
                  strongest.center
                    .latitude
                ),

              longitude:
                Number(
                  strongest.center
                    .longitude
                ),

              date:
                detectionDate,
            });
          }
        }
      } catch (error) {
        console.error(
          "SAR detection error:",
          error
        );

        if (!cancelled) {
          setCandidates([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadDetection();

    return () => {
      cancelled = true;
    };
  }, [
    visible,
    onContextDetected,
  ]);

  if (
    !visible ||
    loading
  ) {
    return null;
  }

  return (
    <>
      {candidates.map(
        (
          candidate,
          index
        ) => {
          const south =
            Number(
              candidate
                .boundingBox
                ?.south
            );

          const west =
            Number(
              candidate
                .boundingBox
                ?.west
            );

          const north =
            Number(
              candidate
                .boundingBox
                ?.north
            );

          const east =
            Number(
              candidate
                .boundingBox
                ?.east
            );

          if (
            !Number.isFinite(
              south
            ) ||
            !Number.isFinite(
              west
            ) ||
            !Number.isFinite(
              north
            ) ||
            !Number.isFinite(
              east
            )
          ) {
            return null;
          }

          if (
            south >= north ||
            west >= east
          ) {
            return null;
          }

          const bounds: [
            [number, number],
            [number, number]
          ] = [
            [south, west],
            [north, east],
          ];

          let borderColor =
            "#facc15";

          if (
            candidate.score >= 70
          ) {
            borderColor =
              "#ef4444";
          } else if (
            candidate.score >= 55
          ) {
            borderColor =
              "#f97316";
          }

          return (
            <Rectangle
              key={`sar-${candidate.rank ?? index}-${candidate.center.latitude}-${candidate.center.longitude}`}
              bounds={bounds}
              pathOptions={{
                color:
                  borderColor,

                weight: 2,

                opacity: 0.9,

                fillOpacity:
                  0.12,
              }}
            >
              <Popup>
                <div
                  style={{
                    minWidth:
                      "220px",

                    lineHeight:
                      "1.5",
                  }}
                >
                  <strong>
                    SAR Anomaly #
                    {
                      candidate.rank ??
                      index + 1
                    }
                  </strong>

                  <br />
                  <br />

                  <strong>
                    Detection Score:
                  </strong>{" "}
                  {
                    candidate.score
                  }%

                  <br />

                  <strong>
                    Confidence:
                  </strong>{" "}
                  {
                    candidate.confidence ||
                    "Unknown"
                  }

                  <br />

                  <strong>
                    Center:
                  </strong>{" "}
                  {candidate.center.latitude.toFixed(
                    5
                  )}
                  ° N,{" "}
                  {candidate.center.longitude.toFixed(
                    5
                  )}
                  ° E

                  <br />

                  {candidate.pixelCount !==
                    undefined && (
                    <>
                      <strong>
                        Pixels:
                      </strong>{" "}
                      {
                        candidate.pixelCount
                      }

                      <br />
                    </>
                  )}

                  {candidate.oceanFraction !==
                    undefined && (
                    <>
                      <strong>
                        Ocean Fraction:
                      </strong>{" "}
                      {
                        candidate.oceanFraction
                      }

                      <br />
                    </>
                  )}

                  {candidate.compactness !==
                    undefined && (
                    <>
                      <strong>
                        Compactness:
                      </strong>{" "}
                      {
                        candidate.compactness
                      }

                      <br />
                    </>
                  )}

                  {candidate.aspectRatio !==
                    undefined && (
                    <>
                      <strong>
                        Aspect Ratio:
                      </strong>{" "}
                      {
                        candidate.aspectRatio
                      }

                      <br />
                    </>
                  )}

                  <br />

                  <span
                    style={{
                      color:
                        "#b45309",
                    }}
                  >
                    ⚠️ SAR dark anomaly.
                    This is not
                    definitive proof of
                    oil.
                  </span>
                </div>
              </Popup>
            </Rectangle>
          );
        }
      )}
    </>
  );
}
// ======================================================
// BACKTRACKING TRAJECTORY LAYER
// ======================================================

function BacktrackingLayer({
  data,
  visible,
}: {
  data: BacktrackResult | null;
  visible: boolean;
}) {
  if (
    !visible ||
    !data?.success ||
    !Array.isArray(data.origins)
  ) {
    return null;
  }

  return (
    <>
      {data.origins.map((origin) => {
        if (
          !Array.isArray(
            origin.trajectory
          ) ||
          origin.trajectory.length === 0
        ) {
          return null;
        }

        const positions: [
          number,
          number
        ][] = origin.trajectory.map(
          (point) => [
            point.latitude,
            point.longitude,
          ]
        );

        const isTopOrigin =
          origin.rank === 1;

        return (
          <Polyline
            key={`backtrack-${origin.rank}`}
            positions={positions}
            pathOptions={{
              color: isTopOrigin
                ? "#ef4444"
                : "#f59e0b",

              weight: isTopOrigin
                ? 4
                : 2,

              opacity: isTopOrigin
                ? 0.95
                : 0.55,

              dashArray: isTopOrigin
                ? undefined
                : "6 8",
            }}
          >
            <Popup>
              <div
                style={{
                  minWidth:
                    "230px",

                  lineHeight:
                    "1.5",
                }}
              >
                <strong>
                  Backtracked Origin #
                  {origin.rank}
                </strong>

                <br />
                <br />

                <strong>
                  Origin Score:
                </strong>{" "}
                {origin.score}%

                <br />

                <strong>
                  Confidence:
                </strong>{" "}
                {origin.confidence}

                <br />

                <strong>
                  Estimated Origin:
                </strong>

                <br />

                {origin.latitude.toFixed(
                  5
                )}
                ° N,{" "}
                {origin.longitude.toFixed(
                  5
                )}
                ° E

                <br />

                <strong>
                  Source Anomaly:
                </strong>{" "}
                #{origin.sourceAnomaly.rank}

                <br />

                <strong>
                  SAR Score:
                </strong>{" "}
                {origin.sourceAnomaly.score}%

                <br />

                <strong>
                  Backtrack:
                </strong>{" "}
                {
                  data.analysis
                    .backtrackHours
                }{" "}
                hours

                <br />

                <strong>
                  Time Step:
                </strong>{" "}
                {
                  data.analysis
                    .timeStepHours
                }{" "}
                hour

                <br />
                <br />

                <span
                  style={{
                    color:
                      "#64748b",
                  }}
                >
                  Physics-based
                  environmental
                  trajectory estimate.
                  Requires
                  corroboration with
                  vessel evidence.
                </span>
              </div>
            </Popup>
          </Polyline>
        );
      })}
    </>
  );
}

// ======================================================
// OCEAN CURRENT LAYER
// ======================================================

function CurrentLayer({
  visible,
  context,
}: {
  visible: boolean;
  context: AnalysisContext | null;
}) {
  const [
    currentData,
    setCurrentData,
  ] = useState<CurrentData | null>(
    null
  );

  const [
    loading,
    setLoading,
  ] = useState(false);

  useEffect(() => {
    if (
      !visible ||
      context === null
    ) {
      setCurrentData(null);
      return;
    }

    /*
     * Create a local non-null reference.
     * This prevents TypeScript from
     * complaining about context possibly
     * becoming null inside the async function.
     */
    const currentContext =
      context;

    let cancelled = false;

    async function loadCurrents() {
      try {
        setLoading(true);

        const params =
          new URLSearchParams({
            latitude:
              currentContext.latitude.toString(),

            longitude:
              currentContext.longitude.toString(),

            date:
              currentContext.date,
          });

        const response =
          await fetch(
            `/api/environment/currents?${params.toString()}`,
            {
              cache: "no-store",
            }
          );

        if (!response.ok) {
          throw new Error(
            `Current request failed: ${response.status}`
          );
        }

        const data =
          await response.json();

        if (
          !cancelled &&
          data?.success
        ) {
          setCurrentData(
            data
          );
        }
      } catch (error) {
        console.error(
          "Ocean current error:",
          error
        );

        if (!cancelled) {
          setCurrentData(
            null
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadCurrents();

    return () => {
      cancelled = true;
    };
  }, [
    visible,
    context,
  ]);

  if (
    !visible ||
    context === null ||
    loading ||
    currentData === null
  ) {
    return null;
  }

  const arrows =
    buildCurrentArrows(
      currentData
    );

  return (
    <>
      {arrows.map(
        (
          positions,
          index
        ) => (
          <Polyline
            key={`current-arrow-${index}`}
            positions={
              positions
            }
            pathOptions={{
              color:
                "#22d3ee",

              weight: 2,

              opacity: 0.75,
            }}
          />
        )
      )}
    </>
  );
}

// ======================================================
// SOURCEWAKE MAP
// ======================================================

export default function SourceWakeMap({
  activeLayer,
  analysisStarted,
}: SourceWakeMapProps) {
  const [
    analysisContext,
    setAnalysisContext,
  ] = useState<AnalysisContext | null>(
    null
  );

  const [
    backtrackData,
    setBacktrackData,
  ] = useState<BacktrackResult | null>(
    null
  );

  const [
    backtrackLoading,
    setBacktrackLoading,
  ] = useState(false);

  const [
    selectedOrigin,
    setSelectedOrigin,
  ] =
    useState<OriginCandidate | null>(
      null
    );

  // ====================================================
  // BACKTRACKING API
  // ====================================================

  useEffect(() => {
    if (
      !analysisStarted ||
      !activeLayer.origin ||
      analysisContext === null
    ) {
      return;
    }

    /*
     * Keep a stable local reference so
     * TypeScript knows this value cannot
     * be null inside the async function.
     */
    const currentContext =
      analysisContext;

    let cancelled = false;

    async function runBacktracking() {
      try {
        setBacktrackLoading(
          true
        );

        const params =
          new URLSearchParams({
            latitude:
              currentContext.latitude.toString(),

            longitude:
              currentContext.longitude.toString(),

            date:
              currentContext.date,
          });

        const response =
          await fetch(
            `/api/attribution/backtrack?${params.toString()}`,
            {
              cache: "no-store",
            }
          );

        if (!response.ok) {
          throw new Error(
            `Backtracking failed: ${response.status}`
          );
        }

        const data =
          await response.json();

        if (
          !cancelled &&
          data?.success
        ) {
          setBacktrackData(
            data
          );

          if (
            data.probableOrigin
          ) {
            setSelectedOrigin(
              data.probableOrigin
            );
          }
        }
      } catch (error) {
        console.error(
          "Backtracking error:",
          error
        );

        if (!cancelled) {
          setBacktrackData(
            null
          );

          setSelectedOrigin(
            null
          );
        }
      } finally {
        if (!cancelled) {
          setBacktrackLoading(
            false
          );
        }
      }
    }

    runBacktracking();

    return () => {
      cancelled = true;
    };
  }, [
    analysisStarted,
    activeLayer.origin,
    analysisContext,
  ]);

  // ====================================================
  // MAP CENTER
  // ====================================================

  const mapCenter: [
    number,
    number
  ] = analysisContext
    ? [
        analysisContext.latitude,
        analysisContext.longitude,
      ]
    : fallbackOrigin;

  // ====================================================
  // PROBABLE ORIGIN
  // ====================================================

  const probableOrigin:
    | [number, number]
    | null =
    selectedOrigin
      ? [
          selectedOrigin.latitude,
          selectedOrigin.longitude,
        ]
      : null;

  return (
    <div
      style={{
        position:
          "relative",

        width:
          "100%",

        height:
          "100%",

        minHeight:
          "500px",

        overflow:
          "hidden",

        borderRadius:
          "18px",
      }}
    >
      <MapContainer
        center={
          mapCenter
        }
        zoom={7}
        scrollWheelZoom={
          true
        }
        style={{
          width:
            "100%",

          height:
            "100%",

          minHeight:
            "500px",
        }}
      >
        {/* ================================================= */}
        {/* BASE MAP */}
        {/* ================================================= */}

        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapController
          center={
            mapCenter
          }
          zoom={7}
        />

        {/* ================================================= */}
        {/* SENTINEL-1 SAR */}
        {/* ================================================= */}

        {analysisStarted &&
          activeLayer.satellite && (
            <SarImageOverlay
              visible={
                activeLayer.satellite
              }
            />
          )}

        {/* ================================================= */}
        {/* SAR DETECTION */}
        {/* ================================================= */}

        {analysisStarted &&
          activeLayer.satellite && (
            <SarDetectionLayer
              visible={
                activeLayer.satellite
              }
              onContextDetected={
                setAnalysisContext
              }
            />
          )}

        {/* ================================================= */}
        {/* OCEAN CURRENTS */}
        {/* ================================================= */}

        <CurrentLayer
          visible={
            activeLayer.currents
          }
          context={
            analysisContext
          }
        />

        {/* ================================================= */}
        {/* AIS TRACKS */}
        {/* ================================================= */}

        {activeLayer.ais &&
          vesselTracks.map(
            (
              track,
              index
            ) => (
              <Polyline
                key={`ais-track-${index}`}
                positions={
                  track
                }
                pathOptions={{
                  color:
                    "#8b5cf6",

                  weight: 3,

                  opacity: 0.75,

                  dashArray:
                    "8 6",
                }}
              >
                <Popup>
                  <div
                    style={{
                      minWidth:
                        "180px",
                    }}
                  >
                    <strong>
                      AIS Vessel
                      Track
                    </strong>

                    <br />
                    <br />

                    Demonstration
                    track

                    <br />

                    Real AIS
                    integration
                    will replace
                    this layer.
                  </div>
                </Popup>
              </Polyline>
            )
          )}

        {/* ================================================= */}
        {/* BACKTRACK TRAJECTORIES */}
        {/* ================================================= */}

        <BacktrackingLayer
          data={
            backtrackData
          }
          visible={
            activeLayer.origin
          }
        />
                {/* ================================================= */}
        {/* PROBABLE ORIGIN */}
        {/* ================================================= */}

        {activeLayer.origin &&
          probableOrigin && (
            <Marker
              position={
                probableOrigin
              }
              icon={
                OriginIcon
              }
            >
              <Popup>
                <div
                  style={{
                    minWidth:
                      "240px",

                    lineHeight:
                      "1.5",
                  }}
                >
                  <strong>
                    🎯 PROBABLE
                    SPILL ORIGIN
                  </strong>

                  <br />
                  <br />

                  <strong>
                    Latitude:
                  </strong>{" "}
                  {
                    probableOrigin[0]
                  }
                  °

                  <br />

                  <strong>
                    Longitude:
                  </strong>{" "}
                  {
                    probableOrigin[1]
                  }
                  °

                  <br />

                  {backtrackData?.probableOrigin && (
                    <>
                      <strong>
                        Origin Score:
                      </strong>{" "}
                      {
                        backtrackData
                          .probableOrigin
                          .score
                      }
                      %

                      <br />

                      <strong>
                        Confidence:
                      </strong>{" "}
                      {
                        backtrackData
                          .probableOrigin
                          .confidence
                      }

                      <br />

                      <strong>
                        Source Anomaly:
                      </strong>{" "}
                      #
                      {
                        backtrackData
                          .probableOrigin
                          .sourceAnomaly
                          .rank
                      }

                      <br />
                    </>
                  )}

                  <br />

                  <span
                    style={{
                      color:
                        "#64748b",
                    }}
                  >
                    Environmental
                    backtracking
                    estimate. This is
                    not legal proof of
                    spill responsibility.
                  </span>
                </div>
              </Popup>
            </Marker>
          )}

        {/* ================================================= */}
        {/* VESSEL MARKERS */}
        {/* ================================================= */}

        {activeLayer.ais &&
          vessels.map(
            (
              vessel,
              index
            ) => {
              const track =
                vesselTracks[
                  index
                ];

              if (
                !track ||
                track.length === 0
              ) {
                return null;
              }

              const lastPoint =
                track[
                  track.length - 1
                ];

              return (
                <Marker
                  key={`vessel-${vessel.name}`}
                  position={
                    lastPoint
                  }
                  icon={
                    VesselIcon
                  }
                >
                  <Popup>
                    <div
                      style={{
                        minWidth:
                          "220px",

                        lineHeight:
                          "1.5",
                      }}
                    >
                      <strong>
                        {
                          vessel.name
                        }
                      </strong>

                      <br />
                      <br />

                      <strong>
                        Attribution
                        Score:
                      </strong>{" "}
                      {
                        vessel.score
                      }%

                      <br />

                      <strong>
                        Origin Match:
                      </strong>{" "}
                      {vessel.origin
                        ? "Yes"
                        : "No"}

                      <br />

                      <strong>
                        Drift Match:
                      </strong>{" "}
                      {vessel.drift
                        ? "Yes"
                        : "No"}

                      <br />

                      <strong>
                        Time Match:
                      </strong>{" "}
                      {vessel.time
                        ? "Yes"
                        : "No"}

                      <br />

                      <strong>
                        AIS Evidence:
                      </strong>{" "}
                      {vessel.ais
                        ? "Available"
                        : "Limited"}

                      <br />
                      <br />

                      <span
                        style={{
                          color:
                            "#64748b",
                        }}
                      >
                        Demonstration
                        attribution
                        data.
                      </span>
                    </div>
                  </Popup>
                </Marker>
              );
            }
          )}

        {/* ================================================= */}
        {/* SIMULATED SPILL AREA */}
        {/* ================================================= */}

        {activeLayer.simulation &&
          (probableOrigin ||
            analysisContext) && (
            <>
              <Circle
                center={
                  probableOrigin ||
                  mapCenter
                }
                radius={12000}
                pathOptions={{
                  color:
                    "#f59e0b",

                  weight: 2,

                  opacity: 0.75,

                  fillOpacity:
                    0.08,
                }}
              />

              <Circle
                center={
                  probableOrigin ||
                  mapCenter
                }
                radius={5000}
                pathOptions={{
                  color:
                    "#ef4444",

                  weight: 2,

                  opacity: 0.8,

                  fillOpacity:
                    0.12,
                }}
              />

              <Circle
                center={
                  probableOrigin ||
                  mapCenter
                }
                radius={1800}
                pathOptions={{
                  color:
                    "#facc15",

                  weight: 2,

                  opacity: 0.85,

                  fillOpacity:
                    0.16,
                }}
              />
            </>
          )}
      </MapContainer>

      {/* ================================================= */}
      {/* BACKTRACKING LOADING INDICATOR */}
      {/* ================================================= */}

      {backtrackLoading && (
        <div
          style={{
            position:
              "absolute",

            top:
              "16px",

            right:
              "16px",

            zIndex:
              1000,

            display:
              "flex",

            alignItems:
              "center",

            gap:
              "8px",

            padding:
              "10px 14px",

            borderRadius:
              "10px",

            background:
              "rgba(15, 23, 42, 0.92)",

            color:
              "#ffffff",

            fontSize:
              "13px",

            fontWeight:
              600,

            boxShadow:
              "0 6px 20px rgba(0,0,0,0.25)",

            backdropFilter:
              "blur(8px)",
          }}
        >
          <span>
            🌊
          </span>

          <span>
            Calculating
            environmental
            backtrack...
          </span>
        </div>
      )}

      {/* ================================================= */}
      {/* DYNAMIC ANALYSIS CONTEXT */}
      {/* ================================================= */}

      {analysisContext && (
        <div
          style={{
            position:
              "absolute",

            left:
              "16px",

            bottom:
              "16px",

            zIndex:
              1000,

            padding:
              "10px 14px",

            borderRadius:
              "10px",

            background:
              "rgba(15, 23, 42, 0.90)",

            color:
              "#ffffff",

            fontSize:
              "12px",

            lineHeight:
              "1.5",

            boxShadow:
              "0 6px 20px rgba(0,0,0,0.25)",

            backdropFilter:
              "blur(8px)",
          }}
        >
          <div
            style={{
              fontWeight:
                700,

              marginBottom:
                "3px",
            }}
          >
            SOURCEWAKE
            ANALYSIS CONTEXT
          </div>

          <div>
            📍{" "}
            {analysisContext.latitude.toFixed(
              5
            )}
            °,{" "}
            {analysisContext.longitude.toFixed(
              5
            )}
            °
          </div>

          <div>
            📅{" "}
            {
              analysisContext.date
            }
          </div>
        </div>
      )}

      {/* ================================================= */}
      {/* ORIGIN CONFIDENCE PANEL */}
      {/* ================================================= */}

      {activeLayer.origin &&
        backtrackData?.probableOrigin && (
          <div
            style={{
              position:
                "absolute",

              top:
                "16px",

              left:
                "16px",

              zIndex:
                1000,

              width:
                "230px",

              padding:
                "14px",

              borderRadius:
                "12px",

              background:
                "rgba(255,255,255,0.94)",

              color:
                "#0f172a",

              boxShadow:
                "0 6px 24px rgba(0,0,0,0.18)",

              backdropFilter:
                "blur(10px)",
            }}
          >
            <div
              style={{
                fontSize:
                  "11px",

                fontWeight:
                  700,

                letterSpacing:
                  "0.08em",

                color:
                  "#64748b",

                marginBottom:
                  "5px",
              }}
            >
              PROBABLE ORIGIN
            </div>

            <div
              style={{
                fontSize:
                  "24px",

                fontWeight:
                  800,

                lineHeight:
                  1.1,
              }}
            >
              {
                backtrackData
                  .probableOrigin
                  .score
              }
              %
            </div>

            <div
              style={{
                marginTop:
                  "4px",

                fontSize:
                  "13px",

                fontWeight:
                  600,
              }}
            >
              {
                backtrackData
                  .probableOrigin
                  .confidence
              }{" "}
              confidence
            </div>

            <div
              style={{
                marginTop:
                  "8px",

                fontSize:
                  "11px",

                color:
                  "#64748b",

                lineHeight:
                  "1.45",
              }}
            >
              {backtrackData.probableOrigin.latitude.toFixed(
                4
              )}
              ° N,{" "}
              {backtrackData.probableOrigin.longitude.toFixed(
                4
              )}
              ° E
            </div>

            <div
              style={{
                marginTop:
                  "8px",

                fontSize:
                  "10px",

                color:
                  "#94a3b8",

                lineHeight:
                  "1.4",
              }}
            >
              Environmental
              model estimate.
              Requires
              corroboration
              with vessel
              evidence.
            </div>
          </div>
        )}
    </div>
  );
}
