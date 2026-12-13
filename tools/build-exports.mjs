import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const INPUT = "data/provinces/index.json";
const OUTPUT_DIR = "data/exports";
const data = JSON.parse(readFileSync(INPUT, "utf8"));
if (!Array.isArray(data.provinces) || data.provinces.length !== 31) {
  throw new Error("Expected exactly 31 provinces in the canonical dataset.");
}

function csvCell(value) {
  const text = value == null ? "" : String(value);
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

function toCsv(rows) {
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

function buildExports() {
  const provinces = [["province_id", "province_name_fa", "province_name_en", "capital_fa", "capital_en", "population", "population_year", "population_type", "area_km2", "administrative_divisions_year", "county_count", "city_count", "unique_city_count"]];
  const counties = [["province_id", "province_name_fa", "province_name_en", "county_name", "declared_city_count", "listed_city_count", "administrative_divisions_year"]];
  const cities = [["province_id", "province_name_fa", "province_name_en", "county_name", "city_name", "administrative_divisions_year"]];
  const provinceCities = [["province_id", "province_name_fa", "province_name_en", "city_name", "administrative_divisions_year"]];
  const attractions = [["province_id", "province_name_fa", "province_name_en", "attraction_name"]];
  for (const province of data.provinces || []) {
    provinces.push([province.id, province.nameFa, province.nameEn, province.capital, province.capitalEn, province.population, province.populationYear, province.populationType || data.populationType, province.areaKm2, province.administrativeDivisionsYear, province.counties?.length ?? province.countyCount, province.cityCount, province.uniqueCityCount]);
    for (const county of province.counties || []) {
      counties.push([province.id, province.nameFa, province.nameEn, county.name, county.cityCount, (county.cities || []).length, province.administrativeDivisionsYear]);
      for (const city of county.cities || []) cities.push([province.id, province.nameFa, province.nameEn, county.name, city, province.administrativeDivisionsYear]);
    }
    for (const city of province.cities || []) provinceCities.push([province.id, province.nameFa, province.nameEn, city, province.administrativeDivisionsYear]);
    for (const attraction of province.attractions || []) attractions.push([province.id, province.nameFa, province.nameEn, attraction]);
  }
  const metadata = { schemaVersion: 1, dataVersion: data.dataVersion, lastUpdated: data.lastUpdated, administrativeDivisionsYear: data.administrativeDivisionsYear, populationYear: data.populationYear, populationType: data.populationType, recordCounts: { provinces: provinces.length - 1, counties: counties.length - 1, countyCityEntries: cities.length - 1, provinceCityEntries: provinceCities.length - 1, attractions: attractions.length - 1 }, sources: data.sources || {}, notes: data.dataNotes || [], files: ["provinces.csv", "counties.csv", "cities.csv", "province-cities.csv", "attractions.csv"] };
  return new Map([["provinces.csv", toCsv(provinces)], ["counties.csv", toCsv(counties)], ["cities.csv", toCsv(cities)], ["province-cities.csv", toCsv(provinceCities)], ["attractions.csv", toCsv(attractions)], ["metadata.json", JSON.stringify(metadata, null, 2) + "\n"]]);
}

const outputs = buildExports();
const checkOnly = process.argv.includes("--check");
let failed = false;
for (const [filename, content] of outputs) {
  const path = `${OUTPUT_DIR}/${filename}`;
  if (checkOnly) {
    if (!existsSync(path) || readFileSync(path, "utf8") !== content) { console.error(`${path} is missing or out of date. Run: node tools/build-exports.mjs`); failed = true; }
    continue;
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  console.log(`Wrote ${path}`);
}
if (checkOnly && !failed) console.log(`Verified ${outputs.size} generated data exports.`);
if (failed) process.exit(1);
export { buildExports };