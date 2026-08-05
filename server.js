const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');
const path = require('path');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// Serviranje statičkih fajlova iz 'public' fascikle
app.use(express.static(path.join(__dirname, 'public')));

// Skladište aktivnih klijenata: key = clientId, value = WebSocket objekat
const clients = new Map();

wss.on('connection', (ws) => {
    // Generisanje jedinstvenog ID-a za svakog povezanog korisnika
    const clientId = Math.random().toString(36).substring(2, 9);
    clients.set(clientId, ws);

    console.log(`[Konekcija] Klijent spojen: ${clientId}`);

    // Slanje dodijeljenog ID-a klijentu
    ws.send(JSON.stringify({ type: 'init', id: clientId }));

    // Prijem poruka od klijenta i prosleđivanje ciljanom klijentu (target)
    ws.on('message', (rawMessage) => {
        try {
            const parsed = JSON.parse(rawMessage);
            const { target, type, payload } = parsed;

            if (target && clients.has(target)) {
                const targetSocket = clients.get(target);
                targetSocket.send(JSON.stringify({
                    type: type,
                    sender: clientId,
                    payload: payload
                }));
            } else {
                ws.send(JSON.stringify({ 
                    type: 'error', 
                    message: `Target ${target} nije pronađen.` 
                }));
            }
        } catch (error) {
            console.error('[Greška] Neispravan format poruke:', error);
        }
    });

    // Uklanjanje klijenta iz mape prilikom prekida veze
    ws.on('close', () => {
        console.log(`[Diskonekcija] Klijent otišao: ${clientId}`);
        clients.delete(clientId);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`[Server] Pokrenut na http://localhost:${PORT}`);
});
