// =========================================
// Hardcoded amenity lists for the demo.
// Post-demo: these will move to admin-configurable DB entries.
//
// IMPORTANT: client display uses react-icons/fa (the "fa" set, NOT "fa6").
// Every icon below was verified to exist in that set; if you add icons,
// confirm them against react-icons/fa first or the badge shows blank.
// Slugs are the source of truth — the demo seeders + filter chips depend on
// these exact slugs, so add new ones but never rename/remove existing ones.
// =========================================

export const PERSONAL_AMENITIES = [
  { slug: "wifi", label: "WiFi", icon: "FaWifi" },
  { slug: "ac", label: "Air Conditioning", icon: "FaSnowflake" },
  { slug: "heating", label: "Heating", icon: "FaThermometerHalf" },
  { slug: "furnished", label: "Furnished", icon: "FaCouch" },
  { slug: "kitchen", label: "Kitchen", icon: "FaUtensils" },
  { slug: "workspace", label: "Dedicated Workspace", icon: "FaLaptop" },
  { slug: "laundry", label: "Laundry", icon: "FaShower" },
  { slug: "parking", label: "Free Parking", icon: "FaParking" },
  { slug: "tv", label: "Smart TV", icon: "FaTv" },
  { slug: "pets", label: "Pets Allowed", icon: "FaPaw" },
  { slug: "smoking", label: "Smoking Allowed", icon: "FaSmoking" },
  { slug: "bbq", label: "BBQ Grill", icon: "FaFire" },
];

export const BUSINESS_AMENITIES = [
  { slug: "wifi", label: "WiFi", icon: "FaWifi" },
  { slug: "parking", label: "Free Parking", icon: "FaParking" },
  { slug: "ac", label: "Air Conditioning", icon: "FaSnowflake" },
  { slug: "meeting_rooms", label: "Meeting Rooms", icon: "FaBriefcase" },
  { slug: "reception", label: "Reception Area", icon: "FaConciergeBell" },
  { slug: "kitchenette", label: "Kitchenette", icon: "FaUtensils" },
  { slug: "workspace", label: "Workspace", icon: "FaLaptop" },
  { slug: "printer", label: "Printer", icon: "FaPrint" },
  { slug: "coffee", label: "Coffee Service", icon: "FaMugHot" },
  { slug: "security", label: "24/7 Security", icon: "FaShieldAlt" },
  { slug: "elevator", label: "Elevator", icon: "FaRocket" },
  { slug: "lounge", label: "Lounge", icon: "FaCouch" },
];

/**
 * Get the amenity list for a given listing type.
 * @param {string} listingType - 'rent-personal' | 'rent-business'
 */
export function getAmenitiesForType(listingType) {
  if (listingType === "rent-business") return BUSINESS_AMENITIES;
  return PERSONAL_AMENITIES;
}
