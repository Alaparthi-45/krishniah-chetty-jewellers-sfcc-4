#!/usr/bin/env node

/* eslint no-console: 0 */

// callee must be node build/generateDWJson.js
const fs = require('fs');

const json = JSON.stringify({
    hostname: process.argv[2],
    agentusername: process.argv[3],
    password: process.argv[4],
    'client-id': process.argv[5],
    'client-secret': process.argv[6],
    'ocapi-access-key': process.argv[7],
    noTrace: process.argv[8]
});
fs.writeFileSync('./dw_new.json', json, (err) => {
    if (!err) { console.log('Generated'); }
});
