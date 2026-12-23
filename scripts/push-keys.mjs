// Make the key pair for browser and phone-browser notifications.
//   node scripts/push-keys.mjs
// The private key goes straight to the clipboard and is never printed or saved: paste it into
// Vercel as VAPID_PRIVATE_KEY. The public key is not a secret (every browser receives it). It is
// written to .push-public-key for NEXT_PUBLIC_VAPID_PUBLIC_KEY and deliberately not printed:
// with both in view, the public one was copied over the private one and pasted in its place.
// The two only work as a pair, so running this again means replacing both and turning
// notifications on again on each device.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import webpush from "web-push";

const { publicKey, privateKey } = webpush.generateVAPIDKeys();
const [command, args] = process.platform === "win32" ? ["clip", []] : process.platform === "darwin" ? ["pbcopy", []] : ["xclip", ["-selection", "clipboard"]];
const copied = spawnSync(command, args, { input: privateKey });
if (copied.status !== 0) {
  console.error("Couldn't copy the private key to the clipboard, so no keys were made. Try again.");
  process.exit(1);
}
writeFileSync(new URL("../.push-public-key", import.meta.url), publicKey + "\n");
console.log("Done. The PRIVATE key is already copied. There is nothing to copy from this window.");
console.log("Go to Vercel now and paste it into VAPID_PRIVATE_KEY. It has 43 characters and changes every time.");
