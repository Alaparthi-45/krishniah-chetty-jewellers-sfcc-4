#!/usr/bin/env node

/* eslint-disable no-console */
const fs = require('fs');
const { exec } = require('child_process');
const path = require('path');

const refName = process.env.REF_NAME || 'Release';
const buildNumber = process.env.GITHUB_RUN_ID || '01';

const codeVersionToUpload = `deployment_${refName.replace('/', '_')}_${buildNumber}`;
const instance = 'staging-ap01-ckc.demandware.net';

function performStagingDeployment() {
    const certificatePath = path.resolve(__dirname, 'cert/stage_2fa_ckc_cert.p12');
    const passphrase = 'CKC$2026';

    if (!passphrase) {
        throw new Error('Passphrase for staging deployment missing');
    }

    console.log('--------------------------------');
    console.log('SFCC Staging Deployment');
    console.log('Instance:', instance);
    console.log('Code Version:', codeVersionToUpload);
    console.log('Certificate:', certificatePath);
    console.log('--------------------------------');

    const deployCommand = `
        npx sfcc-ci code:deploy ${codeVersionToUpload}.zip \
        -i ${instance} \
        -a ${codeVersionToUpload} \
        -c ${certificatePath} \
        -p "${passphrase}" \
        --debug
    `;

    exec(deployCommand, (err, stdout, stderr) => {
        if (err) {
            console.error('Deploy failed:', stderr || err.message);
            process.exit(1);
        }

        console.log(stdout);
        console.log('Deployment finished successfully');

        if (fs.existsSync(`${codeVersionToUpload}.zip`)) {
            fs.unlinkSync(`${codeVersionToUpload}.zip`);
            console.log('Zip file cleaned up');
        }
    });
}

/**
 * Build & zip cartridges
 */
exec(
    `
    npx shx mkdir -p ${codeVersionToUpload} &&
    npx shx cp -R cartridges/* ${codeVersionToUpload} &&
    npx shx cp -R **/cartridges/* ${codeVersionToUpload} &&
    zip -r -q ${codeVersionToUpload}.zip ${codeVersionToUpload} &&
    npx shx rm -r ${codeVersionToUpload}
    `,
    (err) => {
        if (err) {
            console.error('Build failed:', err);
            process.exit(1);
        }
        performStagingDeployment();
    }
);
