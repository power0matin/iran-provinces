import { existsSync, readFileSync, readdirSync } from "node:fs";
import { buildSitemap } from "./build-sitemap.mjs";

const read = (path) => readFileSync(path, "utf8");
const readJson = (path) => JSON.parse(read(path));
const errors = [];
const warnings = [];

const provinceData = readJson("data/provinces/index.json");
const provinces = Array.isArray(provinceData.provinces) ? provinceData.provinces : [];
const slugMap = readJson("data/provinces/slug-map.json");
const geo = readJson("data/geo/iran-provinces.geojson");
const geoFeatures = Array.isArray(geo.features) ? geo.features : [];

if (!Array.isArray(provinceData.provinces)) errors.push('data/provinces/index.json: "provinces" must be an array');
if (!Array.isArray(slugMap)) errors.push("data/provinces/slug-map.json must contain an array");
if (!Array.isArray(geo.features)) errors.push('data/geo/iran-provinces.geojson: "features" must be an array');

const requiredStrings = ["id", "nameFa", "nameEn", "capital", "capitalEn", "intro", "introEn", "hero"];
const normalizeName = (value) => String(value ?? "").normalize("NFKC").trim().toLowerCase()
  .replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[\u064B-\u065F\u0670]/g, "")
  .replace(/[\u200c\s]+/g, " ");

if (provinces.length !== 31) errors.push(`index.json has ${provinces.length} provinces, expected 31`);

const ids = new Set();
for (const [index, province] of provinces.entries()) {
  if (!province || typeof province !== "object" || Array.isArray(province)) {
    errors.push(`provinces[${index}] must be an object`);
    continue;
  }

  for (const key of requiredStrings) {
    if (typeof province[key] !== "string" || !province[key].trim()) {
      errors.push(`${province.id || `provinces[${index}]`}: "${key}" must be a non-empty string`);
    }
  }
  if (typeof province.id === "string" && province.id.trim()) {
    if (!/^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/.test(province.id)) errors.push(`${province.id}: id must be a lowercase URL-safe slug`);
    if (ids.has(province.id)) errors.push(`index.json contains duplicate id "${province.id}"`);
    ids.add(province.id);
  }

  for (const key of ["population", "areaKm2"]) {
    if (typeof province[key] !== "number" || !Number.isFinite(province[key]) || province[key] <= 0) {
      errors.push(`${province.id || index}: "${key}" must be a positive finite number`);
    }
  }
  for (const key of ["populationYear", "administrativeDivisionsYear"]) {
    if (!Number.isInteger(province[key]) || !((province[key] >= 1200 && province[key] <= 1600) || (province[key] >= 1900 && province[key] <= 2100))) {
      errors.push(`${province.id || index}: "${key}" must be a valid four-digit year`);
    }
  }
  for (const key of ["counties", "cities", "attractions"]) {
    if (!Array.isArray(province[key])) errors.push(`${province.id || index}: "${key}" must be an array`);
  }

  if (Array.isArray(province.counties)) {
    const countyNames = new Set();
    const countyCities = [];
    for (const [countyIndex, county] of province.counties.entries()) {
      if (!county || typeof county !== "object" || Array.isArray(county)) {
        errors.push(`${province.id}: counties[${countyIndex}] must be an object`);
        continue;
      }
      const countyName = normalizeName(county.name);
      if (!countyName) errors.push(`${province.id}: counties[${countyIndex}] has no valid name`);
      else if (countyNames.has(countyName)) errors.push(`${province.id}: duplicate county name "${county.name}"`);
      else countyNames.add(countyName);

      if (!Array.isArray(county.cities)) {
        errors.push(`${province.id}: county "${county.name || countyIndex}" cities must be an array`);
        continue;
      }
      if (county.cityCount != null && (!Number.isInteger(county.cityCount) || county.cityCount !== county.cities.length)) {
        errors.push(`${province.id}: county "${county.name || countyIndex}" cityCount does not match its cities array`);
      }
      const localCities = new Set();
      for (const city of county.cities) {
        if (typeof city !== "string" || !city.trim()) {
          errors.push(`${province.id}: county "${county.name || countyIndex}" contains an invalid city name`);
          continue;
        }
        const normalizedCity = normalizeName(city);
        if (localCities.has(normalizedCity)) errors.push(`${province.id}: duplicate city "${city}" in county "${county.name || countyIndex}"`);
        localCities.add(normalizedCity);
        countyCities.push(normalizedCity);
      }
    }

    if (Array.isArray(province.cities)) {
      const topLevelCities = new Set(province.cities.filter((city) => typeof city === "string").map(normalizeName));
      const countyCitySet = new Set(countyCities);
      const onlyTopLevel = [...topLevelCities].filter((city) => !countyCitySet.has(city));
      const onlyCounties = [...countyCitySet].filter((city) => !topLevelCities.has(city));
      if (onlyTopLevel.length || onlyCounties.length) {
        warnings.push(`${province.id}: top-level cities and county city lists differ (${onlyTopLevel.length} only at province level, ${onlyCounties.length} only in counties)`);
      }
    }
  }

  if (Array.isArray(province.cities) && province.cities.some((city) => typeof city !== "string" || !city.trim())) {
    errors.push(`${province.id}: cities contains an invalid value`);
  }
  if (Array.isArray(province.attractions) && province.attractions.some((item) => typeof item !== "string" || !item.trim())) {
    errors.push(`${province.id}: attractions contains an invalid value`);
  }
}

