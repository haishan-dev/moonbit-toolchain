#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const hasSources =
  fs.existsSync(path.join(root, 'src')) && fs.existsSync(path.join(root, 'tsconfig.json'));
const hasTypeScript = fs.existsSync(path.join(root, 'node_modules', 'typescript', 'package.json'));

// Published tarballs only ship `dist/`, so there is nothing to build there.
if (!hasSources || !hasTypeScript) {
  process.exit(0);
}

const npmCli = process.env.npm_execpath;
const result = npmCli
  ? spawnSync(process.execPath, [npmCli, 'run', 'build'], { cwd: root, stdio: 'inherit' })
  : spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], {
      cwd: root,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });

process.exit(result.status ?? 1);
