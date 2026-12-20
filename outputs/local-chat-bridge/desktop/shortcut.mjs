import { mkdir, writeFile, chmod, copyFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execute = promisify(execFile);
const entry = fileURLToPath(new URL('../desktop.mjs', import.meta.url));
const icon = fileURLToPath(new URL('./icon.png', import.meta.url));
const shellQuote = value => "'" + value.replaceAll("'", "'\\''") + "'";

export async function createShortcut() {
  if (process.platform === 'win32') {
    const script = [
      '$w = New-Object -ComObject WScript.Shell',
      '$path = Join-Path ([Environment]::GetFolderPath("Programs")) "Zyro Local.lnk"',
      '$link = $w.CreateShortcut($path)',
      '$link.TargetPath = $env:ZYRO_NODE',
      '$link.Arguments = "`"" + $env:ZYRO_ENTRY + "`""',
      '$link.WorkingDirectory = Split-Path $env:ZYRO_ENTRY',
      '$link.Description = "Open Zyro Local"',
      '$link.IconLocation = $env:ZYRO_ICON',
      '$link.WindowStyle = 7',
      '$link.Save()',
      '$desktop = Join-Path ([Environment]::GetFolderPath("Desktop")) "Zyro Local.lnk"',
      'Copy-Item -LiteralPath $path -Destination $desktop -Force'
    ].join('; ');
    await execute('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      env: { ...process.env, ZYRO_NODE: process.execPath, ZYRO_ENTRY: entry, ZYRO_ICON: fileURLToPath(new URL('./icon.ico', import.meta.url)) },
    });
    return 'Zyro Local was added to Start and the desktop.';
  }
  if (process.platform === 'darwin') {
    const app = join(homedir(), 'Applications', 'Zyro Local.app', 'Contents');
    await mkdir(join(app, 'MacOS'), { recursive: true });
    await mkdir(join(app, 'Resources'), { recursive: true });
    await copyFile(new URL('./icon.icns', import.meta.url), join(app, 'Resources', 'icon.icns'));
    const binary = join(app, 'MacOS', 'Zyro');
    await writeFile(binary, '#!/bin/sh\nexec ' + shellQuote(process.execPath) + ' ' + shellQuote(entry) + '\n', { mode: 0o755 });
    await chmod(binary, 0o755);
    await writeFile(join(app, 'Info.plist'), '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleName</key><string>Zyro Local</string><key>CFBundleIdentifier</key><string>local.zyro.desktop</string><key>CFBundleExecutable</key><string>Zyro</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleIconFile</key><string>icon.icns</string></dict></plist>');
    return 'Zyro Local was added to your Applications folder.';
  }
  const folder = join(process.env.XDG_DATA_HOME || join(homedir(), '.local/share'), 'applications');
  await mkdir(folder, { recursive: true });
  const escaped = value => '"' + value.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('$', '\\$').replaceAll('`', '\\`').replaceAll('%', '%%') + '"';
  await writeFile(join(folder, 'zyro-local.desktop'), [
    '[Desktop Entry]', 'Type=Application', 'Name=Zyro Local', 'Comment=Manage your local ChatGPT API',
    'Exec=' + escaped(process.execPath) + ' ' + escaped(entry), 'Icon=' + icon, 'Terminal=false', 'StartupWMClass=zyro-local', 'Categories=Development;'
  ].join('\n') + '\n', { mode: 0o755 });
  return 'Zyro Local was added to your app launcher.';
}
