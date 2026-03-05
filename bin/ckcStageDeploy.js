#!/usr/bin/env node

/* eslint-disable no-path-concat */
/* eslint-disable no-console */
const sfcc = require('sfcc-ci');
const fs = require('fs');
const { exec } = require('child_process');
const path = require('path');
var instance = process.env.ENVIRONMENT_STAGING_CERT;
var refName = process.env.REF_NAME || 'head';
const now = new Date();
// Format: YYYYMMDD_HHMMSS
const formattedDateTime = now.toISOString().replace(/[-:]/g, '').replace('T', '_').split('.')[0];
var buildNumber = process.env.GITHUB_RUN_ID || '';
var codeVersionToUpload = `rel_${refName.replace('/', '_')}_${buildNumber}`;

/**
 * Uploads the code version to the defined instance, using sfcc-ci
 */
function performStagingDeployment() {
    var certificatePath = path.resolve(__dirname, 'cert/ckcstg.p12');
    var passphrase = '0127ap01ckc1452';
    if (!passphrase) {
        throw new Error('Passphrase for staging deployment missing');
    }
const clientId = 'e92f7d88-4ad7-4992-a0e7-41e624cb5e97';
const clientSecret = 'Krishniah@123';
    instance='cert.staging.ap01.ckc.demandware.net'; // staging-ap01-ckc.demandware.net
    console.log('path: ', __dirname);
    console.log('certificatePath: ', certificatePath);
    console.log('codeVersionToUpload: ', codeVersionToUpload);
    console.log('instance: ', instance);
    console.log('passphrase: ', passphrase);
    console.log('Client id: ', clientId);
    console.log('clientSecret: ', clientSecret);
    console.log('RefName: ', refName);
    console.log('BuildNumber: ', buildNumber);
    process.env.SFCC_LOGIN_URL = "account.demandware.com";
    sfcc.auth.auth(clientId, clientSecret, (err, token) => {
        if (token) {
            console.log('Authentication succeeded');
             console.log('token: ', token);
             
             const deployCommand = `npx sfcc-ci code:deploy ${codeVersionToUpload}.zip -i ${instance} -a ${codeVersionToUpload} -c ${certificatePath} -p "${passphrase}"`;
              console.log(`Deploy command: ${deployCommand}`);
            // exec(deployCommand, (deployErr, deployOut, deployErrOut) => {
            //         if (deployErr) {
            //         console.error(`❌ Deploy Failed:\n${deployErrOut || deployErr.message}`);
            //         return;
            //         }
            sfcc.code.deploy(instance, `${codeVersionToUpload}.zip`, token, { pfx: certificatePath, passphrase }, (err) => {
                if (err) {
                    console.log('Code deploy error: %s', err);
                } else {
                    console.log('Finished code deploy');
                    if (fs.existsSync(`${codeVersionToUpload}.zip`)) {
                        console.log('Delete existing ZipFile');
                        fs.unlinkSync(`${codeVersionToUpload}.zip`);
                    }
                }
            });
    }
        if (err) {
            console.log('Authentication error: %s', err);
        }
    });
}
//performStagingDeployment();
/**
 * Execute cmdline to build a code folder and zip it
 * This is much faster using  this package, than zipping it programmatically
 */
exec(`npx shx mkdir -p ${codeVersionToUpload} && npx shx cp -R cartridges/* ${codeVersionToUpload} && npx shx cp -R **/cartridges/* ${codeVersionToUpload} && zip -r -q  ${codeVersionToUpload}.zip ${codeVersionToUpload} && npx shx rm -r ${codeVersionToUpload}`, (err) => {
    if (err) {
        console.log(err);
        return;
    }
    performStagingDeployment();
});

