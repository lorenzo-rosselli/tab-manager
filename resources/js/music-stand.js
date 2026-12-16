/*
|--------------------------------------------------------------------------
| Modalità leggio (pagina /songs/:id/stand)
|--------------------------------------------------------------------------
| Il foglio del brano, righe automatiche comprese, nella finestra intera dell'app, da leggere mentre si suona:
| - le pagine A4 le fa resources/js/tab-pages.js, come nell'anteprima; qui il foglio si ingrandisce con la
|   proprietà CSS zoom. Zoom 100% = mezza pagina alta quanto la finestra (mai più larga della finestra); con
|   − e + dello zoom (o Ctrl − / Ctrl +, al posto dello zoom della finestra) si scende fino al 10%, di 10 in
|   10. Si apre sempre al 100%. Lo zoom si applica solo quando i font sono pronti, dopo l'ultima
|   impaginazione di tab-pages.js (che misura le righe senza zoom); fino ad allora il foglio non si vede;
| - avvia / pausa con il pulsante o con la barra spaziatrice, come in un lettore multimediale. Partendo
|   dall'inizio del foglio (la prima volta, dopo "Torna all'inizio" da fermi, dopo la fine) lo scorrimento
|   parte dopo 45 secondi, con il conto alla rovescia accanto al pulsante ("45 s allo scorrimento"); premendo di nuovo play parte subito.
|   Ripartendo da una pausa a metà foglio parte subito. A fine foglio si ferma; play riparte dall'inizio;
| - cinque velocità, in righe del foglio al minuto (una riga di Lucida Console 12 pt), così non dipendono
|   dallo schermo né dallo zoom: 1 = 10, 2 = 15, 3 = 20, 4 = 25, 5 = 30. Si cambiano con − e + (pulsanti o
|   tasti); si parte sempre dalla 1;
| - "Torna all'inizio" (pulsante o tasto Home) riporta all'inizio: se stava scorrendo continua, senza attesa;
| - frecce, Pagina su / giù e rotella scorrono a mano, anche mentre scorre da solo: si riparte da lì;
| - mentre scorre i comandi e il puntatore si nascondono dopo 2,5 secondi e ricompaiono muovendo il mouse;
| - lo schermo non si spegne finché la pagina è aperta (Screen Wake Lock, dove il browser lo permette);
| - Esc o ✕ tornano all'anteprima del brano: con Indietro se si arriva da lì, altrimenti aprendola.
*/

const CM = 96 / 2.54; // pixel CSS in un centimetro
const PAGE_WIDTH = 21 * CM;
const PAGE_HEIGHT = 29.7 * CM;
const SIDE_SPACE = 32; // spazio ai lati del foglio (px-4 di <main>)

export const SPEEDS = [10, 15, 20, 25, 30]; // righe al minuto delle velocità 1–5
export const ZOOMS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]; // per cento
export const START_DELAY = 45; // secondi di attesa partendo dall'inizio del foglio
const HIDE_AFTER = 2500; // millisecondi senza muovere il mouse prima di nascondere i comandi

const body = document.body;

if (body.hasAttribute('data-stand')) {
    setupMusicStand();
}

