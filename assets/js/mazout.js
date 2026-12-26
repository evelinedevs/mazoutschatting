// Rekent uit hoeveel mazout een ketel verbrandt, op basis van het vermogen
// dat een slimme stekker meet. De brander trekt veel meer stroom dan de pomp
// alleen. Elk uur boven de grens is dus een branduur.

const UUR = 3_600_000;

// Een stekker meldt enkel wijzigingen. Blijft hij langer dan een uur stil
// terwijl de brander brandt, dan is de verbinding wellicht weggevallen.
export const LANGSTE_STILTE = UUR;

const KOLOMMEN = {
	naam: ["entity_id", "naam", "name", "sensor"],
	tijd: ["last_changed", "last_updated", "tijd", "tijdstip", "datum", "time", "timestamp", "date"],
	waarde: ["state", "vermogen", "watt", "w", "waarde", "power", "value"],
};

function splits(regel, teken) {
	const velden = [];
	let veld = "";
	let open = false;
	for (let i = 0; i < regel.length; i++) {
		const letter = regel[i];
		if (letter === '"') {
			if (open && regel[i + 1] === '"') { veld += '"'; i++; } else open = !open;
		} else if (letter === teken && !open) {
			velden.push(veld.trim());
			veld = "";
		} else veld += letter;
	}
	velden.push(veld.trim());
	return velden;
}

// "1.234,5", "1234.5" en "231" worden getallen, "unavailable" wordt null.
export function leesGetal(tekst) {
	let schoon = String(tekst ?? "").replace(/[\s\u00a0]/g, "");
	if (schoon.includes(",")) schoon = schoon.replace(/\./g, "").replace(",", ".");
	return /^-?\d+(\.\d+)?$/.test(schoon) ? Number(schoon) : null;
}

export function leesTijd(tekst) {
	const belgisch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(tekst ?? "");
	const tijd = belgisch
		? new Date(+belgisch[3], +belgisch[2] - 1, +belgisch[1], +belgisch[4], +belgisch[5], +(belgisch[6] ?? 0))
		: new Date(String(tekst ?? "").replace(/^(\d{4}-\d{2}-\d{2}) /, "$1T"));
	return Number.isNaN(tijd.getTime()) ? null : tijd.getTime();
}

// Geeft per sensor een lijst metingen terug, van oud naar nieuw.
export function leesCsv(tekst) {
	const regels = tekst.replace(/^\ufeff/, "").split(/\r?\n/).filter((regel) => regel.trim() !== "");
	if (regels.length < 2) throw new Error("In dit bestand staan geen metingen.");
	const teken = [";", "\t", ","].find((kandidaat) => regels[0].includes(kandidaat));
	if (!teken) throw new Error("Dit bestand heeft geen kolommen. Kies een CSV-bestand.");
	const kop = splits(regels[0], teken).map((veld) => veld.toLowerCase());
	const plaats = (soort) => KOLOMMEN[soort].map((naam) => kop.indexOf(naam)).find((index) => index >= 0) ?? -1;
	const [naam, tijd, waarde] = [plaats("naam"), plaats("tijd"), plaats("waarde")];
	if (tijd < 0 || waarde < 0) throw new Error("Ik vind geen kolom met de tijd en een kolom met het vermogen.");

	const sensoren = new Map();
	for (const regel of regels.slice(1)) {
		const velden = splits(regel, teken);
		const op = leesTijd(velden[tijd]);
		if (op === null) continue;
		const sensor = naam < 0 ? "ketel" : velden[naam];
		if (!sensoren.has(sensor)) sensoren.set(sensor, []);
		sensoren.get(sensor).push({ op, watt: leesGetal(velden[waarde]) });
	}
	for (const [sensor, metingen] of sensoren) {
		if (metingen.some((meting) => meting.watt !== null)) metingen.sort((a, b) => a.op - b.op);
		else sensoren.delete(sensor);
	}
	if (sensoren.size === 0) throw new Error("Ik vind geen enkele meting in watt in dit bestand.");
	return sensoren;
}

export function dagVan(ms) {
	const dag = new Date(ms);
	return `${dag.getFullYear()}-${String(dag.getMonth() + 1).padStart(2, "0")}-${String(dag.getDate()).padStart(2, "0")}`;
}

const volgendeDag = (ms) => {
	const dag = new Date(ms);
	return new Date(dag.getFullYear(), dag.getMonth(), dag.getDate() + 1).getTime();
};

// Branduren per dag. Een meting geldt tot de volgende. Wat over middernacht
// loopt, wordt over de twee dagen verdeeld.
export function branduren(metingen, grensWatt) {
	const dagen = new Map();
	if (metingen.length === 0) return dagen;
	const einde = metingen.at(-1).op;
	for (let op = metingen[0].op; op <= einde; op = volgendeDag(op)) dagen.set(dagVan(op), 0);
	metingen.forEach((meting, index) => {
		const volgende = metingen[index + 1];
		if (!volgende || meting.watt === null || meting.watt < grensWatt) return;
		const tot = Math.min(volgende.op, meting.op + LANGSTE_STILTE);
		for (let van = meting.op; van < tot;) {
			const stop = Math.min(volgendeDag(van), tot);
			dagen.set(dagVan(van), (dagen.get(dagVan(van)) ?? 0) + (stop - van) / UUR);
			van = stop;
		}
	});
	return dagen;
}

export function maandagVan(dag) {
	const [jaar, maand, nummer] = dag.split("-").map(Number);
	const datum = new Date(jaar, maand - 1, nummer);
	return dagVan(new Date(jaar, maand - 1, nummer - ((datum.getDay() + 6) % 7)).getTime());
}

const dagenInMaand = (dag) => new Date(+dag.slice(0, 4), +dag.slice(5, 7), 0).getDate();

// Tot twee weken: per dag. Tot een kwartaal: per week, vanaf maandag. Daarna
// per maand. Elke groep weet hoeveel dagen er gemeten zijn.
export function groepeer(dagen) {
	const soort = dagen.size <= 14 ? "dag" : dagen.size <= 92 ? "week" : "maand";
	const groepen = new Map();
	for (const [dag, uren] of dagen) {
		const sleutel = soort === "dag" ? dag : soort === "week" ? maandagVan(dag) : `${dag.slice(0, 7)}-01`;
		const groep = groepen.get(sleutel) ?? { sleutel, uren: 0, dagen: 0, verwacht: { dag: 1, week: 7, maand: dagenInMaand(dag) }[soort] };
		groepen.set(sleutel, { ...groep, uren: groep.uren + uren, dagen: groep.dagen + 1 });
	}
	return { soort, rijen: [...groepen.values()] };
}

// Weet je wat er echt verbrandde, dan volgt daaruit het verbruik van jouw brander.
export function literPerUurUit(echteLiters, uren) {
	return uren > 0 && echteLiters > 0 ? echteLiters / uren : null;
}
