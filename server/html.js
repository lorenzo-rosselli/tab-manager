/*
|--------------------------------------------------------------------------
| HTML sicuro per le pagine
|--------------------------------------------------------------------------
| Le pagine sono funzioni JavaScript che restituiscono testo HTML, scritto con il "template tag"
| html`...`. Tutto quello che si inserisce con ${...} passa da escapeHtml(), quindi un titolo come
| "<7> & co" compare così com'è e non può diventare codice HTML. Fanno eccezione solo i valori
| marcati come sicuri con raw() (per esempio le icone SVG o l'HTML del foglio, già controllato da
| tab-document.js) e i pezzi prodotti a loro volta da html`...`.
| Valori null, undefined e false non scrivono niente (comodo per le parti facoltative);
| un array scrive i suoi elementi uno dopo l'altro.
*/

class SafeHtml {
    constructor(value) {
        this.value = value;
    }

    toString() {
        return this.value;
    }
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

// Testo già sicuro: si inserisce così com'è.
export function raw(value) {
    return new SafeHtml(String(value ?? ''));
}

function render(value) {
    if (value === null || value === undefined || value === false) {
        return '';
    }
    if (value instanceof SafeHtml) {
        return value.value;
    }
    if (Array.isArray(value)) {
        return value.map(render).join('');
    }
    return escapeHtml(value);
}

export function html(strings, ...values) {
    let out = strings[0];
    values.forEach((value, index) => {
        out += render(value) + strings[index + 1];
    });
    return new SafeHtml(out);
}

// Attributo booleano: html`<input ${attr('checked', isChecked)}>` scrive "checked" solo se vero.
export function attr(name, on) {
    return on ? raw(name) : '';
}
