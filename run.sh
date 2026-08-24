#!/bin/bash
if ! command -v pm2 &> /dev/null
then
    npm install -g pm2
fi

if pm2 describe vckick > /dev/null
then
    pm2 restart vckick
else
    pm2 start index.js --name vckick
fi

pm2 save
