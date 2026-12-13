/*
|--------------------------------------------------------------------------
| Brani di prova (solo per un archivio nuovo)
|--------------------------------------------------------------------------
| Tre brani con tabulature inventate (non di brani reali), artista "Esercizi Tab Manager".
| Ogni foglio ha le righe automatiche, una riga vuota e la tabulatura.
| Li inserisce "node server/cli.js seed", che l'installazione lancia solo quando crea l'archivio.
*/

import { instrumentLabel } from './instrument.js';
import { createSong } from './songs.js';
import { makeDocument } from './tab-document.js';

const ARTIST = 'Esercizi Tab Manager';

const SONGS = [
    {
        title: 'Groove di prova in La',
        band: 'I Prova Generale',
        instrument: 'bass',
        strings: 4,
        showInstrument: true,
        showBand: true,
        text: `G|-----------------|-----------------|
D|-----------------|-----------------|
A|-----5---7-------|-----5---7---5---|
E|--5--------------|--5--------------|

G|-----------------|-----------------|
D|-----------5-7---|-----------7-5---|
A|--0---3-5--------|--0---3-5--------|
E|-----------------|-----------------|`,
    },
    {
        title: 'Linea a cinque corde',
        band: null,
        instrument: 'bass',
        strings: 5,
        showInstrument: true,
        showBand: false,
        text: `Accordatura: B E A D G

G|-----------------|-----------------|
D|-----------------|-----------------|
A|-----------------|-----2---4-------|
E|-----2---4---5---|--5--------------|
B|--5--------------|-----------------|`,
    },
    {
        title: 'Arpeggio di studio',
        band: 'Trio Acustico',
        instrument: 'guitar',
        strings: 6,
        showInstrument: false,
        showBand: true,
        text: `e|-------0---------|-------0---------|
B|-----1---1-------|-----3---3-------|
G|---0-------0-----|---2-------2-----|
D|-----------------|-----------------|
A|-3---------------|-----------------|
E|-----------------|-3---------------|`,
    },
];

export function seed() {
    for (const song of SONGS) {
        createSong({
            title: song.title,
            artist: ARTIST,
            band: song.band,
            instrument: song.instrument,
            strings: song.strings,
            show_instrument: song.showInstrument,
            show_band: song.showBand,
            tab: makeDocument(
                ARTIST,
                song.title,
                song.showInstrument ? instrumentLabel(song.instrument) : null,
                song.showBand ? song.band : null,
                `\n${song.text}`,
            ),
        });
    }
    return SONGS.length;
}
