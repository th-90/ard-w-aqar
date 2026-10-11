// Filter options shared between the public and dashboard listing pages, so the
// rent and sale axes are defined once.

export const DURATION_FILTERS = [
  { value: "all", label: "All Durations" },
  { value: "short_term", label: "Short Term" },
  { value: "long_term", label: "Long Term" },
];

export const SALE_FILTERS = [
  { value: "all", label: "All" },
  { value: "Apartment", label: "Apartment" },
  { value: "Building", label: "Building" },
  { value: "Land", label: "Land" },
];
