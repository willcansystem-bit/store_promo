import { copyFile } from "node:fs/promises";

const publicDir = new URL("../.output/public/", import.meta.url);
await copyFile(new URL("_shell.html", publicDir), new URL("index.html", publicDir));
console.log("Interface StorePromo preparada para o Capacitor.");
