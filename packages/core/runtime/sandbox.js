const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const CHILD = fs.realpathSync(path.join(__dirname, 'child.js'));
const DEFAULTS = { timeoutMs: 10_000, memoryMb: 256, outputBytes: 1_000_000 };

// A network namespace of its own, where the system allows one (Linux with unprivileged namespaces).
const NETNS = spawnSync('unshare', ['-rn', 'true']).status === 0;
const PERMISSION = process.allowedNodeEnvironmentFlags.has('--permission') ? '--permission' : '--experimental-permission';

const residentMb = (pid) => {
  try { return Number(/VmRSS:\s+(\d+)/.exec(fs.readFileSync(`/proc/${pid}/status`, 'utf8'))?.[1] || 0) / 1024; } catch { return 0; }
};

// pkg: { manifest, sources }. Resolves with the outputs; rejects on any error or limit.
function sandboxRunner(pkg, inputs, limits = {}) {
  const max = { ...DEFAULTS, ...limits };
  const node = [process.execPath, `--max-old-space-size=${max.memoryMb}`, PERMISSION, `--allow-fs-read=${CHILD}`,
    '--no-warnings', CHILD];
  const [cmd, ...args] = NETNS ? ['unshare', '-rn', ...node] : node;
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { env: {}, stdio: ['pipe', 'pipe', 'ignore'] });
    const chunks = [];
    let bytes = 0;
    let stopped = null;
    const stop = (why) => { stopped ||= why; child.kill('SIGKILL'); };
    const timer = setTimeout(() => stop('time limit exceeded'), max.timeoutMs);
    // Heap limits miss buffers, so resident memory is watched too (Node itself needs about 60 MB).
    const watch = setInterval(() => { if (residentMb(child.pid) > max.memoryMb + 100) stop('memory limit exceeded'); }, 25);
    child.stdout.on('data', (c) => {
      bytes += c.length;
      if (bytes > max.outputBytes + 1000) stop('outputs are too large');
      else chunks.push(c);
    });
    child.stdin.on('error', () => {});
    child.on('error', reject);
    child.on('close', () => {
      clearTimeout(timer);
      clearInterval(watch);
      if (stopped) return reject(new Error(stopped));
      let reply;
      try { reply = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch {
        return reject(new Error('the package process died (out of memory?)'));
      }
      return reply.ok ? resolve(reply.outputs) : reject(new Error(reply.error));
    });
    child.stdin.end(JSON.stringify({ entry: pkg.manifest.binding.entry, sources: pkg.sources, inputs, timeoutMs: max.timeoutMs }));
  });
}

module.exports = { sandboxRunner, NETNS };
