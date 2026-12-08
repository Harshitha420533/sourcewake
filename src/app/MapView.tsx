"use client";

import {
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  ZoomControl,
} from "react-leaflet";

import L from "leaflet";

import "leaflet/dist/leaflet.css";


/* =========================================================
   VESSEL ICON
========================================================= */

const vesselIcon = new L.DivIcon({

  className: "sourcewake-vessel",

  html: `
    <div class="vesselOuter">
      <div class="vesselInner">◆</div>
    </div>
  `,

  iconSize: [32, 32],

  iconAnchor: [16, 16],

});


/* =========================================================
   MAP
========================================================= */

export default function MapView() {

  const origin: [number, number] = [
    12.85,
    80.25,
  ];


  /* ================= AIS TRACK A ================= */

  const trackA: [number, number][] = [

    [13.65, 81.05],
    [13.48, 80.91],
    [13.32, 80.74],
    [13.16, 80.57],
    [13.00, 80.41],
    [12.85, 80.25],

  ];


  /* ================= AIS TRACK B ================= */

  const trackB: [number, number][] = [

    [12.05, 79.55],
    [12.22, 79.67],
    [12.40, 79.82],
    [12.58, 80.00],
    [12.73, 80.14],

  ];


  /* ================= HIDDEN AIS PATH ================= */

  const hiddenTrack: [number, number][] = [

    [13.00, 80.41],
    [12.96, 80.37],
    [12.91, 80.31],
    [12.85, 80.25],

  ];


  return (

    <MapContainer

      center={origin}

      zoom={7}

      minZoom={4}

      maxZoom={12}

      zoomControl={false}

      className="sourcewakeMap"

    >

      {/* =================================================
          OPENSTREETMAP
          NO API KEY
      ================================================= */}

      <TileLayer

        attribution="&copy; OpenStreetMap contributors"

        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"

      />


      <ZoomControl position="bottomright" />


      {/* =================================================
          ORIGIN PROBABILITY ZONES
      ================================================= */}

      <Circle

        center={origin}

        radius={30000}

        pathOptions={{
          color: "#ff7550",
          fillColor: "#ff7550",
          fillOpacity: 0.07,
          weight: 1.5,
        }}

      />


      <Circle

        center={origin}

        radius={16000}

        pathOptions={{
          color: "#ff7048",
          fillColor: "#ff7048",
          fillOpacity: 0.10,
          weight: 1.5,
        }}

      />


      <Circle

        center={origin}

        radius={6500}

        pathOptions={{
          color: "#54e3ef",
          fillColor: "#54e3ef",
          fillOpacity: 0.10,
          weight: 2,
        }}

      />


      {/* =================================================
          ORIGIN POINT
      ================================================= */}

      <CircleMarker

        center={origin}

        radius={6}

        pathOptions={{
          color: "#b5fbff",
          fillColor: "#43dfea",
          fillOpacity: 1,
          weight: 2,
        }}

      />


      <CircleMarker

        center={origin}

        radius={17}

        pathOptions={{
          color: "#54e1ed",
          fillOpacity: 0,
          weight: 1,
          opacity: 0.55,
        }}

      />


      {/* =================================================
          AIS TRACK A
      ================================================= */}

      <Polyline

        positions={trackA}

        pathOptions={{
          color: "#45dce9",
          weight: 3,
          opacity: 0.92,
        }}

      />


      {/* =================================================
          AIS TRACK B
      ================================================= */}

      <Polyline

        positions={trackB}

        pathOptions={{
          color: "#397fdd",
          weight: 2.5,
          opacity: 0.82,
        }}

      />


      {/* =================================================
          HIDDEN AIS PATH
      ================================================= */}

      <Polyline

        positions={hiddenTrack}

        pathOptions={{
          color: "#72edf4",
          weight: 2,
          opacity: 0.9,
          dashArray: "6 8",
        }}

      />


      {/* =================================================
          VESSEL A
      ================================================= */}

      <Marker

        position={[
          13.65,
          81.05,
        ]}

        icon={vesselIcon}

      >

        <Popup>

          <strong>
            MT ALTAIR
          </strong>

          <br />

          Investigation Priority: 91/100

        </Popup>

      </Marker>


      {/* =================================================
          VESSEL B
      ================================================= */}

      <Marker

        position={[
          12.05,
          79.55,
        ]}

        icon={vesselIcon}

      >

        <Popup>

          <strong>
            CS SALVOR
          </strong>

          <br />

          Investigation Priority: 74/100

        </Popup>

      </Marker>


      {/* =================================================
          CURRENT FLOW VISUALS
      ================================================= */}

      <CircleMarker
        center={[13.32, 79.85]}
        radius={4}
        pathOptions={{
          color: "#3188e7",
          fillColor: "#3188e7",
          fillOpacity: 1,
          weight: 0,
        }}
      />

      <CircleMarker
        center={[13.12, 80.05]}
        radius={4}
        pathOptions={{
          color: "#3188e7",
          fillColor: "#3188e7",
          fillOpacity: 1,
          weight: 0,
        }}
      />

      <CircleMarker
        center={[12.62, 80.57]}
        radius={4}
        pathOptions={{
          color: "#3188e7",
          fillColor: "#3188e7",
          fillOpacity: 1,
          weight: 0,
        }}
      />

    </MapContainer>

  );
}