// node tests/webgpu-sampler-params/run.cjs (optional: CHROME, LAYA_TEST_LIBS)
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');

const libs = path.resolve(process.env.LAYA_TEST_LIBS || path.join(__dirname, '../../build/libs'));
const scripts = ['laya.core.js', 'laya.d3.js', 'shader_compiler_web.js', 'nagabind.js',
    'laya.webgpu_2D.js', 'laya.webgpu_3D.js'];
const files = new Set([...scripts, 'shader_compiler_web.wasm', 'nagabind_bg.wasm']);
const html = '<!doctype html><meta charset=utf-8><link rel=icon href="data:,"><body>' +
    scripts.map(file => `<script src="/${file}"></script>`).join('') + '<script src="/gpu.test.js"></script>';

function findChrome() {
    if (process.env.CHROME) return process.env.CHROME;
    if (process.platform === 'darwin') return '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    if (process.platform !== 'win32') return 'google-chrome';
    for (const root of [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA]) {
        const binary = root && path.join(root, 'Google/Chrome/Application/chrome.exe');
        if (binary && fs.existsSync(binary)) return binary;
    }
    throw new Error('Set CHROME to a Chrome executable.');
}

async function main() {
    for (const name of files) fs.accessSync(path.join(libs, name));
    const chrome = findChrome();
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'laya-sampler-gpu-'));
    let finish, fail;
    const result = new Promise((resolve, reject) => { finish = resolve; fail = reject; });
    const server = http.createServer(async (req, res) => {
        if (req.method === 'POST' && req.url === '/results') {
            try {
                let json = '';
                for await (const chunk of req) json += chunk;
                res.writeHead(204).end();
                finish(JSON.parse(json));
            } catch (error) { fail(error); }
            return;
        }
        if (req.url === '/') { res.writeHead(200, {'Content-Type': 'text/html'}).end(html); return; }
        const name = req.url.slice(1);
        const file = name === 'gpu.test.js' ? path.join(__dirname, name) : files.has(name) && path.join(libs, name);
        if (!file) { res.writeHead(404).end(); return; }
        res.setHeader('Content-Type', name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript');
        fs.createReadStream(file).on('error', error => { res.destroy(); fail(error); }).pipe(res);
    });
    let browser, stopped, timeout;
    try {
        await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
        browser = spawn(chrome, ['--headless=new', '--enable-unsafe-swiftshader', '--no-first-run',
            '--no-default-browser-check', '--disable-background-timer-throttling', '--disable-dev-shm-usage',
            '--user-data-dir=' + profile, 'http://127.0.0.1:' + server.address().port + '/'],
            {stdio: 'ignore', windowsHide: true});
        stopped = new Promise(resolve => browser.once('close', resolve));
        browser.once('error', fail);
        browser.once('exit', code => fail(new Error('Chrome exited before reporting results: ' + code)));
        timeout = setTimeout(() => fail(new Error('Timed out waiting for browser results')), 60000);
        const report = await result;
        console.log(JSON.stringify({libs, ...report}, null, 2));
        if (!report.passed) process.exitCode = 1;
    } finally {
        clearTimeout(timeout);
        if (browser && browser.exitCode === null) browser.kill();
        server.close();
        await stopped;
        if (path.dirname(path.resolve(profile)) === path.resolve(os.tmpdir()) &&
                path.basename(profile).startsWith('laya-sampler-gpu-')) {
            await fs.promises.rm(profile, {recursive: true, force: true, maxRetries: 8, retryDelay: 150});
        }
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
