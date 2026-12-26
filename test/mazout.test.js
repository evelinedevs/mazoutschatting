import assert from "node:assert/strict";
import test from "node:test";
import { branduren, groepeer, leesCsv, leesGetal, leesTijd, literPerUurUit, maandagVan } from "../assets/js/mazout.js";
import { voorbeeldCsv } from "../assets/js/voorbeeld.js";

const op = (dag, uur, minuut = 0) => new Date(2025, 10, dag, uur, minuut).getTime();
const som = (dagen) => [...dagen.values()].reduce((a, b) => a + b, 0);
const bijna = (echt, verwacht) => assert.ok(Math.abs(echt - verwacht) < 1e-9, `${echt} is geen ${verwacht}`);

test("getallen met punt, komma en zonder waarde", () => {
	assert.equal(leesGetal("231.5"), 231.5);
	assert.equal(leesGetal("1.234,5"), 1234.5);
	assert.equal(leesGetal("0"), 0);
	assert.equal(leesGetal("unavailable"), null);
	assert.equal(leesGetal(""), null);
});

test("tijden in ISO en in Belgische notatie", () => {
	assert.equal(leesTijd("2025-11-03T07:00:00.000Z"), Date.UTC(2025, 10, 3, 7));
	assert.equal(leesTijd("3/11/2025 07:30"), op(3, 7, 30));
	assert.equal(leesTijd("2025-11-03 07:30:00"), op(3, 7, 30));
	assert.equal(leesTijd("gisteren"), null);
});

test("leest de export van Home Assistant, ook in de verkeerde volgorde", () => {
	const sensoren = leesCsv("entity_id,state,last_changed\nsensor.ketel,0,2025-11-03T08:00:00Z\nsensor.ketel,210,2025-11-03T07:00:00Z\nsensor.leeg,unknown,2025-11-03T07:00:00Z\n");
	assert.deepEqual([...sensoren.keys()], ["sensor.ketel"]);
	assert.deepEqual(sensoren.get("sensor.ketel").map((meting) => meting.watt), [210, 0]);
});

test("leest puntkomma's en een komma als decimaalteken", () => {
	const [metingen] = leesCsv("Tijd;Vermogen\r\n3/11/2025 07:00;210,4\r\n3/11/2025 07:30;0\r\n").values();
	assert.equal(metingen[0].watt, 210.4);
});

test("een bestand zonder bruikbare kolommen geeft een duidelijke fout", () => {
	assert.throws(() => leesCsv("a,b\n1,2"), /kolom met de tijd/);
	assert.throws(() => leesCsv(""), /geen metingen/);
});

test("enkel boven de grens telt mee, en de pomp alleen niet", () => {
	const dagen = branduren([{ op: op(3, 7), watt: 210 }, { op: op(3, 7, 30), watt: 40 }, { op: op(3, 9), watt: 0 }], 150);
	bijna(som(dagen), 0.5);
});

test("branden over middernacht telt bij beide dagen", () => {
	const dagen = branduren([{ op: op(3, 23, 45), watt: 210 }, { op: op(4, 0, 15), watt: 0 }], 150);
	bijna(dagen.get("2025-11-03"), 0.25);
	bijna(dagen.get("2025-11-04"), 0.25);
});

test("valt de stekker weg, dan telt hoogstens een uur door", () => {
	bijna(som(branduren([{ op: op(3, 7), watt: 210 }, { op: op(3, 19), watt: 0 }], 150)), 1);
	bijna(som(branduren([{ op: op(3, 7), watt: 210 }, { op: op(3, 7, 10), watt: null }, { op: op(3, 9), watt: 0 }], 150)), 1 / 6);
});

test("dagen zonder branden staan er ook in", () => {
	const dagen = branduren([{ op: op(3, 7), watt: 0 }, { op: op(6, 7), watt: 0 }], 150);
	assert.deepEqual([...dagen.values()], [0, 0, 0, 0]);
});

test("weken beginnen op maandag en tellen op tot het totaal", () => {
	assert.equal(maandagVan("2025-11-09"), "2025-11-03");
	assert.equal(maandagVan("2025-11-10"), "2025-11-10");
	const [metingen] = leesCsv(voorbeeldCsv()).values();
	const dagen = branduren(metingen, 150);
	const { soort, rijen } = groepeer(dagen);
	assert.equal(soort, "week");
	assert.equal(rijen.length, 8);
	bijna(rijen.reduce((a, week) => a + week.uren, 0), som(dagen));
});

test("korte periodes gaan per dag, lange per maand", () => {
	const reeks = (aantal) => new Map(Array.from({ length: aantal }, (_, i) => [new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10), 1]));
	assert.equal(groepeer(reeks(14)).soort, "dag");
	const jaar = groepeer(reeks(365));
	assert.equal(jaar.soort, "maand");
	assert.deepEqual(jaar.rijen.slice(0, 2), [{ sleutel: "2025-01-01", uren: 31, dagen: 31, verwacht: 31 }, { sleutel: "2025-02-01", uren: 28, dagen: 28, verwacht: 28 }]);
});

test("het eigen verbruik per uur volgt uit de echte liters", () => {
	assert.equal(literPerUurUit(300, 100), 3);
	assert.equal(literPerUurUit(300, 0), null);
	assert.equal(literPerUurUit(null, 100), null);
});
