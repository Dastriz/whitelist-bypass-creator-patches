// Probe relay joiner signaling: send ice-servers then create-offer, like the hook does.
const { spawn } = require('child_process');

const relay = process.argv[2];
const mode = process.argv[3] || 'telemost-video-joiner';
const port = 9022;
const role = process.argv[4] || 'pub';

const proc = spawn(relay, ['-mode', mode, '-ws-port', String(port), '-socks-host', '127.0.0.1', '-socks-port', '1082'], { stdio: ['ignore', 'pipe', 'pipe'] });
proc.stdout.on('data', (d) => process.stdout.write('[relay] ' + d));
proc.stderr.on('data', (d) => process.stdout.write('[relay!] ' + d));

setTimeout(() => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/signaling`);
    const timer = setTimeout(() => { console.log('no answer within 8s'); ws.close(); proc.kill(); process.exit(0); }, 8000);
    ws.onopen = () => {
        console.log('ws open');
        ws.send(JSON.stringify({ type: 'ice-servers', data: [{ urls: ['stun:stun.l.google.com:19302'], username: '', credential: '' }], role }));
        ws.send(JSON.stringify({ type: 'create-offer', data: {}, id: 1, role }));
        ws.send(JSON.stringify({ type: 'create-offer', data: {}, id: 2, role }));
    };
    ws.onmessage = (e) => {
        console.log('ws msg:', String(e.data).slice(0, 400));
        if (String(e.data).includes('"id"')) {
            clearTimeout(timer);
            ws.close();
            proc.kill();
            setTimeout(() => process.exit(0), 300);
        }
    };
    ws.onerror = (e) => console.log('ws error', e.message || '');
}, 1500);
