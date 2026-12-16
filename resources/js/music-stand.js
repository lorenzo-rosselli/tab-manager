/*
|--------------------------------------------------------------------------
| Modalità leggio (anteprima del brano)
|--------------------------------------------------------------------------
| L'icona del leggio apre il foglio nella finestra intera dell'app, per leggerlo mentre si suona:
| - il foglio (righe automatiche comprese) è una copia di quello dell'anteprima, già diviso in pagine,
|   ingrandita in modo che nella finestra se ne veda mezza pagina (senza superare la larghezza della finestra);
| - avvia / pausa con il pulsante o con la barra spaziatrice, come in un lettore multimediale; a fine foglio
|   si ferma, e premendo di nuovo riparte dall'inizio;
| - tre velocità, misurate in righe del foglio al minuto (una riga di Lucida Console 12 pt), così non
|   dipendono dallo schermo: 1 = 15, 2 = 30, 3 = 45. Si cambiano con − e + (pulsanti o tasti); a ogni
|   apertura si riparte dalla 2, dall'inizio del foglio e fermi;
| - "Torna all'inizio" (pulsante o tasto Home) riporta all'inizio del foglio: se stava scorrendo, continua da lì;
| - frecce, Pagina su / giù e rotella scorrono a mano, anche mentre scorre da solo: si riparte da lì;
| - mentre scorre, i comandi e il puntatore si nascondono dopo 2,5 secondi e ricompaiono muovendo il mouse;
| - lo schermo non si spegne finché il leggio è aperto (Screen Wake Lock, dove il browser lo permette);
| - Esc o il pulsante ✕ chiudono il leggio e lasciano l'anteprima com'era.
*/

const CM = 96 / 2.54; // pixel CSS in un centimetro
const PAGE_WIDTH = 21 * CM;
const PAGE_HEIGHT = 29.7 * CM;
const SIDE_SPACE = 32; // spazio ai lati del foglio (px-4 del contenitore)

export const SPEEDS = [15, 30, 45]; // righe al minuto delle velocità 1, 2 e 3
const DEFAULT_SPEED = 2;
const HIDE_AFTER = 2500; // millisecondi senza muovere il mouse prima di nascondere i comandi

const dialog = document.getElementById('music-stand');
const openButton = document.getElementById('music-stand-open');
const paper = document.querySelector('[data-paginate]');

if (dialog && openButton && paper) {
    setupMusicStand();
}

