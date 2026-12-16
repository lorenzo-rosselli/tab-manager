/*
|--------------------------------------------------------------------------
| Tutti i test con un solo comando: npm test (dalla cartella tests)
|--------------------------------------------------------------------------
| Lancia, uno dopo l'altro, i tre gruppi di test (vedi README.md):
| - server:   tests/server, con node:test;
| - ui:       tests/ui, con Playwright e Microsoft Edge (prima rifà "npm run build" nella cartella principale,
|             così le pagine provate sono quelle dei sorgenti attuali);
| - windows:  tests/windows, con Pester 5 o successivo (solo su Windows).
| Un gruppo che non passa non ferma gli altri. Alla fine un riepilogo; il codice di uscita è 1 se almeno un
| gruppo non è passato (lo usa anche GitHub Actions, vedi ../.github/workflows/test.yml).
|
| Uso: node run-all.js [server] [ui] [windows] [--no-build]
|   senza nomi lancia tutti i gruppi; --no-build salta "npm run build" (solo se è già aggiornato).
| Se Pester 5 non è installato gli script di Windows risultano saltati, con il comando per installarlo;
| su GitHub Actions (variabile CI) invece è un errore.
*/

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(testsDir, '..');
const isWindows = process.platform === 'win32';
const isCI = Boolean(process.env.CI);

const GROUPS = ['server', 'ui', 'windows'];
const LABELS = { build: 'Compilazione', server: 'Server', ui: 'Interfaccia', windows: 'Script di Windows' };

/* ---------------- Argomenti ---------------- */

const args = process.argv.slice(2);
const noBuild = args.includes('--no-build');
const names = args.filter((arg) => arg !== '--no-build');
const unknown = names.filter((name) => !GROUPS.includes(name));
if (unknown.length) {
    console.error(`Gruppo sconosciuto: ${unknown.join(', ')}. Gruppi: ${GROUPS.join(', ')} (e l'opzione --no-build).`);
    process.exit(2);
}
const selected = names.length ? GROUPS.filter((name) => names.includes(name)) : GROUPS;

/* ---------------- Esecuzione dei comandi ---------------- */

// I colori restano se il terminale li mostra (l'uscita dei test passa da qui per contare i risultati).
const childEnv = { ...process.env, ...(process.stdout.isTTY ? { FORCE_COLOR: '1' } : {}) };

let interrupted = false;
process.on('SIGINT', () => { interrupted = true; }); // Ctrl+C arriva anche al test in corso: poi ci si ferma