function setupMusicStand() {
    const scroller = document.scrollingElement;
    const view = document.querySelector('[data-stand-view]');
    const controls = document.querySelector('[data-stand-controls]');
    const closeLink = document.querySelector('[data-stand-close]');
    const playButton = document.querySelector('[data-stand-play]');
    const countdownLabel = document.querySelector('[data-stand-countdown]');
    const slowerButton = document.querySelector('[data-stand-slower]');
    const fasterButton = document.querySelector('[data-stand-faster]');
    const speedLabel = document.querySelector('[data-stand-speed]');
    const zoomOutButton = document.querySelector('[data-stand-zoom-out]');
    const zoomInButton = document.querySelector('[data-stand-zoom-in]');
    const zoomLabel = document.querySelector('[data-stand-zoom]');

    let speed = 1;
    let zoomStep = ZOOMS.length - 1; // 100%
    let ready = false;     // impaginazione finita e zoom applicato
    let playing = false;   // scorre (o sta per scorrere, durante il conto alla rovescia)
    let waitUntil = null;  // istante in cui finisce il conto alla rovescia, oppure null
    let frame = null;
    let lastTime = null;   // istante del fotogramma precedente
    let position = 0;      // posizione dello scorrimento, con i decimali
    let written = 0;       // ultimo scrollTop scritto dallo script (per riconoscere lo scorrimento a mano)
    let lineHeight = 0;    // altezza di una riga nel foglio ingrandito, in pixel della finestra
    let hideTimer = null;
    let wakeLock = null;

    const maxScroll = () => Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    const pixelsPerSecond = () => (lineHeight * SPEEDS[speed - 1]) / 60;
    const counting = () => playing && waitUntil !== null;

    // Altezza di una riga senza formattazione propria (Lucida Console 12 pt), misurata nel foglio già
    // ingrandito (con l'ingrandimento le altezze delle righe si arrotondano).
    function measureLine() {
        const probe = document.createElement('p');
        probe.textContent = 'x';
        probe.style.cssText = 'position: absolute; visibility: hidden;';
        view.querySelector('.tab-sheet').append(probe);
        const height = probe.getBoundingClientRect().height;
        probe.remove();

        return height;
    }

    // Ingrandimento: al 100% mezza pagina alta quanto la finestra, ma mai più larga della finestra; poi la
    // percentuale dello zoom. Tiene il punto del foglio in cui si era.
    function fit() {
        if (!ready) {
            return;
        }
        const ratio = scroller.scrollHeight > 0 ? scroller.scrollTop / scroller.scrollHeight : 0;
        const full = Math.min((2 * window.innerHeight) / PAGE_HEIGHT, (window.innerWidth - SIDE_SPACE) / PAGE_WIDTH);
        view.style.zoom = String((full * ZOOMS[zoomStep]) / 100);
        lineHeight = measureLine();
        scroller.scrollTop = ratio * scroller.scrollHeight;
        position = written = scroller.scrollTop;
    }

    function showSettings() {
        speedLabel.textContent = `Velocità ${speed}`;
        slowerButton.disabled = speed === 1;
        fasterButton.disabled = speed === SPEEDS.length;
        zoomLabel.textContent = `Zoom ${ZOOMS[zoomStep]}%`;
        zoomOutButton.disabled = zoomStep === 0;
        zoomInButton.disabled = zoomStep === ZOOMS.length - 1;
    }

    function changeSpeed(step) {
        speed = Math.min(SPEEDS.length, Math.max(1, speed + step));
        showSettings();
        showControls();
    }

    function changeZoom(step) {
        zoomStep = Math.min(ZOOMS.length - 1, Math.max(0, zoomStep + step));
        fit();
        showSettings();
        showControls();
    }

    function showCountdown(time) {
        countdownLabel.hidden = !counting();
        if (counting()) {
            countdownLabel.textContent = `${Math.max(0, Math.ceil((waitUntil - time) / 1000))} s allo scorrimento`;
        }
    }

    function showPlayButton() {
        const running = playing && waitUntil === null;
        const label = !playing ? 'Avvia scorrimento' : running ? 'Pausa' : 'Parti subito';
        playButton.setAttribute('aria-label', label);
        playButton.title = `${label} (spazio)`;
        playButton.querySelector('[data-stand-icon="play"]').hidden = running;
        playButton.querySelector('[data-stand-icon="pause"]').hidden = !running;
    }

    // Avvia / pausa. Durante il conto alla rovescia, play fa partire subito.
    function togglePlay() {
        if (counting()) {
            waitUntil = null;
        } else if (playing) {
            playing = false;
        } else {
            if (maxScroll() > 0 && scroller.scrollTop >= maxScroll() - 1) {
                scroller.scrollTop = 0; // a fine foglio, play riparte dall'inizio
            }
            playing = true;
            // Partendo dall'inizio del foglio si aspetta START_DELAY secondi.
            waitUntil = scroller.scrollTop <= 1 ? performance.now() + START_DELAY * 1000 : null;
        }
        restart();
    }

    function stop() {
        playing = false;
        waitUntil = null;
        restart();
    }

    // Dopo un cambio di stato: pulsante, conto alla rovescia, comandi e ciclo dei fotogrammi.
    function restart() {
        lastTime = null;
        position = written = scroller.scrollTop;
        showPlayButton();
        showCountdown(performance.now());
        cancelAnimationFrame(frame);
        if (playing) {
            frame = requestAnimationFrame(step);
        }
        showControls();
    }

    // Torna all'inizio del foglio, senza cambiare avvia / pausa (se scorre continua, senza attesa).
    function goToStart() {
        scroller.scrollTop = 0;
        position = written = scroller.scrollTop;
    }

    function step(time) {
        if (!playing) {
            return;
        }
        if (waitUntil !== null) {
            if (time < waitUntil) {
                showCountdown(time);
                frame = requestAnimationFrame(step);
                return;
            }
            waitUntil = null; // fine dell'attesa: da qui scorre
            restart();
            return;
        }
        if (lastTime !== null) {
            if (Math.abs(scroller.scrollTop - written) > 1) {
                position = scroller.scrollTop; // scorrimento a mano: si riparte da lì
            }
            position = Math.min(position + (pixelsPerSecond() * (time - lastTime)) / 1000, maxScroll());
            scroller.scrollTop = position;
            written = scroller.scrollTop;

            if (position >= maxScroll()) {
                stop(); // fine del foglio
                return;
            }
        }
        lastTime = time;
        frame = requestAnimationFrame(step);
    }

    // Comandi, ✕ e puntatore: visibili da fermi e durante l'attesa; mentre scorre si nascondono se il
    // mouse non si muove.
    function showControls() {
        for (const element of [controls, closeLink]) {
            element.classList.remove('opacity-0');
        }
        body.classList.remove('cursor-none');
        clearTimeout(hideTimer);
        if (playing && waitUntil === null) {
            hideTimer = setTimeout(() => {
                for (const element of [controls, closeLink]) {
                    element.classList.add('opacity-0');
                }
                body.classList.add('cursor-none');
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

    // Esc e ✕: si torna all'anteprima. Con Indietro se si arriva da lì (la pagina torna com'era, senza
    // un passo in più nella cronologia), altrimenti la si apre al posto del leggio.
    function close(event) {
        event?.preventDefault();
        const back = body.dataset.back;
        let fromSong = false;
        try {
            fromSong = new URL(document.referrer).pathname === back;
        } catch {
            fromSong = false;
        }
        if (fromSong && history.length > 1) {
            history.back();
        } else {
            location.replace(back);
        }
    }

    playButton.addEventListener('click', togglePlay);
    slowerButton.addEventListener('click', () => changeSpeed(-1));
    fasterButton.addEventListener('click', () => changeSpeed(1));
    zoomOutButton.addEventListener('click', () => changeZoom(-1));
    zoomInButton.addEventListener('click', () => changeZoom(1));
    document.querySelector('[data-stand-start]').addEventListener('click', goToStart);
    closeLink.addEventListener('click', close);

    // Cliccando i comandi il focus non si sposta sui pulsanti: un pulsante che si disattiva (come + alla
    // velocità massima) non porta via i tasti, e la barra spaziatrice non "clicca" il pulsante.
    controls.addEventListener('mousedown', (event) => event.preventDefault());

    document.addEventListener('keydown', (event) => {
        if (event.altKey || event.metaKey || event.isComposing) {
            return;
        }
        const plus = event.key === '+' || event.key === '=';
        const minus = event.key === '-';
        if (event.ctrlKey) {
            // Ctrl + / Ctrl −: lo zoom del foglio, non quello della finestra.
            if (plus || minus) {
                event.preventDefault();
                changeZoom(plus ? 1 : -1);
            }
            return;
        }
        if (event.key === ' ') {
            event.preventDefault(); // niente scorrimento di una pagina
            if (!event.repeat) {
                togglePlay();
            }
        } else if (event.key === 'Home') {
            event.preventDefault(); // subito, senza l'animazione dello scorrimento del browser
            goToStart();
        } else if (plus || minus) {
            event.preventDefault();
            changeSpeed(plus ? 1 : -1);
        } else if (event.key === 'Escape') {
            event.preventDefault();
            close();
        }
    });
    // La barra spaziatrice "clicca" un pulsante con il focus quando si rilascia: lo si evita.
    document.addEventListener('keyup', (event) => {
        if (event.key === ' ') {
            event.preventDefault();
        }
    });
    document.addEventListener('mousemove', showControls);

    window.addEventListener('resize', fit);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
            keepScreenOn(); // il blocco dello schermo si perde quando la finestra viene nascosta
        }
    });
    // Tornando con Avanti dalla cache del browser si riparte fermi, dall'inizio.
    window.addEventListener('pageshow', (event) => {
        if (event.persisted) {
            goToStart();
            stop();
        }
    });

    showSettings();
    stop();
    keepScreenOn();

    // Lo zoom solo quando i font sono pronti: tab-pages.js ha registrato prima il suo controllo, quindi
    // la sua ultima impaginazione (senza zoom) è già fatta. Fino ad allora il foglio non si vede.
    view.style.visibility = 'hidden';
    (document.fonts?.ready ?? Promise.resolve()).then(() => {
        ready = true;
        fit();
        view.style.visibility = '';
        body.dataset.standReady = '';
    });
}