function setupMusicStand() {
    const view = dialog.querySelector('[data-stand-view]');
    const controls = dialog.querySelector('[data-stand-controls]');
    const playButton = dialog.querySelector('[data-stand-play]');
    const slowerButton = dialog.querySelector('[data-stand-slower]');
    const fasterButton = dialog.querySelector('[data-stand-faster]');
    const speedLabel = dialog.querySelector('[data-stand-speed]');

    let speed = DEFAULT_SPEED;
    let playing = false;
    let frame = null;
    let lastTime = null; // istante del fotogramma precedente
    let position = 0;    // posizione dello scorrimento, con i decimali
    let written = 0;     // ultimo scrollTop scritto dallo script (per riconoscere lo scorrimento a mano)
    let lineHeight = 0;  // altezza di una riga nel foglio ingrandito, in pixel della finestra
    let zoom = 1;
    let hideTimer = null;
    let wakeLock = null;

    const maxScroll = () => Math.max(0, dialog.scrollHeight - dialog.clientHeight);
    const pixelsPerSecond = () => (lineHeight * SPEEDS[speed - 1]) / 60;

    // Altezza di una riga senza formattazione propria (Lucida Console 12 pt), misurata nel foglio del
    // leggio già ingrandito (con l'ingrandimento le altezze delle righe si arrotondano).
    function measureLine() {
        const probe = document.createElement('p');
        probe.textContent = 'x';
        probe.style.cssText = 'position: absolute; visibility: hidden;';
        view.querySelector('.tab-sheet').append(probe);
        const height = probe.getBoundingClientRect().height;
        probe.remove();

        return height;
    }

    // Ingrandimento: mezza pagina alta quanto la finestra, ma mai più larga della finestra.
    // Tiene il punto del foglio in cui si era (cambiando la grandezza della finestra).
    function fit() {
        const ratio = dialog.scrollHeight > 0 ? dialog.scrollTop / dialog.scrollHeight : 0;
        zoom = Math.min((2 * dialog.clientHeight) / PAGE_HEIGHT, (dialog.clientWidth - SIDE_SPACE) / PAGE_WIDTH);
        view.style.zoom = String(zoom);
        lineHeight = measureLine();
        dialog.scrollTop = ratio * dialog.scrollHeight;
        position = written = dialog.scrollTop;
    }

    function showSpeed() {
        speedLabel.textContent = `Velocità ${speed}`;
        slowerButton.disabled = speed === 1;
        fasterButton.disabled = speed === SPEEDS.length;
    }

    function changeSpeed(step) {
        speed = Math.min(SPEEDS.length, Math.max(1, speed + step));
        showSpeed();
    }

    function setPlaying(on) {
        if (on && dialog.scrollTop >= maxScroll() - 1) {
            dialog.scrollTop = 0; // a fine foglio, play riparte dall'inizio
        }
        playing = on;
        lastTime = null;
        position = written = dialog.scrollTop;

        const label = on ? 'Pausa' : 'Avvia';
        playButton.setAttribute('aria-label', label);
        playButton.title = `${label} (spazio)`;
        playButton.querySelector('[data-stand-icon="play"]').hidden = on;
        playButton.querySelector('[data-stand-icon="pause"]').hidden = !on;

        cancelAnimationFrame(frame);
        if (on) {
            frame = requestAnimationFrame(step);
        }
        showControls();
    }

    // Torna all'inizio del foglio, senza cambiare avvia / pausa (come "brano precedente" di un lettore).
    function goToStart() {
        dialog.scrollTop = 0;
        position = written = dialog.scrollTop;
    }

    function step(time) {
        if (!playing) {
            return;
        }
        if (lastTime !== null) {
            if (Math.abs(dialog.scrollTop - written) > 1) {
                position = dialog.scrollTop; // scorrimento a mano: si riparte da lì
            }
            position = Math.min(position + (pixelsPerSecond() * (time - lastTime)) / 1000, maxScroll());
            dialog.scrollTop = position;
            written = dialog.scrollTop;

            if (position >= maxScroll()) {
                setPlaying(false); // fine del foglio
                return;
            }
        }
        lastTime = time;
        frame = requestAnimationFrame(step);
    }

    // Comandi e puntatore: visibili da fermi; mentre scorre si nascondono se il mouse non si muove.
    function showControls() {
        controls.classList.remove('opacity-0');
        dialog.classList.remove('cursor-none');
        clearTimeout(hideTimer);
        if (playing) {
            hideTimer = setTimeout(() => {
                controls.classList.add('opacity-0');
                dialog.classList.add('cursor-none');
            }, HIDE_AFTER);
        }
    }

    async function keepScreenOn() {
        try {
            wakeLock = await navigator.wakeLock?.request('screen');
        } catch {
            wakeLock = null; // non permesso: il leggio funziona lo stesso
        }
    }

    function open() {
        const copy = paper.cloneNode(true);
        copy.removeAttribute('data-paginate');
        view.replaceChildren(copy);

        speed = DEFAULT_SPEED;
        showSpeed();
        dialog.showModal();
        dialog.scrollTop = 0;
        fit();
        setPlaying(false);
        dialog.focus();
        keepScreenOn();
    }

    openButton.addEventListener('click', open);
    playButton.addEventListener('click', () => setPlaying(!playing));
    dialog.querySelector('[data-stand-start]').addEventListener('click', goToStart);
    slowerButton.addEventListener('click', () => changeSpeed(-1));
    fasterButton.addEventListener('click', () => changeSpeed(1));
    dialog.querySelector('[data-stand-close]').addEventListener('click', () => dialog.close());

    // Cliccando i comandi il focus resta sul leggio, così frecce e Pagina su / giù continuano a scorrere
    // il foglio (e un pulsante che si disattiva, come + alla velocità 3, non porta via il focus).
    controls.addEventListener('mousedown', (event) => event.preventDefault());

    // Tasti ascoltati su tutta la pagina mentre il leggio è aperto, ovunque sia il focus.
    document.addEventListener('keydown', (event) => {
        if (!dialog.open || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) {
            return; // Ctrl + / Ctrl − restano lo zoom del browser
        }
        if (event.key === ' ') {
            event.preventDefault(); // niente scorrimento di una pagina, niente clic sul pulsante col focus
            if (!event.repeat) {
                setPlaying(!playing);
            }
        } else if (event.key === 'Home') {
            event.preventDefault(); // subito, senza l'animazione dello scorrimento del browser
            goToStart();
        } else if (event.key === '+' || event.key === '=') {
            event.preventDefault();
            changeSpeed(1);
            showControls();
        } else if (event.key === '-') {
            event.preventDefault();
            changeSpeed(-1);
            showControls();
        }
    });
    // La barra spaziatrice "clicca" un pulsante quando si rilascia: lo si evita anche lì.
    document.addEventListener('keyup', (event) => {
        if (dialog.open && event.key === ' ') {
            event.preventDefault();
        }
    });
    dialog.addEventListener('mousemove', showControls);

    dialog.addEventListener('close', () => {
        playing = false;
        cancelAnimationFrame(frame);
        clearTimeout(hideTimer);
        controls.classList.remove('opacity-0');
        dialog.classList.remove('cursor-none');
        view.replaceChildren();
        wakeLock?.release().catch(() => {});
        wakeLock = null;
    });

    window.addEventListener('resize', () => {
        if (dialog.open) {
            fit();
        }
    });
    // Il blocco dello schermo si perde quando la finestra viene nascosta: lo si richiede tornando.
    document.addEventListener('visibilitychange', () => {
        if (dialog.open && document.visibilityState === 'visible') {
            keepScreenOn();
        }
    });
}
