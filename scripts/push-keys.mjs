// Make the key pair for browser and phone-browser notifications.
//   node scripts/push-keys.mjs
// The private key goes straight to the clipboard and is never printed or saved: paste it into
// Vercel as VAPID_PRIVATE_KEY. The public key is not a secret (every browser receives it) and is
// printed for NEXT_PUBLIC_VAPID_PUBLIC_KEY. The two only work as a pair, so running this again
// means replacing both and turning notifications on again on each device.
import { spawnSync } from "node:child_process";
import webpush from "web-push";

const { publicKey, privateKey } = webpush.generateVAPIDKeys();
const [command, args] = process.platform === "win32" ? ["clip", []] : process.platform === "darwin" ? ["pbcopy", []] : ["xclip", ["-selection", "clipboard"]];
const copied = spawnSync(command, args, { input: privateKey });
if (copied.status !== 0) {
  console.error("Couldn't copy the private key to the clipboard, so no keys were made. Try again.");
  process.exit(1);
}
console.log("The PRIVATE key is on your clipboard. Paste it into Vercel as VAPID_PRIVATE_KEY now.");
console.log("Do not copy anything else first: that would replace it. It is 43 characters long; the public key below is 87.");
console.log("PUBLIC key (safe to share), for NEXT_PUBLIC_VAPID_PUBLIC_KEY:");
console.log(publicKey);
