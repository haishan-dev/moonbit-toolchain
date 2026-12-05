#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

// The published package ships `dist/`. During a fresh checkout install the
// `prepare` script builds it, so skip quietly if it is not ready yet.
const compiled = path.join(__dirname, '..', 'dist', 'scripts', 'postinstall.js');
if (!fs.existsSync(compiled)) {
  process.exit(0);
}

require(compiled);
