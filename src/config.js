'use strict';
// Site settings. The OAuth client ID is public by design (it only works from the authorized origin).
window.SITE_CONFIG = {
  // Paste the Google Cloud OAuth "Web application" client ID here.
  clientId: '73406212193-lnu3asguulookhdrei3fm1i3dmcq083e.apps.googleusercontent.com',
  scopes: ['openid', 'email', 'https://www.googleapis.com/auth/drive.readonly'],
  // SHA-256 of each invited, lower-case Gmail address (kept hashed so the addresses are not published).
  allowedEmailHashes: [
    '78025f136cb8955b6f6ca3602d663880dc9e5136d7d7d0902099c19c81c40719',
    '120cb9b8db4b957a719886d99c019ec1472072889e917e70944a0566dcb68716',
    '25873d260d7ae441a9c52aaa40a572bcbc553e83ba1878422f3c6b0a39158355',
  ],
  driveRoot: '26 - 【AI 網站資料】',
  driveFolder: '蜜月',
  tripFile: '行程.json',
  privateFile: '私人資料.json',
  newsFile: '新聞快照.json',
  photosFolder: '照片',
  // Optional: the couple's own photos, looked up by name inside the photos folder. Missing files keep the old cover.
  // Cover carousel, in this order; any that exist are shown.
  coupleCovers: ['封面合照.webp', '封面合照2.webp', '封面合照3.webp', '封面合照4.webp'],
  coupleAvatar: '合照頭像.webp',
  // Hero photo at the top of the home page, shown only after sign-in. The file lives in Drive 照片/ (never in this repo).
  heroPhoto: '蜜月封面.jpg',
};
