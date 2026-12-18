import {spawn} from 'node:child_process';

/**
 * Run a command and collect output. Returns {code, stdout, stderr, timedOut}.
 */
export function run(cmd, args = [], opts = {}) {
  return new Promise((resolve) => {
    const useShell = opts.shell ?? false;
    // Node 24 deprecates passing an args array together with shell:true, so
    // shell mode gets one quoted command line instead.
    const quote = (s) => (/[\s"&|<>^()%!]/.test(s) ? `"${String(s).replace(/"/g, '\\"')}"` : s);
    const spawnCmd = useShell ? [cmd, ...args].map(quote).join(' ') : cmd;
    const spawnArgs = useShell ? [] : args;
    const child = spawn(spawnCmd, spawnArgs, {
      cwd: opts.cwd,
      shell: useShell,
      env: {...process.env, ...(opts.env || {})},
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timer = opts.timeout
      ? setTimeout(() => {
          timedOut = true;
          try {
            child.kill();
          } catch {}
        }, opts.timeout)
      : null;

    child.stdout?.on('data', (d) => {
      stdout += d.toString();
      if (opts.echo) process.stdout.write(d);
    });
    child.stderr?.on('data', (d) => {
      stderr += d.toString();
      if (opts.echo) process.stderr.write(d);
    });
    child.on('error', (e) => {
      if (timer) clearTimeout(timer);
      resolve({code: -1, stdout, stderr: stderr + String(e), timedOut});
    });
    child.on('close', (code) => {
      if (timer) clearTimeout(timer);
      resolve({code: code ?? -1, stdout, stderr, timedOut});
    });
  });
}

export function which(cmd) {
  return run(process.platform === 'win32' ? 'where' : 'which', [cmd], {shell: false}).then((r) =>
    r.code === 0 ? r.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)[0] : null
  );
}
