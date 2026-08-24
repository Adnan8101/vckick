#!/bin/bash
if pm2 describe vckick > /dev/null
then
    pm2 restart vckick
else
    pm2 start index.js --name vckick
fi
pm2 save
