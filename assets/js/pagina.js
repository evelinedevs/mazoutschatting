import { branduren, groepeer, leesCsv, leesGetal, literPerUurUit } from "./mazout.js";
import { voorbeeldCsv } from "./voorbeeld.js";

const $ = (id) => document.getElementById(id);
const heel = new Intl.NumberFormat("nl-BE", { maximumFractionDigits: 0 });
const eenCijfer = new Intl.NumberFormat("nl-BE", { maximumFractionDigits: 1 });
const tweeCijfers = new Intl.NumberFormat("nl-BE", { maximumFractionDigits: 2, useGrouping: false });
const euro = new Intl.NumberFormat("nl-BE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const dagMaand = new Intl.DateTimeFormat("nl-BE", { day: "numeric", month: "short" });
const maandKort = new Intl.DateTimeFormat("nl-BE", { month: "short" });
const dagVoluit = new Intl.DateTimeFormat("nl-BE", { weekday: "long", day: "numeric", month: "long" });
const maandVoluit = new Intl.DateTimeFormat("nl-BE", { month: "long", year: "numeric" });

const VOORBEELD = { "per-uur": "2,5", grens: "150", prijs: "0,95", inhoud: "1000", begin: "850", echt: "" };
const EIGEN = { "per-uur": "2,5", grens: "150", prijs: "", inhoud: "", begin: "", echt: "" };

let sensoren = new Map();
let isVoorbeeld = true;
let gekozen = null;

const datum = (dag) => new Date(`${dag}T12:00:00`);
const getal = (id) => leesGetal($(id).value);
const liter = (aantal) => (aantal < 10 ? eenCijfer : heel).format(aantal);
const vul = (waarden) => { for (const [id, waarde] of Object.entries(waarden)) $(id).value = waarde; };

const namen = {
	dag: (sleutel) => dagVoluit.format(datum(sleutel)),
	week: (sleutel) => `Week van ${dagMaand.format(datum(sleutel))}`,
	maand: (sleutel) => maandVoluit.format(datum(sleutel)),
};

function klopt(id, goed, uitleg) {
	$(id).setAttribute("aria-invalid", String(!goed));
	$(`${id}-fout`).textContent = goed ? "" : uitleg;
	return goed;
}

function maak(soort, klasse, tekst) {
	const element = document.createElement(soort);
	if (klasse) element.className = klasse;
	if (tekst !== undefined) element.textContent = tekst;
	return element;
}

// Met een ingevulde tank zakt het peil. Zonder tank staat elke kolom los.
function tekenTank(rijen, tank) {
	const breed = 100 / rijen.length;
	const hoogste = Math.max(...rijen.map((rij) => rij.liters), 0.001);
	let over = tank?.begin ?? 0;
	const peilen = rijen.map((rij) => {
		if (!tank) return { voor: (rij.liters / hoogste) * 0.72, na: (rij.liters / hoogste) * 0.72 };
		const voor = Math.max(0, over) / tank.inhoud;
		over -= rij.liters;
		return { voor, na: Math.max(0, over) / tank.inhoud };
	});
	const y = (deel) => (100 - deel * 100).toFixed(3);
	const x = (nummer) => (nummer * breed).toFixed(3);
	$("olie").setAttribute("d", tank
		? `M0 100V${y(peilen[0].voor)}${peilen.map((peil, i) => `L${x(i + 1)} ${y(peil.na)}`).join("")}V100Z`
		: peilen.map((peil, i) => `M${x(i)} 100V${y(peil.na)}H${x(i + 1)}V100Z`).join(""));
	$("weg").setAttribute("d", tank ? `M0 100V${y(peilen[0].voor)}H100V100Z` : "");
	return peilen;
}

function toonKolom(rij, soort) {
	const uitleg = $("uitleg");
	uitleg.textContent = rij
		? `${namen[soort](rij.sleutel)}: ongeveer ${liter(rij.liters)} liter, ${eenCijfer.format(rij.uren)} branduren${rij.dagen < rij.verwacht ? `, ${rij.dagen} van de ${rij.verwacht} dagen gemeten` : ""}.`
		: `Liter per ${soort}. Kies een ${soort} voor de branduren.`;
	uitleg.textContent = uitleg.textContent.replace(/^./, (letter) => letter.toUpperCase());
}

function teken() {
	const metingen = sensoren.get($("sensor").value);
	if (!metingen) return;
	const [perUur, grens, prijs, inhoud, begin] = ["per-uur", "grens", "prijs", "inhoud", "begin"].map(getal);
	const leeg = (id) => $(id).value.trim() === "";
	const goed = [
		klopt("per-uur", perUur > 0, "Vul een getal boven 0 in, bv. 2,5."),
		klopt("grens", grens > 0, "Vul een getal boven 0 in, bv. 150."),
		klopt("prijs", leeg("prijs") || prijs > 0, "Vul een bedrag in, bv. 0,95."),
		klopt("inhoud", leeg("inhoud") || inhoud > 0, "Vul het aantal liter in, bv. 2000."),
		klopt("begin", leeg("begin") || (begin !== null && begin >= 0 && !(inhoud > 0 && begin > inhoud)), "Dat is meer dan er in de tank past, of geen getal."),
	].every(Boolean);
	$("uitkomst").hidden = !goed;
	if (!goed) return;

	const dagen = branduren(metingen, grens);
	const uren = [...dagen.values()].reduce((som, waarde) => som + waarde, 0);
	const liters = uren * perUur;
	const eerste = [...dagen.keys()][0];
	const laatste = [...dagen.keys()].at(-1);
	const tank = begin !== null && inhoud > 0 ? { begin, inhoud } : null;

	$("totaal").textContent = liter(liters);
	$("tank").classList.toggle("met-peil", tank !== null && tank.begin - liters > tank.inhoud * 0.15);
	$("bron").textContent = isVoorbeeld ? "Voorbeeld, verzonnen" : "Gemeten";
	$("periode").textContent = `${dagMaand.format(datum(eerste))} tot ${dagMaand.format(datum(laatste))}`;
	$("gemiddeld").textContent = `${eenCijfer.format(liters / dagen.size)} l per dag`;
	$("blok-kost").hidden = !(prijs > 0);
	$("kost").textContent = prijs > 0 ? euro.format(liters * prijs) : "";
	$("blok-over").hidden = !tank;
	$("over").textContent = tank ? (tank.begin >= liters ? `${heel.format(tank.begin - liters)} l` : "Leeg, kijk je cijfers na") : "";

	const { soort, rijen: groepen } = groepeer(dagen);
	const rijen = groepen.map((groep) => ({ ...groep, liters: groep.uren * perUur }));
	const peilen = tekenTank(rijen, tank);
	const plaats = $("kolommen").clientWidth / rijen.length;
	const elke = Math.max(1, Math.ceil(56 / plaats));

	$("kolommen").replaceChildren(...rijen.map((rij, i) => {
		const knop = maak("button", "kolom");
		const boven = peilen[i].voor;
		knop.type = "button";
		knop.classList.toggle("binnen", boven > 0.86);
		knop.style.setProperty("--peil", boven > 0.86 ? peilen[i].na : boven);
		knop.setAttribute("aria-pressed", String(gekozen === rij.sleutel));
		knop.setAttribute("aria-label", `${namen[soort](rij.sleutel)}: ongeveer ${liter(rij.liters)} liter`);
		knop.append(maak("span", "", liter(rij.liters)));
		knop.addEventListener("click", () => {
			gekozen = gekozen === rij.sleutel ? null : rij.sleutel;
			for (const ander of $("kolommen").querySelectorAll("button")) ander.setAttribute("aria-pressed", String(ander === knop && gekozen !== null));
			toonKolom(gekozen ? rij : null, soort);
		});
		const vak = maak("li");
		vak.append(knop);
		return vak;
	}));
	$("datums").replaceChildren(...rijen.map((rij, i) => maak("li", "", i % elke === 0 ? (soort === "maand" ? maandKort : dagMaand).format(datum(rij.sleutel)) : "")));
	const huidig = rijen.find((rij) => rij.sleutel === gekozen) ?? null;
	if (!huidig) gekozen = null;
	if (uren > 0) toonKolom(huidig, soort);
	else $("uitleg").textContent = "De stekker kwam nooit boven de grens. Zet de grens lager of kies een andere sensor.";

	const eigen = literPerUurUit(getal("echt"), uren);
	$("ijk-uit").hidden = eigen === null;
	if (eigen !== null) {
		$("ijk-tekst").textContent = `Je brander verbruikt dan ongeveer ${tweeCijfers.format(eigen)} liter per uur.`;
		$("ijk-knop").value = tweeCijfers.format(eigen);
	}
}

function open(tekst, voorbeeld) {
	let gelezen;
	try {
		gelezen = leesCsv(tekst);
	} catch (reden) {
		$("bestand-fout").textContent = reden.message;
		return;
	}
	$("bestand-fout").textContent = "";
	if (voorbeeld) vul(VOORBEELD);
	else if (isVoorbeeld) vul(EIGEN);
	sensoren = gelezen;
	isVoorbeeld = voorbeeld;
	gekozen = null;
	$("voorbeeld").hidden = voorbeeld;
	$("sensor").replaceChildren(...[...sensoren.keys()].map((sensor) => new Option(sensor, sensor)));
	$("sensor-veld").hidden = sensoren.size < 2;
	$("uitkomst").hidden = false;
	$("uitkomst").classList.remove("loopt");
	teken();
	void $("uitkomst").offsetWidth;
	$("uitkomst").classList.add("loopt");
}

async function openBestand(bestand) {
	if (bestand) open(await bestand.text(), false);
}

$("bestand").addEventListener("change", (gebeurtenis) => {
	openBestand(gebeurtenis.target.files[0]);
	gebeurtenis.target.value = "";
});
$("voorbeeld").addEventListener("click", () => {
	open(voorbeeldCsv(), true);
	$("bestand").focus();
});
$("ketel").addEventListener("input", teken);
$("ijk-knop").addEventListener("click", (gebeurtenis) => {
	$("per-uur").value = gebeurtenis.currentTarget.value;
	teken();
});

const vlak = $("vlak");
for (const soort of ["dragover", "dragleave", "drop"]) vlak.addEventListener(soort, (gebeurtenis) => {
	gebeurtenis.preventDefault();
	vlak.classList.toggle("sleept", soort === "dragover");
	if (soort === "drop") openBestand(gebeurtenis.dataTransfer.files[0]);
});

let breedte = innerWidth;
addEventListener("resize", () => {
	if (innerWidth === breedte) return;
	breedte = innerWidth;
	teken();
});

open(voorbeeldCsv(), true);
