/*
|--------------------------------------------------------------------------
| Foglio: barra di formattazione e finestra "Info pulsanti del foglio"
|--------------------------------------------------------------------------
| Fa parte dell'editor del foglio (resources/js/tab-editor.js).
| - La barra applica font, dimensione, grassetto, corsivo, sottolineato, colore ed evidenziatore alla parte
|   di testo selezionata, e l'allineamento ai paragrafi selezionati; mostra la formattazione del punto in cui
|   si trova il cursore.
| - Le tavolozze dei colori si chiudono cliccando fuori o con Esc. Esc non fa uscire dal form,
|   così non si perdono le modifiche per sbaglio.
| - Icona "i" accanto all'etichetta "Tabulatura": apre la finestra "Info pulsanti del foglio", con le
|   scorciatoie da tastiera e la spiegazione di interruzione di pagina, tabulatura vuota, sovrascrittura e
|   selezione a colonna.
*/

export const DEFAULT_FONT = 'Lucida Console';
export const DEFAULT_SIZE = 12;

// Collega i pulsanti della barra (toolbar) all'editor e la finestra "Info pulsanti del foglio".
// Restituisce refreshToolbar, da chiamare a ogni transazione dell'editor.
export function setupToolbar(editor, toolbar) {
    const fontSelect = document.getElementById('tab-font');
    const sizeSelect = document.getElementById('tab-size');

    // Il font e la dimensione valgono anche per le righe vuote selezionate (vedi EmptyLineFont).
    fontSelect.addEventListener('change', () => editor.chain().focus()
        .setFontFamily(fontSelect.value)
        .setEmptyLinesFormat({ fontFamily: fontSelect.value })
        .run());
    sizeSelect.addEventListener('change', () => editor.chain().focus()
        .setFontSize(`${sizeSelect.value}pt`)
        .setEmptyLinesFormat({ fontSize: `${sizeSelect.value}pt` })
        .run());

    // Tavolozze di colore ed evidenziatore: menu a tendina <details>; scelto il colore, il menu si chiude.
    // data-value vuoto = "Automatico" (testo nero) / "Nessuno" (niente evidenziatore).
    toolbar.querySelectorAll('[data-palette]').forEach((button) => {
        button.addEventListener('mousedown', (event) => event.preventDefault());
        button.addEventListener('click', () => {
            const { palette, value } = button.dataset;
            const chain = editor.chain().focus();

            if (palette === 'color') {
                (value ? chain.setColor(value) : chain.unsetColor()).run();
            } else {
                (value ? chain.setHighlight({ color: value }) : chain.unsetHighlight()).run();
            }

            button.closest('details').open = false;
        });
    });

    // Le tavolozze si chiudono cliccando in qualsiasi altro punto della pagina
    // (anche aprendo l'altra tavolozza: così ne resta aperta una sola).
    const palettes = [...toolbar.querySelectorAll('details')];

    document.addEventListener('click', (event) => {
        palettes.forEach((details) => {
            if (details.open && !details.contains(event.target)) details.open = false;
        });
    });

    // Esc: chiude la tavolozza aperta (e basta: non fa uscire dal form).
    document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) {
            return;
        }

        const open = palettes.find((details) => details.open);

        if (open) {
            open.open = false;
            open.querySelector('summary').focus();
        }
    });

    toolbar.querySelectorAll('[data-command]').forEach((button) => {
        // mousedown: evita che il clic tolga la selezione al foglio prima del comando.
        button.addEventListener('mousedown', (event) => event.preventDefault());
        button.addEventListener('click', () => {
            const chain = editor.chain().focus();
            const { command, value } = button.dataset;

            if (command === 'align') {
                chain.setTextAlign(value).run();
            } else {
                chain[command]().run(); // toggleBold, toggleItalic, toggleUnderline, setPageBreak, toggleOverwrite, toggleColumnMode
            }
        });
    });

    // Mostra nella barra la formattazione del punto in cui si trova il cursore.
    function refreshToolbar() {
        const style = editor.getAttributes('textStyle');

        fontSelect.value = style.fontFamily || DEFAULT_FONT;
        sizeSelect.value = parseInt(style.fontSize, 10) || DEFAULT_SIZE;

        // Le barrette sotto "A" e sotto l'evidenziatore mostrano il colore attuale.
        document.getElementById('tab-color-bar').style.backgroundColor = style.color || '#000000';
        document.getElementById('tab-highlight-bar').style.backgroundColor = editor.getAttributes('highlight').color || 'transparent';

        toolbar.querySelectorAll('[data-command][aria-pressed]').forEach((button) => {
            const { command, value } = button.dataset;
            const active = command === 'align'
                ? (editor.getAttributes('paragraph').textAlign || 'left') === value
                : command === 'toggleOverwrite'
                    ? editor.storage.overwrite.enabled
                    : command === 'toggleColumnMode'
                        ? editor.storage.columnSelect.mode
                        : editor.isActive(button.dataset.mark);

            button.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
    }

    /* ---------------- Finestra "Info pulsanti del foglio" ---------------- */

    // Come "Info aggiornamenti": si chiude con la X, con Esc (lo fa il <dialog>) o cliccando fuori.
    const helpDialog = document.getElementById('tab-help-dialog');

    document.getElementById('tab-help')?.addEventListener('click', () => helpDialog.showModal());
    helpDialog?.querySelector('[data-close]').addEventListener('click', () => helpDialog.close());
    // Il <dialog> non ha margini interni: un clic che arriva proprio a lui è sullo sfondo, fuori dal riquadro.
    helpDialog?.addEventListener('click', (event) => {
        if (event.target === helpDialog) {
            helpDialog.close();
        }
    });

    return refreshToolbar;
}
