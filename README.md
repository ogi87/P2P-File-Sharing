# P2P File Sharing Application (WebRTC + Node.js)

Projektni rad iz predmeta **Računarske mreže i telekomunikacije**  
Aplikacija za direktan Peer-to-Peer (P2P) prenos fajlova izmedju pregledača pomoću WebRTC DataChannel tehnologije i Node.js WebSocket signalizacionog servera.

---

## 📌 Sadržaj
1. [Pregled Arhitekture i Faza Projekta](#pregled-arhitekture-i-faza-projekta)
2. [Struktura Projekta](#struktura-projekta)
3. [Uputstvo za Pokretanje i Testiranje](#uputstvo-za-pokretanje-i-testiranje)
4. [Mrežna Inspekcija i Verifikacija P2P Saobraćaja](#mrežna-inspekcija-i-verifikacija-p2p-saobraćaja)
5. [Teorijska Podloga i Mrežni Protokoli](#teorijska-podloga-i-mrežni-protokoli)
   - [Mapping na OSI i TCP/IP Mrežne Slojeve](#mapping-na-osi-i-tcpip-mrežne-slojeve)
   - [Protokolarni Stek WebRTC-a](#protokolarni-stek-webrtc-a)
   - [NAT Traversal & ICE Okvir](#nat-traversal--ice-okvir)
6. [Pitanja i Odgovori za Odbranu Rada](#pitanja-i-odgovori-za-odbranu-rada)

---

## 🚀 Pregled Arhitekture i Faza Projekta

Projekat je podeljen na 4 logičke faze:

* **Faza 1: Signalizacioni Server (Node.js + Express + WebSocket)**  
  Server služi kao posrednik za upoznavanje (Signaling Server) koji prenosi tekstualne JSON poruke (`offer`, `answer`, `candidate`) izmedju klijentskih pregledača. Server **ne prenosi i ne vidi** sadržaj fajlova.

* **Faza 2: Klijentski Interfejs i WebRTC Logika (`index.html` + `app.js`)**  
  Povezivanje dva peer-a, kreiranje `RTCDataChannel`-a (`fileTransfer`), i seckanje fajla (*chunking*) u binarne delove od **16 KB** radi pouzdanog prenosa bez prepunjavanja memorijskog bafera.

* **Faza 3: Testiranje, Mrežna Inspekcija i Simulacija Uslova**  
  Verifikacija P2P veze pomoću `chrome://webrtc-internals`, inspekcija WebSocket saobraćaja u DevTools-u, i simulacija latencije i gubitka paketa (Network Throttling).

* **Faza 4: Teorijska Analiza Mrežnih Slojeva i Odbrana Rada**  
  Mapiranje protokola na OSI/TCP-IP model, analiza SCTP/DTLS/UDP steka, NAT prolazak i spremljeni odgovori na pitanja profesora.

---

## 📁 Struktura Projekta

```plaintext
p2p-file-sharing/
├── node_modules/         # Zavisnosti (express, ws)
├── public/
│   ├── index.html        # HTML5 korisnički interfejs sa statusom i indikatorom napretka
│   └── app.js            # Frontend WebRTC P2P i WebSocket logika
├── package.json          # Manifest projekta i zavisnosti
├── server.js             # Express HTTP + WebSocket signalizacioni server
└── README.md             # Kompletnu projektna dokumentacija
```

---

## 🛠️ Uputstvo za Pokretanje i Testiranje

### 1. Instalacija zavisnosti
U korenu projekta pokrenite:
```bash
npm install
```

### 2. Pokretanje Signalizacionog Servera
```bash
node server.js
```
*Server se pokreće na adresi:* `http://localhost:3000`

### 3. Testiranje prenosa fajla u dva pregledača
1. Otvorite dva prozora pregledača (npr. jedan Chrome standardni i jedan Incognito window) na `http://localhost:3000`.
2. U **Prvom prozoru (Klijent A)** kopirajte dodeljeni **Peer ID**.
3. U **Drugom prozoru (Klijent B)** unesite ID Klijenta A u polje *Unesite ID drugog korisnika* i kliknite **Poveži se**.
4. Kada status konekcije pređe u **P2P Veza Otvorena!**, izaberite fajl u Klijentu A i kliknite **Pošalji Fajl**.
5. Klijent B će primiti fajl i automatski pokrenuti njegovo preuzimanje.

---

## 🔬 Mrežna Inspekcija i Verifikacija P2P Saobraćaja

### 1. Inspekcija u `chrome://webrtc-internals`
* Otvorite `chrome://webrtc-internals/` u novom tabu.
* Pronađite aktivnu `PeerConnection` i pregledajte **`Stats graphs`**.
* Uočite skok u grafiku **`BytesSent` / `BytesReceived`** na `RTCDataChannel`-u tokom prenosa fajla.
* U **`Selected Candidate Pair`** verifikujte direktnu mrežnu adresu (npr. `127.0.0.1:port <-> 127.0.0.1:port`).

### 2. Dokaz mrežne izolacije Node.js servera
* U Chrome DevTools-u (`F12`) otvorite karticu **Network** -> filter **WS**.
* Otvorite karticu **Messages** aktivne WebSocket konekcije.
* Uočite da se u WebSocket kanalu prenose **samo inicijalne signalizacione poruke** (`offer`, `answer`, `candidate`).
* **Tokom samog prenosa fajla ne šalje se nijedan bajt preko WebSocket-a**, već svi bajtovi idu direktno P2P kanalom.

---

## 🌐 Teorijska Podloga i Mrežni Protokoli

### Mapping na OSI i TCP/IP Mrežne Slojeve

| Sloj (OSI / TCP-IP) | Signalizacija (Handshake) | P2P Prenos Podataka (DataChannel) |
| :--- | :--- | :--- |
| **Aplikativni sloj** | HTTP / WebSocket | JavaScript App, WebRTC Data API |
| **Prezentacioni / Sesijski** | JSON formatiranje | DTLS (Datagram TLS Enkripcija) |
| **Transportni sloj** | TCP | SCTP (Stream Control Transmission Protocol) prenošen preko **UDP** |
| **Mrežni sloj** | IPv4 / IPv6 | IPv4 / IPv6 (Routing) |
| **Sloj veze i Fizički sloj** | Ethernet / Wi-Fi | Ethernet / Wi-Fi |

---

### Protokolarni Stek WebRTC-a

P2P veza za prenos fajlova ne koristi TCP već kombinaciju tri protokola prenesena preko UDP-a:

$$\text{SCTP} \longrightarrow \text{DTLS} \longrightarrow \text{UDP}$$

1. **UDP (User Datagram Protocol):** Omogućava brzo slanje datagrama bez overhead-a i zagušujućih TCP konekcija.
2. **DTLS (Datagram Transport Layer Security):** Enkriptuje sve podatke na mrežnom nivou osiguravajući bezbednost i privatnost.
3. **SCTP (Stream Control Transmission Protocol):** Obezbeđuje pouzdan prenos (*Reliable Transport*), kontrolu zagušenja (*Congestion Control*) i sekvenciranje binarnih paketa preko UDP-a.

---

### NAT Traversal & ICE Okvir

U realnim mrežnim uslovima klijenti se nalaze iza NAT rutera i imaju privatne IP adrese. Proces uspostavljanja direktne P2P veze koristi **ICE (Interactive Connectivity Establishment)** okvir:

1. **STUN (Session Traversal Utilities for NAT):** Klijent šalje upit STUN serveru (`stun.l.google.com:19302`) koji vraća njegovu javnu IP adresu i port. Informacija se pakuje u **ICE Candidate** i prenosi WebSocket-om.
2. **TURN (Traversal Using Relays around NAT):** Koristi se kao rezervni relejni server samo ako STUN ne uspe usled striktnih mrežnih barijera (firewall).

---

## ❓ Pitanja i Odgovori za Odbranu Rada

### 1. Zašto vam je uopšte bio potreban Node.js server ako je ovo P2P aplikacija?
> **Odgovor:** Node.js server služi isključivo kao *Signalizacioni server*. Pregledači na početku ne znaju međusobne IP adrese ni portove. Server posreduje u razmeni mrežnih i medijskih meta-podataka (SDP Offer/Answer i ICE kandidata). Kada se `RTCDataChannel` otvori, Node.js server više ne učestvuje u saobraćaju.

### 2. Zašto ste seckali fajl na delove od 16KB (`CHUNK_SIZE = 16384`)?
> **Odgovor:** Zbog ograničenja memorijskog bafera u `RTCDataChannel`-u pretraživača. Slanje celog fajla odjednom uzrokovalo bi prelivanje bafera i prekid veze. Veličina od 16KB savršeno odgovara MSS (*Maximum Segment Size*) veličini paketa na transportnom sloju i omogućava kontinuiran prenos.

### 3. Kakva je razlika između WebSocket-a i RTCDataChannel-a u vašem projektu?
> **Odgovor:** WebSocket funkcioniše po **klijent-server** modelu preko **TCP** protokola (port 3000) i služi za razmenu signalizacionih poruka. `RTCDataChannel` funkcioniše po **peer-to-peer** modelu preko **SCTP/UDP** protokola sa DTLS enkripcijom i služi za direktan prenos binarnih sadržaja fajla.

### 4. Kako obezbeđujete integritet fajla ako koristite UDP na transportnom sloju?
> **Odgovor:** Sam UDP ne garantuje isporuku ni redosled paketa. Međutim, iznad UDP-a i DTLS-a nalazi se **SCTP** protokol koji pruža mehanizme pouzdanog prenosa (*Reliable Data Transfer*), proverava kontrolne sume (checksums), ređuje prispale bajtove i zahteva ponovno slanje ispuštenih paketa (*Retransmission*).
