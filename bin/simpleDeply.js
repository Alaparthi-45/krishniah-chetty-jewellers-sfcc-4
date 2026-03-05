const path = require('path');
const sfcc = require('sfcc-ci');
const fs = require('fs');
const { exec } = require('child_process');
var certificatePath = path.resolve(__dirname, 'cert/stage_2fa_ckc_cert.p12');
var passphrase = 'CKC$2026';
var instance = 'staging-ap01-ckc.demandware.net';
var refName = process.env.REF_NAME || 'Release';
const now = new Date();
    const clientId = 'e92f7d88-4ad7-4992-a0e7-41e624cb5e97';
    const clientSecret = 'Krishniah@123';
var devcodeVersionToUpload = 'deployment_Release_01';
        const deployCommand = `
        npx sfcc-ci code:deploy ${devcodeVersionToUpload}.zip \
        -i ${instance} \
        -a ${devcodeVersionToUpload} \
        -c ${certificatePath} \
        -p "${passphrase}" \
        -D
    `;
 sfcc.auth.auth(clientId, clientSecret, (err, token) => {

    console.log('Starting code deploy... token:', token);
    console.log('certificatePath:', certificatePath);
    console.log('passphrase:', passphrase);
console.log('Before deploy call');

try {
    sfcc.code.deploy(
        instance,
        `${devcodeVersionToUpload}.zip`,
        token,
        { pfx: certificatePath, passphrase },
        (err) => {
            console.log('Deploy callback entered');

            if (err) {
                console.error('Code deploy error:', err);
            } else {
                console.log('Finished code deploy');
            }
        }
    );
} catch (e) {
    console.error('Synchronous deploy error:', e);
}

console.log('After deploy call');



 if (err) {
            console.log('Authentication error: %s', err);
        }
    });