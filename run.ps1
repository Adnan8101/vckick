if (!(Get-Command pm2 -ErrorAction SilentlyContinue)) {
    npm install -g pm2
}

$pm2Status = pm2 describe vckick

if ($pm2Status -match "vckick") {
    pm2 restart vckick
} else {
    pm2 start index.js --name vckick
}

pm2 save
