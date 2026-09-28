import L from "leaflet";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerIconRetina from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

// Fix Leaflet's default marker icon paths (known issue with bundlers like Vite)
export const MARKER_ICON_OPTIONS = {
  iconRetinaUrl: markerIconRetina,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
};

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions(MARKER_ICON_OPTIONS);