const slugEntries = Array.isArray(slugMap) ? slugMap : [];
const mappedIds = new Set();
for (const [index, entry] of slugEntries.entries()) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
    errors.push(`slug-map.json entry ${index} must be an object`);
    continue;
  }
  if (typeof entry.id !== "string" || !ids.has(entry.id)) {
    errors.push(`slug-map.json: unknown or invalid id "${entry.id}"`);
    continue;
  }
  if (mappedIds.has(entry.id)) errors.push(`slug-map.json: duplicate id "${entry.id}"`);
  mappedIds.add(entry.id);
}
if (slugEntries.length !== provinces.length) errors.push(`slug-map.json has ${slugEntries.length} entries, expected ${provinces.length}`);
for (const id of ids) if (!mappedIds.has(id)) errors.push(`slug-map.json: no entry for "${id}"`);

const featureIds = new Set();
for (const [index, feature] of geoFeatures.entries()) {
  if (!feature || feature.type !== "Feature" || !feature.properties || typeof feature.properties !== "object") {
    errors.push(`geojson: feature ${index} must be a Feature with properties`);
    continue;
  }
  const { id, nameFa, NAME_1: name } = feature.properties;
  if (!ids.has(id)) errors.push(`geojson: "${name || index}" has unknown id "${id}"`);
  if (featureIds.has(id)) errors.push(`geojson: duplicate id "${id}"`);
  featureIds.add(id);
  const province = provinces.find((item) => item?.id === id);
  if (province && province.nameFa !== nameFa) errors.push(`geojson: nameFa mismatch for "${id}"`);
  if (!feature.geometry || !["Polygon", "MultiPolygon"].includes(feature.geometry.type) || !Array.isArray(feature.geometry.coordinates)) {
    errors.push(`geojson: "${id || index}" must have Polygon or MultiPolygon geometry`);
    continue;
  }

  const polygons = feature.geometry.type === "Polygon"
    ? [feature.geometry.coordinates]
    : feature.geometry.coordinates;
  if (!Array.isArray(polygons) || !polygons.length) {
    errors.push(`geojson: "${id || index}" has no polygon coordinates`);
    continue;
  }
  for (const [polygonIndex, polygon] of polygons.entries()) {
    if (!Array.isArray(polygon) || !polygon.length) {
      errors.push(`geojson: "${id || index}" polygon ${polygonIndex} has no rings`);
      continue;
    }
    for (const [ringIndex, ring] of polygon.entries()) {
      if (!Array.isArray(ring) || ring.length < 4) {
        errors.push(`geojson: "${id || index}" polygon ${polygonIndex} ring ${ringIndex} must contain at least four positions`);
        continue;
      }
      let ringValid = true;
      for (const position of ring) {
        if (!Array.isArray(position) || position.length < 2 ||
            !Number.isFinite(position[0]) || !Number.isFinite(position[1]) ||
            position[0] < -180 || position[0] > 180 ||
            position[1] < -90 || position[1] > 90) {
          ringValid = false;
          break;
        }
      }
      if (!ringValid) {
        errors.push(`geojson: "${id || index}" polygon ${polygonIndex} ring ${ringIndex} contains an invalid longitude/latitude position`);
        continue;
      }
      const first = ring[0];
      const last = ring[ring.length - 1];
      if (first[0] !== last[0] || first[1] !== last[1]) {
        errors.push(`geojson: "${id || index}" polygon ${polygonIndex} ring ${ringIndex} is not closed`);
      }
    }
  }
}
if (geoFeatures.length !== provinces.length) errors.push(`geojson has ${geoFeatures.length} features, expected ${provinces.length}`);

const JPEG_MAGIC = [0xff, 0xd8, 0xff];
for (const province of provinces) {
  if (!province || typeof province.hero !== "string") continue;
  if (!existsSync(province.hero)) {
    warnings.push(`${province.id}: hero image missing (${province.hero})`);
    continue;
  }
  const head = readFileSync(province.hero).subarray(0, 3);
  if (province.hero.toLowerCase().endsWith(".jpg") && !JPEG_MAGIC.every((byte, i) => head[i] === byte)) {
    errors.push(`${province.hero}: .jpg extension but not JPEG data`);
  }
}

const dictSource = read("js/i18n.js");
const enStart = dictSource.indexOf("    en: {");
if (enStart < 0) errors.push("js/i18n.js: English dictionary block not found");
const keysOf = (source) => new Set([...source.matchAll(/"([\w.]+)"\s*:/g)].map((match) => match[1]));
const faKeys = keysOf(enStart < 0 ? dictSource : dictSource.slice(0, enStart));
const enKeys = keysOf(enStart < 0 ? "" : dictSource.slice(enStart));
const usedKeys = new Set();
for (const file of readdirSync(".").filter((name) => name.endsWith(".html"))) {
  const html = read(file);
  for (const match of html.matchAll(/data-i18n(?:-[a-z-]+)?="([^"]+)"/g)) {
    usedKeys.add(match[1]);
    if (!faKeys.has(match[1])) errors.push(`${file}: i18n key "${match[1]}" missing in fa`);
    if (!enKeys.has(match[1])) errors.push(`${file}: i18n key "${match[1]}" missing in en`);
  }
}

let sitemapCurrent = "";
try { sitemapCurrent = read("sitemap.xml"); } catch {}
if (sitemapCurrent !== buildSitemap()) errors.push("sitemap.xml is out of date (node tools/build-sitemap.mjs)");

warnings.forEach((message) => console.warn(`warn  ${message}`));
errors.forEach((message) => console.error(`error ${message}`));
console.log(`${provinces.length} provinces, ${geoFeatures.length} map features, ${usedKeys.size} i18n keys checked: ${errors.length} error(s), ${warnings.length} warning(s)`);
process.exit(errors.length ? 1 : 0);
