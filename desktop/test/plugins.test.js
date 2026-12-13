const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('../src/core/plugins');

const BUNDLED = path.join(__dirname, '..', '..', 'plugins');
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'bt-pl-'));

test('plugins: the bundled five load on every system', () => {
  for (const platform of ['linux', 'win32']) {
    assert.deepEqual(P.discover(BUNDLED, temp(), platform).map(p => p.id), ['project-commands', 'git-actions', 'docker', 'ports', 'notify']);
  }
});

test('plugins: a user folder cannot replace a bundled one or point outside itself', () => {
  const user = temp();
  for (const [id, script] of [['docker', 'x.sh'], ['evil', '../x.sh'], ['mine', 'x.sh']]) {
    fs.mkdirSync(path.join(user, id));
    fs.writeFileSync(path.join(user, id, 'plugin.json'), JSON.stringify({ id, name: 'N', list: { unix: script } }));
    fs.writeFileSync(path.join(user, id, 'x.sh'), '');
  }
  const all = P.discover(BUNDLED, user, 'linux');
  assert.equal(all.find(p => p.id === 'docker').bundled, true);
  assert.equal(all.find(p => p.id === 'evil'), undefined);
  assert.equal(all.find(p => p.id === 'mine').bundled, false);
});

test('plugins: unsafe commands are dropped', () => {
  const out = 'a\td\tls\nb\td\tls\u001b[0m\nbad line\nd\td\t \ne\t\tmake\r\n';
  assert.deepEqual(P.parse(out).map(i => i.command), ['ls', 'make']);
});

test('plugins: project commands run and ignore hostile names', async () => {
  const dir = temp();
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ scripts: { dev: 'x', 'a;rm -rf ~': 'y', '$(boom)': 'z' } }));
  const plugin = P.load(path.join(BUNDLED, 'project-commands'), true);
  const out = await P.run(plugin.list, dir, {}, 30000);
  assert.deepEqual(P.parse(out).map(i => i.command), ['npm run dev']);
});

const bundled = id => P.load(path.join(BUNDLED, id), true);
const commands = async (id, folder) => P.parse(await P.run(bundled(id).list, folder, {}, 60000)).map(i => i.command);

test('plugins: git actions run in a repository and nowhere else', async () => {
  const dir = temp();
  assert.deepEqual(await commands('git-actions', dir), []);
  require('child_process').execFileSync('git', ['init', '-q'], { cwd: dir });
  assert.ok((await commands('git-actions', dir)).includes('git status'));
});

test('plugins: ports lists a port that is being listened on', async () => {
  const server = require('net').createServer();
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  try {
    const items = P.parse(await P.run(bundled('ports').list, os.tmpdir(), {}, 60000));
    assert.ok(items.some(i => i.title.startsWith(`:${server.address().port} `)), JSON.stringify(items.slice(0, 5)));
  } finally { server.close(); }
});

test('plugins: notify posts to the webhook, without the command unless asked', async () => {
  const bodies = [];
  const server = require('http').createServer((req, res) => {
    let body = '';
    req.on('data', d => { body += d; });
    req.on('end', () => { bodies.push(body); res.end(); });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  try {
    const plugin = bundled('notify'), url = `http://127.0.0.1:${server.address().port}/hook`;
    const entry = { command: 'echo "secret" \\ here', cwd: os.tmpdir(), exitCode: 1, duration: 42 };
    for (const include_command of ['false', 'true']) {
      await P.run(plugin.finished, os.tmpdir(), Object.assign(P.settingsEnv(plugin, { url, include_command }), P.commandEnv(entry)), 60000);
    }
    const texts = bodies.map(b => JSON.parse(b).text);
    assert.equal(texts.length, 2);
    assert.ok(texts[0].includes('42') && !texts[0].includes('secret'), texts[0]);
    assert.ok(texts[1].includes('echo "secret" \\ here'), texts[1]);
  } finally { server.close(); }
});
