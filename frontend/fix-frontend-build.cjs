// Run from the frontend folder:  node fix-frontend-build.js
const fs = require("fs");

const AMENITIES = "src/screens/public/PropertyDetail/PropertyAmenities.tsx";
if (!fs.existsSync(AMENITIES)) throw new Error("Run this from the frontend folder.");

// The old sign-up screens. /onboarding now redirects to /signup?intent=host.
fs.rmSync("src/screens/auth/onboarding", { recursive: true, force: true });
fs.rmSync("src/screens/auth/SelectUserType.tsx", { force: true });

const source = fs.readFileSync(AMENITIES, "utf8");
if (!source.includes("export function getAmenityLabel")) {
  if (!source.includes("function getAmenityLabel(")) throw new Error("getAmenityLabel not found.");
  fs.writeFileSync(AMENITIES, source.replace("function getAmenityLabel(", "export function getAmenityLabel("));
}

// .npmrc was saved as UTF-16, which npm cannot read.
if (fs.existsSync(".npmrc")) fs.writeFileSync(".npmrc", "legacy-peer-deps=true\n", "utf8");

console.log("Done. Now run: npm run build");