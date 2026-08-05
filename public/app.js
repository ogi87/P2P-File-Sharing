// HTML Elementi
const myIdEl = document.getElementById('my-id');
const peerStatusEl = document.getElementById('peer-status');
const targetIdInput = document.getElementById('target-id');
const connectBtn = document.getElementById('connect-btn');
const fileInput = document.getElementById('file-input');
const sendBtn = document.getElementById('send-btn');
const progressBar = document.getElementById('progress-bar');

// Globalne promenljive za komunikaciju
let ws;
let peerConnection;
let dataChannel;
let myId = null;
let currentTargetId = null;

// Pufferi za prijem fajlova
let incomingFileData = [];
let incomingMeta = null;

// Google STUN server (služi za otkrivanje javne IP adrese)
const rtcConfig = {
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
};

// Veličina pojedinačnog segmenta fajla (16 KB - idealno za SCTP paket)
const CHUNK_SIZE = 16384; 

// --- 1. WebSocket Signalizacija ---
function initWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(`${protocol}//${window.location.host}`);

    ws.onmessage = async (event) => {
        const message = JSON.parse(event.data);
        console.log('[Signalizacija poruka]:', message.type);

        switch (message.type) {
            case 'init':
                myId = message.id;
                myIdEl.innerText = myId;
                break;

            case 'offer':
                currentTargetId = message.sender;
                await handleOffer(message.payload, message.sender);
                break;

            case 'answer':
                await handleAnswer(message.payload);
                break;

            case 'candidate':
                await handleCandidate(message.payload);
                break;

            case 'error':
                alert(message.message);
                break;
        }
    };
}

// --- 2. WebRTC Inicijalizacija i Handshake ---

function createPeerConnection(targetId) {
    peerConnection = new RTCPeerConnection(rtcConfig);

    // KADA SE NAĐE ICE KANDIDAT (IP i Port) -> Šalji ga drugom peer-u preko WebSocket-a
    peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
            ws.send(JSON.stringify({
                type: 'candidate',
                target: targetId,
                payload: event.candidate
            }));
        }
    };

    // Praćenje stanja konekcije
    peerConnection.onconnectionstatechange = () => {
        peerStatusEl.innerText = peerConnection.connectionState;
        console.log('[Connection State]:', peerConnection.connectionState);
    };

    return peerConnection;
}

// Inicijator konekcije (Klijent A)
connectBtn.addEventListener('click', async () => {
    currentTargetId = targetIdInput.value.trim();
    if (!currentTargetId) return alert('Unesite ID!');

    peerConnection = createPeerConnection(currentTargetId);

    // Otvaranje DataChannel-a za slanje binarnih podataka
    dataChannel = peerConnection.createDataChannel('fileTransfer');
    setupDataChannelEvents(dataChannel);

    // Kreiranje SDP Offer-a
    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);

    // Slanje Offer-a Klijentu B preko WebSocket servera
    ws.send(JSON.stringify({
        type: 'offer',
        target: currentTargetId,
        payload: offer
    }));
});

// Prijemnik konekcije (Klijent B obrađuje Offer)
async function handleOffer(offer, senderId) {
    peerConnection = createPeerConnection(senderId);

    // Prihvatanje kanala koji je kreirao inicijator
    peerConnection.ondatachannel = (event) => {
        dataChannel = event.channel;
        setupDataChannelEvents(dataChannel);
    };

    await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await peerConnection.createAnswer();
    await peerConnection.setLocalDescription(answer);

    // Slanje Answer-a nazad Klijentu A
    ws.send(JSON.stringify({
        type: 'answer',
        target: senderId,
        payload: answer
    }));
}

async function handleAnswer(answer) {
    await peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
}

async function handleCandidate(candidate) {
    if (peerConnection) {
        await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
    }
}

// --- 3. Rad sa WebRTC DataChannel-om (P2P prenos fajla) ---

function setupDataChannelEvents(channel) {
    channel.binaryType = 'arraybuffer';

    channel.onopen = () => {
        peerStatusEl.innerText = 'P2P Veza Otvorena!';
        fileInput.disabled = false;
        sendBtn.disabled = false;
    };

    channel.onmessage = (event) => {
        handleIncomingData(event.data);
    };
}

// Obrada prispelih podataka sa drugog računar-a
function handleIncomingData(data) {
    // Provera da li je pristigla poruka JSON (metapodaci o fajlu) ili binarni chunk
    if (typeof data === 'string') {
        const message = JSON.parse(data);
        if (message.type === 'start') {
            incomingMeta = message;
            incomingFileData = [];
            progressBar.style.display = 'block';
            progressBar.value = 0;
            progressBar.max = message.size;
        } else if (message.type === 'end') {
            // Sklapanje binarnih delova u konačan fajl i automatsko preuzimanje
            const blob = new Blob(incomingFileData, { type: incomingMeta.mime });
            const downloadUrl = URL.createObjectURL(blob);
            
            const a = document.createElement('a');
            a.href = downloadUrl;
            a.download = incomingMeta.name;
            a.click();

            alert('Fajl je uspešno preuzet P2P vezom!');
            progressBar.style.display = 'none';
        }
    } else {
        // Binarni podaci (ArrayBuffer)
        incomingFileData.push(data);
        progressBar.value += data.byteLength;
    }
}

// Slanje Fajla u delovima (Chunking)
sendBtn.addEventListener('click', () => {
    const file = fileInput.files[0];
    if (!file) return alert('Izaberite fajl!');

    // 1. Šaljemo metapodatke (Naziv, Veličina, Tip) kao tekstualni JSON
    dataChannel.send(JSON.stringify({
        type: 'start',
        name: file.name,
        size: file.size,
        mime: file.type
    }));

    // 2. Čitanje i slanje fajla iz memorije u delovima od po 16KB
    const reader = new FileReader();
    let offset = 0;

    progressBar.style.display = 'block';
    progressBar.value = 0;
    progressBar.max = file.size;

    reader.onload = (e) => {
        dataChannel.send(e.target.result); // Slanje binarnog chunka preko P2P
        offset += e.target.result.byteLength;
        progressBar.value = offset;

        if (offset < file.size) {
            readNextChunk();
        } else {
            // Šaljemo signal da je prenos završen
            dataChannel.send(JSON.stringify({ type: 'end' }));
            progressBar.style.display = 'none';
        }
    };

    function readNextChunk() {
        const slice = file.slice(offset, offset + CHUNK_SIZE);
        reader.readAsArrayBuffer(slice);
    }

    readNextChunk();
});

// Pokretanje WebSocket veze pri učitavanju stranice
initWebSocket();