/** Esegue un comando mostrandone l'uscita; restituisce il codice di uscita e il testo scritto (senza colori). */
function run(command, commandArgs, { cwd, shell = false } = {}) {
    return new Promise((resolve) => {
        let output = '';
        const child = spawn(command, commandArgs, { cwd, shell, env: childEnv, stdio: ['ignore', 'pipe', 'pipe'] });
        const collect = (stream, target) => stream.on('data', (chunk) => {
            target.write(chunk);
            output += chunk.toString();
        });
        collect(child.stdout, process.stdout);
        collect(child.stderr, process.stderr);
        child.on('error', (error) => resolve({ code: 1, output, error }));
        child.on('close', (code) => resolve({ code: code ?? 1, output: output.replace(/\x1b\[[0-9;]*m/g, '') }));
    });
}

function count(output, regex) {
    const match = output.match(regex);
    return match ? Number(match[1]) : 0;
}

function title(text) {
    console.log(`\n=== ${text} ===\n`);
}

/* ---------------- I gruppi ---------------- */

async function build() {
    title(`${LABELS.build}: npm run build`);
    if (!existsSync(path.join(projectRoot, 'node_modules'))) {
        return { status: 'failed', note: 'manca node_modules: esegui "npm install" nella cartella principale' };
    }
    const { code } = await run('npm run build', [], { cwd: projectRoot, shell: true });
    return code === 0 ? { status: 'passed', note: 'interfaccia compilata' } : { status: 'failed', note: 'npm run build non è riuscito' };
}

async function server() {
    title(`${LABELS.server}: tests/server (node:test)`);
    const { code, output } = await run(process.execPath, [
        '--test', '--test-reporter=spec', '--disable-warning=ExperimentalWarning', 'server/*.test.js',
    ], { cwd: testsDir });
    return {
        status: code === 0 ? 'passed' : 'failed',
        passed: count(output, /ℹ pass (\d+)/),
        failed: count(output, /ℹ fail (\d+)/) + count(output, /ℹ cancelled (\d+)/),
        skipped: count(output, /ℹ skipped (\d+)/),
    };
}

async function ui() {
    title(`${LABELS.ui}: tests/ui (Playwright)`);
    const cli = path.join(testsDir, 'node_modules', '@playwright', 'test', 'cli.js');
    if (!existsSync(cli)) {
        return { status: 'failed', note: 'Playwright non è installato: esegui "npm install" nella cartella tests' };
    }
    const { code, output } = await run(process.execPath, [cli, 'test', '--config', path.join('ui', 'playwright.config.js')], { cwd: testsDir });
    return {
        status: code === 0 ? 'passed' : 'failed',
        passed: count(output, /^\s*(\d+) passed/m),
        failed: count(output, /^\s*(\d+) failed/m) + count(output, /^\s*(\d+) interrupted/m),
        skipped: count(output, /^\s*(\d+) skipped/m) + count(output, /^\s*(\d+) did not run/m),
        ...(code !== 0 && !/\d+ (passed|failed)/.test(output) ? { note: 'Playwright non è partito (vedi i messaggi sopra)' } : {}),
    };
}

const PESTER_INSTALL = 'Install-Module Pester -MinimumVersion 5.0 -Scope CurrentUser -Force -SkipPublisherCheck';

async function windows() {
    title(`${LABELS.windows}: tests/windows (Pester)`);
    if (!isWindows) return { status: 'skipped', note: 'solo su Windows' };
    const testsPath = path.join(testsDir, 'windows').replaceAll("'", "''");
    // Windows PowerShell 5.1, come gli script dell'app. Codice 3 = Pester 5 non installato.
    // Pester scrive con Write-Host, cioè nel flusso "information" (6): quando l'uscita non va in una finestra
    // del terminale, Windows PowerShell lo manderebbe su stderr impacchettato in XML (CLIXML). Qui ogni
    // messaggio si riscrive come testo su stdout (in UTF-8, con i suoi colori); la barra di avanzamento è spenta.
    const script = [
        "$ErrorActionPreference = 'Stop'",
        "$ProgressPreference = 'SilentlyContinue'",
        '[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false',
        '$pester = Get-Module -ListAvailable Pester | Where-Object { $_.Version.Major -ge 5 } | Sort-Object Version -Descending | Select-Object -First 1',
        'if (-not $pester) { exit 3 }',
        'Import-Module $pester',
        '$config = New-PesterConfiguration',
        `$config.Run.Path = '${testsPath}'`,
        '$config.Run.PassThru = $true',
        "$config.Output.Verbosity = 'Detailed'",
        '$result = $null',
        'Invoke-Pester -Configuration $config 6>&1 | ForEach-Object {',
        '    if ($_ -is [System.Management.Automation.InformationRecord]) {',
        '        $message = $_.MessageData',
        '        if ($message -is [System.Management.Automation.HostInformationMessage]) {',
        '            if ($message.NoNewLine) { [Console]::Out.Write([string] $message.Message) } else { [Console]::Out.WriteLine([string] $message.Message) }',
        '        } else { [Console]::Out.WriteLine([string] $message) }',
        '    } else { $result = $_ }',
        '}',
        "[Console]::Out.WriteLine(('RIEPILOGO-PESTER {0} {1} {2}' -f $result.PassedCount, $result.FailedCount, $result.SkippedCount))",
        "if ($result.Result -ne 'Passed') { exit 1 }",
        'exit 0',
    ].join('\n');
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    const { code, output } = await run('powershell.exe', [
        '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded,
    ], { cwd: projectRoot });
    if (code === 3) {
        const note = `Pester 5 non è installato (da PowerShell: ${PESTER_INSTALL})`;
        return isCI ? { status: 'failed', note } : { status: 'skipped', note };
    }
    const summary = output.match(/RIEPILOGO-PESTER (\d+) (\d+) (\d+)/);
    return {
        status: code === 0 ? 'passed' : 'failed',
        ...(summary
            ? { passed: Number(summary[1]), failed: Number(summary[2]), skipped: Number(summary[3]) }
            : { note: 'Pester non è partito (vedi i messaggi sopra)' }),
    };
}

/* ---------------- Esecuzione e riepilogo ---------------- */

const steps = [];
if (selected.includes('ui') && !noBuild) steps.push(['build', build]);
for (const name of selected) steps.push([name, { server, ui, windows }[name]]);

const results = [];
for (const [name, step] of steps) {
    if (interrupted) {
        results.push({ name, status: 'skipped', note: 'non eseguito (interrotto con Ctrl+C)' });
        continue;
    }
    if (name === 'ui' && results.find((r) => r.name === 'build')?.status === 'failed') {
        results.push({ name, status: 'failed', note: 'non eseguito: la compilazione non è riuscita' });
        continue;
    }
    const started = Date.now();
    const result = await step();
    results.push({ name, ...result, seconds: (Date.now() - started) / 1000 });
}

const ICONS = { passed: '✔', failed: '✘', skipped: '–' };
const width = Math.max(...results.map((r) => LABELS[r.name].length));
console.log('\n=== Riepilogo ===\n');
for (const r of results) {
    const parts = [];
    if (r.passed) parts.push(`${r.passed} passati`);
    if (r.failed) parts.push(`${r.failed} falliti`);
    if (r.skipped) parts.push(`${r.skipped} saltati`);
    if (r.note) parts.push(r.note);
    const time = r.seconds !== undefined ? `  (${r.seconds.toFixed(1).replace('.', ',')} s)` : '';
    console.log(`${ICONS[r.status]} ${LABELS[r.name].padEnd(width)}  ${parts.join(' · ')}${time}`);
}

const failed = results.some((r) => r.status === 'failed');
console.log(failed ? '\nAlcuni test non sono passati.' : '\nTutto a posto.');
process.exit(interrupted ? 130 : failed ? 1 : 0);
