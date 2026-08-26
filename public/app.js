const myIdEl = document.getElementById('my-id');
const peerStatusEl = document.getElementById('peer-status');
const targetIdInput = document.getElementById('target-id');
const connectBtn = document.getElementById('connect-btn');
const fileInput = document.getElementById('file-input');
const sendBtn = document.getElementById('send-btn');
const progressBar = document.getElementById('progress-bar');

let ws;
let peerConnection;
let dataChannel;
let myId = null;
let currentTargetId = null;

let incomingFileData = [];
let incomingMeta = null;

const rtcConfig = {
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
};

const CHUNK_SIZE = 16384; 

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

function createPeerConnection(targetId) {
    peerConnection = new RTCPeerConnection(rtcConfig);

    peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
            ws.send(JSON.stringify({
                type: 'candidate',
                target: targetId,
                payload: event.candidate
            }));
        }
    };

    peerConnection.onconnectionstatechange = () => {
        peerStatusEl.innerText = peerConnection.connectionState;
        console.log('[Connection State]:', peerConnection.connectionState);
    };

    return peerConnection;
}

connectBtn.addEventListener('click', async () => {
    currentTargetId = targetIdInput.value.trim();
    if (!currentTargetId) return alert('Unesite ID!');

    peerConnection = createPeerConnection(currentTargetId);

    dataChannel = peerConnection.createDataChannel('fileTransfer');
    setupDataChannelEvents(dataChannel);

    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);

    ws.send(JSON.stringify({
        type: 'offer',
        target: currentTargetId,
        payload: offer
    }));
});

async function handleOffer(offer, senderId) {
    peerConnection = createPeerConnection(senderId);

    peerConnection.ondatachannel = (event) => {
        dataChannel = event.channel;
        setupDataChannelEvents(dataChannel);
    };

    await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await peerConnection.createAnswer();
    await peerConnection.setLocalDescription(answer);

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

function handleIncomingData(data) {
    if (typeof data === 'string') {
        const message = JSON.parse(data);
        if (message.type === 'start') {
            incomingMeta = message;
            incomingFileData = [];
            progressBar.style.display = 'block';
            progressBar.value = 0;
            progressBar.max = message.size;
        } else if (message.type === 'end') {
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
        incomingFileData.push(data);
        progressBar.value += data.byteLength;
    }
}

sendBtn.addEventListener('click', () => {
    const file = fileInput.files[0];
    if (!file) return alert('Izaberite fajl!');

    dataChannel.send(JSON.stringify({
        type: 'start',
        name: file.name,
        size: file.size,
        mime: file.type
    }));

    const reader = new FileReader();
    let offset = 0;

    progressBar.style.display = 'block';
    progressBar.value = 0;
    progressBar.max = file.size;

    reader.onload = (e) => {
        dataChannel.send(e.target.result);
        offset += e.target.result.byteLength;
        progressBar.value = offset;

        if (offset < file.size) {
            readNextChunk();
        } else {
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

initWebSocket();
