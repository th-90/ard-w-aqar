// Dependency-free wiring check for the consolidated listing/booking pages.
//
// The eight page files are now thin config wrappers over two shared components
// (ListingPage / DashboardListingPage) and BookingsPage. Nothing at build time
// verifies that a wrapper points at the right service, filter axis or variant —
// a copy-paste slip there would ship silently. This asserts that mapping.
//
// Run: npm run verify   (node scripts/verify-page-wiring.mjs)

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const pages = join(here, "..", "src", "pages");

// file -> tokens that must appear in it
const EXPECTED = {
  "RentPersonalPage.jsx": ["getPersonalRentals", 'filterParam="rental_duration"', "ListingPage"],
  "RentBusinessPage.jsx": ["getBusinessRentals", 'filterParam="rental_duration"', "ListingPage"],
  "SalePage.jsx": ["getSales", 'filterParam="type"', "ListingPage"],
  "DashboardRentPersonalPage.jsx": ["getMyPersonalRentals", 'filterParam="rental_duration"', "DashboardListingPage"],
  "DashboardRentBusinessPage.jsx": ["getMyBusinessRentals", 'filterParam="rental_duration"', "DashboardListingPage"],
  "DashboardSalePage.jsx": ["getMySales", 'filterParam="type"', "DashboardListingPage"],
  "DashboardBookingsPage.jsx": ["getMyBookings", 'variant="renter"', "BookingsPage"],
  "DashboardHostBookingsPage.jsx": ["getHostBookings", 'variant="host"', "BookingsPage"],
};

let failures = 0;
for (const [file, tokens] of Object.entries(EXPECTED)) {
  const src = readFileSync(join(pages, file), "utf8");
  for (const token of tokens) {
    if (!src.includes(token)) {
      console.error(`FAIL ${file}: missing ${token}`);
      failures++;
    }
  }
}

// Guard against the exact bug this refactor fixes: the host bookings config
// must not be sitting in the dashboard-rent-business wrapper (or vice versa).
const hostSrc = readFileSync(join(pages, "DashboardHostBookingsPage.jsx"), "utf8");
const bizSrc = readFileSync(join(pages, "DashboardRentBusinessPage.jsx"), "utf8");
if (hostSrc.includes("getMyBusinessRentals") || bizSrc.includes("getHostBookings")) {
  console.error("FAIL host-bookings and dashboard-rent-business wrappers are crossed");
  failures++;
}

if (failures) {
  console.error(`\n${failures} wiring failure(s).`);
  process.exit(1);
}
console.log(`OK — ${Object.keys(EXPECTED).length} page wrappers wired correctly.`);
