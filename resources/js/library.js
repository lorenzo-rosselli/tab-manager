/*
|--------------------------------------------------------------------------
| Libreria: selezione di più brani con le spunte
|--------------------------------------------------------------------------
| Ogni riga dell'elenco ha una spunta (data-select-song); quella dell'intestazione (data-select-all)
| seleziona o deseleziona tutti i brani dell'elenco.
| Con due o più brani spuntati le icone delle righe spariscono (data-multiple sulla tabella, vedi app.css)
| e sopra la tabella compare la barra "N brani selezionati" (server/views/songs.js, selectionBar) con:
| - Scarica / esporta: un solo .pdf con tutti i brani, oppure uno ZIP con un .docx per brano
|   (/selection/pdf e /selection/docx);
| - Stampa: una sola stampa, ogni brano su una pagina nuova (/selection/print, stampata da
|   resources/js/app.js come il pulsante di un brano);
| - Elimina: conferma "N brani verranno eliminati definitivamente:" con l'elenco "Artista - Titolo",
|   poi DELETE /selection;
| - Deseleziona tutti.
| I brani vanno nell'ordine di selezione: gli indirizzi portano gli id in quell'ordine (?ids=3,1,2).
| Con un solo brano spuntato niente barra: valgono le icone della sua riga.
|
| Le spunte restano finché la finestra è aperta (sessionStorage), anche cambiando ricerca o ordinamento,
| ricaricando o aprendo un brano e tornando indietro. Quelle dei brani che la ricerca nasconde restano e
| contano (la barra lo dice: "1 non visibile nell'elenco"); per questo con ogni id si salva anche
| "Artista - Titolo", che serve alla conferma. I brani che non esistono più (data-all-ids) si tolgono da soli.
*/

const bar = document.getElementById('selection-bar');

if (bar) {
    const KEY = 'tab-manager-selection';
    const existing = new Set((bar.dataset.allIds ?? '').split(',').filter(Boolean));
    const boxes = [...document.querySelectorAll('[data-select-song]')];
    const table = boxes[0]?.closest('table') ?? null;
    const selectAll = document.querySelector('[data-select-all]');
    const printButton = bar.querySelector('[data-selection-print]');
    const deleteText = document.querySelector('[data-delete-text]');
    const deleteList = document.querySelector('[data-delete-list]');
    const deleteIds = document.querySelector('[data-delete-ids]');
    const deleteBack = document.querySelector('[data-delete-back]');

    // La selezione salvata: [{ id, name }] nell'ordine di selezione, solo brani che esistono ancora.
    // sessionStorage può non esserci o dare errore: allora la selezione vale solo per questa pagina.
    const load = () => {
        try {
            const saved = JSON.parse(sessionStorage.getItem(KEY) ?? '[]');
            if (!Array.isArray(saved)) {
                return [];
            }
            const seen = new Set();
            const list = [];
            for (const item of saved) {
                const id = String(item?.id ?? '');
                if (existing.has(id) && !seen.has(id)) {
                    seen.add(id);
                    list.push({ id, name: String(item.name ?? '') });
                }
            }
            return list;
        } catch {
            return [];
        }
    };

    let selected = load();

    const save = () => {
        try {
            sessionStorage.setItem(KEY, JSON.stringify(selected));
        } catch {
            // niente da fare
        }
    };
    const isSelected = (id) => selected.some((item) => item.id === id);
    const add = (box) => {
        if (!isSelected(box.dataset.selectSong)) {
            selected.push({ id: box.dataset.selectSong, name: box.dataset.songName });
        }
    };
    const remove = (id) => {
        selected = selected.filter((item) => item.id !== id);
    };

    function render() {
        const visible = boxes.map((box) => box.dataset.selectSong);
        for (const box of boxes) {
            box.checked = isSelected(box.dataset.selectSong);
            box.closest('tr')?.toggleAttribute('data-selected', box.checked);
        }
        if (selectAll) {
            const checked = visible.filter(isSelected).length;
            selectAll.checked = visible.length > 0 && checked === visible.length;
            selectAll.indeterminate = checked > 0 && checked < visible.length;
            selectAll.disabled = visible.length === 0;
        }
        save();

        const count = selected.length;
        const multiple = count >= 2;
        table?.toggleAttribute('data-multiple', multiple);
        bar.hidden = !multiple;
        if (!multiple) {
            return;
        }

        bar.querySelector('[data-selection-count]').textContent = `${count} brani selezionati`;
        const hidden = selected.filter((item) => !visible.includes(item.id)).length;
        bar.querySelector('[data-selection-hidden]').textContent =
            hidden ? `(${hidden} ${hidden === 1 ? 'non visibile' : 'non visibili'} nell'elenco)` : '';

        const ids = selected.map((item) => item.id).join(',');
        for (const link of bar.querySelectorAll('[data-selection-file]')) {
            link.href = `/selection/${link.dataset.selectionFile}?ids=${ids}`;
        }
        printButton.dataset.print = `/selection/print?ids=${ids}`;

        // Conferma dell'eliminazione: numero ed elenco dei brani, nell'ordine di selezione.
        deleteText.textContent = `${count} brani verranno eliminati definitivamente:`;
        deleteList.replaceChildren(...selected.map((item) => Object.assign(document.createElement('li'), { textContent: item.name })));
        deleteIds.value = ids;
        deleteBack.value = location.pathname + location.search;
    }

    for (const box of boxes) {
        box.addEventListener('change', () => {
            if (box.checked) {
                add(box);
            } else {
                remove(box.dataset.selectSong);
            }
            render();
        });
    }

    // Spunta dell'intestazione: tutti i brani dell'elenco, nell'ordine dell'elenco (quelli nascosti dalla ricerca non cambiano).
    selectAll?.addEventListener('change', () => {
        for (const box of boxes) {
            if (selectAll.checked) {
                add(box);
            } else {
                remove(box.dataset.selectSong);
            }
        }
        render();
    });

    bar.querySelector('[data-selection-clear]').addEventListener('click', () => {
        selected = [];
        render();
    });

    // Tornando alla pagina con Indietro si rilegge la selezione, che intanto può essere cambiata: sia quando il
    // browser rimette la pagina tenuta in memoria, sia quando la ricarica e rimette le spunte com'erano
    // (autocomplete="off" sulle spunte lo evita, ma qui si riallinea comunque tutto).
    window.addEventListener('pageshow', () => {
        selected = load();
        render();
    });

    render();
}
