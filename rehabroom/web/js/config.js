// config.js: the few things you may want to change. The desktop and Android apps (and any host page) can override
// them by defining window.RR_CONFIG before this file loads.

const base = {
    appName: 'RehabRoom',

    // The back end that connects the two people (waiting room and call set-up). Same Firebase project as RehabVerve.
    // The web config is public by design; access is controlled by database.rules.json (see rehabroom/README.md).
    firebase: {
        apiKey: 'AIzaSyAuT-RlMl5g4m96V3DtUWGFV6ym7YnMXt8',
        authDomain: 'tolexars-ac868.firebaseapp.com',
        databaseURL: 'https://tolexars-ac868-default-rtdb.firebaseio.com',
        projectId: 'tolexars-ac868'
    },
    sdkBase: 'https://www.gstatic.com/firebasejs/12.18.0/',

    // Connection servers. STUN is free and works for most people. For people behind strict networks, add a TURN
    // relay (a paid or self-hosted service), for example:
    //   { urls: ['turn:turn.example.com:443?transport=tcp'], username: '...', credential: '...' }
    iceServers: [
        { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:global.stun.twilio.com:3478'] }
    ],

    // Shown to a client who taps "I need help". Add your own local helplines.
    helplines: [
        { name: 'Emergency services (Nigeria)', tel: '112', note: 'If you are in danger, call now.' },
        { name: 'RehabVerve care team', tel: '+2348132912880', wa: 'https://wa.me/2348132912880', note: 'Phone or WhatsApp.' }
    ],

    bookUrl: 'https://www.rehabverve.com.ng/#/teletherapy',
    homeUrl: 'https://www.rehabverve.com.ng/',
    // Where the web app is published; used to build the link you send to your client
    publicUrl: ''
};

export const CONFIG = { ...base, ...(window.RR_CONFIG || {}) };
