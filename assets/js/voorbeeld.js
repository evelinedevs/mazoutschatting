// Verzonnen metingen van een ketel, acht weken lang. Elke keer dezelfde.

function toeval(begin) {
	let stand = begin;
	return () => {
		stand = (stand * 1103515245 + 12345) % 2147483648;
		return stand / 2147483648;
	};
}

export function voorbeeldCsv() {
	const kans = toeval(7);
	const regels = ["entity_id,state,last_changed"];
	const meld = (tijd, watt) => regels.push(`sensor.ketel_vermogen,${watt},${tijd.toISOString()}`);
	const koude = [0.8, 0.9, 1.15, 1.05, 1.4, 1.6, 1.2, 1.3];
	for (let dag = 0; dag < 56; dag++) {
		const beurten = Math.round(9 * koude[Math.floor(dag / 7)] * (0.8 + kans() * 0.4));
		for (let beurt = 0; beurt < beurten; beurt++) {
			// Tussen 6 en 22 uur, met wat speling per beurt.
			const minuut = 360 + (960 / beurten) * (beurt + kans() * 0.4);
			const start = new Date(2025, 10, 3 + dag, 0, Math.floor(minuut));
			const duur = 9 + Math.round(kans() * 9);
			meld(start, 205 + Math.round(kans() * 20));
			meld(new Date(start.getTime() + duur * 60_000), 38);
			meld(new Date(start.getTime() + (duur + 6) * 60_000), 0);
		}
	}
	return regels.join("\n");
}
