import L from "leaflet";
import {
  MapContainer,
  TileLayer,
  Marker,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { useState, useEffect, useRef, useMemo } from "react";
import { LocateFixed, Plus, Minus } from "lucide-react";
import { states, ageState, label } from "@/lib/road.mjs";
const clamp = (x) => Math.min(180, Math.max(-180, x));
function Controller({
  onView,
  overview,
  camera,
  setBounds,
  setControls,
  pick,
  locate,
  reporting,
}) {
  const map = useMap();
  const ref = useRef(null);
  function update() {
    const b = map.getBounds();
    const controls = ref.current?.getBoundingClientRect();
    if (controls?.width) {
      const canvas = map.getContainer().getBoundingClientRect();
      const origin = map.containerPointToLatLng([0, 0]);
      const offset = map.project(origin);
      setControls({
        x: offset.x + controls.left - canvas.left,
        y: offset.y + controls.top - canvas.top,
        width: controls.width,
        height: controls.height,
      });
    } else setControls(null);
    onView({ ...map.getCenter(), zoom: map.getZoom() });
    setBounds({
      south: Math.max(-85, b.getSouth()),
      north: Math.min(85, b.getNorth()),
      west: clamp(b.getWest()),
      east: clamp(b.getEast()),
      zoom: map.getZoom(),
    });
  }
  useMapEvents({
    moveend: update,
    click: (e) => {
      if (reporting) pick(e.latlng);
    },
  });
  useEffect(() => {
    map.setView(
      [camera.lat, camera.lng],
      overview && map.getSize().x < 700 ? 3 : camera.zoom,
      { animate: false },
    );
  }, [camera, map, overview]);
  useEffect(() => {
    const observer = new ResizeObserver(() =>
      map.invalidateSize({ pan: true, animate: false }),
    );
    observer.observe(map.getContainer());
    const node = ref.current;
    L.DomEvent.disableClickPropagation(node);
    map.whenReady(() => map.fire("moveend"));
    return () => {
      observer.disconnect();
      L.DomEvent.off(node);
    };
  }, [map]);
  return (
    <div className="controls" ref={ref}>
      <button
        aria-label="Use my location"
        title="Use my location"
        onClick={locate}
      >
        <LocateFixed />
      </button>
      <div>
        <button aria-label="Zoom in" onClick={() => map.zoomIn()}>
          <Plus />
        </button>
        <button aria-label="Zoom out" onClick={() => map.zoomOut()}>
          <Minus />
        </button>
      </div>
    </div>
  );
}
// Adjacent SQL grid cells can still have centroids just a pixel apart.
// Collapse collisions only on screen, leaving the individual rows in the list.
function visiblePins(pins, bounds, selected, controls) {
  if (!bounds) return [];
  const project = (lat, lng) =>
    L.CRS.EPSG3857.latLngToPoint(L.latLng(lat, lng), bounds.zoom);
  const top = project(bounds.north, bounds.west);
  const bottom = project(bounds.south, bounds.east);
  // Measure spacing at the actual on-screen anchor, including edge padding.
  const center = (pin) => {
    const p = project(pin.latitude, pin.longitude);
    return L.point(
      Math.max(top.x + 22, Math.min(bottom.x - 22, p.x)),
      Math.max(top.y + 22, Math.min(bottom.y - 42, p.y)),
    );
  };
  const groups = [];
  for (const pin of pins) {
    // Do not pin results from the previous viewport to the new map edge.
    if (
      pin.latitude < bounds.south ||
      pin.latitude > bounds.north ||
      pin.longitude < bounds.west ||
      pin.longitude > bounds.east
    )
      continue;
    let group = pin;
    for (let i = 0; i < groups.length;) {
      const other = groups[i];
      const d = center(group).distanceTo(center(other));
      if (
        d >= 55 ||
        (selected && (group.id === selected || other.id === selected))
      ) {
        i++;
        continue;
      }
      const a = group.count || 1,
        b = other.count || 1;
      group = {
        count: a + b,
        latitude: (a * group.latitude + b * other.latitude) / (a + b),
        longitude: (a * group.longitude + b * other.longitude) / (a + b),
      };
      groups.splice(i, 1);
      i = 0;
    }
    groups.push(group);
  }
  // While details are open keep the selected marker unobstructed. Nearby
  // results remain in the list and return on zoom or closing details.
  const chosen = selected && groups.find((r) => r.id === selected);
  const visible = chosen
    ? groups.filter(
        (r) => r === chosen || center(r).distanceTo(center(chosen)) >= 55,
      )
    : groups;
  return visible.flatMap((r) => {
    const p = project(r.latitude, r.longitude);
    const c = center(r);
    // Panning brings covered targets back. Keep the list and totals intact.
    if (
      controls &&
      c.x > controls.x - 22 &&
      c.x < controls.x + controls.width + 22 &&
      c.y > controls.y - 22 &&
      c.y < controls.y + controls.height + 22
    )
      return [];
    const anchor = [19 + p.x - c.x, 19 + p.y - c.y];
    return { ...r, anchor };
  });
}
function icon(content, classes = "", anchor = [19, 19]) {
  return L.divIcon({
    className: "map-symbol",
    html: '<span class="pin ' + classes + '">' + content + "</span>",
    iconSize: [38, 38],
    iconAnchor: anchor,
  });
}
export default function Map({
  bounds,
  onView,
  overview,
  camera,
  setBounds,
  pins,
  selected,
  select,
  move,
  pick,
  point,
  reporting,
  locate,
  openList,
}) {
  const [controls, setControls] = useState(null);
  const visible = useMemo(
    () => visiblePins(pins, bounds, selected, controls),
    [pins, bounds, selected, controls],
  );
  const [failed, setFailed] = useState(false),
    [retry, setRetry] = useState(0);
  return (
    <MapContainer
      center={[camera.lat, camera.lng]}
      zoom={camera.zoom}
      zoomControl={false}
      minZoom={3}
      maxZoom={19}
      maxBounds={[
        [-85, -180],
        [85, 180],
      ]}
      attributionControl={false}
      zoomAnimation={false}
      markerZoomAnimation={false}
      keyboard
    >
      <TileLayer
        key={retry}
        eventHandlers={{
          load: (e) => {
            const tiles = [
              ...e.target.getContainer().querySelectorAll("img.leaflet-tile"),
            ];
            setFailed(
              tiles.length > 0 &&
                tiles.filter((img) => img.complete && !img.naturalWidth)
                  .length >
                  tiles.length * 0.15,
            );
          },
        }}
        url={
          process.env.NEXT_PUBLIC_SELF_HOSTED_TILES === "true"
            ? "/tiles/{z}/{x}/{y}.png"
            : "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        }
        updateWhenIdle
        keepBuffer={1}
        noWrap
        maxZoom={19}
      />
      <Controller
        setControls={setControls}
        {...{ onView, overview, camera, setBounds, pick, locate, reporting }}
      />
      {visible.map((r) => {
        const { state, older } = r.count ? {} : ageState(r);
        const [text, glyph, tone] = states[r.stale ? "stale" : state] || [];
        const title = r.count
          ? r.count + " reports"
          : label(r.issueType) + " · " + text;
        const chosen = r.id && r.id === selected;
        return (
          <Marker
            key={r.id || r.latitude + ":" + r.longitude + ":" + r.count}
            position={[r.latitude, r.longitude]}
            title={title}
            alt={title}
            zIndexOffset={chosen ? 500 : 0}
            icon={icon(
              r.count || glyph,
              (r.count ? "cluster" : tone) +
                (chosen ? " chosen" : "") +
                (older ? " older" : ""),
              r.anchor,
            )}
            eventHandlers={{
              add: (e) =>
                e.target.getElement()?.setAttribute("aria-label", title),
              click: () => (r.count ? move(r) : select(r)),
            }}
          />
        );
      })}
      {point && (
        <Marker
          position={[point.lat, point.lng]}
          title="Selected location"
          zIndexOffset={1000}
          draggable={reporting}
          icon={icon("+", "chosen location")}
          eventHandlers={{ dragend: (e) => pick(e.target.getLatLng()) }}
        />
      )}
      {failed && (
        <div className="tile-warning" role="status">
          Some tiles unavailable{" "}
          <button
            onClick={(e) => {
              e.stopPropagation();
              setFailed(false);
              setRetry((x) => x + 1);
            }}
          >
            Retry
          </button>
          <button onClick={openList}>List</button>
        </div>
      )}
    </MapContainer>
  );
}
