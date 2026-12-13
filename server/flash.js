/*
|--------------------------------------------------------------------------
| Messaggi per la pagina successiva ("flash")
|--------------------------------------------------------------------------
| Dopo un salvataggio o un'eliminazione il server porta a un'altra pagina (redirect) e quella mostra
| il messaggio verde ("Brano salvato."); dopo un errore di validazione riporta al form, che mostra di
| nuovo quello che era stato scritto e gli errori sotto i campi.
| Il messaggio resta in memoria nel server, legato a un cookie "tab_flash" con un codice casuale, e
| vale una volta sola: la pagina successiva lo legge e lo cancella. Un solo utente e un solo
| computer: non serve salvarlo altrove (se il server si spegne, il messaggio si perde e basta).
*/

import { randomUUID } from 'node:crypto';

const COOKIE = 'tab_flash';
const LIFETIME = 5 * 60 * 1000; // un messaggio non letto entro 5 minuti si scarta
const store = new Map();

// Lascia data ({ status, old, errors }) per la prossima pagina.
export function flash(res, data) {
    const id = randomUUID();
    store.set(id, { data, expires: Date.now() + LIFETIME });
    res.cookie(COOKIE, id, { path: '/', httpOnly: true, sameSite: 'lax' });
}

// Legge (e cancella) il messaggio lasciato dalla pagina precedente: {} se non c'è.
export function pullFlash(req, res) {
    const now = Date.now();
    for (const [id, entry] of store) {
        if (entry.expires < now) {
            store.delete(id);
        }
    }
    const id = req.cookies[COOKIE];
    if (!id) {
        return {};
    }
    res.clearCookie(COOKIE, { path: '/' });
    const entry = store.get(id);
    store.delete(id);
    return entry?.data ?? {};
}
