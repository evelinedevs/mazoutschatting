# Mazoutschatting

Steekt je mazoutketel in een slimme stekker? Dan zie je aan het vermogen wanneer de brander brandt. Deze tool telt die uren op en rekent ze om naar liters, per dag, per week of per maand. Een mazoutmeter heb je er niet voor nodig.

Het blijft een schatting. Kijk je af en toe op je peilmeter, dan kan je het verbruik per uur bijstellen.

Alles gebeurt in je browser: je bestand blijft op je eigen toestel. De pagina gebruikt geen cookies en haalt niets op bij andere servers.

**[Open de tool](https://evelinedevs.github.io/mazoutschatting/)**

![Mazoutschatting met verzonnen metingen](screenshot.png)

## Welk bestand heb je nodig?

Een CSV-bestand met het vermogen van de stekker in watt. In Home Assistant open je de geschiedenis, kies je de sensor en download je de gegevens. Zo ziet dat eruit:

```csv
entity_id,state,last_changed
sensor.ketel_vermogen,212,2025-11-03T06:12:00.000Z
sensor.ketel_vermogen,38,2025-11-03T06:25:00.000Z
sensor.ketel_vermogen,0,2025-11-03T06:31:00.000Z
```

Een bestand uit een ander programma kan ook, als er een kolom `tijd` en een kolom `vermogen` in staat. Neem de losse metingen en geen gemiddelde per uur: in een gemiddelde zie je niet meer wanneer de brander aansloeg.

## Hoe het rekent

1. Een meting geldt tot de volgende. Ligt ze boven de grens (standaard 150 watt), dan brandt de brander.
2. Blijft de stekker langer dan een uur stil, dan telt er hoogstens één uur mee. Zo loopt de teller niet door als de verbinding wegvalt.
3. De branduren maal het verbruik per uur geeft het aantal liter.

De 2,5 liter per uur die al is ingevuld, past bij een brander van ongeveer 25 kW. Kijk op je eigen verbrandingsattest.

## Hoe het gebouwd is

Gewone HTML, CSS en JavaScript, zonder bibliotheken en zonder bouwstap. Het rekenwerk staat in `assets/js/mazout.js`. De tests start je met `node --test`.

Wil je de tool op je eigen computer bekijken? Start een eenvoudige webserver in deze map, bv. `python3 -m http.server`, en open `http://localhost:8000`. Rechtstreeks openen als bestand werkt niet, omdat de browser dan geen JavaScript-modules laadt.

## Licentie

De code valt onder de [MIT-licentie](LICENSE). Het lettertype Instrument Sans valt onder de [SIL Open Font License 1.1](assets/fonts/instrument-sans/OFL.txt). Het logo onderaan de pagina valt niet onder de licentie.

Zie je een fout, of werkt iets niet zoals je verwacht? Open dan een issue.
