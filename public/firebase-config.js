/* Firebase web app settings for the ACBU site.
   Leave apiKey empty to run the site in the old "this browser only" mode. */
window.ACBU_FIREBASE = {
  apiKey: 'AIzaSyDVXmr5NR4A1t2PGToxMxD9vZ1Vxulk84Q',
  authDomain: 'acbuonlinewebsitedatabase.firebaseapp.com',
  projectId: 'acbuonlinewebsitedatabase',
  appId: '1:661735853916:web:7a3c6d1e0248eeb7cb3b99',
  adminEmail: 'acbuonlinewebadmin@gmail.com'   // the email you added in Firebase > Authentication > Users
};

/* WhatsApp alert for new compere requests (free, via CallMeBot).
   1) Save the CallMeBot WhatsApp number shown at https://www.callmebot.com/blog/free-api-whatsapp-messages/ in your contacts
   2) Send it the message:  I allow callmebot to send me messages
   3) It replies with your API key. Put your number (with country code, e.g. +94771234567) and the key below.
   Leave both empty to switch alerts off. */
window.ACBU_NOTIFY = {
  whatsappPhone: '',
  whatsappApiKey: ''
};
